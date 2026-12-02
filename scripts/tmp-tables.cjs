const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'backend', 'src');
const ENTITY = /@Entity\(\s*['"]([^'"]+)['"]/g;

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'dist') continue;
      yield* walk(full);
    } else if (e.isFile() && full.endsWith('.ts')) {
      yield full;
    }
  }
}

const byTable = new Map();
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  ENTITY.lastIndex = 0;
  while ((m = ENTITY.exec(text))) {
    const table = m[1];
    if (!byTable.has(table)) byTable.set(table, new Set());
    byTable.get(table).add(path.relative(SRC, file).replace(/\\/g, '/'));
  }
}

const dupes = [...byTable.entries()]
  .filter(([, files]) => files.size > 1)
  .sort((a, b) => b[1].size - a[1].size);

console.log(`TOTAL TABLES: ${byTable.size}`);
console.log(`DUPLICATED TABLES: ${dupes.length}\n`);
for (const [table, files] of dupes) {
  console.log(table);
  for (const f of [...files].sort()) console.log('   ', f);
}
