import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const backend = path.join(root, 'backend', 'src');
const appModule = fs.readFileSync(path.join(backend, 'app.module.ts'), 'utf8');

const dirs = fs
  .readdirSync(backend, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .filter((name) => !['migrations', 'node_modules', 'dist'].includes(name));

const moduleFiles = [];
for (const dir of dirs) {
  const files = fs.readdirSync(path.join(backend, dir)).filter((f) => f.endsWith('.module.ts'));
  if (files.length) moduleFiles.push({ dir, files });
}

const imported = [];
const missing = [];
for (const { dir, files } of moduleFiles) {
  const referenced = files.some((f) => {
    const base = f.replace(/\.module\.ts$/, '');
    return new RegExp(`from\\s+['"]\\./${dir}/${base}(\\.module)?['"]`).test(appModule) ||
      new RegExp(`from\\s+['"]\\./${dir}['"]`).test(appModule);
  });
  if (referenced) imported.push(dir);
  else missing.push({ dir, files });
}

// Check import specifiers in app.module resolve
const importRe = /from\s+['"](\.\/[^'"]+)['"]/g;
let m;
const brokenImports = [];
while ((m = importRe.exec(appModule))) {
  const spec = m[1];
  const candidates = [
    path.join(backend, `${spec}.ts`),
    path.join(backend, spec, 'index.ts'),
    path.join(backend, spec),
  ];
  if (!candidates.some((p) => fs.existsSync(p))) brokenImports.push(spec);
}

console.log(`Module directories with module files: ${moduleFiles.length}`);
console.log(`Registered in app.module.ts: ${imported.length}`);
console.log(`NOT registered (${missing.length}):`);
for (const item of missing) console.log(`  - ${item.dir} (${item.files.join(', ')})`);
console.log(`\nBroken import specifiers in app.module.ts (${brokenImports.length}):`);
for (const spec of brokenImports) console.log(`  - ${spec}`);
