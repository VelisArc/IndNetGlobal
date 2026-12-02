#!/usr/bin/env node
/**
 * codemod-index-names.cjs
 *
 * Second pass for generated entity metadata. Normalises class-level @Index
 * declarations to the IndNetGlobal database convention:
 *   - camelCase attribute names become snake_case column names;
 *   - every index gets an explicit, stable name (IDX_/UQ_ prefix) so the
 *     physical schema and the TypeORM synchronisation path agree.
 *
 * Usage: node scripts/codemod-index-names.cjs <dir|file> [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

function collectFiles(target) {
  const abs = path.resolve(target);
  if (fs.statSync(abs).isFile()) return [abs];
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.entity\.ts$/.test(e.name)) out.push(p);
    }
  };
  walk(abs);
  return out;
}

/** Finds the matching close paren/brace of an opening token on `line`. */
function extentEnd(lines, startIdx) {
  let depth = 0;
  for (let j = startIdx; j < lines.length; j++) {
    for (const ch of lines[j]) {
      if (ch === '(' || ch === '[' || ch === '{') depth++;
      if (ch === ')' || ch === ']' || ch === '}') depth--;
    }
    if (depth <= 0) return j;
  }
  return startIdx;
}

function processFile(file, dryRun) {
  let lines = fs.readFileSync(file, 'utf8').split('\n');
  let table = null;
  let renamed = 0;

  for (let i = 0; i < lines.length; i++) {
    const tableMatch = lines[i].match(/^\s*@Entity\(\s*'([^']+)'\s*\)/);
    if (tableMatch) { table = tableMatch[1]; continue; }
    if (!/^\s*@Index\(/.test(lines[i])) continue;

    const end = extentEnd(lines, i);
    const block = lines.slice(i, end + 1).join('\n');
    let working = block
      // snake_case every quoted column attribute
      .replace(/'([a-zA-Z_][\w]*)'/g, (m, g) => {
        const s = snake(g);
        return s === g ? m : `'${s}'`;
      });

    // Skip if it already carries an explicit name (2nd+ run is a no-op).
    const hasExplicit = /@Index\(\s*'[^']+'\s*,/.test(working);
    const isUnique = /\{\s*unique:\s*true/.test(working);
    const attrs = [...working.matchAll(/'([a-z_][a-z0-9_]*)'/g)].map((m) => m[1])
      .filter((a) => !/^(idx|uq)_/.test(a));
    if (!hasExplicit && table && attrs.length) {
      const suffix = attrs.join('_').slice(0, 60);
      const prefix = isUnique ? 'UQ' : 'IDX';
      const name = `${prefix}_${table}_${suffix}`;
      working = working.replace(/@Index\(/, `@Index('${name}', `);
      renamed++;
    }

    const newLines = working.split('\n');
    lines.splice(i, end - i + 1, ...newLines);
    i += newLines.length - 1;
  }

  const result = lines.join('\n');
  if (!dryRun && result !== fs.readFileSync(file, 'utf8')) fs.writeFileSync(file, result, 'utf8');
  return renamed;
}

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
let total = 0;
for (const t of targets) {
  for (const f of collectFiles(t)) {
    const n = processFile(f, dryRun);
    total += n;
    if (n) console.log(`${n} indexes named  ${path.relative(process.cwd(), f)}`);
  }
}
console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${total} indexes total`);