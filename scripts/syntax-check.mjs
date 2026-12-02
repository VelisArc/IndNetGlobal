/**
 * Fast syntax-only scanner.
 *
 * Uses the TypeScript parser directly (no type checking, no module graph) so it
 * can scan the entire monorepo in a few seconds on a small machine. Reports
 * every syntactic diagnostic per file.
 *
 *   node scripts/syntax-check.mjs [frontend|backend|all] [outfile]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('../backend/node_modules/typescript/lib/typescript.js');

const target = process.argv[2] || 'all';
const outFile = process.argv[3] || 'syntax-report.txt';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

const roots = [];
if (target === 'all' || target === 'backend') roots.push(path.join(root, 'backend', 'src'));
if (target === 'all' || target === 'frontend') roots.push(path.join(root, 'frontend', 'src'));

const files = [];
const skipDirs = new Set(['node_modules', '.next', '.open-next', 'dist', 'coverage']);

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|mts|cts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full);
  }
}

for (const r of roots) walk(r);

const report = [];
let failedFiles = 0;
let errorCount = 0;

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, kind);
  const diagnostics = source.parseDiagnostics || [];
  if (diagnostics.length === 0) continue;
  failedFiles += 1;
  errorCount += diagnostics.length;
  report.push(`\n### ${path.relative(root, file)}`);
  for (const d of diagnostics) {
    const { line, character } = source.getLineAndCharacterOfPosition(d.start);
    const message = ts.flattenDiagnosticMessageText(d.messageText, ' ');
    report.push(`  ${line + 1}:${character + 1}  TS${d.code}  ${message}`);
  }
}

const header = `Scanned ${files.length} files, ${failedFiles} with syntax errors, ${errorCount} diagnostics total.\n`;
const output = header + report.join('\n');
fs.writeFileSync(path.resolve(root, outFile), output, 'utf8');
console.log(header);
if (failedFiles) {
  console.log(report.slice(0, 80).join('\n'));
  console.log(`\nFull report: ${outFile}`);
}
process.exit(failedFiles ? 1 : 0);
