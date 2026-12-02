import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function showImports(file) {
  console.log('=== ' + file);
  const t = read(file);
  t.split(/\r?\n/).forEach((l, i) => {
    if (/^import|Supplier|PurchaseOrderItem|Invoice/.test(l.trim())) {
      console.log((i + 1) + ': ' + l.trim());
    }
  });
}

showImports('backend/src/advanced-spend-intelligence/services/advanced-spend-intelligence.service.ts');
showImports('backend/src/advanced-spend-intelligence/advanced-spend-intelligence.module.ts');
showImports('backend/src/autonomous-procurement/services/autonomous-procurement.service.ts');

console.log('\n=== entity classes in supplier-lifecycle');
for (const f of fs.readdirSync(path.join(root, 'backend/src/supplier-lifecycle-management/entities'))) {
  if (!f.endsWith('.entity.ts')) continue;
  const t = read('backend/src/supplier-lifecycle-management/entities/' + f);
  const m = t.match(/export class (\w+)/);
  const table = t.match(/@Entity\(([^)]*)\)/);
  console.log(f + ' -> ' + (m?.[1] || '?') + ' table=' + (table?.[1] || '?'));
}

console.log('\n=== procurement order-item entity');
const oi = read('backend/src/procurement/entities/order-item.entity.ts');
console.log(oi.split(/\r?\n/).slice(0, 60).join('\n'));
