import fs from 'node:fs';
const buf = fs.readFileSync('frontend/fe-typecheck.txt');
const text = buf.toString('utf16le');
const lines = text.split(/\r?\n/);
let n = 0;
for (const l of lines) {
  if (l.includes('TS2304')) {
    n += 1;
    if (n < 4) {
      console.log(JSON.stringify(l));
      const m = l.match(/^([^(]+)\(\d+,\d+\): error TS2304: Cannot find name '([^']+)'/);
      console.log('match', m && m[1], m && m[2]);
    }
  }
}
console.log('total', n, 'lines', lines.length);
