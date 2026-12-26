const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../frontend/src/app');
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const files = walk(root);
const routes = files.filter(file => /[\\/]page\.[jt]sx?$/.test(file)).map(file => {
  const segments = path.relative(root, path.dirname(file)).split(path.sep).filter(Boolean);
  return new RegExp('^/' + segments.map(segment => /^\[\.\.\./.test(segment) ? '.+' : /^\[/.test(segment) ? '[^/]+' : segment.replace(/[.*+?^${}()|\[\]\\]/g, '\\$&')).join('/') + '/?$');
});
let failures = 0;
for (const file of files.filter(file => /[\\/](workspace|admin)[\\/]/.test(file) && /\.[jt]sx?$/.test(file))) {
  const content = fs.readFileSync(file, 'utf8');
  for (const match of content.matchAll(/(?:href\s*=\s*|(?:router|redirect)\.(?:push|replace)\(\s*)["'](\/(?:workspace|admin)(?:\/[^"'?#]*)?)(?:[?#][^"']*)?["']/g)) {
    if (!routes.some(route => route.test(match[1]))) {
      const line = content.slice(0, match.index).split('\n').length;
      console.error(`${path.relative(process.cwd(), file)}:${line} -> ${match[1]}`);
      failures++;
    }
  }
}
console.log(`Panel link audit: ${failures} missing static routes`);
process.exitCode = failures ? 1 : 0;
