import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const backend = path.join(root, 'backend', 'src');
const apply = process.argv.includes('--apply');

const files = [];
const dirsWithIndex = new Set();
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) files.push(full);
  }
}
walk(backend);
for (const file of files) {
  if (path.basename(file) === 'index.ts') dirsWithIndex.add(path.dirname(file));
}

const fileByRel = new Map(files.map((f) => [path.relative(backend, f).replaceAll('\\', '/'), f]));
const allRels = [...fileByRel.keys()];

function resolveSpec(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  if (candidates.some((p) => fs.existsSync(p))) return { ok: true };
  return { ok: false, base };
}

function toSpec(fromFile, targetFile) {
  let rel = path.relative(path.dirname(fromFile), targetFile).replaceAll('\\', '/');
  rel = rel.replace(/\.tsx?$/, '');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  return rel;
}

const rewrites = [];
const unresolved = [];

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const importRe = /((?:from\s+|require\()\s*['"])(\.[^'"]+)(['"])/g;
  let m;
  let newText = text;
  while ((m = importRe.exec(text))) {
    const spec = m[2];
    if (resolveSpec(file, spec).ok) continue;

    const segments = spec.split('/').filter((s) => s && s !== '.');
    let replacement = null;

    // Try trimming leading ../ one at a time (systematic off-by-one path bugs).
    for (let drop = 1; drop <= 3 && !replacement; drop += 1) {
      const parts = spec.split('/');
      const leading = parts.filter((p) => p === '..').length;
      if (leading < drop) break;
      const trimmed = parts.slice(drop).join('/');
      const candidateSpec = trimmed.startsWith('.') ? trimmed : `./${trimmed}`;
      if (resolveSpec(file, candidateSpec).ok) replacement = candidateSpec;
    }

    // Try resolving by unique filename tail.
    if (!replacement) {
      const tail = segments.slice(-2).join('/');
      const matches = allRels.filter((rel) => rel.endsWith(tail));
      if (matches.length === 1) replacement = toSpec(file, fileByRel.get(matches[0]));
      else if (matches.length > 1) {
        // Prefer a candidate in a directory sharing the importer's parent.
        const parent = path.basename(path.dirname(file));
        const preferred = matches.find((rel) => rel.includes(`/${parent}/`));
        if (preferred) replacement = toSpec(file, fileByRel.get(preferred));
      }
    }

    if (!replacement) {
      const base = path.basename(spec);
      const matches = allRels.filter((rel) => path.basename(rel, '.ts') === base);
      if (matches.length === 1) replacement = toSpec(file, fileByRel.get(matches[0]));
    }

    // accounts-payable/invoice is a different domain object than
    // api-monetization/invoice; never retarget those imports automatically.
    if (replacement && spec.includes('accounts-payable/entities/invoice.entity')) {
      replacement = null;
    }

    if (replacement) {
      rewrites.push({ file: path.relative(root, file), from: spec, to: replacement });
      newText = newText.replace(`${m[1]}${spec}${m[3]}`, `${m[1]}${replacement}${m[3]}`);
    } else {
      unresolved.push({ file: path.relative(root, file), spec });
    }
  }
  if (apply && newText !== text) fs.writeFileSync(file, newText, 'utf8');
}

console.log(`Rewrites: ${rewrites.length}`);
for (const r of rewrites) console.log(`  ${r.file}: ${r.from} -> ${r.to}`);
console.log(`\nUnresolved: ${unresolved.length}`);
for (const u of unresolved) console.log(`  ${u.file} -> ${u.spec}`);
if (!apply) console.log('\n(dry run - pass --apply to write)');
