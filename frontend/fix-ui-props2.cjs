/**
 * Codemod pass 2: handle expression keys/values in Select options and clean
 * the remaining `neutral` tone union members.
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

for (const file of files) {
  const full = path.join(__dirname, file);
  if (!fs.existsSync(full)) continue;
  let src = fs.readFileSync(full, 'utf8');
  const before = src;

  // --- remaining tone union members in helper maps ----------------------
  src = src.replace(/\|\| 'neutral'/g, "|| 'default'");
  src = src.replace(/Record<string, 'success' \| 'warning' \| 'danger' \| 'neutral' \| 'info'>/g,
    "Record<string, 'success' | 'warning' | 'danger' | 'default' | 'info'>");
  src = src.replace(/\?: 'success' \| 'warning' \| 'danger' \| 'neutral' \| 'info'/g,
    "?: 'success' | 'warning' | 'danger' | 'default' | 'info'");
  src = src.replace(/'\?success' \| 'warning' \| 'danger' \| 'neutral' \| 'info'/g, (m) => m);

  // --- Select with expression-keyed options -----------------------------
  // <Select ...>  ...  <option key={expr} value={expr or "str"}>label</option>  ... </Select>
  const selectBlock = /<Select\b([\s\S]*?)>\s*([\s\S]*?)\s*<\/Select>/g;
  src = src.replace(selectBlock, (match, attrs, inner) => {
    if (!/<option\b/.test(inner)) return match;
    const options = [];
    const optionRe = /<option\s+key=\{([\s\S]*?)\}\s+value=\{([\s\S]*?)\}\s*>([\s\S]*?)<\/option>/g;
    let optionMatch;
    while ((optionMatch = optionRe.exec(inner)) !== null) {
      const label = optionMatch[3].replace(/^\s+|\s+$/g, '');
      options.push(`{ value: ${optionMatch[2].trim()}, label: ${label} }`);
    }
    if (!options.length) return match;
    const cleanAttrs = attrs.replace(/\s+/g, ' ').trim();
    return `<Select ${cleanAttrs} options={[${options.join(', ')}]} />`;
  });

  if (src !== before) {
    fs.writeFileSync(full, src, 'utf8');
    console.log(`FIXED: ${file}`);
  } else {
    console.log(`unchanged: ${file}`);
  }
}