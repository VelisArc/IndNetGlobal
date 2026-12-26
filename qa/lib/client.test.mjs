import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient } from './client.mjs';

test('a failed POST is not retried without explicit permission', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('connection lost after request');
  });
  const client = new ApiClient({ baseUrl: 'http://localhost/api/v1' });
  const response = await client.post('/orders', { quantity: 1 });
  assert.equal(response.status, 0);
  assert.equal(fetch.mock.callCount(), 1);
});

test('a GET retries a transient network failure', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls === 1) throw new Error('connection lost');
    return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const client = new ApiClient({ baseUrl: 'http://localhost/api/v1' });
  const response = await client.get('/health');
  assert.equal(response.status, 200);
  assert.equal(calls, 2);
});
