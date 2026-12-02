import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const write = (rel, text) => fs.writeFileSync(path.join(root, rel), text, 'utf8');
const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');

// ComplianceAudit: remove the duplicated closing div
{
  const rel = 'frontend/src/app/security/components/ComplianceAudit.tsx';
  const lines = read(rel).split(/\r?\n/);
  const idx = lines.findIndex((l, i) => l.trim() === '</div>' && lines[i + 1]?.trim() === '</div>' && lines[i + 2]?.trim() === ');');
  if (idx >= 0) lines.splice(idx, 1);
  write(rel, lines.join(eolOf(read(rel))));
}

// Predictive analytics: move the closing div from the helper function to the page return
{
  const rel = 'frontend/src/app/workspace/predictive-analytics/page.tsx';
  const lines = read(rel).split(/\r?\n/);
  const wrong = lines.findIndex((l, i) => l.trim() === '</div>' && lines[i - 1]?.trim() === '</Button>' && lines[i + 1]?.trim() === ');');
  if (wrong >= 0) lines.splice(wrong, 1);
  const ret = lines.findIndex((l, i) => l.trim() === ');' && lines[i - 1]?.trim() === ')}' && lines[i + 1]?.trim() === '}');
  if (ret < 0) throw new Error('predictive return close not found');
  lines.splice(ret, 0, '    </div>');
  write(rel, lines.join(eolOf(read(rel))));
}

// AI model registry API: unterminated template literal
{
  const rel = 'frontend/src/lib/ai-model-registry-ext/api.ts';
  let text = read(rel);
  text = text.replace(
    '    `/api/v1/private/ai-model-registry-ext/models/${modelId}/performance-snapshots\',',
    '    `/api/v1/private/ai-model-registry-ext/models/${modelId}/performance-snapshots`,',
  );
  write(rel, text);
}

// Auto replenishment: stray generic closer in the bulk DTO
{
  const rel = 'frontend/src/lib/auto-replenishment/auto-replenishment.ts';
  let text = read(rel);
  text = text.replace('  }>): Promise<ReorderPoint[]> =>', '  }): Promise<ReorderPoint[]> =>');
  write(rel, text);
}

// Risk radar: convert literal \n escapes into real newlines
for (const rel of ['frontend/src/lib/risk-radar/index.ts', 'frontend/src/lib/risk-radar/types.ts']) {
  const text = read(rel);
  if (text.includes('\\n')) {
    write(rel, text.replaceAll('\\n', '\n').replaceAll('\\t', '\t'));
  }
}

console.log('done');
