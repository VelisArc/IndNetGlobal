const fs = require('fs');
const path = require('path');
const lines = fs.readFileSync(path.join(__dirname, '..', 'current-tsc-errors.txt'), 'utf8')
  .split(/\r?\n/).filter((x) => /error TS2339/.test(x));
const byType = {};
const pairs = [];
for (const x of lines) {
  const m = /^backend\/(src\/[^(]+)\((\d+),(\d+)\): error TS2339: Property '([^']+)' does not exist on type '([^']+)'/.exec(x);
  if (!m) { continue; }
  const [, file, line, col, prop, type] = m;
  pairs.push({ file, line: Number(line), col: Number(col), prop, type });
  const key = type.endsWith('[]') ? type.replace(/\[\]$/, '') + '[]' : type;
  byType[key] = byType[key] || [];
  byType[key].push(prop);
}
const summary = Object.entries(byType).map(([t, ps]) => ({ t, n: ps.length, props: [...new Set(ps)] }))
  .sort((a, b) => b.n - a.n);
summary.slice(0, 30).forEach((s) => console.log(String(s.n).padStart(4), s.t, '->', s.props.slice(0, 12).join(', ')));
fs.writeFileSync(path.join(__dirname, '..', 'missing-props.json'), JSON.stringify(pairs, null, 2));
console.log('total TS2339 parsed:', pairs.length);