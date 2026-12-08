const fs = require('fs');
const path = require('path');
const lines = fs.readFileSync(path.join(__dirname, '..', 'current-tsc-errors.txt'), 'utf8')
  .split(/\r?\n/).filter((x) => /error TS/.test(x));
const cats = {};
for (const x of lines) {
  const m = /error TS(\d+): (.*)$/.exec(x);
  if (!m) continue;
  const code = m[1];
  let c = m[2].replace(/ '[^']*'/g, " 'X'").replace(/"[^"]*"/g, '"X"').slice(0, 120);
  const key = 'TS' + code + ' | ' + c;
  cats[key] = (cats[key] || 0) + 1;
}
Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([c, n]) => console.log(String(n).padStart(4), c));