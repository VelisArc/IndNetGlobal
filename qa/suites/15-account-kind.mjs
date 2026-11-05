const ZERO = '00000000-0000-4000-8000-000000000000';

/**
 * Account-kind boundary: a personal workspace may only reach personal modules;
 * every company module must answer 403 regardless of role or API-key scopes.
 * When the configured workspace is a company, the same sample must be open.
 */
export default {
  id: '15-account-kind',
  title: 'personal vs company module access boundary',
  requires: 'workspace',
  async run(ctx) {
    const identity = await ctx.ws.get(
      `/public/orgs/${encodeURIComponent(ctx.config.orgId)}/identity`,
      { retry: 1 },
    );
    ctx.expectStatus(identity, 200, 'workspace identity');
    const kind = identity.body?.kind === 'company' ? 'company' : 'personal';

    const personalReads = [
      '/inquiries?as=buyer',
      '/private/iam/product-connections',
      '/private/favorites',
      '/private/notifications/count',
      '/me/profile/setup-status',
      '/subscription',
      '/private/chat/unread',
      '/private/iam/connections',
      '/private/iam/organizations/my/coordinates',
      '/private/iam/users/me',
      '/private/procurement/suppliers',
      '/private/procurement/quotes',
      '/private/disputes',
    ];

    const companyReads = [
      '/private/procurement/blueprints',
      '/private/procurement/approvals',
      '/private/procurement/purchase-orders',
      '/private/inventory/items',
      '/private/shipments',
      '/private/documents',
      '/private/analytics/dashboard',
      '/private/audit/logs',
      '/private/payment/aging-report',
      '/private/iam/teams',
      '/private/iam/users',
      '/private/api-keys',
    ];

    await ctx.test('personal module reads stay open', async () => {
      // These endpoints are the personal account's own workspace: profile,
      // favourites, chat, notifications, sent inquiries and read-only quote
      // visibility. They must stay reachable for companies too, so the same
      // list runs on both account kinds.
      const failures = [];
      for (const path of personalReads) {
        const res = await ctx.ws.get(path);
        if (res.status !== 200) failures.push(`${path} → ${res.status}`);
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${personalReads.length} shared endpoints (${kind})`;
    });

    await ctx.test('company modules are denied for personal accounts', async () => {
      if (kind === 'company') {
        ctx.skip('company module denial', 'workspace is a company');
        return;
      }
      const failures = [];
      for (const path of companyReads) {
        const res = await ctx.ws.get(path);
        if (res.status !== 403) failures.push(`${path} → ${res.status}`);
      }
      const writes = await Promise.all([
        ctx.ws.post('/private/iam/connections', { receiver_org_id: ZERO }),
        ctx.ws.post('/private/procurement/blueprints', {}),
        ctx.ws.put(`/private/procurement/blueprints/${ZERO}`, {}),
      ]);
      writes.forEach((res, index) => {
        if (res.status !== 403) failures.push(`write ${index + 1} → ${res.status}`);
      });
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${companyReads.length} reads + ${writes.length} writes denied`;
    });

    await ctx.test('both configured workspaces resolve an account kind', async () => {
      const checks = [
        ['primary', ctx.ws, ctx.config.orgId],
        ['supplier', ctx.supplier, ctx.config.supplierOrgId],
      ].filter(([, client, org]) => client && org);
      const failures = [];
      for (const [label, client, org] of checks) {
        const res = await client.get(
          `/public/orgs/${encodeURIComponent(org)}/identity`,
        );
        if (res.status !== 200) {
          failures.push(`${label} identity ${res.status}`);
          continue;
        }
        const resolved = res.body?.kind;
        if (!['personal', 'company'].includes(resolved)) {
          failures.push(`${label} kind ${resolved}`);
        }
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return `${checks.length} workspaces`;
    });

    await ctx.test('company modules remain open for a company workspace', async () => {
      const client = kind === 'company' ? ctx.ws : ctx.supplier;
      if (!client) {
        ctx.skip('company module access', 'no company workspace configured');
        return;
      }
      const failures = [];
      for (const path of ['/private/analytics/dashboard', '/private/notifications/count', '/private/iam/users/me']) {
        const res = await client.get(path);
        if (res.status !== 200) failures.push(`${path} → ${res.status}`);
      }
      ctx.expect(failures.length === 0, failures.join(' | '));
      return 'company workspace reachable';
    });
  },
};
