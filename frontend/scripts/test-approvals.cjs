const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the page's request and recovery handlers with controlled API responses.
function createPage(apiGet, apiPost) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/workspace/approvals/page.tsx'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const hooks = [], effects = [], messages = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; return hooks[index] ??= { current: initial }; },
    useCallback(fn) { const index = cursor++; return hooks[index] ??= fn; },
    useEffect(fn) { const index = cursor++; if (!(index in hooks)) { hooks[index] = true; effects.push(fn); } },
  };
  const jsx = (type, props) => ({ type, props: props || {} });
  const components = new Proxy({}, { get: (_, key) => key });
  const modules = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    '@/lib/api': { apiGet, apiPost, apiErrorMessage: (error, fallback) => error.message || fallback },
    '@/components/ui/badge': { Badge: 'Badge', getStatusBadge: status => status },
    sonner: { Toaster: 'Toaster', toast: { success: message => messages.push(message), error: message => messages.push(message) } },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, require: name => modules[name] || components, Error, Array, Number, Date });
  const render = () => { cursor = 0; return exports.default(); };
  const start = () => { render(); for (const effect of effects.splice(0)) effect(); };
  return { render, start, messages };
}

function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean) || null;
  if (predicate(node)) return node;
  return find(node.props?.children, predicate);
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('failed approval loads expose a retry that recovers', async () => {
  let attempts = 0;
  const page = createPage(async () => { if (++attempts === 1) throw new Error('offline'); return []; });
  page.start();
  await settle();
  const retry = find(page.render(), node => node.props.children === 'Retry loading approvals');
  assert.ok(retry, 'failed loads must offer a retry');
  retry.props.onClick();
  await settle();
  assert.equal(attempts, 2);
  assert.ok(find(page.render(), node => node.props.title === 'No pending approvals'));
});

test('rapid approval clicks submit once and expose server errors', async () => {
  let calls = 0, reject;
  const page = createPage(async () => [{ id: 'a', status: 'pending', resource_type: 'po', created_at: '2026-01-01' }],
    () => { calls++; return new Promise((_, fail) => { reject = fail; }); });
  page.start();
  await settle();
  const approve = find(page.render(), node => node.props.children === 'Approve');
  assert.ok(approve);
  approve.props.onClick();
  approve.props.onClick();
  assert.equal(calls, 1);
  reject(new Error('Approval conflict'));
  await settle();
  assert.ok(page.messages.includes('Approval conflict'));
});
