import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src = path.join(root, 'frontend', 'src');
const dts = fs.readFileSync(path.join(root, 'frontend', 'node_modules', 'lucide-react', 'dist', 'lucide-react.d.ts'), 'utf8');
const valid = new Set();
for (const m of dts.matchAll(/^declare const ([A-Za-z0-9_]+):/gm)) valid.add(m[1]);
for (const m of dts.matchAll(/^declare function ([A-Za-z0-9_]+)/gm)) valid.add(m[1]);
const typeNames = new Set();
for (const m of dts.matchAll(/^export type \{([^}]+)\}/gm)) {
  for (const n of m[1].split(',')) typeNames.add(n.trim());
}

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
}
walk(src);

const invalid = new Set();
const filePlans = [];

function parseSpecs(body) {
  return body
    .split(',')
    .map((s) => s.trim().replace(/\/\/.*$/, '').trim())
    .filter(Boolean)
    .map((s) => s.replace(/^type\s+/, ''));
}

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  let hasInvalid = false;
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const startMatch = line.match(/^(\s*)import\s+(type\s+)?\{\s*$/);
    if (startMatch) {
      let end = i + 1;
      while (end < lines.length && !/^\s*\}\s*from\s*['"][^'"]+['"];?\s*$/.test(lines[end])) end += 1;
      if (end < lines.length && /lucide-react/.test(lines[end])) {
        const specs = [];
        for (let j = i + 1; j < end; j += 1) specs.push(...parseSpecs(lines[j]));
        const seen = new Set();
        const kept = [];
        for (const spec of specs) {
          const parts = spec.split(/\s+as\s+/);
          const importedName = parts[0].trim();
          const localName = (parts[1] || parts[0]).trim();
          if (seen.has(localName)) {
            hasInvalid = true;
            continue;
          }
          seen.add(localName);
          kept.push(spec);
          if (!valid.has(importedName) && !typeNames.has(importedName)) {
            invalid.add(importedName);
            hasInvalid = true;
          }
        }
        out.push(`${startMatch[1]}import ${startMatch[2] || ''}{`);
        for (const spec of kept) out.push(`${startMatch[1]}  ${spec},`);
        out.push(`${startMatch[1]}} from '@/components/icons/lucide-fallback';`);
        i = end;
        continue;
      }
    }

    const single = line.match(/^(\s*)import\s+(type\s+)?\{([^}]*)\}\s*from\s*['"]lucide-react['"];?\s*$/);
    if (single) {
      const specs = parseSpecs(single[3]);
      const seen = new Set();
      const kept = [];
      for (const spec of specs) {
        const parts = spec.split(/\s+as\s+/);
        const importedName = parts[0].trim();
        const localName = (parts[1] || parts[0]).trim();
        if (seen.has(localName)) {
          hasInvalid = true;
          continue;
        }
        seen.add(localName);
        kept.push(spec);
        if (!valid.has(importedName) && !typeNames.has(importedName)) {
          invalid.add(importedName);
          hasInvalid = true;
        }
      }
      out.push(`${single[1]}import ${single[2] || ''}{ ${kept.join(', ')} } from '@/components/icons/lucide-fallback';`);
      continue;
    }
    out.push(line);
  }
  if (hasInvalid) {
    filePlans.push({ file, text: out.join(eol) });
  }
}

console.log('Invalid icon names:', [...invalid].sort().join(', '));
console.log('Files to rewrite:', filePlans.length);

if (process.argv.includes('--apply')) {
  const fallbackDir = path.join(src, 'components', 'icons');
  fs.mkdirSync(fallbackDir, { recursive: true });
  const fallback = [
    "'use client';",
    '',
    '// Auto-generated compatibility layer for icon names removed in lucide-react v1.',
    '// Unknown legacy names render a neutral help icon so dashboards stay usable.',
    "import { CircleHelp } from 'lucide-react';",
    "import type { LucideIcon } from 'lucide-react';",
    '',
    "export * from 'lucide-react';",
    '',
    ...[...invalid].sort().map((name) => `export const ${name}: LucideIcon = CircleHelp;`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(fallbackDir, 'lucide-fallback.tsx'), fallback, 'utf8');

  for (const { file, text } of filePlans) fs.writeFileSync(file, text, 'utf8');
  console.log('Applied.');
}
