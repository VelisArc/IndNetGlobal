// Authenticated smoke test: probe every private GET route with a locally minted
// access token, against the dev/temp database. This is what surfaces schema
// drift and broken queries that no typecheck can see.
// Usage: node scripts/smoke-auth.mjs [baseUrl]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const BASE = process.argv[2] || 'http://localhost:3199';
const ROOT = process.cwd();
const DB = process.env.SQLITE_PATH || path.join(ROOT, 'backend/data/indnetglobal_dev.sqlite');

const readEnv = (file) => {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/i);
    if (m) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
};

const env = readEnv(path.join(ROOT, 'backend/.env'));
const secret = process.env.JWT_SECRET || env.JWT_SECRET;

// ---- pick a real active user: prefer a live login, fall back to a local mint --
let user = null;
let token = process.env.SMOKE_TOKEN || null;
const qaEmail = process.env.QA_EMAIL || 'qa.smoke@indnet.in';
const qaPassword = process.env.QA_PASSWORD || 'SmokeTest@2026';

async function login() {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: qaEmail, password: qaPassword }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const t = json?.tokens?.access_token || json?.access_token;
  if (!t) return null;
  const claims = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString('utf8'));
  return { token: t, claims };
}

const loginResult = token ? null : await login();
if (loginResult) {
  token = loginResult.token;
  const c = loginResult.claims;
  user = { id: c.sub, email: c.email, organization_id: c.organization_id, role: c.role };
}

// A caller-supplied SMOKE_TOKEN must actually be used; previously it was read
// into `token` but then ignored while a brand-new token was minted for the
// first active database user.
if (!user && token) {
  try {
    const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    user = {
      id: c.sub,
      email: c.email,
      organization_id: c.organization_id,
      role: c.role,
    };
  } catch {
    console.error('SMOKE_TOKEN is not a decodable JWT.');
    process.exit(1);
  }
}

if (!user) {
  if (!secret) {
    console.error('No login available and no JWT_SECRET to mint a token.');
    process.exit(1);
  }
  const { createRequire } = await import('node:module');
  const requireFromBackend = createRequire(path.join(ROOT, 'backend/package.json'));
  const Database = requireFromBackend('better-sqlite3');
  const db = new Database(DB, { readonly: true });
  user = db
    .prepare(
      `SELECT id, email, organization_id, role FROM iam_users WHERE status = 'active' AND organization_id IS NOT NULL LIMIT 1`,
    )
    .get();
  if (!user) {
    console.error(`No active seeded user in ${DB} — seed first.`);
    process.exit(1);
  }
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const { id: subjectId, ...claims } = user;
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...claims, sub: subjectId, permissions: ['*'], type: 'access', iat: now, exp: now + 3600 })}`;
  token = `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
}

// ---- collect authenticated GET routes ----
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir)) {
    const p = path.join(dir, entry);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.controller.ts')) out.push(p);
  }
  return out;
}

const routes = [];
for (const file of walk(path.join(ROOT, 'backend/src'))) {
  const src = fs.readFileSync(file, 'utf8');
  const base = (src.match(/@Controller\(\s*['"`]([^'"`]*)/) || [])[1] || '';
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/@Get\(\s*([^)]*)\)/);
    if (!m) continue;
    let pub = false;
    for (let j = Math.max(0, i - 10); j < i; j++) if (/@Public\(/.test(lines[j])) pub = true;
    if (pub) continue;
    const raw = m[1].trim().replace(/^['"`]|['"`]$/g, '');
    if (raw.startsWith('[') || raw.includes('${')) continue;
    if (raw.includes(':')) continue;
    routes.push({
      route: `/${[base, raw].filter(Boolean).join('/')}`.replace(/\/+/g, '/'),
      file: path.relative(ROOT, file),
    });
  }
}

const seen = new Set();
const results = [];
for (const item of routes) {
  if (seen.has(item.route)) continue;
  seen.add(item.route);
  const started = Date.now();
  try {
    const res = await fetch(BASE + item.route, {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-org-id': user.organization_id,
        Cookie: `access_token=${token}`,
      },
      signal: AbortSignal.timeout(25000),
    });
    const text = await res.text();
    results.push({ ...item, status: res.status, ms: Date.now() - started, body: text.slice(0, 400) });
  } catch (error) {
    results.push({ ...item, status: 'ERR', ms: Date.now() - started, body: String(error?.message || error) });
  }
}

const failing = results.filter((r) => r.status === 'ERR' || r.status >= 500);
const forbidden = results.filter((r) => r.status === 403);
const unauthorized = results.filter((r) => r.status === 401);
const notFound = results.filter((r) => r.status === 404);

console.log(`user: ${user.email} (role=${user.role}) org=${user.organization_id}`);
console.log(`probed ${results.length} authenticated GET routes`);
console.log(`>=500: ${failing.length} | 403: ${forbidden.length} | 401: ${unauthorized.length} | 404: ${notFound.length}`);
for (const r of failing) console.log(`\n!! ${r.status} ${r.route}  [${r.file}]\n   ${r.body.replace(/\s+/g, ' ').slice(0, 300)}`);
for (const r of notFound) console.log(`? 404 ${r.route}  [${r.file}]`);
for (const r of forbidden) console.log(`? 403 ${r.route}  [${r.file}]`);
for (const r of unauthorized) console.log(`? 401 ${r.route}  [${r.file}]`);

fs.mkdirSync(path.join(ROOT, '.audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.audit/smoke-auth.json'), JSON.stringify(results, null, 1));
