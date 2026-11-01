import { ApiClient } from '../lib/client.mjs';

export default {
  id: '00-preflight',
  title: 'health, identity and key authentication',
  async run(ctx) {
    const origin = new URL(ctx.config.apiBase).origin;

    await ctx.test('live health endpoint', async () => {
      const res = await ctx.ws.get(`${origin}/healthz`);
      ctx.expectStatus(res, 200, 'healthz');
    });

    await ctx.test('live readiness endpoint', async () => {
      const res = await ctx.ws.get(`${origin}/readyz`);
      ctx.expectStatus(res, [200, 204], 'readyz');
    });

    await ctx.test('identity matches configured QA workspace', async () => {
      const res = await ctx.ws.get('/auth/me');
      const user = ctx.data(res, 'auth/me');
      ctx.expect(!!user?.id, 'auth/me did not return a user id', res);
      ctx.expect(
        !ctx.config.userEmail || user.email === ctx.config.userEmail,
        `auth/me email ${user.email} does not match QA_USER_EMAIL`,
        res,
      );
      ctx.expect(
        !ctx.config.orgId || user.organization_id === ctx.config.orgId,
        `auth/me org ${user.organization_id} does not match QA_ORG_ID`,
        res,
      );
      return `${user.email} · ${user.role}`;
    });

    await ctx.test('API key list matches account kind', async () => {
      const res = await ctx.ws.get('/private/api-keys');
      if (ctx.config.workspaceKind === 'personal') {
        // API keys are a company module; personal workspaces must be denied.
        ctx.expectStatus(res, 403, 'personal api-keys');
        return 'company-only (personal workspace)';
      }
      const keys = ctx.data(res, 'api-keys');
      ctx.expect(Array.isArray(keys), 'api-keys response is not an array', res);
      ctx.expect(keys.length > 0, 'no API keys returned', res);
      return `${keys.length} keys`;
    });

    await ctx.test('anonymous request is rejected', async () => {
      const anon = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: '',
        timeoutMs: ctx.config.timeoutMs,
      });
      const res = await anon.get('/private/chat/conversations');
      ctx.expectStatus(res, 401, 'anonymous chat read');
    });

    await ctx.test('invalid API key is rejected', async () => {
      const bad = new ApiClient({
        baseUrl: ctx.config.apiBase,
        apiKey: 'indnet_workspace_qa_invalid_key',
        timeoutMs: ctx.config.timeoutMs,
      });
      const res = await bad.get('/auth/me');
      ctx.expectStatus(res, 401, 'invalid key auth/me');
    });
  },
};
