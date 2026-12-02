import fs from 'node:fs';
import path from 'node:path';

const src = path.join(process.cwd(), 'frontend', 'src');
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
}
walk(src);

const re = /import\s+(type\s+)?\{([\s\S]*?)\}\s*from\s*['"]lucide-react['"];?/g;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = re.exec(text))) {
    if (m[2].length > 2000) {
      console.log(path.relative(src, file), 'body length', m[2].length, 'start', m.index);
    }
  }
}
