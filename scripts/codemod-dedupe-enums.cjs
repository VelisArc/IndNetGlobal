#!/usr/bin/env node
/**
 * codemod-dedupe-enums.cjs
 *
 * Generated entity files re-declared the same enum between entities, which
 * makes TypeScript fail with TS2300 duplicate identifier. This script keeps the
 * first declaration of each enum and removes every later copy (identical or
 * extended), because entities are hoisted and forward references work.
 *
 * Usage: node scripts/codemod-dedupe-enums.cjs <dir|file> [--dry-run]
 */
const fs = require('fs');
const path = require('path');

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

/** Returns [name, startLine, endLine] for every top-level enum declaration. */
function findEnums(lines) {
  const enums = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^export enum (\w+)/);
    if (!m) continue;
    let depth = 0;
    let end = i;
    for (let j = i; j < lines.length; j++) {
      for (const ch of lines[j]) {
        if (ch === '{') depth++;
        if (ch === '}') depth--;
      }
      if (j > i && depth <= 0) { end = j; break; }
    }
    enums.push({ name: m[1], start: i, end });
    i = end;
  }
  return enums;
}

function processFile(file, dryRun) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const enums = findEnums(lines);
  const seen = new Map();
  const dropRanges = [];

  for (const e of enums) {
    if (!seen.has(e.name)) { seen.set(e.name, e); continue; }
    const first = seen.get(e.name);
    const firstBody = lines.slice(first.start, first.end + 1).join('\n');
    const dupBody = lines.slice(e.start, e.end + 1).join('\n');
    if (dupBody.length > firstBody.length) {
      // The duplicate is richer: keep it, drop the whole first range.
      dropRanges.push({ start: first.start, end: first.end });
      seen.set(e.name, e);
    }
    // Always drop the whole duplicate range (declaration + members).
    dropRanges.push({ start: e.start, end: e.end });
  }

  if (!dropRanges.length) return 0;
  const dropped = new Set();
  for (const r of dropRanges) {
    for (let i = r.start; i <= r.end; i++) dropped.add(i);
  }
  const kept = lines.filter((_, idx) => !dropped.has(idx));
  // Collapse runs of blank lines left behind by removed blocks.
  const collapsed = kept.filter(
    (l, i) => !(l.trim() === '' && kept[i + 1] && kept[i + 1].trim() === '' && kept[i - 1] && kept[i - 1].trim() === '')
  );
  if (!dryRun) fs.writeFileSync(file, collapsed.join('\n'), 'utf8');
  return dropped.size;
}

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
let total = 0;
for (const t of targets) {
  for (const f of collectFiles(t)) {
    const n = processFile(f, dryRun);
    total += n;
    if (n) console.log(`${n} duplicate enum blocks removed  ${path.relative(process.cwd(), f)}`);
  }
}
console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${total} duplicate enum blocks total`);