const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/**
 * Runs the TypeScript compiler with a bounded heap and writes the complete
 * output to a file, so the result is never truncated by a pipeline.
 *
 *   node scripts/tsc-report.cjs <tsconfig> <outfile>
 */
const project = process.argv[2] || 'tsconfig.build.json';
const outFile = process.argv[3] || 'tsc-report.txt';
const cwd = path.resolve(__dirname, '..', 'backend');
const tsc = path.join(cwd, 'node_modules', 'typescript', 'bin', 'tsc');

const result = spawnSync(
  process.execPath,
  ['--max-old-space-size=4096', tsc, '-p', project, '--noEmit'],
  { cwd, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 },
);

const output = `${result.stdout || ''}${result.stderr || ''}`;
const outPath = path.resolve(cwd, '..', outFile);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, output, 'utf8');

const lines = output.split(/\r?\n/).filter((line) => line.trim().length);
const byFile = new Map();
for (const line of lines) {
  const match = /^([^(]+)\(/.exec(line);
  if (!match) continue;
  const file = match[1];
  byFile.set(file, (byFile.get(file) || 0) + 1);
}
const sorted = [...byFile.entries()].sort((a, b) => b[1] - a[1]);
console.log(`TOTAL ERROR LINES: ${lines.length}`);
console.log(`FILES WITH ERRORS: ${sorted.length}\n`);
for (const [file, count] of sorted) console.log(`${String(count).padStart(4)}  ${file}`);
process.exit(result.status === null ? 1 : result.status);
