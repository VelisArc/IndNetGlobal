import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const backend = path.join(root, 'backend', 'src');

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) files.push(full);
  }
}
walk(backend);

const broken = [];
const importRe = /(?:from\s+|require\()\s*['"](\.[^'"]+)['"]/g;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = importRe.exec(text))) {
    const spec = m[1];
    const base = path.resolve(path.dirname(file), spec);
    const candidates = [
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.d.ts`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
      base,
    ];
    if (!candidates.some((p) => fs.existsSync(p))) {
      broken.push(`${path.relative(root, file)} -> ${spec}`);
    }
  }
}

// Duplicate @Entity table names
const entityRe = /@Entity\(\s*(?:['"]([^'"]+)['"])?\s*\)/g;
const tables = new Map();
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = entityRe.exec(text))) {
    const name = m[1] || path.basename(file, '.entity.ts');
    if (!tables.has(name)) tables.set(name, []);
    tables.get(name).push(path.relative(root, file));
  }
}
const duplicates = [...tables.entries()].filter(([, list]) => list.length > 1);

console.log(`Backend files: ${files.length}`);
console.log(`\nBroken relative imports (${broken.length}):`);
for (const item of broken) console.log(`  - ${item}`);
console.log(`\nDuplicate @Entity table names (${duplicates.length}):`);
for (const [name, list] of duplicates) {
  console.log(`  - ${name}:`);
  for (const f of list) console.log(`      ${f}`);
}
