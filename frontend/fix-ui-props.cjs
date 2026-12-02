/**
 * One-off codemod: adapt the new workspace pages to the shared UI library API.
 * - Badge: `tone` -> `variant`, with `neutral` mapped to `default`.
 * - Select: `<Select ...><option>..</option></Select>` -> `options={[{value,label}]}`.
 */
const fs = require('fs');
const path = require('path');

const files = [
  'src/app/workspace/pipeline/page.tsx',
  'src/app/workspace/gst/page.tsx',
  'src/app/workspace/support/page.tsx',
  'src/app/workspace/freight/page.tsx',
  'src/app/workspace/asset-serials/page.tsx',
];

let changed = 0;
for (const file of files) {
  const full = path.join(__dirname, file);
  if (!fs.existsSync(full)) {
    console.log(`SKIP (missing): ${file}`);
    continue;
  }
  let src = fs.readFileSync(full, 'utf8');
  const before = src;

  // --- Badge tone -> variant -------------------------------------------
  src = src.replace(/\btone=\{/g, 'variant={');
  src = src.replace(/\btone="/g, 'variant="');
  // 'neutral' tone values are not a Badge variant.
  src = src.replace(/(variant=\{[^}]*\|\| )'neutral'(\})/g, "$1'default'$2");
  src = src.replace(/variant=\{STATUS_TONE\[[^\]]+\] \|\| 'neutral'\}/g, (m) => m.replace("'neutral'", "'default'"));
  src = src.replace(/: 'neutral'/g, ": 'default'");

  // --- Select children -> options prop ---------------------------------
  const selectBlock = /<Select\b([\s\S]*?)>([\s\S]*?)<\/Select>/g;
  src = src.replace(selectBlock, (match, attrs, inner) => {
    // Keep selects without option children untouched.
    if (!/<option\b/.test(inner)) return match;
    const options = [];
    const optionRe = /<option\s+key="([^"]*)"\s+value="([^"]*)"\s*>([\s\S]*?)<\/option>/g;
    let optionMatch;
    while ((optionMatch = optionRe.exec(inner)) !== null) {
      const label = optionMatch[3].replace(/\{([^}]*)\}/g, '${$1}');
      options.push(`{ value: '${optionMatch[2]}', label: \`${label}\` }`);
    }
    if (!options.length) return match;
    const cleanAttrs = attrs.replace(/\s+/g, ' ').trim();
    // Map options may still contain template placeholders (from key props); drop unused keys.
    const mapped = options.map((o) => o.replace(/\$\{key\}/g, ''));
    return `<Select ${cleanAttrs} options={[${mapped.join(', ')}]} />`;
  });

  if (src !== before) {
    fs.writeFileSync(full, src, 'utf8');
    changed += 1;
    console.log(`FIXED: ${file}`);
  } else {
    console.log(`unchanged: ${file}`);
  }
}
console.log(`files changed: ${changed}`);