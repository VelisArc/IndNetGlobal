import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src = path.join(root, 'backend', 'src');
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else if (e.name.endsWith('.ts')) files.push(f);
  }
};
walk(src);

console.log('=== supplier entity files');
for (const f of files) {
  if (/supplier.*\.entity\.ts$/.test(f) || /entities[\\/]supplier/.test(f)) {
    const t = fs.readFileSync(f, 'utf8');
    const cls = [...t.matchAll(/export class (\w+)/g)].map((m) => m[1]).join(', ');
    console.log(path.relative(src, f) + ' -> ' + cls);
  }
}

console.log('\n=== supplier-lifecycle entity classes');
const dir = path.join(src, 'supplier-lifecycle-management', 'entities');
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.entity.ts')) continue;
  const t = fs.readFileSync(path.join(dir, f), 'utf8');
  const cls = [...t.matchAll(/export class (\w+)/g)].map((m) => m[1]).join(', ');
  const table = t.match(/@Entity\(([^)]*)\)/);
  console.log(f + ' -> ' + cls + ' table=' + (table?.[1] || '?'));
}

console.log('\n=== accounts payable service entity usage');
const ap = fs.readFileSync(path.join(src, 'accounts-payable', 'accounts-payable.service.ts'), 'utf8');
console.log(ap.split(/\r?\n/).slice(0, 45).join('\n'));
