// Contract audit: every frontend API call must resolve to a real backend route.
// Usage: node scripts/contract-audit.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = (p) => path.join(ROOT, p);

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir)) {
    const p = path.join(dir, entry);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, filter, out);
    else if (filter(p)) out.push(p);
  }
  return out;
}

const stripCommentLines = (src) =>
  src
    .split(/\r?\n/)
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join('\n');

// ---------- backend routes ----------
const routes = [];
for (const file of walk(SRC('backend/src'), (p) => p.endsWith('.controller.ts'))) {
  const src = stripCommentLines(fs.readFileSync(file, 'utf8'));
  const lines = src.split(/\r?\n/);
  // One file may declare several controllers (e.g. orders + shipping desk),
  // so track the controller currently in scope instead of the first one only.
  let bases = [''];
  for (let i = 0; i < lines.length; i++) {
    const baseMatch = lines[i].match(/@Controller\(\s*(.*?)\s*\)/);
    if (baseMatch) {
      const declaredBases = [...baseMatch[1].matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]);
      bases = declaredBases.length ? declaredBases : [''];
      continue;
    }
    const m = lines[i].match(/@(Get|Post|Put|Patch|Delete|All|Head|Options)\(\s*([^)]*)\)/);
    if (!m) continue;
    const verb = m[1].toUpperCase();
    const raw = m[2].trim();
    const subs = raw.startsWith('[')
      ? [...raw.matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1])
      : [raw.replace(/^['"`]|['"`]$/g, '')];
    let pub = false;
    let roles = '';
    for (let j = Math.max(0, i - 10); j < i; j++) {
      if (/@Public\(/.test(lines[j])) pub = true;
      const r = lines[j].match(/@Roles\(([^)]*)\)/);
      if (r) roles = r[1].replace(/['"`]/g, '');
    }
    for (const base of bases) {
      for (const sub of subs) {
        const full = `/${[base, sub].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
        routes.push({ verb, full, segments: full.split('/').filter(Boolean), pub, roles, file, handler: (lines[i + 1] || '').trim().slice(0, 80) });
      }
    }
  }
}

const matches = (callSegs, route) => {
  if (callSegs.length !== route.segments.length) return false;
  return callSegs.every((s, idx) => {
    const r = route.segments[idx];
    if (r.startsWith(':')) return true;
    if (r.startsWith('{') && r.endsWith('}')) return true;
    if (r === '*') return true;
    if (s === ':p') return true;
    return r === s;
  });
};

// ---------- frontend calls ----------
const CALL_RE =
  /\b(?:api|axios)\s*\.\s*(get|post|put|patch|delete|head)\s*(?:<[^>]*>)?\s*\(\s*(['"`])((?:[^'"`\\]|\\.)*)\2|api(Get|Post|Put|Patch|Delete|Upload)\s*(?:<[^>]*>)?\s*\(\s*(['"`])((?:[^'"`\\]|\\.)*)\5/g;

const calls = new Map();
const addCall = (verb, url, file) => {
  if (!url.startsWith('/')) return;
  const clean = url.split('?')[0];
  const segs = clean
    .split('/')
    .filter(Boolean)
    .map((s) => (/\$\{/.test(s) ? ':p' : s));
  const verbUp = verb.toUpperCase().replace('UPLOAD', 'POST');
  const key = `${verbUp} /${segs.join('/')}`;
  if (!calls.has(key)) calls.set(key, { verb: verbUp, url: clean, segs, files: new Set() });
  calls.get(key).files.add(file);
};

for (const file of walk(SRC('frontend/src'), (p) => /\.tsx?$/.test(p) && !p.endsWith('.d.ts'))) {
  const src = stripCommentLines(fs.readFileSync(file, 'utf8'));
  for (const m of src.matchAll(CALL_RE)) {
    const verb = m[1] || m[4] || 'GET';
    const url = m[3] !== undefined ? m[3] : m[6] || '';
    addCall(verb, url, file);
  }
  // fetch('/api/...') style
  for (const m of src.matchAll(/\bfetch\(\s*(['"`])((?:[^'"`\\]|\\.)*)\1/g)) {
    const u = m[2];
    if (u.startsWith('/api/v1')) addCall('GET', u.replace(/^\/api\/v1/, ''), file);
    else if (u.startsWith('/') && !u.startsWith('/api')) addCall('GET', u, file);
  }
}

// ---------- resolve ----------
const withPrefix = (segs) => {
  const joined = `/${segs.join('/')}`;
  if (joined.startsWith('/api/v1')) return segs;
  return ['api', 'v1', ...segs];
};

const missing = [];
const mismatchedVerb = [];
for (const call of calls.values()) {
  const segs = withPrefix(call.segs);
  const pathHits = routes.filter((r) => matches(segs, r));
  const methodHits = pathHits.filter((r) => r.verb === call.verb || r.verb === 'ALL');
  if (methodHits.length === 0) {
    // A matching URL is not enough: POST-to-GET and PUT-to-POST contracts
    // fail at runtime just as surely as a missing route.
    if (pathHits.length) {
      mismatchedVerb.push({ ...call, candidates: pathHits.map((r) => r.verb) });
    } else {
      missing.push(call);
    }
  }
}

function matchesPathOnly(segs, route) {
  if (segs.length !== route.segments.length) return false;
  return segs.every((s, idx) => {
    const r = route.segments[idx];
    return r.startsWith(':') || (r.startsWith('{') && r.endsWith('}')) || r === '*' || r === s || s === ':p';
  });
}

console.log(`backend routes: ${routes.length}`);
console.log(`frontend calls: ${calls.size}`);
console.log(`\n### MISSING ENDPOINTS (${missing.length})`);
for (const m of missing.sort((a, b) => a.url.localeCompare(b.url))) {
  console.log(`  ${m.verb.padEnd(6)} /${m.segs.join('/')}   <- ${[...m.files].map((f) => path.relative(ROOT, f)).join(', ')}`);
}
console.log(`\n### VERB MISMATCH (${mismatchedVerb.length})`);
for (const m of mismatchedVerb) {
  console.log(`  ${m.verb.padEnd(6)} /${m.segs.join('/')}   backend has: ${m.candidates.join(',')}`);
}

const unused = routes.filter(
  (r) =>
    !([...calls.values()].some((c) => matches(withPrefix(c.segs), r) && (c.verb === r.verb || r.verb === 'ALL'))),
);
console.log(`\n### BACKEND ROUTES WITH NO FRONTEND CALL (${unused.length}) — informational`);
if (!fs.existsSync(SRC('.audit'))) fs.mkdirSync(SRC('.audit'), { recursive: true });
fs.writeFileSync(
  SRC('.audit/contract.json'),
  JSON.stringify({ missing, mismatchedVerb, unused: unused.map((r) => `${r.verb} ${r.full}`) }, null, 1),
);
