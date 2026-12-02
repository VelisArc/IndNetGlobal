import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const roots = [path.join(root, 'frontend', 'src'), path.join(root, 'backend', 'src')];
const skipDirs = new Set(['node_modules', '.next', '.open-next', 'dist', 'coverage']);
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|mts|cts)$/.test(entry.name)) files.push(full);
  }
}
for (const r of roots) walk(r);

const suspects = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const realNewlines = (text.match(/\n/g) || []).length;
  const literalNewlines = (text.match(/\\n/g) || []).length;
  if (literalNewlines > 5 && realNewlines < 5) {
    suspects.push({ file: path.relative(root, file), realNewlines, literalNewlines, size: text.length });
  }
}
console.log(JSON.stringify(suspects, null, 2));
