const fs = require('fs');

const file = 'backend/tsconfig.build.json';
let src = fs.readFileSync(file, 'utf8');
const nl = src.includes('\r\n') ? '\r\n' : '\n';
const modules = [
  'src/ai-agent-orchestration',
  'src/realtime-analytics-engine',
  'src/security-siem',
  'src/white-label-platform',
  'src/integration-marketplace',
];

let removed = 0;
for (const m of modules) {
  const line = `    "${m}",${nl}`;
  if (src.includes(line)) {
    src = src.replace(line, '');
    removed++;
  }
}

// Add to `include` next to the other src entries (before the closing bracket).
const includeEnd = src.indexOf('  "include": [');
if (includeEnd < 0) throw new Error('include array not found');
const close = src.indexOf('  ],', includeEnd);
if (close < 0) throw new Error('include array end not found');
const addition = modules.map((m) => `    "${m}",`).join(nl) + nl;
src = src.slice(0, close) + addition + src.slice(close);

fs.writeFileSync(file, src, 'utf8');
console.log(`removed ${removed}/5 exclusions; added all 5 to include`);