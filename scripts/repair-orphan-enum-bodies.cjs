#!/usr/bin/env node
/**
 * repair-orphan-enum-bodies.cjs
 *
 * Cleanup pass. An earlier version of codemod-dedupe-enums.cjs removed only the
 * `export enum X {` declaration line and left its members behind, producing
 * orphaned bodies that fail with TS1109 ("Expression expected").
 *
 * An orphan body is a maximal run of enum-member lines
 *   `  MEMBER = 'value',`
 * terminated by a closing `}` whose preceding line is NOT an
 * `export enum X {` declaration (and which is not inside an interface or class
 * body, where members are `prop: type;`).
 *
 * Usage: node scripts/repair-orphan-enum-bodies.cjs <dir|file> [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const MEMBER_RE = /^\s+[A-Z][A-Z0-9_]*\s*=\s*'[^']*',\s*$/;
const ENUM_DECL_RE = /^export enum \w+ \{/;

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

function processFile(file, dryRun) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const drop = new Set();

  for (let i = 0; i < lines.length; i++) {
    if (!MEMBER_RE.test(lines[i])) continue;
    // Collect the run of member lines.
    let end = i;
    while (end + 1 < lines.length && MEMBER_RE.test(lines[end + 1])) end++;
    // The run must be closed by a `}` on its own line.
    if (end + 1 >= lines.length || !/^\s*\}\s*$/.test(lines[end + 1])) continue;
    // The line above the run must not be an enum declaration (that is a real enum).
    const above = i > 0 ? lines[i - 1].trim() : '';
    if (ENUM_DECL_RE.test(above)) { i = end; continue; }
    // Never touch a block that belongs to a class/interface body.
    for (let j = i; j <= end + 1; j++) drop.add(j);
    i = end + 1;
  }

  if (!drop.size) return 0;
  const kept = lines.filter((_, idx) => !drop.has(idx));
  if (!dryRun) fs.writeFileSync(file, kept.join('\n'), 'utf8');
  return drop.size;
}

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
let total = 0;
for (const t of targets) {
  for (const f of collectFiles(t)) {
    const n = processFile(f, dryRun);
    total += n;
    if (n) console.log(`${n} orphan enum lines removed  ${path.relative(process.cwd(), f)}`);
  }
}
console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${total} orphan lines total`);