import { ApiClient } from '../lib/client.mjs';

/**
 * Platform/admin coverage. The runner skips this whole suite until
 * QA_PLATFORM_API_KEY is present in .qa.env.
 */
export default {
  id: '13-platform',
  title: 'platform admin coverage',
  requires: 'platform',
  async run(ctx) {
    let keyId = null;
    let readKey = null;

    ctx.cleanup('revoke platform QA key', async () => {
      if (keyId) await ctx.platform.del(`/private/admin/api-keys/${keyId}`);
    });

    await ctx.test('platform templates', async () => {
      const res = await ctx.platform.get('/private/admin/api-keys/templates');
      const body = ctx.data(res, 'platform templates');
      const templates = Array.isArray(body) ? body : body?.templates;
      ctx.expect(Array.isArray(templates) && templates.length > 0, 'no platform templates', res);
    });

    await ctx.test('platform read surfaces', async () => {
      const paths = [
        '/private/admin/overview',
        '/private/admin/monitoring',
        '/private/admin/organizations',
        '/private/admin/users',
        '/private/admin/catalog/products',
        '/private/admin/feedback',
      ];
      const failures = [];
      for (const path of paths) {
        const res = await ctx.platform.get(path);
        if (res.status < 200 || res.status >= 300) failures.push(`${path} → ${res.status}`);
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
    });

    await ctx.test('create read-only platform key', async () => {
      const res = await ctx.platform.post('/private/admin/api-keys', {
        name: `${ctx.marker}-platform-read`,
        template_id: 'platform-read-only',
        scopes: ['organizations:read', 'users:read'],
        expires_in_days: 1,
      });
      const body = ctx.data(res, 'platform key');
      keyId = body?.id;
      readKey = body?.api_key;
      ctx.expect(!!keyId && !!readKey, 'platform key missing', res);
      ctx.dbRow('api_keys', keyId);
    });

    await ctx.test('read-only platform key is scoped', async () => {
      const client = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const read = await client.get('/private/admin/organizations');
      ctx.expectStatus(read, 200, 'platform read');
      const write = await client.patch('/private/admin/organizations/00000000-0000-4000-8000-000000000000', {
        status: 'active',
      });
      ctx.expectStatus(write, 403, 'platform write with read key');
    });

    await ctx.test('revoke platform key', async () => {
      const res = await ctx.platform.del(`/private/admin/api-keys/${keyId}`);
      ctx.expectStatus(res, [200, 204], 'revoke platform key');
      keyId = null;
    });
  },
};
