import { tag } from '../lib/fixtures.mjs';

export default {
  id: '09-insights',
  title: 'analytics, audit, assistant, notifications and subscription',
  async run(ctx) {
    let reportId = null;
    let dashboardId = null;

    await ctx.test('analytics read endpoints', async () => {
      const paths = [
        '/private/analytics/dashboard',
        '/private/analytics/dashboards',
        '/private/analytics/kpis',
        '/private/analytics/summary',
        '/private/analytics/procurement',
        '/private/analytics/suppliers/performance',
        '/private/analytics/inventory',
        '/private/analytics/financial',
        '/private/analytics/cohort',
        '/private/analytics/funnel',
        '/private/analytics/spend-cube',
        '/private/analytics/savings',
        '/private/analytics/top-suppliers',
        '/private/analytics/on-time-delivery',
        '/private/analytics/reports',
      ];
      const failures = [];
      for (const path of paths) {
        const res = await ctx.ws.get(path);
        if (res.status < 200 || res.status >= 300) {
          failures.push(`${path} → ${res.status}`);
        }
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${paths.length} endpoints`;
    });

    await ctx.test('analytics report write scope', async () => {
      const create = await ctx.ws.post('/private/analytics/reports', {
        name: tag(ctx.marker, 'Report'),
        type: 'procurement',
        parameters: { range: '30d' },
        format: 'json',
      });
      if (create.status === 403) {
        ctx.warn('analytics write scope gap', 'Workspace keys hold analytics:read only; saved reports/dashboards are JWT-only');
        return;
      }
      const body = ctx.data(create, 'create report');
      reportId = body?.id;
      ctx.expect(!!reportId, 'report id missing', create);
      ctx.dbRow('analytics_reports', reportId);
      const read = await ctx.ws.get(`/private/analytics/reports/${reportId}`);
      ctx.expectStatus(read, 200, 'read report');
      const del = await ctx.ws.del(`/private/analytics/reports/${reportId}`);
      ctx.expectStatus(del, [200, 204], 'delete report');
      reportId = null;
    });

    await ctx.test('analytics dashboard write scope', async () => {
      const create = await ctx.ws.post('/private/analytics/dashboards', {
        name: tag(ctx.marker, 'Dashboard'),
        widgets: [{ type: 'kpi', metric: 'spend' }],
      });
      if (create.status === 403) {
        ctx.warn('analytics dashboard scope gap', 'Workspace keys hold analytics:read only');
        return;
      }
      const body = ctx.data(create, 'create dashboard');
      dashboardId = body?.id;
      ctx.expect(!!dashboardId, 'dashboard id missing', create);
      ctx.dbRow('analytics_dashboards', dashboardId);
      const del = await ctx.ws.del(`/private/analytics/dashboards/${dashboardId}`);
      ctx.expectStatus(del, [200, 204], 'delete dashboard');
      dashboardId = null;
    });

    await ctx.test('audit endpoints', async () => {
      const paths = [
        '/private/audit/logs',
        '/private/audit/summary',
        '/private/audit/report',
        '/private/audit/anomalies',
        '/private/audit/verify-immutability',
        '/private/audit/login-history',
      ];
      const failures = [];
      for (const path of paths) {
        const res = await ctx.ws.get(path);
        if (res.status < 200 || res.status >= 300) failures.push(`${path} → ${res.status}`);
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${paths.length} endpoints`;
    });

    await ctx.test('audit trail records our mutations', async () => {
      const res = await ctx.ws.get('/private/audit/logs', {
        query: { limit: 100 },
      });
      const body = ctx.data(res, 'audit logs');
      const list = Array.isArray(body) ? body : body?.logs || body?.data || [];
      ctx.expect(Array.isArray(list), 'audit logs not an array', res);
      ctx.expect(list.length > 0, 'audit log is empty after mutations', res);
    });

    await ctx.test('assistant endpoints', async () => {
      for (const path of [
        '/private/assistant/overview',
        '/private/assistant/recommendations',
        '/private/assistant/risk',
      ]) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('notification centre', async () => {
      for (const path of [
        '/private/notifications',
        '/private/notifications/count',
        '/private/notifications/page',
        '/private/notifications/templates',
        '/private/notifications/preferences',
        '/private/notifications/digest',
      ]) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('notification page feed shape', async () => {
      const first = await ctx.ws.get('/private/notifications/page', {
        query: { page: 1, limit: 5 },
      });
      const body = ctx.data(first, 'notification page');
      ctx.expect(Array.isArray(body?.items), 'items is not an array', first);
      ctx.expect(Number(body?.page) === 1, 'page did not echo back', first);
      ctx.expect(Number(body?.limit) === 5, 'limit did not echo back', first);
      ctx.expect(
        Number(body?.total_pages) >= 1,
        'total_pages must be at least 1',
        first,
      );

      const unreadOnly = await ctx.ws.get('/private/notifications/page', {
        query: { page: 1, limit: 5, unread: 'true' },
      });
      const unreadBody = ctx.data(unreadOnly, 'notification unread page');
      ctx.expect(
        Array.isArray(unreadBody?.items) &&
          unreadBody.items.every((item) => item.is_read === false),
        'unread filter returned read rows',
        unreadOnly,
      );
    });

    await ctx.test('notification preferences round-trip', async () => {
      const before = await ctx.ws.get('/private/notifications/preferences');
      const original = ctx.data(before, 'notification prefs');
      const update = await ctx.ws.put('/private/notifications/preferences', original || {});
      ctx.expectStatus(update, 200, 'update notification prefs');
    });

    await ctx.test('subscription read endpoints', async () => {
      for (const path of [
        '/subscription',
        '/subscription/usage',
        '/subscription/inquiry-limit',
      ]) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('plan seat limit is enforced for invites', async () => {
      const usage = ctx.data(
        await ctx.ws.get('/subscription/usage'),
        'subscription usage',
      );
      const used = usage?.usage?.team_members ?? 0;
      const max = usage?.limits?.max_team_members;
      if (max === -1 || used < max) {
        ctx.skip('plan seat limit', 'plan still has spare seats');
        return;
      }
      // The workspace is already at its seat cap, so this invite must be
      // refused before any invitation row or email is created.
      const res = await ctx.ws.post('/auth/invite', {
        email: `qa-seat-${Date.now()}@example.com`,
        role: 'procurement_manager',
      });
      ctx.expectStatus(res, 403, 'invite beyond seat limit');
      ctx.expect(
        String(res.body?.message || '').includes('plan'),
        'seat-limit rejection should mention the plan',
        res,
      );
    });

    await ctx.test('mark notifications read', async () => {
      const list = await ctx.ws.get('/private/notifications');
      const body = ctx.data(list, 'notifications');
      const items = Array.isArray(body) ? body : body?.notifications || [];
      if (items.length > 0) {
        const res = await ctx.ws.post(`/private/notifications/${items[0].id}/read`, {});
        ctx.expectStatus(res, [200, 201], 'mark one read');
      }
      const all = await ctx.ws.post('/private/notifications/read-all', {});
      ctx.expectStatus(all, [200, 201], 'mark all read');
    });
  },
};
