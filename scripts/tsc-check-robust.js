// Robust full-program type-check wrapper for this memory-constrained Windows box.
// - kills stray tsc processes from interrupted runs
// - waits for free physical memory before each attempt
// - retries with decreasing V8 heap caps until the program actually completes
const { spawnSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const outFile = path.resolve(__dirname, '..', 'current-tsc-errors.txt');
const tscBin = path.resolve(__dirname, '..', 'backend', 'node_modules', 'typescript', 'bin', 'tsc');
const tsconfig = path.resolve(__dirname, '..', 'backend', 'tsconfig.build.json');

function freeGB() {
  // available approximation without spawning shells (PowerShell/wmic are not
  // reliably available on this box)
  try {
    return require('os').freemem() / (1024 * 1024 * 1024);
  } catch { return 0; }
}

function killStrayTsc() {
  try {
    execSync('taskkill /F /FI "WINDOWTITLE eq tsc*" ', { stdio: 'ignore' });
  } catch { /* noop */ }
}

function waitForMemory(minGB, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (freeGB() >= minGB) return true;
    // busy-wait without spawning shells (PowerShell may be unavailable on a
    // restarting box)
    const until = Date.now() + 3000;
    while (Date.now() < until) { /* spin */ }
  }
  return false;
}

const HEAPS = (process.env.HEAP_ORDER || '2048,2304,2560,3072,1792,1536').split(',').map(Number);

for (const heap of HEAPS) {
  killStrayTsc();
  if (freeGB() < Math.min(2.2, heap / 1024 / 2)) waitForMemory(Math.min(2.2, heap / 1024 / 2), 90000);
  const res = spawnSync(process.execPath, [`--max-old-space-size=${heap}`, tscBin, '-p', tsconfig, '--noEmit'],
    { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  const out = ((res.stdout || '') + (res.stderr || '')).trimEnd() + '\n';
  fs.writeFileSync(outFile, out);
  const errLines = out.split('\n').filter(l => /error TS\d+/.test(l));
  const oom = /FATAL ERROR|Allocation failed/i.test(out);
  console.log(`heap=${heap} exit=${res.status} errorLines=${errLines.length} oom=${oom}`);
  if (!oom && res.status !== null) {
    console.log('RESULT: completed');
    if (errLines.length) console.log(errLines.slice(0, 60).join('\n'));
    process.exit(0);
  }
  console.log(`retrying with lower heap after failure (oom=${oom})`);
}
console.log('RESULT: all attempts failed (memory)');
process.exit(1);