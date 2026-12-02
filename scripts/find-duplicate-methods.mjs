import fs from 'node:fs';

const lines = fs.readFileSync('frontend/src/lib/ai-ml-platform/api.ts', 'utf8').split(/\r?\n/);
const seen = new Map();
lines.forEach((line, index) => {
  const match = line.match(/^  (?:async )?([A-Za-z_$][\w$]*)\s*\(/);
  if (!match) return;
  const name = match[1];
  if (!seen.has(name)) seen.set(name, []);
  seen.get(name).push(index + 1);
});
for (const [name, positions] of seen) {
  if (positions.length > 1) console.log(name + ': ' + positions.join(', '));
}
