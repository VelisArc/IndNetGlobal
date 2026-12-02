import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

function readLines(rel) {
  const file = path.join(root, rel);
  const text = fs.readFileSync(file, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return { file, eol, lines: text.split(/\r?\n/) };
}

function writeLines(file, eol, lines) {
  fs.writeFileSync(file, lines.join(eol), 'utf8');
}

function editLines(rel, edits) {
  const { file, eol, lines } = readLines(rel);
  for (const [lineNo, fn] of edits) {
    const idx = lineNo - 1;
    if (lines[idx] === undefined) throw new Error(`Missing line ${lineNo} in ${rel}`);
    lines[idx] = fn(lines[idx]);
  }
  writeLines(file, eol, lines);
}

// EDI gateway / MFT: leftover ternary closers on `&&` blocks
editLines('frontend/src/app/workspace/edi-gateway/page.tsx', [
  [231, (l) => l.replace(') : null}', ')}')],
  [268, (l) => l.replace(') : null}', ')}')],
  [303, (l) => l.replace(') : null}', ')}')],
]);
editLines('frontend/src/app/workspace/mft/page.tsx', [
  [267, (l) => l.replace(') : null}', ')}')],
  [310, (l) => l.replace(') : null}', ')}')],
  [347, (l) => l.replace(') : null}', ')}')],
]);

// PRM: missing commas between JSX cells inside the row arrays
{
  const { file, eol, lines } = readLines('frontend/src/app/workspace/prm/page.tsx');
  let fixed = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (/^\s*<\/td>\s*$/.test(lines[i]) && /^\s*<td[\s>]/.test(lines[i + 1])) {
      lines[i] = `${lines[i].trimEnd()},`;
      fixed += 1;
    }
  }
  if (fixed === 0) throw new Error('No PRM comma fixes found');
  writeLines(file, eol, lines);
}

// SDK generation: malformed template literal in Modal title
{
  const { file, eol, lines } = readLines('frontend/src/app/workspace/sdk-generation/page.tsx');
  const idx = 186;
  lines[idx] = '      <Modal isOpen={viewing !== null} onClose={() => setViewing(null)} title={`SDK - ${viewing?.format ?? \'\'}`} size="xl">';
  writeLines(file, eol, lines);
}

// Predictive analytics: stray brace + duplicated closing tag
{
  const { file, eol, lines } = readLines('frontend/src/app/workspace/predictive-analytics/page.tsx');
  if (lines[1000].trim() !== '}') throw new Error(`Unexpected predictive line 1001: ${lines[1000]}`);
  if (lines[1022].trim() !== '</TabsContent>') throw new Error(`Unexpected predictive line 1023: ${lines[1022]}`);
  lines.splice(1022, 1);
  lines.splice(1000, 1);
  writeLines(file, eol, lines);
}

// Grants: each tab block has two adjacent JSX roots -> wrap in a fragment
{
  const file = path.join(root, 'frontend/src/app/workspace/grants/page.tsx');
  let text = fs.readFileSync(file, 'utf8');
  const before = text;
  text = text.replace(
    /(\{tab === '[a-z]+' && \(\r?\n        <div className="flex items-center justify-between mb-3">)/g,
    '$1\r\n        <>',
  );
  text = text.replace(/(\r?\n        \)\}\r?\n      \)\})/g, '\r\n        )}\r\n        </>\r\n      )}');
  if (text === before) throw new Error('grants transform did not apply');
  fs.writeFileSync(file, text, 'utf8');
}

console.log('done');
