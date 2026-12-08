// Read-only diagnostic: lists relative imports whose target file does not exist.
// Handles nodenext ".js" -> ".ts" specifier mapping and directory index files.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', 'backend', 'src');
const broken = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(ts|tsx|d\.ts)$/.test(e.name)) continue;
    checkFile(p);
  }
}

function checkFile(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const rx = /from\s+['"](\.[^'"]+)['"]/g;
  for (let i = 0; i < lines.length; i++) {
    let m;
    while ((m = rx.exec(lines[i]))) {
      const spec = m[1];
      const base = path.resolve(path.dirname(file), spec);
      const stripped = base.replace(/\.js$/i, '');
      const candidates = [
        base, base + '.ts', base + '.tsx', base + '.d.ts',
        stripped + '.ts', stripped + '.tsx', stripped + '.d.ts',
        path.join(base, 'index.ts'), path.join(base, 'index.tsx'),
        path.join(stripped, 'index.ts'), path.join(stripped, 'index.js'),
      ];
      if (!candidates.some(c => fs.existsSync(c))) {
        broken.push(`${path.relative(root, file)}:${i + 1}: ${spec}`);
      }
    }
  }
}

walk(root);
broken.sort();
fs.writeFileSync(path.join(__dirname, '..', 'broken-imports.txt'), broken.join('\n'));
console.log('Broken relative imports:', broken.length);
