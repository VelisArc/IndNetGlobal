const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(join(__dirname, '../src/lib/subscription-payment-policy.ts'), 'utf8');
const exportsObject = {};
runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject, URL });
const { canUseSubscriptionPayU, subscriptionReturnOrigin } = exportsObject;

test('PayU is offered only on the India site in production', () => {
  for (const url of ['https://indnet.in', 'https://www.indnet.in'])
    assert.equal(canUseSubscriptionPayU(new URL(url)), true);
  for (const url of ['https://indnetglobal.com', 'https://indnet.in.evil.test',
    'http://indnet.in', 'https://indnet.in:444', 'http://localhost:3000'])
    assert.equal(canUseSubscriptionPayU(new URL(url)), false);
});

test('loopback is available only during development', () => {
  assert.equal(canUseSubscriptionPayU(new URL('http://localhost:3000'), true), true);
  assert.equal(canUseSubscriptionPayU(new URL('http://127.0.0.1:3000'), true), true);
  assert.equal(canUseSubscriptionPayU(new URL('http://other.test'), true), false);
});

test('PayU return redirects cannot use an arbitrary host', () => {
  assert.equal(subscriptionReturnOrigin('https://indnetglobal.com', true), 'https://indnet.in');
  assert.equal(subscriptionReturnOrigin('https://evil.test', false), 'https://indnet.in');
  assert.equal(subscriptionReturnOrigin('http://localhost:3000', false), 'http://localhost:3000');
});
