import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/env.mjs';
import { ApiClient } from '../lib/client.mjs';
import { tag } from '../lib/fixtures.mjs';

const ZERO = '00000000-0000-4000-8000-000000000000';

export default {
  id: '13-platform',
  title: 'platform admin reads, moderation and key scopes',
  requires: 'platform',
  async run(ctx) {
    let keyId = null;
    let readKey = null;
    let productId = null;
    let teamId = null;
    let descriptionBefore;

    ctx.cleanup('revoke platform QA key', async () => {
      if (keyId) await ctx.platform.del(`/private/admin/api-keys/${keyId}`);
    });
    ctx.cleanup('delete platform QA product', async () => {
      if (productId) await ctx.ws.del(`/public/catalog/admin/products/${productId}`);
    });
    ctx.cleanup('delete admin QA team', async () => {
      if (teamId) await ctx.ws.del(`/private/iam/teams/${teamId}`);
    });
    ctx.cleanup('restore organization description', async () => {
      if (descriptionBefore !== undefined) {
        await ctx.platform.patch(`/private/admin/organizations/${orgId}`, {
          description: descriptionBefore,
        });
      }
    });

    const me = await ctx.ws.get('/auth/me');
    ctx.expectStatus(me, 200, 'workspace identity');
    const userId = me.body?.id || me.body?.user?.id;
    ctx.expect(!!userId, 'workspace user id missing', me);
    const orgId = ctx.config.orgId;

    await ctx.test('platform API key templates', async () => {
      const res = await ctx.platform.get('/private/admin/api-keys/templates');
      const body = ctx.data(res, 'platform templates');
      const templates = Array.isArray(body) ? body : body?.templates;
      ctx.expect(Array.isArray(templates) && templates.length > 0, 'no platform templates', res);
    });

    await ctx.test('admin GET sweep', async () => {
      const inventory = JSON.parse(
        fs.readFileSync(path.join(ROOT, 'scripts', 'backend-routes.json'), 'utf8'),
      );
      const routes = inventory.filter(
        (route) =>
          route.method === 'GET' && route.path.startsWith('/api/v1/private/admin'),
      );

      const failures = [];
      let ok = 0;
      for (const route of routes) {
        let target = route.path.replace('/api/v1', '');
        if (target.includes('organizations/:id')) target = target.replace(':id', orgId);
        else if (target.includes('users/:id')) target = target.replace(':id', userId);
        else target = target.replace(/:[A-Za-z0-9_]+/g, ZERO);
        const res = await ctx.platform.get(target);
        if (res.status === 0 || res.status >= 500 || res.status === 401) {
          failures.push(`${route.path} → ${res.status}`);
        } else if (res.status === 403) {
          // A full platform key must never be refused on an admin route; a 403
          // here means the path has no scope mapping, not that access is denied.
          failures.push(`${route.path} → 403 (unmapped scope)`);
        } else if (res.status < 300) {
          ok += 1;
        }
      }
      ctx.coverage.platform = { routes: routes.length, ok, failures: failures.length };
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${routes.length} admin GETs · ${ok} ok`;
    });

    await ctx.test('organization and user dossiers', async () => {
      const org = await ctx.platform.get(`/private/admin/organizations/${orgId}/dossier`);
      ctx.expectStatus(org, 200, 'organization dossier');
      const user = await ctx.platform.get(`/private/admin/users/${userId}/dossier`);
      ctx.expectStatus(user, 200, 'user dossier');
    });

    await ctx.test('admin catalog moderation', async () => {
      const create = await ctx.ws.post('/public/catalog/admin/products', {
        name: tag(ctx.marker, 'Admin QA Product'),
        status: 'active',
        visibility: 'public',
      });
      const body = ctx.data(create, 'create product');
      productId = body?.id;
      ctx.expect(!!productId, 'product id missing', create);
      ctx.dbRow('catalog_products', productId);

      const patch = await ctx.platform.patch(`/private/admin/catalog/products/${productId}`, {
        visibility: 'restricted',
        is_featured: true,
      });
      const patched = ctx.data(patch, 'admin product patch');
      ctx.expect(patched.visibility === 'restricted', 'admin product not updated', patch);

      const list = await ctx.platform.get('/private/admin/catalog/products', {
        query: { q: ctx.marker, limit: 10 },
      });
      ctx.expectStatus(list, 200, 'admin catalog list');

      const del = await ctx.ws.del(`/public/catalog/admin/products/${productId}`);
      ctx.expectStatus(del, [200, 204], 'delete product');
      productId = null;
    });

    await ctx.test('feedback moderation', async () => {
      const create = await ctx.ws.post('/private/feedback', {
        title: tag(ctx.marker, 'Admin feedback'),
        description: 'QA admin moderation fixture',
        category: 'api_integrations',
        reporter_email: ctx.config.userEmail,
      });
      const body = ctx.data(create, 'create feedback');
      ctx.expect(!!body?.id, 'feedback id missing', create);
      ctx.dbRow('feedback_reports', body.id);

      const list = await ctx.platform.get('/private/admin/feedback', {
        query: { q: ctx.marker },
      });
      ctx.expectStatus(list, 200, 'admin feedback list');
      const patch = await ctx.platform.patch(`/private/admin/feedback/${body.id}`, {
        status: 'resolved',
        priority: 'normal',
        admin_notes: 'QA auto-resolution',
      });
      const patched = ctx.data(patch, 'feedback patch');
      ctx.expect(patched.status === 'resolved', 'feedback not resolved', patch);
    });

    await ctx.test('chat report moderation', async () => {
      const conversations = await ctx.ws.get('/private/chat/conversations');
      const first = Array.isArray(conversations.body) ? conversations.body[0] : null;
      const conversationId = first?.conversation_id || first?.conversation?.id || first?.id;
      if (!conversationId) {
        ctx.skip('chat report moderation', 'no conversation available');
        return;
      }
      // A previous failed run can leave a pending report behind; the API
      // refuses a second one per conversation, so close those first.
      const existing = await ctx.platform.get('/private/admin/chat-reports');
      const existingRows = Array.isArray(existing.body)
        ? existing.body
        : existing.body?.items || [];
      for (const row of existingRows) {
        if (row.conversation_id === conversationId && row.status === 'pending') {
          await ctx.platform.patch(`/private/admin/chat-reports/${row.id}`, {
            status: 'resolved',
            notes: 'QA cleanup of an earlier fixture',
          });
        }
      }
      const report = await ctx.ws.post(
        `/private/chat/conversations/${conversationId}/report`,
        { reason: 'spam', details: `${ctx.marker} admin moderation fixture` },
      );
      const body = ctx.data(report, 'create chat report');
      ctx.expect(!!body?.id, 'chat report id missing', report);
      ctx.dbRow('chat_reports', body.id);

      const list = await ctx.platform.get('/private/admin/chat-reports');
      ctx.expectStatus(list, 200, 'admin chat reports');
      const patch = await ctx.platform.patch(`/private/admin/chat-reports/${body.id}`, {
        status: 'resolved',
        notes: 'QA moderation',
      });
      const patched = ctx.data(patch, 'chat report patch');
      ctx.expect(patched.status === 'resolved', 'chat report not resolved', patch);
    });

    await ctx.test('admin organization write and audit trail', async () => {
      const dossier = await ctx.platform.get(`/private/admin/organizations/${orgId}/dossier`);
      ctx.expectStatus(dossier, 200, 'organization dossier');
      descriptionBefore = dossier.body?.organization?.description ?? null;
      const patchedText = tag(ctx.marker, 'admin audit write');
      const patch = await ctx.platform.patch(`/private/admin/organizations/${orgId}`, {
        description: patchedText,
      });
      const patched = ctx.data(patch, 'admin org patch');
      ctx.expect(patched.description === patchedText, 'organization not updated', patch);

      const logs = await ctx.platform.get('/private/admin/audit-logs', {
        query: { limit: 50 },
      });
      const entries = Array.isArray(logs.body) ? logs.body : logs.body?.items || [];
      ctx.expect(
        entries.some(
          (entry) =>
            entry.action === 'organization.admin_update' &&
            entry.resource_id === orgId,
        ),
        'admin write missing from audit log',
        logs,
      );

      const restore = await ctx.platform.patch(`/private/admin/organizations/${orgId}`, {
        description: descriptionBefore,
      });
      ctx.expectStatus(restore, 200, 'restore organization description');
      descriptionBefore = undefined;
    });

    await ctx.test('admin team rename', async () => {
      const create = await ctx.ws.post('/private/iam/teams', {
        name: tag(ctx.marker, 'Admin QA Team'),
      });
      const body = ctx.data(create, 'create team');
      teamId = body?.id;
      ctx.expect(!!teamId, 'team id missing', create);
      ctx.dbRow('iam_teams', teamId);

      const renamed = tag(ctx.marker, 'Admin Renamed Team');
      const patch = await ctx.platform.patch(`/private/admin/teams/${teamId}`, {
        name: renamed,
      });
      const patched = ctx.data(patch, 'admin team patch');
      ctx.expect(patched.name === renamed, 'team not renamed', patch);

      const del = await ctx.ws.del(`/private/iam/teams/${teamId}`);
      ctx.expectStatus(del, [200, 204], 'delete team');
      teamId = null;
    });

    await ctx.test('admin writes validate input', async () => {
      const user = await ctx.platform.patch(`/private/admin/users/${userId}`, {
        status: 'not-a-status',
      });
      ctx.expectStatus(user, 400, 'invalid user status');
      const override = await ctx.platform.post(
        `/private/admin/organizations/${orgId}/subscription-override`,
        { plan_id: 'not-a-plan' },
      );
      ctx.expectStatus(override, 400, 'invalid plan override');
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
      const write = await client.patch(`/private/admin/organizations/${orgId}`, {
        note: 'qa',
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
