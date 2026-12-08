const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const frontend = path.resolve(__dirname, '..', 'frontend');
const tscBin = path.join(frontend, 'node_modules', 'typescript', 'bin', 'tsc');
console.log('tscBin exists:', fs.existsSync(tscBin));
const heap = process.argv[2] || '3072';
const r = spawnSync(process.execPath, [`--max-old-space-size=${heap}`, tscBin, '--noEmit', '-p', 'tsconfig.json'], {
  cwd: frontend,
  encoding: 'utf8',
  maxBuffer: 512 * 1024 * 1024,
});
const out = ((r.stdout || '') + (r.stderr || '')).trimEnd() + '\n';
fs.writeFileSync(path.resolve(__dirname, '..', 'fe-tsc.txt'), out);
const lines = out.split('\n').filter((l) => /error TS/.test(l));
console.log('status', r.status, '| errorLines', lines.length, '| totalLines', out.split('\n').length);
console.log(lines.slice(0, 60).join('\n'));