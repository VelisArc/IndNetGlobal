const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function setup(refresh) {
  const values = new Map([['access_token', 'old'], ['refresh_token', 'refresh']]);
  const handlers = new Map();
  const socket = {
    active: true, connects: 0,
    on(name, fn) { handlers.set(name, fn); return this; },
    disconnect() { this.active = false; return this; },
    connect() { this.active = true; this.connects++; return this; },
    removeAllListeners() {}, close() {},
  };
  let auth;
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/realtime.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const storage = { getItem: key => values.get(key) || null };
  const context = {
    exports: {}, process: { env: {} },
    window: { localStorage: storage, addEventListener() {}, removeEventListener() {} },
    require: name => name === 'socket.io-client'
      ? { io: (_url, options) => { auth = options.auth; return socket; } }
      : name === './api' ? { refreshAccessToken: () => refresh(values) }
      : { logger: { warn() {} } },
  };
  vm.runInNewContext(code, context);
  context.exports.connectRealtime();
  auth(result => assert.equal(result.token, 'old'));
  return { socket, handlers };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  let calls = 0;
  const recovered = setup(async values => { calls++; values.set('access_token', 'new'); });
  recovered.handlers.get('connect_error')(new Error('Invalid authentication token'));
  await tick();
  assert.equal(calls, 1);
  assert.equal(recovered.socket.connects, 1);
  recovered.handlers.get('connect_error')(new Error('Invalid authentication token'));
  await tick();
  assert.equal(calls, 1, 'failed reconnection must not loop');
  recovered.handlers.get('connect')();
  recovered.handlers.get('disconnect')('io server disconnect');
  await tick();
  assert.equal(recovered.socket.connects, 2);
  const rejected = setup(async () => { throw new Error('revoked'); });
  rejected.handlers.get('connect_error')(new Error('Session has been revoked'));
  await tick();
  assert.equal(rejected.socket.connects, 0);
  console.log('PASS realtime: refresh and reconnect, bounded retries, revoked session fallback');
})().catch(error => { console.error(error); process.exitCode = 1; });
