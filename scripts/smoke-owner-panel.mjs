// Read-only checks. Uses QA_PLATFORM_TOKEN or QA_PLATFORM_API_KEY from .qa.env
// or the environment. Never prints credentials or response bodies.
import { loadConfig } from '../qa/lib/env.mjs';
import { ApiClient } from '../qa/lib/client.mjs';

const config = loadConfig();
const url = new URL(config.apiBase);
if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('Use HTTPS for a remote API');
}
if (!config.platformToken && !config.platformKey) {
  console.error('Set QA_PLATFORM_TOKEN or QA_PLATFORM_API_KEY for a read-only check.');
  process.exit(2);
}
const client = new ApiClient({
  baseUrl: config.apiBase,
  ...(config.platformToken ? { token: config.platformToken } : { apiKey: config.platformKey }),
  timeoutMs: config.timeoutMs,
});
let failures = 0;
async function check(path, validate = () => true) {
  const result = await client.get(path);
  const ok = result.status === 200 && validate(result.body);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${path} HTTP ${result.status}`);
  if (!ok) failures++;
  return ok ? result.body : null;
}
const me = await check('/auth/me');
const role = me?.role || me?.user?.role;
if (!role) {
  console.error('Could not establish the platform role.');
  process.exitCode = 1;
} else {
  const canonical = r => r === 'super_admin' ? 'owner' : r;
  await check('/private/admin/overview', body => Array.isArray(body?.action_center) &&
    body.action_center.every(queue => Number.isInteger(queue.count)));
  await check('/private/admin/action-center', Array.isArray);
  if (['owner', 'super_admin', 'platform_admin'].includes(role)) {
    const register = await check('/private/admin/capabilities', body => Array.isArray(body?.pages));
    if (register) {
      const routes = new Set();
      const sessionOnly = new Set();
      for (const page of register.pages) for (const route of page.routes) {
        if (!route.registered || (route.roles?.length && !route.role_guard) ||
          (route.method !== 'GET' && (!route.roles?.length || !route.role_guard))) {
          console.error('FAIL unregistered or unguarded route', route.method, route.path);
          failures++;
        }
        if (route.method !== 'GET' || route.path.includes(':') || route.conditional) continue;
        if (!route.roles?.some(r => canonical(r) === canonical(role)) && canonical(role) !== 'owner') continue;
        if (!config.platformToken && route.platform_key?.mode === 'session_only') {
          sessionOnly.add(route.path);
          continue;
        }
        routes.add(route.path);
      }
      for (const path of sessionOnly) {
        console.log(`SKIP ${path} (session-only; requires QA_PLATFORM_TOKEN)`);
      }
      for (const path of routes) {
        if (['/private/admin/overview', '/private/admin/action-center', '/private/admin/capabilities'].includes(path)) continue;
        await check(path);
      }
    }
  } else {
    console.log('Coverage register requires an owner or platform administrator session.');
  }
  process.exitCode = failures ? 1 : 0;
}
