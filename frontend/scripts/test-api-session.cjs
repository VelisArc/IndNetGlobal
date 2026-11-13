const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function client(post) {
  const values = new Map([
    ['access_token', 'a.' + Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url') + '.c'],
    ['refresh_token', 'original-refresh'],
  ]);
  let request;
  const api = { interceptors: { request: { use: fn => { request = fn; } }, response: { use: () => {} } } };
  class Cancelled extends Error { code = 'ERR_CANCELED'; }
  const axios = { create: () => api, post, CanceledError: Cancelled, isCancel: e => e?.code === 'ERR_CANCELED', isAxiosError: e => !!e?.isAxiosError };
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const context = { exports: {}, require: name => name === 'axios' ? axios : { logger: { error() {} } }, process: { env: {} }, localStorage: storage, window: { location: { pathname: '/workspace', assign() {} }, dispatchEvent() {} }, atob: text => Buffer.from(text, 'base64').toString(), Event: class {} };
  vm.runInNewContext(output, context);
  return { values, request: () => request({ method: 'get', url: '/private/example', headers: {} }) };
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
  console.log('PASS API sessions: outage preserves login, rejected credentials clear, logout race cancels, concurrent refresh shares one request');
})().catch(error => { console.error(error); process.exitCode = 1; });
