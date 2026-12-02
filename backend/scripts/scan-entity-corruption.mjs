#!/usr/bin/env node
/**
 * Detects the entity-corruption signature introduced by parallel expansion
 * agents: TypeScript property declarations terminated with a `.` instead of a
 * `;`, plus the same mistake inside inline object type literals.
 *
 * Usage:
 *   node scripts/scan-entity-corruption.mjs            # report only
 *   node scripts/scan-entity-corruption.mjs --fix      # repair in place
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = join(projectRoot, 'src');
const fix = process.argv.includes('--fix');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

/**
 * A property declaration line looks like `  name: Type.` — an identifier,
 * optional `?`, a colon, a type expression that never contains a `;`, and a
 * trailing `.` as the final non-whitespace character.
 */
const DECL_RE = /^(\s*)([A-Za-z_$][\w$]*\??:\s*[^;]*[^;,{}])\.\s*$/;

const results = [];

for (const file of walk(srcRoot)) {
  const original = readFileSync(file, 'utf8');
  const lines = original.split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i += 1) {
    const match = DECL_RE.exec(lines[i]);
    if (!match) continue;
    // Guard against legitimate trailing-dot code such as `foo.bar.` chains
    // or numeric literals; only identifier-led declarations qualify.
    const type = match[2];
    if (/^\s*\d/.test(type)) continue;
    hits.push(i);
  }
  if (!hits.length) continue;

  let repaired = original;
  if (fix) {
    const fixedLines = [...lines];
    for (const i of hits) {
      fixedLines[i] = fixedLines[i].replace(/\.\s*$/, ';');
    }
    repaired = fixedLines.join('\n');
    writeFileSync(file, repaired, 'utf8');
  }
  results.push({
    file: file.slice(projectRoot.length + 1),
    count: hits.length,
    lines: hits.map((i) => i + 1),
  });
}

results.sort((a, b) => b.count - a.count);

let total = 0;
for (const r of results) total += r.count;

for (const r of results) {
  console.log(`${String(r.count).padStart(4)}  ${r.file}`);
}
console.log(`\n${results.length} files, ${total} corrupted declarations`);
if (!fix) console.log('Run with --fix to repair.');
