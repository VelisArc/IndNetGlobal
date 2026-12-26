import test from 'node:test';
import assert from 'node:assert/strict';
import suite from './01-api-keys.mjs';

test('without a session, key management is checked and lifecycle is skipped', async () => {
  const skipped = [];
  let checked = false;
  await suite.run({
    config: {},
    ws: { get: async path => { assert.equal(path, '/private/api-keys'); return { status: 403 }; } },
    test: async (_name, fn) => { await fn(); checked = true; },
    expectStatus: (response, status) => assert.equal(response.status, status),
    skip: (name, reason) => skipped.push({ name, reason }),
  });
  assert.equal(checked, true);
  assert.equal(skipped[0].name, 'key lifecycle');
});

test('key lifecycle uses a bearer session without an API key header', async (t) => {
  let headers;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    headers = options.headers;
    return new Response('{"templates":[]}', { status: 200 });
  });
  let tested = false;
  await suite.run({
    config: { apiBase: 'http://localhost/api/v1', workspaceToken: 'test-session' },
    cleanup() {},
    test: async (name, fn) => {
      if (name === 'templates are listed') {
        await fn();
        tested = true;
      }
    },
    data: response => response.body,
    expect: () => {},
    skip() {},
  });
  assert.equal(tested, true);
  assert.equal(headers.authorization, 'Bearer test-session');
  assert.equal(headers['x-api-key'], undefined);
});
