import fs from 'node:fs';

const file = process.argv[2];
const text = fs.readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);
const targets = process.argv.slice(3).map(Number);
for (const n of targets) {
  const line = lines[n - 1] ?? '';
  console.log(`line ${n}:`, JSON.stringify(line));
  const nonAscii = [...line]
    .map((c, i) => (c.charCodeAt(0) > 126 ? `${i}:${c.charCodeAt(0)}` : null))
    .filter(Boolean)
    .join(' ');
  if (nonAscii) console.log('  non-ascii:', nonAscii);
}
console.log('backticks:', (text.match(/`/g) || []).length);
console.log('single quotes:', (text.match(/'/g) || []).length);
console.log('double quotes:', (text.match(/"/g) || []).length);
