#!/usr/bin/env node
/**
 * codemod-snake-columns.cjs
 *
 * Aligns generated entity metadata with the IndNetGlobal database convention:
 * every tenant column is snake_case. TypeScript property names stay camelCase
 * (house style, see backend/src/esignature), but every TypeORM column, join
 * column and index attribute gets an explicit snake_case `name`/attribute so
 * the physical schema matches the migrations and the rest of the database.
 *
 * Usage: node scripts/codemod-snake-columns.cjs <dir> [--dry-run]
 */
const fs = require('fs');
const path = require('path');

const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
const isSnake = (s) => !/([a-z0-9])[A-Z]/.test(s);

const PROP_RE = /^(\s*)([a-zA-Z_][\w]*)(\??\s*:\s*.*;\s*)$/;
const COLUMNISH = /^(\s*)@(Column|CreateDateColumn|UpdateDateColumn|JoinColumn|Index|ManyToOne|OneToMany|ManyToMany|OneToOne|ApiProperty)\b/;

function transformBlock(block, propName) {
  const snakeName = propName === 'id' ? 'id' : snake(propName);
  let out = block.slice();

  for (let i = 0; i < out.length; i++) {
    let line = out[i];
    if (/^\s*@Index\(/.test(line)) {
      // Normalise every quoted attribute inside the @Index(...) call.
      const start = i;
      let depth = 0;
      let end = i;
      for (let j = i; j < out.length; j++) {
        for (const ch of out[j]) {
          if (ch === '(') depth++;
          if (ch === ')') depth--;
        }
        if (depth <= 0 && j >= start) { end = j; break; }
      }
      for (let j = start; j <= end; j++) {
        out[j] = out[j].replace(/'([a-zA-Z_][\w]*)'/g, (m, g1) => {
          const s = snake(g1);
          if (s === g1) return m;
          return `'${s}'`;
        });
      }
      i = end;
      continue;
    }
    if (/^\s*@JoinColumn\(/.test(line)) {
      line = line.replace(/'([a-zA-Z_][\w]*)'/g, (m, g1) => {
        const s = snake(g1);
        return s === g1 ? m : `'${s}'`;
      });
      out[i] = line;
      continue;
    }
    if (/^\s*@(Column|CreateDateColumn|UpdateDateColumn)\(/.test(line)) {
      const kind = line.match(/^\s*@(Column|CreateDateColumn|UpdateDateColumn)\(/)[1];
      // Find the extent of this decorator (may span several lines).
      const start = i;
      let depth = 0;
      let end = i;
      for (let j = i; j < out.length; j++) {
        for (const ch of out[j]) {
          if (ch === '(') depth++;
          if (ch === ')') depth--;
        }
        if (j > start && depth <= 0) { end = j; break; }
        if (j === start && depth <= 0) { end = j; break; }
      }
      const extent = out.slice(start, end + 1);
      if (extent.some((l) => /[^A-Za-z]name\s*:/.test(l))) { i = end; continue; }
      // Insert `name: '<snake>'` as the first option.
      const openIdx = extent[0].indexOf('{');
      if (openIdx >= 0) {
        extent[0] =
          extent[0].slice(0, openIdx + 1) +
          ` name: '${snakeName}',` +
          extent[0].slice(openIdx + 1);
      } else if (/@(Column|CreateDateColumn|UpdateDateColumn)\(\s*\)/.test(extent[0])) {
        extent[0] = extent[0].replace(
          /@(\w+)\(\s*\)/,
          (_m, k) => `@${k}({ name: '${snakeName}' })`,
        );
      } else {
        // Options exist but no braces at line start (e.g. @Column('text')).
        // Promote to the object form.
        const arg = extent[0].match(/@\w+\((.*)\)/)[1].trim();
        extent[0] = extent[0].replace(
          /@(\w+)\((.*)\)(\s*)$/,
          (_m, k) => `@${k}({ name: '${snakeName}', type: ${arg} })`,
        );
      }
      for (let j = start; j <= end; j++) out[j] = extent[j - start];
      i = end;
    }
  }
  return out;
}

function processFile(file, dryRun) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const out = [];
  let buf = [];
  let changed = 0;

  const flushBuf = () => {
    if (buf.length) {
      out.push(...buf);
      buf = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (COLUMNISH.test(line)) {
      buf.push(line);
      continue;
    }
    const m = line.match(PROP_RE);
    if (m && buf.length && !/^\s*}\s*$/.test(line)) {
      const prop = m[2];
      const before = buf.join('\n');
      const after = transformBlock(buf, prop).join('\n');
      if (before !== after) changed++;
      out.push(after);
      out.push(line);
      buf = [];
      continue;
    }
    flushBuf();
    out.push(line);
  }
  flushBuf();

  const result = out.join('\n');
  if (!dryRun && result !== src) fs.writeFileSync(file, result, 'utf8');
  return { file, changed };
}

const targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
let total = 0;
for (const t of targets) {
  const abs = path.resolve(t);
  let files = [];
  if (fs.statSync(abs).isDirectory()) {
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.entity\.ts$/.test(e.name)) files.push(p);
      }
    };
    walk(abs);
  } else files.push(abs);
  for (const f of files) {
    const r = processFile(f, dryRun);
    total += r.changed;
    console.log(`${r.changed} column mappings ${dryRun ? 'to add' : 'added'}  ${path.relative(process.cwd(), r.file)}`);
  }
}
console.log(`\n${dryRun ? 'DRY RUN: ' : ''}${total} total property->column mappings`);