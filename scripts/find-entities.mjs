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

const patterns = [
  /export class Supplier\b/,
  /export class PurchaseOrderItem\b/,
  /export class Invoice\b/,
  /export class OrderItem\b/,
  /export class SupplierLifecycle\b/,
];
for (const re of patterns) {
  console.log('=== ' + re);
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');
    if (re.test(t)) console.log(path.relative(src, f));
  }
}
