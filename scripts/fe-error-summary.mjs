import fs from 'node:fs';

const lines = fs.readFileSync('frontend/fe-typecheck4.txt', 'utf8').split(/\r?\n/);
const codes = new Map();
const msgs = new Map();
for (const line of lines) {
  const m = line.match(/error (TS\d+): (.*)$/);
  if (!m) continue;
  codes.set(m[1], (codes.get(m[1]) || 0) + 1);
  const msg = m[2].replace(/'[^']*'/g, "'X'").slice(0, 140);
  msgs.set(msg, (msgs.get(msg) || 0) + 1);
}
console.log('CODES');
for (const [k, v] of [...codes.entries()].sort((a, b) => b[1] - a[1])) console.log(v, k);
console.log('TOP MESSAGES');
for (const [k, v] of [...msgs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 35)) console.log(v, k);
