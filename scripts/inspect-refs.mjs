import fs from 'node:fs';
import path from 'node:path';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(full);
  }
  return out;
}

const root = process.cwd();
const src = path.join(root, 'frontend', 'src');
const files = walk(src);

const patterns = [
  '@/lib/auto-replenishment',
  '@/lib/risk-radar',
  '@/lib/advanced-analytics-dashboard-client',
  '@/lib/api-governance-client',
  'advancedAnalyticsDashboard',
  'apiGovernance',
  'riskRadar',
];
for (const p of patterns) {
  console.log('=== ' + p);
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');
    if (t.includes(p)) {
      const lines = t.split(/\r?\n/);
      lines.forEach((l, i) => {
        if (l.includes(p)) console.log(path.relative(src, f) + ':' + (i + 1) + ': ' + l.trim());
      });
    }
  }
}
