import fs from 'node:fs';

const file = process.argv[2];
const tag = process.argv[3] || 'div';
const text = fs.readFileSync(file, 'utf8');
const lines = text.split(/\r?\n/);
let depth = 0;
const opens = [];
for (let i = 0; i < lines.length; i += 1) {
  const line = lines[i];
  const openRe = new RegExp(`<${tag}(?=[\\s>])`, 'g');
  const closeRe = new RegExp(`</${tag}\\s*>`, 'g');
  const selfRe = new RegExp(`<${tag}[^>]*/>`, 'g');
  const selfCount = (line.match(selfRe) || []).length;
  const openCount = (line.match(openRe) || []).length - selfCount;
  const closeCount = (line.match(closeRe) || []).length;
  for (let n = 0; n < openCount; n += 1) opens.push(i + 1);
  for (let n = 0; n < closeCount; n += 1) opens.pop();
  depth += openCount - closeCount;
  if (depth < 0) {
    console.log(`NEGATIVE depth at line ${i + 1}: ${line.trim()}`);
    depth = 0;
  }
}
console.log(`tag=<${tag}> final depth=${depth}`);
console.log('unclosed open lines:', opens.join(', '));
