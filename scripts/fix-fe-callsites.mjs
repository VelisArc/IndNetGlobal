import fs from 'node:fs';
import path from 'node:path';

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

let valueChanges = 0;
let colSpans = 0;
for (const file of walk('frontend/src')) {
  let text = fs.readFileSync(file, 'utf8');
  const before = text;
  text = text.replace(
    /onValueChange=\{set([A-Za-z_$][\w$]*)\((['"][^'"]+['"])\)\}/g,
    (_m, setter, key) => `onValueChange={(value) => ${setter}(${key}, value)}`,
  );
  text = text.replace(/colSpan="(\d+)"/g, (_m, n) => `colSpan={${n}}`);
  if (text !== before) {
    fs.writeFileSync(file, text);
    valueChanges += (before.match(/onValueChange=\{set/g) || []).length;
    colSpans += (before.match(/colSpan="/g) || []).length;
    console.log('patched ' + file);
  }
}
console.log(`onValueChange fixes: ${valueChanges}, colSpan fixes: ${colSpans}`);
