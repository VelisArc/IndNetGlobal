// Scoped frontend type-check for the five new workspace pages: pulls in their
// dependency closure automatically (imports), so a small program proves compile.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const frontend = path.resolve(__dirname, '..', 'frontend');
const base = JSON.parse(fs.readFileSync(path.join(frontend, 'tsconfig.json'), 'utf8'));
const pages = [
  'src/app/workspace/fpna/page.tsx',
  'src/app/workspace/cloud-finops/page.tsx',
  'src/app/workspace/ai-red-teaming/page.tsx',
  'src/app/workspace/data-product-marketplace/page.tsx',
  'src/app/workspace/payroll-management/page.tsx',
];
const cfg = {
  extends: './tsconfig.json',
  include: pages,
};
fs.writeFileSync(path.join(frontend, 'tsconfig.scoped-pages.json'), JSON.stringify(cfg, null, 2));

const tscBin = path.join(frontend, 'node_modules', 'typescript', 'bin', 'tsc');
const r = spawnSync(process.execPath, ['--max-old-space-size=2560', tscBin, '--noEmit', '-p', 'tsconfig.scoped-pages.json'], {
  cwd: frontend,
  encoding: 'utf8',
  maxBuffer: 128 * 1024 * 1024,
});
const out = ((r.stdout || '') + (r.stderr || '')).trimEnd() + '\n';
fs.writeFileSync(path.resolve(__dirname, '..', 'fe-pages-tsc.txt'), out);
const lines = out.split('\n').filter((l) => /error TS/.test(l));
console.log('status', r.status, '| scoped errorLines', lines.length);
console.log(lines.slice(0, 40).join('\n'));
try { fs.unlinkSync(path.join(frontend, 'tsconfig.scoped-pages.json')); } catch (e) { /* ignore */ }