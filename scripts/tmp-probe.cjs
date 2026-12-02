const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'backend', 'src');

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'dist') continue;
      yield* walk(full);
    } else if (e.isFile() && full.endsWith('.ts')) {
      yield full;
    }
  }
}

// Lines whose last non-space character is `.` — candidate corrupt terminators.
const TRAILING_DOT = /\.\s*$/;

const counts = new Map();
for (const file of walk(SRC)) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((l, i) => {
    if (!TRAILING_DOT.test(l)) return;
    const trimmed = l.trim();
    if (!trimmed || trimmed.length < 2) return;
    // classify by the shape that precedes the dot
    let shape = 'other';
    if (/^\}\s*>$/.test(trimmed.slice(0, -1))) shape = '}>.';
    else if (/^\}[;,]?$/.test(trimmed.slice(0, -1))) shape = '}.';
    else if (/^[A-Za-z_$][\w$]*\??:\s*[^;]*[^.;,{}]$/.test(trimmed.slice(0, -1))) shape = 'member:.';
    else if (/\bfrom\s+'[^']+'$/.test(trimmed.slice(0, -1))) shape = 'import:.';
    else if (/^\)$/.test(trimmed.slice(0, -1))) shape = 'paren:.';
    else if (/^\]$/.test(trimmed.slice(0, -1))) shape = 'bracket:.';
    else if (/^\}$/.test(trimmed.slice(0, -1))) shape = 'brace:.';
    else if (/^[A-Za-z_$][\w$]*$/.test(trimmed.slice(0, -1))) shape = 'ident:.';
    const key = shape;
    if (!counts.has(key)) counts.set(key, []);
    counts.get(key).push(`${path.relative(SRC, file).replace(/\\/g, '/')}:${i + 1}: ${trimmed}`);
  });
}

const sorted = [...counts.entries()].sort((a, b) => b[1].length - a[1].length);
for (const [shape, list] of sorted) {
  console.log(`\n=== ${shape} (${list.length}) ===`);
  for (const item of list.slice(0, 12)) console.log('  ', item);
  if (list.length > 12) console.log(`   ... +${list.length - 12} more`);
}
