import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}
function write(rel, text) {
  fs.writeFileSync(path.join(root, rel), text, 'utf8');
}
function eolOf(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

// --- ComplianceAudit: close the checkbox div and the page wrapper
{
  const rel = 'frontend/src/app/security/components/ComplianceAudit.tsx';
  let text = read(rel);
  text = text.replace('          Record Audit\n        </button>\n      </form>', '          Record Audit\n        </button>\n      </div>\n      </form>');
  const lines = text.split(/\r?\n/);
  // last non-empty line should be `);` - insert a closing div before it
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].trim() === ');') {
      lines.splice(i, 0, '    </div>');
      break;
    }
  }
  write(rel, lines.join(eolOf(text)));
}

// --- Grants: move fragment opener before the header div
{
  const rel = 'frontend/src/app/workspace/grants/page.tsx';
  let text = read(rel);
  text = text.replaceAll(
    '        <div className="flex items-center justify-between mb-3">\r\n        <>',
    '        <>\r\n        <div className="flex items-center justify-between mb-3">',
  );
  text = text.replaceAll(
    '        <div className="flex items-center justify-between mb-3">\n        <>',
    '        <>\n        <div className="flex items-center justify-between mb-3">',
  );
  write(rel, text);
}

// --- LIMS: close the JSX expression container around the tab map
{
  const rel = 'frontend/src/app/workspace/lims/page.tsx';
  let text = read(rel);
  text = text.replace(
    "          </Button>\n        ))\n      </div>",
    "          </Button>\n        ))}\n      </div>",
  );
  write(rel, text);
}

// --- POS: render dynamic icon component instead of <TYPE_ICONS[t]>
{
  const rel = 'frontend/src/app/workspace/point-of-sale/page.tsx';
  let text = read(rel);
  text = text.replace(
    `                    {['counter', 'mobile', 'self_service', 'kiosk'].map((t) => (
                      <Select.Item key={t} value={t}>
                        <span className="flex items-center gap-2">
                          <TYPE_ICONS[t] className="h-3 w-3" />
                          {TYPE_LABELS[t]}
                        </span>
                      </Select.Item>
                    ))}`,
    `                    {(['counter', 'mobile', 'self_service', 'kiosk'] as PosTerminalType[]).map((t) => {
                      const Icon = TYPE_ICONS[t];
                      return (
                        <Select.Item key={t} value={t}>
                          <span className="flex items-center gap-2">
                            <Icon className="h-3 w-3" />
                            {TYPE_LABELS[t]}
                          </span>
                        </Select.Item>
                      );
                    })}`,
  );
  write(rel, text);
}

// --- Predictive analytics: close the outer page div
{
  const rel = 'frontend/src/app/workspace/predictive-analytics/page.tsx';
  const lines = read(rel).split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].trim() === ');') {
      lines.splice(i, 0, '    </div>');
      break;
    }
  }
  write(rel, lines.join(eolOf(read(rel))));
}

// --- Supply chain scenario planner: remove the duplicated closing Dialog tag
{
  const rel = 'frontend/src/app/workspace/supply-chain-scenario-planner/page.tsx';
  let text = read(rel);
  text = text.replace('      </Dialog>\n      </Dialog>\n    </div>', '      </Dialog>\n    </div>');
  write(rel, text);
}

// --- PRM: commas after single-line cells followed by another cell
{
  const rel = 'frontend/src/app/workspace/prm/page.tsx';
  const lines = read(rel).split(/\r?\n/);
  let fixed = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (/^\s*<td[\s\S]*<\/td>\s*$/.test(lines[i]) && /^\s*<td[\s>]/.test(lines[i + 1])) {
      lines[i] = `${lines[i].trimEnd()},`;
      fixed += 1;
    }
  }
  if (!fixed) throw new Error('No PRM comma fixes');
  write(rel, lines.join(eolOf(read(rel))));
}

// --- ai-model-registry-ext/types.ts: invalid interface extends array
{
  const rel = 'frontend/src/lib/ai-model-registry-ext/types.ts';
  let text = read(rel);
  text = text.replace(
    'export interface PerformanceHistoryResponse extends ModelPerformanceSnapshot[] {}',
    'export type PerformanceHistoryResponse = ModelPerformanceSnapshot[];',
  );
  write(rel, text);
}

// --- auto-replenishment: literal \n escapes instead of newlines
{
  const rel = 'frontend/src/lib/auto-replenishment/auto-replenishment.ts';
  const text = read(rel);
  if (text.includes('\\n')) {
    write(rel, text.replaceAll('\\n', '\n').replaceAll('\\t', '\t'));
  }
}

console.log('done');
