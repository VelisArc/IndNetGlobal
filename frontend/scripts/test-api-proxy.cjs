const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(join(__dirname, '../src/app/api/[...path]/route.ts'), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const handlers = {};
const calls = [];
const sandbox = {
  exports: handlers, Headers, URL, Response, AbortSignal,
  process: { env: { NEXT_PUBLIC_API_ORIGIN: 'https://api.indnet.in' } },
  fetch: async (url, init) => {
    calls.push({ url, init });
    const headers = new Headers({
      'x-nextjs-internal-test': 'private framework metadata',
      'content-type': 'application/json',
      'cache-control': 'public, max-age=60',
      'cdn-cache-control': 'public, max-age=60',
      location: 'https://indnetglobal.com/auth/callback',
    });
    headers.append('set-cookie', 'a=one; HttpOnly; Secure');
    headers.append('set-cookie', 'b=two; HttpOnly; Secure');
    return new Response(null, { status: 302, headers });
  },
};
runInNewContext(code, sandbox);

async function main() {
  const result = await handlers.GET(
    {
      nextUrl: new URL('https://indnetglobal.com/api/v1/auth/callback?next=workspace'),
      method: 'GET',
      headers: new Headers({ authorization: 'Bearer test-token', 'x-nextjs-internal-test': 'ignore' }),
    },
    { params: Promise.resolve({ path: ['v1', 'auth', 'callback'] }) },
  );
  assert.equal(calls[0].url.href, 'https://api.indnetglobal.com/api/v1/auth/callback?next=workspace');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[0].init.headers.get('authorization'), 'Bearer test-token');
  assert.equal(calls[0].init.headers.has('x-nextjs-internal-test'), false);
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('location'), 'https://indnetglobal.com/auth/callback');
  assert.equal(result.headers.getSetCookie().length, 2);
  assert.equal(result.headers.has('x-nextjs-internal-test'), false);
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.equal(result.headers.has('cdn-cache-control'), false);

  const invalid = await handlers.GET(
    { nextUrl: new URL('https://indnet.in/api/docs'), method: 'GET', headers: new Headers() },
    { params: Promise.resolve({ path: [] }) },
  );
  assert.equal(invalid.status, 400);
  assert.equal(calls.length, 1);
  console.log('PASS API relay: same-zone selection, redirect and cookie preservation, private caching and header filtering');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
