import fs from 'node:fs';

const files = [
  'frontend/src/app/workspace/advanced-spend-intelligence/page.tsx',
  'frontend/src/app/workspace/autonomous-procurement/page.tsx',
  'frontend/src/app/workspace/contract-intelligence-platform/page.tsx',
  'frontend/src/app/workspace/predictive-risk-intelligence/page.tsx',
  'frontend/src/app/workspace/supplier-collaboration-network/page.tsx',
];

for (const file of files) {
  let text = fs.readFileSync(file, 'utf8');
  const names = [...new Set([...text.matchAll(/\bapi\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)]
    .map((m) => m[1])
    .filter((name) => !['get', 'post', 'put', 'patch', 'delete', 'request', 'head', 'options'].includes(name)))];
  if (names.length === 0) {
    console.log('no custom api calls: ' + file);
    continue;
  }
  for (const name of names) {
    text = text.replace(new RegExp(`\\bapi\\.${name}\\(`, 'g'), `${name}(`);
  }
  const importRe = /import \{ api \} from '@\/lib\/api';/;
  if (!importRe.test(text)) {
    console.log('import not found: ' + file);
    continue;
  }
  text = text.replace(importRe, `import { api, ${names.join(', ')} } from '@/lib/api';`);
  fs.writeFileSync(file, text, 'utf8');
  console.log(file + ' -> ' + names.join(', '));
}
