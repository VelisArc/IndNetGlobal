import { ApiClient } from '../lib/client.mjs';

const ZERO = '00000000-0000-4000-8000-000000000000';

export default {
  id: '01-api-keys',
  title: 'key lifecycle and scope enforcement',
  async run(ctx) {
    // API key management is a company capability. Use the company key when it
    // is configured; the personal QA workspace is expected to be refused.
    const sessionToken = ctx.config.supplierToken || ctx.config.workspaceToken;
    if (!sessionToken) {
      await ctx.test('integration keys cannot manage credentials', async () => {
        ctx.expectStatus(await ctx.ws.get('/private/api-keys'), 403, 'key management with API key');
      });
      ctx.skip('key lifecycle', 'QA_WORKSPACE_TOKEN or QA_SUPPLIER_TOKEN is required for human-only key management');
      return;
    }
    const keyAdmin = new ApiClient({
      baseUrl: ctx.config.apiBase, token: sessionToken, timeoutMs: ctx.config.timeoutMs,
    });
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

    await ctx.test('every template creates a working key', async () => {
      const listRes = await keyAdmin.get('/private/api-keys/templates');
      const body = ctx.data(listRes, 'templates');
      const templates = body?.templates || [];
      const failures = [];
      let checked = 0;
      for (const template of templates) {
        const created = await keyAdmin.post('/private/api-keys', {
          name: `${ctx.marker}-tpl-${template.id}`,
          template_id: template.id,
          expires_in_days: 1,
        });
        if (created.status !== 201) {
          failures.push(`${template.id} create → ${created.status}`);
          continue;
        }
        const id = created.body?.id;
        const actual = (created.body?.scopes || []).slice().sort().join(',');
        const expected = (template.scopes || []).slice().sort().join(',');
        if (actual !== expected) {
          failures.push(`${template.id} scopes ${actual} ≠ ${expected}`);
        }
        checked += 1;
        ctx.dbRow('api_keys', id);
        const removed = await keyAdmin.del(`/private/api-keys/${id}`);
        if (![200, 204].includes(removed.status)) {
          failures.push(`${template.id} delete → ${removed.status}`);
        }
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${checked}/${templates.length} templates`;
    });

    await ctx.test('unknown template is rejected', async () => {
      const res = await keyAdmin.post('/private/api-keys', {
        name: `${ctx.marker}-unknown-template`,
        template_id: 'qa-does-not-exist',
        expires_in_days: 1,
      });
      ctx.expectStatus(res, 400, 'unknown template');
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

    await ctx.test('key list is scoped and secret-free', async () => {
      const res = await keyAdmin.get('/private/api-keys');
      const body = ctx.data(res, 'api-keys');
      const rows = Array.isArray(body) ? body : body?.keys || [];
      const row = rows.find((item) => item.id === readKeyId);
      ctx.expect(!!row, 'created key missing from the key list', res);
      ctx.expect(
        !('api_key' in row) && !('key_hash' in row) && !('hashed_key' in row),
        'key list exposes secret material',
        res,
      );
      const scopes = (row.scopes || []).slice().sort().join(',');
      ctx.expect(
        scopes === 'chat:read,products:read',
        `stored scopes ${scopes} do not match the request`,
        res,
      );
      ctx.expect(!!row.key_prefix, 'key_prefix missing from the list', res);
      return `${row.key_prefix} · ${scopes}`;
    });

    await ctx.test('read-only key is confined to its scopes', async () => {
      const client = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: readKey,
        timeoutMs: ctx.config.timeoutMs,
      });
      const chatRead = await client.get('/private/chat/unread');
      ctx.expectStatus(chatRead, 200, 'scoped chat read');
      const chatWrite = await client.post('/private/chat/conversations', {
        participant_id: ZERO,
      });
      ctx.expectStatus(chatWrite, 403, 'scoped chat write');
      const keyManagement = await client.get('/private/api-keys');
      ctx.expectStatus(keyManagement, 403, 'scoped key management');
      const analytics = await client.get('/private/analytics/dashboard');
      ctx.expectStatus(analytics, 403, 'scoped analytics read');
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

      const list = await keyAdmin.get('/private/api-keys');
      const rows = Array.isArray(list.body) ? list.body : list.body?.keys || [];
      const row = rows.find((item) => item.id === readKeyId);
      ctx.expect(!!row, 'rotated key missing from the key list', list);
      const scopes = (row.scopes || []).slice().sort().join(',');
      ctx.expect(
        scopes === 'chat:read,products:read',
        `rotation changed the scopes to ${scopes}`,
        list,
      );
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

      const list = await keyAdmin.get('/private/api-keys');
      const rows = Array.isArray(list.body) ? list.body : list.body?.keys || [];
      const row = rows.find((item) => item.id === readKeyId);
      ctx.expect(!!row, 'revoked key disappeared without an audit trail', list);
      ctx.expect(
        row.is_active === false || !!row.revoked_at,
        'revoked key is still marked active',
        list,
      );
      readKeyId = null;
    });

    await ctx.test('key name is required', async () => {
      const res = await keyAdmin.post('/private/api-keys', {
        scopes: ['products:read'],
      });
      ctx.expectStatus(res, 400, 'nameless key');
    });

    await ctx.test('workspace key creation follows the account kind', async () => {
      if (!ctx.config.workspaceToken) {
        ctx.skip('workspace key creation follows the account kind', 'QA_WORKSPACE_TOKEN is not configured');
        return;
      }
      const workspaceAdmin = new ApiClient({
        baseUrl: ctx.config.apiBase, token: ctx.config.workspaceToken, timeoutMs: ctx.config.timeoutMs,
      });
      // The configured QA workspace may itself be a company account (its
      // organisation type/status is not guaranteed to stay "personal"). Mirror
      // the API rule: only a workspace without a published company profile is
      // refused, and a company may create a key.
      const setup = await ctx.ws.get('/me/profile/setup-status');
      const isCompany = setup.status === 200 && Boolean(setup.body?.exists);
      const res = await workspaceAdmin.post('/private/api-keys', {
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
        await workspaceAdmin.del(`/private/api-keys/${createdId}`);
      }
      return 'company workspace allowed and key cleaned up';
    });
  },
};
