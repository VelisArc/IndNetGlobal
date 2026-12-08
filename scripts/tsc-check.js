// Wrapper: run the build's type-check and write diagnostics to a file, avoiding
// shell redirection problems on Windows.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const outFile = path.resolve(__dirname, '..', 'current-tsc-errors.txt');
const heap = process.argv[2] || '2560';
const res = spawnSync(process.execPath, [
  `--max-old-space-size=${heap}`,
  path.join(__dirname, '..', 'backend', 'node_modules', 'typescript', 'bin', 'tsc'),
  '-p', path.join(__dirname, '..', 'backend', 'tsconfig.build.json'),
  '--noEmit',
], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

const out = ((res.stdout || '') + (res.stderr || '')).trimEnd() + '\n';
fs.writeFileSync(outFile, out);
const errLines = out.split('\n').filter(l => /error TS\d+/.test(l));
console.log('exit', res.status, '| totalLines', out.split('\n').length, '| errorLines', errLines.length);
if (errLines.length) {
  console.log(errLines.slice(0, 50).join('\n'));
}