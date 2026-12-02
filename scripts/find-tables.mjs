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

for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/@Entity\(\s*['"]([^'"]+)['"]/g)) {
    if (/supplier|invoice|purchase.?order/i.test(m[1])) {
      const cls = t.match(/export class (\w+)/)?.[1] || '?';
      console.log(m[1] + '  <- ' + path.relative(src, f) + ' (' + cls + ')');
    }
  }
}
