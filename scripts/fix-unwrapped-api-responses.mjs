import fs from 'node:fs';

const files = [
  'frontend/src/app/workspace/advanced-iam/page.tsx',
  'frontend/src/lib/advanced-iam.ts',
  'frontend/src/lib/contract-renewal.ts',
  'frontend/src/lib/feature-targeting.ts',
  'frontend/src/lib/financial-close.ts',
  'frontend/src/lib/operations-command-center.ts',
];

for (const file of files) {
  let text = fs.readFileSync(file, 'utf8');
  const before = text;
  text = text.replace(/return response\.data;/g, 'return response;');
  if (text !== before) {
    fs.writeFileSync(file, text);
    console.log('patched ' + file);
  }
}
