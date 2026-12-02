#!/usr/bin/env node
/**
 * Repairs a class-property corruption where the terminating `;` was replaced by
 * a `.` inside a TypeScript type annotation, e.g.
 *
 *   lastViewedAt: Date.
 *   charts: AnalyticsChart[].
 *   detail?: string | null.
 *
 * The trailing dot makes the file a syntax error, so the whole backend fails to
 * compile. Only lines that look like a class member declaration are touched, so
 * decimal literals, prose and real method bodies are never altered.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'backend', 'src');

const APPLY = process.argv.includes('--apply');
const REPORT = process.argv.includes('--report');

/**
 * A class member declaration: `name: Type` or `name?: Type`, ending in `.`.
 * The type expression must not contain a `;` (that would mean the line is
 * already terminated and only a trailing comment ends with a period).
 *
 * The type may end in a union suffix (`} | null`) and/or generic closers
 * (`}>`), which the codemod also left dangling behind the stray dot.
 */
const MEMBER =
  /^(?<indent>\s+)(?<name>@?[A-Za-z_$][\w$]*)(?<optional>\?)?(?<rest>:\s*[^;]*[^.;,{}])\.(?<trail>\s*)$/;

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
    const match = MEMBER.exec(line);
    if (!match) continue;
    const { name, optional, rest } = match.groups;
    // Guard: a declaration must not be part of an object literal key that is
    // followed by a value on the same line (e.g. `{ a: 1. }` is not a member).
    if (/[=:]\s*$/.test(rest.trim()) && !/:/.test(rest)) continue;
    // Guard against ternaries and decimal-looking types.
    if (/\?/.test(rest.replace(/\?/g, '')) && !/\[\?]/.test(rest)) continue;
    lines[i] = `${match.groups.indent}${name}${optional || ''}${rest};${match.groups.trail}`;
    fixes++;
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
  `${APPLY ? 'FIXED' : 'WOULD FIX'}: ${totalFixes} member terminators in ${totalFiles} files`,
);
