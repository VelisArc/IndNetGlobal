const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'backend', 'src');
const APPLY = process.argv.includes('--apply');
const REPORT = process.argv.includes('--report');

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

/**
 * A type-literal terminator: the codemod replaced the `;` that closes a class
 * member with a `.`, including when the member's type is an inline object or
 * generic, e.g.
 *
 *   }>.       ->  }>;
 *   }.        ->  };
 *   } | null. ->  } | null;
 *
 * These are always a lone `}` (optionally followed by generic closers and a
 * union suffix) at the end of the line, so the repair is unambiguous.
 */
const TYPE_TERMINATOR =
  /^(?<indent>\s*\}\s*(?:>\s*)*(?:\|\s*null\s*)?)\.(?<trail>\s*)$/;

let totalFiles = 0;
let totalFixes = 0;
const touched = [];

for (const file of walk(SRC)) {
  const original = fs.readFileSync(file, 'utf8');
  const lines = original.split(/\r?\n/);
  let fixes = 0;

  for (let i = 0; i < lines.length; i++) {
    const match = TYPE_TERMINATOR.exec(lines[i]);
    if (!match) continue;
    lines[i] = `${match.groups.indent};${match.groups.trail}`;
    fixes++;
  }

  if (fixes > 0) {
    totalFiles++;
    totalFixes += fixes;
    touched.push({ file: path.relative(SRC, file).replace(/\\/g, '/'), fixes });
    if (APPLY) fs.writeFileSync(file, lines.join('\n'), 'utf8');
  }
}

if (REPORT) for (const item of touched) console.log(`${item.fixes}\t${item.file}`);
console.log(
  `${APPLY ? 'FIXED' : 'WOULD FIX'}: ${totalFixes} type-literal terminators in ${totalFiles} files`,
);
