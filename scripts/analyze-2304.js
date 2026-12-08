const fs = require('fs');
const path = require('path');
const lines = fs.readFileSync(path.join(__dirname, '..', 'current-tsc-errors.txt'), 'utf8')
  .split(/\r?\n/).filter((x) => /error TS(2304|2552):/.test(x));
const counts = {};
for (const x of lines) {
  const m = /error TS(?:2304|2552): Cannot find name '([^']+)'/.exec(x);
  if (m) counts[m[1]] = (counts[m[1]] || 0) + 1;
}
Object.entries(counts).sort((a, b) => b[1] - a[1]).forEach(([n, c]) => console.log(String(c).padStart(4), n));