// Live smoke test of every @Public GET route against a running backend.
// Usage: node scripts/smoke-public.mjs [baseUrl]
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2] || 'http://localhost:3199';
const ROOT = process.cwd();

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
    if (!pub) continue;
    const raw = m[1].trim().replace(/^['"`]|['"`]$/g, '');
    if (!raw || raw.startsWith('[') || raw.includes('${')) continue;
    if (raw.includes(':')) continue; // path params need real values
    routes.push(`/${[base, raw].filter(Boolean).join('/')}`.replace(/\/+/g, '/'));
  }
}

const unique = [...new Set(routes)];
const results = [];
for (const route of unique) {
  const started = Date.now();
  try {
    const res = await fetch(BASE + route, { signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    results.push({ route, status: res.status, ms: Date.now() - started, body: text.slice(0, 300) });
  } catch (error) {
    results.push({ route, status: 'ERR', ms: Date.now() - started, body: String(error?.message || error) });
  }
}

const bad = results.filter((r) => r.status === 500 || r.status === 'ERR' || r.status >= 500);
const slow = results.filter((r) => typeof r.ms === 'number' && r.ms > 3000);
const notFound = results.filter((r) => r.status === 404);

console.log(`probed ${results.length} public GET routes at ${BASE}`);
console.log(`server errors: ${bad.length} | slow(>3s): ${slow.length} | 404: ${notFound.length}`);
for (const r of bad) console.log(`\n!! ${r.status} ${r.route}\n   ${r.body.replace(/\s+/g, ' ').slice(0, 240)}`);
for (const r of slow) console.log(`~ slow ${r.ms}ms ${r.route}`);
for (const r of notFound) console.log(`? 404 ${r.route}`);

fs.mkdirSync(path.join(ROOT, '.audit'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.audit/smoke-public.json'), JSON.stringify(results, null, 1));
