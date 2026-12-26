const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function client(post, options = {}) {
  const values = options.values || new Map([
    ['access_token', 'a.' + Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url') + '.c'],
    ['refresh_token', 'original-refresh'],
  ]);
  let request, responseError;
  const api = config => Promise.resolve(config);
  api.interceptors = { request: { use: fn => { request = fn; } }, response: { use: (_ok, fail) => { responseError = fail; } } };
  class Cancelled extends Error { code = 'ERR_CANCELED'; }
  const axios = { create: () => api, post, CanceledError: Cancelled, isCancel: e => e?.code === 'ERR_CANCELED', isAxiosError: e => !!e?.isAxiosError };
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const context = { exports: {}, require: name => name === 'axios' ? axios : { logger: { error() {} } }, process: { env: {} }, navigator: options.navigator, localStorage: storage, window: { location: { pathname: '/workspace', assign() {} }, dispatchEvent() {} }, atob: text => Buffer.from(text, 'base64').toString(), Event: class {} };
  vm.runInNewContext(output, context);
  return { values, refresh: context.exports.refreshAccessToken, responseError, request: () => request({ method: 'get', url: '/private/example', headers: {} }) };
}

(async () => {
  const unavailable = client(async () => { throw { isAxiosError: true, response: { status: 503 } }; });
  await assert.rejects(unavailable.request());
  assert.equal(unavailable.values.get('refresh_token'), 'original-refresh');
  const invalid = client(async () => { throw { isAxiosError: true, response: { status: 401 } }; });
  await invalid.request();
  assert.equal(invalid.values.has('refresh_token'), false);
  let resolve;
  const pending = client(() => new Promise(done => { resolve = done; }));
  const request = pending.request();
  pending.values.clear();
  resolve({ data: { access_token: 'obsolete-access', refresh_token: 'obsolete-refresh' } });
  await assert.rejects(request, { code: 'ERR_CANCELED' });
  assert.equal(pending.values.size, 0);
  let calls = 0;
  const shared = client(async () => { calls++; return { data: { access_token: 'new-access', refresh_token: 'new-refresh' } }; });
  const results = await Promise.all([shared.request(), shared.request()]);
  assert.equal(calls, 1);
  assert.ok(results.every(config => config.headers.Authorization === 'Bearer new-access'));
  const jwt = session => 'a.' + Buffer.from(JSON.stringify({ sub: 'user', organization_id: 'org', exp: 1, session })).toString('base64url') + '.c';
  const values = new Map([['access_token', jwt('old')], ['refresh_token', 'old-refresh']]);
  let queue = Promise.resolve();
  const navigator = { locks: { request: (_name, fn) => { const next = queue.then(fn); queue = next.catch(() => {}); return next; } } };
  let rotations = 0;
  const post = async () => { rotations++; return { data: { access_token: jwt('new'), refresh_token: 'new-refresh' } }; };
  const tabA = client(post, { values, navigator });
  const tabB = client(post, { values, navigator });
  const tokens = await Promise.all([tabA.refresh(), tabB.refresh()]);
  assert.equal(rotations, 1);
  assert.deepEqual(tokens, [jwt('new'), jwt('new')]);
  const stale = await tabA.responseError({ response: { status: 401 }, config: {
    url: '/private/example', headers: { Authorization: 'Bearer ' + jwt('old') },
  } });
  assert.equal(stale.headers.Authorization, 'Bearer ' + jwt('new'));
  assert.equal(rotations, 1, 'an already rotated request must not rotate again');
  const otherAccount = 'a.' + Buffer.from(JSON.stringify({ sub: 'other', organization_id: 'other-org' })).toString('base64url') + '.c';
  values.set('access_token', otherAccount);
  values.set('refresh_token', 'other-refresh');
  await assert.rejects(tabA.responseError({ response: { status: 401 }, config: {
    method: 'post', url: '/private/example', headers: { Authorization: 'Bearer ' + jwt('old') },
  } }), { code: 'ERR_CANCELED' });
  assert.equal(rotations, 1, 'an old request must not refresh or replay under another account');
  assert.equal(values.get('refresh_token'), 'other-refresh');
  await assert.rejects(tabA.responseError({ response: { status: 401 }, config: {
    method: 'post', url: '/private/example', headers: {},
  } }), { code: 'ERR_CANCELED' });
  assert.equal(rotations, 1, 'a guest request must not replay after login');
  values.clear();
  await assert.rejects(tabA.responseError({ response: { status: 401 }, config: {
    url: '/private/example', headers: { Authorization: 'Bearer ' + jwt('old') },
  } }), { code: 'ERR_CANCELED' });
  console.log('PASS API sessions: outage, rejection, logout race, concurrent requests and cross-tab rotation');
})().catch(error => { console.error(error); process.exitCode = 1; });
