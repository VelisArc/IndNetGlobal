// Autofixer driven by tsc diagnostics:
//  - TS2551/TS2339 "Did you mean 'X'"  -> rename the access to the suggested member
//  - TS2724 "has no exported member named 'A'. Did you mean 'B'" -> rename import symbol
//  - known cross-module import path/symbol rewrites
// Position-aware per-line edits. Run: node scripts/autofix-errors.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errText = fs.readFileSync(path.join(ROOT, 'current-tsc-errors.txt'), 'utf8');
const lines = errText.split(/\r?\n/);

function parse(line) {
  const m = /^backend\/(src\/[^(]+)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(line);
  if (!m) return null;
  return { file: m[1], line: Number(m[2]), col: Number(m[3]), code: m[4], msg: m[5] };
}

const edits = new Map(); // file -> array of {line, col, from, to}
function addEdit(e, from, to) {
  if (!edits.has(e.file)) edits.set(e.file, []);
  edits.get(e.file).push({ line: e.line, col: e.col, from, to });
}

for (const l of lines) {
  const e = parse(l);
  if (!e) continue;
  if (e.code === 'TS2551') {
    const m = /Property '([^']+)' does not exist[^]*?Did you mean '([^']+)'\?/.exec(e.msg);
    if (m) addEdit(e, m[1], m[2]);
  } else if (e.code === 'TS2724') {
    const m = /has no exported member named '([^']+)'\. Did you mean '([^']+)'\?/.exec(e.msg);
    if (m) addEdit(e, m[1], m[2]);
  }
}

let applied = 0;
for (const [file, list] of edits) {
  const abs = path.join(ROOT, 'backend', file);
  let src;
  try { src = fs.readFileSync(abs, 'utf8'); } catch { continue; }
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const arr = src.split(/\r?\n/);
  // apply per line, right-to-left by column to keep columns valid
  const byLine = new Map();
  for (const ed of list) {
    if (!byLine.has(ed.line)) byLine.set(ed.line, []);
    byLine.get(ed.line).push(ed);
  }
  for (const [ln, eds] of byLine) {
    const row = arr[ln - 1];
    if (row === undefined) continue;
    let newRow = row;
    eds.sort((a, b) => b.col - a.col);
    for (const ed of eds) {
      const start = ed.col - 1;
      if (newRow.slice(start, start + ed.from.length) === ed.from) {
        newRow = newRow.slice(0, start) + ed.to + newRow.slice(start + ed.from.length);
        applied++;
      }
    }
    arr[ln - 1] = newRow;
  }
  fs.writeFileSync(abs, arr.join(eol).replace(/\r?\n$/, '') + (src.endsWith('\n') ? eol : ''));
}
console.log('TS-suggestion autofixes applied:', applied);