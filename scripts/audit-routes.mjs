import fs from 'node:fs';
import path from 'node:path';

function walk(d, out = []) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (p.endsWith('.controller.ts')) out.push(p);
  }
  return out;
}

const routes = [];
for (const file of walk('backend/src')) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split(/\r?\n/);
  let base = '';
  for (let i = 0; i < lines.length; i++) {
    const controllerMatch = lines[i].match(/@Controller\(([^)]*)\)/);
    if (controllerMatch) {
      base = controllerMatch[1].replace(/['"`]/g, '').trim();
    }
    const m = lines[i].match(/@(Get|Post|Put|Patch|Delete)\(\s*([^)]*)\)/);
    if (!m) continue;
    const args = m[2].trim();
    const paths = args.startsWith('[')
      ? [...args.matchAll(/['"`]([^'"`]*)['"`]/g)].map((match) => match[1])
      : [args.replace(/^['"`]/, '').replace(/['"`]$/, '')];
    let pub = false;
    let roles = '';
    for (let j = Math.max(0, i - 8); j < i; j++) {
      if (/@Public\(/.test(lines[j])) pub = true;
      const r = lines[j].match(/@Roles\(([^)]*)\)/);
      if (r) roles = r[1];
    }
    for (const sub of paths) {
      const full = '/' + [base, sub].filter(Boolean).join('/');
      routes.push({ file, method: m[1].toUpperCase(), path: full.replace(/\/+/g, '/'), pub, roles });
    }
  }
}

fs.writeFileSync('scripts/backend-routes.json', JSON.stringify(routes, null, 1));
console.log('routes', routes.length);
for (const r of routes) {
  console.log(r.method.padEnd(6), r.path.padEnd(70), r.pub ? 'PUBLIC' : '', r.roles ? 'roles=' + r.roles : '');
}
