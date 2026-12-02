const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'backend', 'src');
const APPLY = process.argv.includes('--apply');

/**
 * Repairs a doubled closing brace introduced when a type-literal terminator
 * was repaired twice: `}}>;` / `}} | null;` -> `}>;` / `} | null;`.
 */
const DOUBLE_BRACE = /^(?<indent>\s*)\}\}(?<rest>(?:>\s*)*(?:\|\s*null\s*)?);(?<trail>\s*)$/;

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

let total = 0;
for (const file of walk(SRC)) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let fixes = 0;
  for (let i = 0; i < lines.length; i++) {
    const match = DOUBLE_BRACE.exec(lines[i]);
    if (!match) continue;
    lines[i] = `${match.groups.indent}}${match.groups.rest};${match.groups.trail}`;
    fixes++;
  }
  if (fixes > 0) {
    total += fixes;
    console.log(`${fixes}\t${path.relative(SRC, file).replace(/\\/g, '/')}`);
    if (APPLY) fs.writeFileSync(file, lines.join('\n'), 'utf8');
  }
}
console.log(`${APPLY ? 'FIXED' : 'WOULD FIX'}: ${total} doubled braces`);
