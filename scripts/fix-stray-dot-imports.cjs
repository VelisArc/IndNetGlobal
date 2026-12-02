#!/usr/bin/env node
/**
 * Repairs a codemod corruption where the terminating `;` of an import (or a
 * named-import specifier list) was replaced by a `.`, e.g.
 *
 *   import { NotificationsModule } from '../notifications/notifications.module'.
 *
 * The trailing dot makes the file a syntax error, so every module that imports
 * it fails to compile. Only lines that are unambiguously import statements are
 * touched — decimal literals, prose and real method bodies are never altered.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'backend', 'src');

const APPLY = process.argv.includes('--apply');
const REPORT = process.argv.includes('--report');

/** `import ... from '...'.` or `import '...'.` */
const IMPORT_FROM = /^(?<indent>\s*)import\s+(?<clause>.+?)\s+from\s+'(?<module>[^']+)'\.\s*$/;
const BARE_IMPORT = /^(?<indent>\s*)import\s+'(?<module>[^']+)'\.\s*$/;
/** `import { a, b, c.` — a specifier list whose closing brace was eaten. */
const IMPORT_SPECIFIER = /^(?<indent>\s*)import\s+\{(?<spec>[^}]*?),\s*$/;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      yield* walk(full);
    } else if (entry.isFile() && full.endsWith('.ts')) {
      yield full;
    }
  }
}

let totalFiles = 0;
let totalFixes = 0;
const touched = [];

for (const file of walk(SRC)) {
  const original = fs.readFileSync(file, 'utf8');
  const lines = original.split(/\r?\n/);
  let fixes = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const from = IMPORT_FROM.exec(line);
    if (from) {
      lines[i] = `${from.groups.indent}import ${from.groups.clause} from '${from.groups.module}';`;
      fixes++;
      continue;
    }
    const bare = BARE_IMPORT.exec(line);
    if (bare) {
      lines[i] = `${bare.groups.indent}import '${bare.groups.module}';`;
      fixes++;
      continue;
    }
    const spec = IMPORT_SPECIFIER.exec(line);
    if (spec && !line.includes('}')) {
      // The closing brace was consumed by the codemod; restore it.
      lines[i] = `${spec.groups.indent}import {${spec.groups.spec.trimEnd()}}`;
      fixes++;
    }
  }

  if (fixes > 0) {
    totalFiles++;
    totalFixes += fixes;
    touched.push({ file: path.relative(ROOT, file), fixes });
    if (APPLY) {
      fs.writeFileSync(file, lines.join('\n'), 'utf8');
    }
  }
}

if (REPORT) {
  for (const item of touched) console.log(`${item.fixes}\t${item.file}`);
}
console.log(
  `${APPLY ? 'FIXED' : 'WOULD FIX'}: ${totalFixes} import terminators in ${totalFiles} files`,
);
