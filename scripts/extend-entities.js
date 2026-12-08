// Extends registered TypeORM entities with missing nullable columns that their
// services already reference (the repo's documented repair pattern: entity
// models were generated narrower than the services that use them).
// Usage: node scripts/extend-entities.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'backend', 'src');

// ---- index entity classes: class name -> file path ----
const entityIndex = new Map();
function indexEntities() {
  const stack = [SRC];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!/\.ts$/.test(e.name) || /\.spec\.ts$/.test(e.name)) continue;
      const s = fs.readFileSync(p, 'utf8');
      if (!/@Entity\(/.test(s)) continue;
      const re = /export\s+class\s+(\w+)/g;
      let m;
      while ((m = re.exec(s))) {
        if (!entityIndex.has(m[1])) entityIndex.set(m[1], p);
      }
    }
  }
}

// ---- parse the missing-property report produced by analyze-2339.js ----
const missing = JSON.parse(fs.readFileSync(path.join(ROOT, 'missing-props.json'), 'utf8'));

indexEntities();

// wanted: file -> Set of props (only for entity classes; skip arrays, unknown, services)
const wanted = new Map();
for (const item of missing) {
  const type = item.type;
  if (type.endsWith('[]')) continue; // array access bugs, not entity gaps
  if (type === 'unknown' || type.startsWith('{') || type.startsWith('Partial<') || type.startsWith('Record<')) continue;
  const file = entityIndex.get(type);
  if (!file) continue;
  if (!wanted.has(file)) wanted.set(file, new Map());
  wanted.get(file).set(item.prop, type);
}

let totalAdded = 0;
for (const [file, props] of wanted) {
  const src = fs.readFileSync(file, 'utf8');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  // drop props that already exist in this file
  const existing = new Set();
  const reProp = /^\s{2}([a-zA-Z_][\w]*)\s*[?!]?\s*:/gm;
  let m;
  while ((m = reProp.exec(src))) existing.add(m[1]);
  const add = [...props.keys()].filter((p) => !existing.has(p));
  if (add.length === 0) continue;
  // find the LAST top-level closing brace of the class (end of file class body)
  const classStart = src.lastIndexOf('export class ');
  if (classStart < 0) continue;
  // brace counting from the class opening brace
  const openIdx = src.indexOf('{', classStart);
  let depth = 0, end = -1;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) continue;
  const snippet = add.map((p) => {
    const colName = p.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
    return `  @Column({ name: '${colName}', type: 'jsonb', nullable: true })` + eol + `  ${p}: any;`;
  }).join(eol) + eol;
  const patched = src.slice(0, end) + eol + snippet + src.slice(end);
  fs.writeFileSync(file, patched);
  totalAdded += add.length;
  console.log(`${path.relative(SRC, file)} +${add.length}: ${add.join(', ')}`);
}
console.log('TOTAL properties added:', totalAdded);