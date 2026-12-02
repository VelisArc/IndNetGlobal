import fs from 'node:fs';

const p = 'frontend/src/app/workspace/predictive-analytics/page.tsx';
const text = fs.readFileSync(p, 'utf8');
const eol = text.includes('\r\n') ? '\r\n' : '\n';
const lines = text.split(/\r?\n/);

// Locate the two module-scope dialog helpers that depend on component state.
const start = lines.findIndex((l) => l.startsWith('function renderDialogContent('));
const end = lines.findIndex((l, i) => i > start && l === '}' && lines[i + 1] === '' && lines[i + 2] === '// Risk Slider Component');
if (start < 0 || end < 0) throw new Error(`markers not found: ${start} ${end}`);

const block = lines.slice(start, end + 1);
lines.splice(start, end - start + 1);

// Drop the now-duplicated blank line before the Risk Slider comment if present.
if (lines[start] === '' && lines[start + 1] === '// Risk Slider Component') lines.splice(start, 1);

const componentStart = lines.findIndex((l) => l.startsWith('export default function PredictiveAnalyticsPage('));
if (componentStart < 0) throw new Error('component start not found');
const returnIdx = lines.findIndex((l, i) => i > componentStart && l === '  return (');
if (returnIdx < 0) throw new Error('component return not found');
lines.splice(returnIdx, 0, ...block, '');

fs.writeFileSync(p, lines.join(eol), 'utf8');
console.log('moved', block.length, 'lines to', returnIdx + 1);
