import { ApiClient } from '../lib/client.mjs';

export default {
  id: '01-api-keys',
  title: 'key lifecycle and scope enforcement',
  async run(ctx) {
    // API key management is a company capability. Use the company key when it
    // is configured; the personal QA workspace is expected to be refused.
    const keyAdmin = ctx.supplier || ctx.ws;
    let readKey = null;
    let readKeyId = null;

    ctx.cleanup('revoke + delete scoped QA key', async () => {
      if (readKeyId) {
        await keyAdmin.del(`/private/api-keys/${readKeyId}`);
      }
    });

    await ctx.test('templates are listed', async () => {
      const res = await keyAdmin.get('/private/api-keys/templates');
      const body = ctx.data(res, 'templates');
      const templates = Array.isArray(body) ? body : body?.templates;
      ctx.expect(Array.isArray(templates), 'templates response is not an array', res);
      ctx.expect(templates.length > 0, 'no workspace templates returned', res);
      return `${templates.length} templates`;
    });

    await ctx.test('create a read-only key', async () => {
      const res = await keyAdmin.post('/private/api-keys', {
        name: `${ctx.marker}-readonly`,
        template_id: 'workspace-read-only',
        scopes: ['products:read', 'chat:read'],
        expires_in_days: 1,
      });
      const body = ctx.data(res, 'create key');
      ctx.expect(typeof body?.api_key === 'string', 'create key did not return api_key', res);
      ctx.expect(body.api_key.startsWith('indnet_workspace_'), 'unexpected key format', res);
      readKey = body.api_key;
      readKeyId = body.id;
      ctx.dbRow('api_keys', body.id);
      return body.key_prefix;
    });

    await ctx.test('read-only key can read', async () => {
      const client = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const res = await client.get('/public/catalog/admin/products');
      ctx.expectStatus(res, 200, 'read-only products');
    });

    await ctx.test('read-only key cannot write', async () => {
      const client = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const res = await client.post('/public/catalog/admin/products', {
        name: `${ctx.marker}-should-not-exist`,
      });
      ctx.expectStatus(res, 403, 'read-only product write');
    });

    await ctx.test('scope escalation is rejected on create', async () => {
      const res = await keyAdmin.post('/private/api-keys', {
        name: `${ctx.marker}-bad-scope`,
        scopes: ['organizations:read'],
        expires_in_days: 1,
      });
      ctx.expectStatus(res, 403, 'cross-scope key');
    });

    await ctx.test('rotate invalidates the previous secret', async () => {
      const res = await keyAdmin.post(`/private/api-keys/${readKeyId}/rotate`);
      const body = ctx.data(res, 'rotate key');
      ctx.expect(typeof body?.api_key === 'string', 'rotate did not return api_key', res);

      const oldClient = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const oldRes = await oldClient.get('/auth/me');
      ctx.expectStatus(oldRes, 401, 'old key after rotate');

      readKey = body.api_key;
      const newClient = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const newRes = await newClient.get('/auth/me');
      ctx.expectStatus(newRes, 200, 'new key after rotate');
    });

    await ctx.test('disable and enable control access', async () => {
      const disable = await keyAdmin.post(`/private/api-keys/${readKeyId}/enable`, {
        enabled: false,
      });
      ctx.expectStatus(disable, [200, 201], 'disable key');

      const disabledClient = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const blocked = await disabledClient.get('/auth/me');
      ctx.expectStatus(blocked, 401, 'disabled key');

      const enable = await keyAdmin.post(`/private/api-keys/${readKeyId}/enable`, {
        enabled: true,
      });
      ctx.expectStatus(enable, [200, 201], 'enable key');

      const enabledClient = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const allowed = await enabledClient.get('/auth/me');
      ctx.expectStatus(allowed, 200, 're-enabled key');
    });

    await ctx.test('revoke invalidates the key permanently', async () => {
      const res = await keyAdmin.del(`/private/api-keys/${readKeyId}`);
      ctx.expectStatus(res, [200, 204], 'revoke key');

      const revokedClient = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const blocked = await revokedClient.get('/auth/me');
      ctx.expectStatus(blocked, 401, 'revoked key');
      readKeyId = null;
    });

    await ctx.test('key name is required', async () => {
      const res = await keyAdmin.post('/private/api-keys', {
        scopes: ['products:read'],
      });
      ctx.expectStatus(res, 400, 'nameless key');
    });

    await ctx.test('workspace key creation follows the account kind', async () => {
      if (!ctx.supplier) {
        return 'skipped: QA_SUPPLIER_API_KEY is not configured';
      }
      // The configured QA workspace may itself be a company account (its
      // organisation type/status is not guaranteed to stay "personal"). Mirror
      // the API rule: only a workspace without a published company profile is
      // refused, and a company may create a key.
      const setup = await ctx.ws.get('/me/profile/setup-status');
      const isCompany = setup.status === 200 && Boolean(setup.body?.exists);
      const res = await ctx.ws.post('/private/api-keys', {
        name: `${ctx.marker}-account-kind`,
        scopes: ['products:read'],
      });
      if (!isCompany) {
        ctx.expectStatus(res, 403, 'personal workspace key creation');
        return 'personal workspace refused as expected';
      }
      ctx.expectStatus(res, 201, 'company workspace key creation');
      const createdId = res.body?.id;
      if (createdId) {
        ctx.dbRow('api_keys', createdId);
        await ctx.ws.del(`/private/api-keys/${createdId}`);
      }
      return 'company workspace allowed and key cleaned up';
    });
  },
};
