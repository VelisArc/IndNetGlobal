// Repairs the recurring corruption where a statement-terminating ';' was
// rewritten as '.' near end of line, including variants followed by a
// trailing `//` line comment:
//   `prop: string.`            -> `prop: string;`
//   `prop: string. // note`    -> `prop: string; // note`
//   `}` (after a `.` of `}.`)  -> `};`
// Only files explicitly listed on the command line are touched.
const fs = require('fs');

const files = process.argv.slice(2);
let total = 0;
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  let changed = 0;
  const out = lines.map((line) => {
    const trimmed = line.replace(/\s+$/, '');
    // dots at end, optionally followed by whitespace and a // comment
    const m = trimmed.match(/^(.*[^.\s])(\.+)(\s*)(\/\/.*)?$/);
    if (m && m[2].length === 1) {
      const head = m[1];
      const comment = m[4] || '';
      // quote parity guard: an odd quote count means we might be inside a string
      const quotes = (trimmed.match(/"/g) || []).length + (trimmed.match(/'/g) || []).length + (trimmed.match(/`/g) || []).length;
      if (quotes % 2 !== 0) return line;
      changed++;
      return head + ';' + (comment ? ' ' + comment : '');
    }
    return line;
  });
  if (changed > 0) {
    fs.writeFileSync(file, out.join(eol).replace(/\r?\n$/, '') + (src.endsWith('\n') ? eol : ''));
    console.log(`${file}: ${changed} fix(es)`);
    total += changed;
  }
}
console.log(`TOTAL: ${total}`);