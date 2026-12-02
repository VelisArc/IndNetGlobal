const { spawnSync } = require('child_process');
const path = require('path');

/**
 * Runs the TypeScript compiler with a bounded heap so a large project does not
 * exhaust machine memory. Returns the compiler exit code.
 */
const project = process.argv[2] || 'tsconfig.build.json';
const cwd = path.resolve(__dirname, '..', 'backend');
const tsc = path.join(cwd, 'node_modules', 'typescript', 'bin', 'tsc');

const result = spawnSync(
  process.execPath,
  ['--max-old-space-size=4096', tsc, '-p', project, '--noEmit'],
  { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.status === null ? 1 : result.status);
