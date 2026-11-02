import { tag } from '../lib/fixtures.mjs';

const PLATFORM_ORG = '00000000-0000-4000-8000-000000000001';

export default {
  id: '10-account',
  title: 'account, teams, preferences, coordinates and connections',
  async run(ctx) {
    let teamId = null;
    let connectionId = null;
    let originalCoords = null;

    ctx.cleanup('delete QA team and connection', async () => {
      if (teamId) await ctx.ws.del(`/private/iam/teams/${teamId}`);
      if (connectionId) await ctx.ws.del(`/private/iam/connections/${connectionId}`);
    });
    ctx.cleanup('restore organization coordinates', async () => {
      if (originalCoords?.latitude != null && originalCoords?.longitude != null) {
        await ctx.ws.put('/private/iam/organizations/my/coordinates', originalCoords);
      }
    });

    await ctx.test('account identity and user directory', async () => {
      const me = await ctx.ws.get('/private/iam/users/me');
      const meBody = ctx.data(me, 'users/me');
      ctx.expect(!!meBody.id, 'users/me id missing', me);
      const list = await ctx.ws.get('/private/iam/users');
      const listBody = ctx.data(list, 'users list');
      const users = Array.isArray(listBody) ? listBody : listBody?.users || [];
      ctx.expect(users.some((user) => user.id === meBody.id), 'current user missing from directory', list);
      return `${users.length} users`;
    });

    await ctx.test('permission introspection', async () => {
      const me = await ctx.ws.get('/private/iam/users/me');
      const id = me.body?.id;
      const permissions = await ctx.ws.get(`/private/iam/users/${id}/permissions`);
      const body = ctx.data(permissions, 'permissions');
      ctx.expect(Array.isArray(body?.permissions), 'permissions not an array', permissions);
      const check = await ctx.ws.get(`/private/iam/users/${id}/has-permission`, {
        query: { permission: 'products:read' },
      });
      ctx.expectStatus(check, 200, 'has-permission');
    });

    await ctx.test('company registration requires every identity field', async () => {
      const setup = await ctx.ws.get('/me/profile/setup-status');
      ctx.expectStatus(setup, 200, 'profile setup status');
      const body = ctx.data(setup, 'profile setup');
      if (body?.is_complete) {
        ctx.skip(
          'company registration guard',
          'workspace company profile is already complete',
        );
        return;
      }
      const res = await ctx.ws.put('/me/profile', {
        company_name: tag(ctx.marker, 'Incomplete Co'),
      });
      ctx.expectStatus(res, 400, 'incomplete company registration');
      const message = String(res.body?.message || '');
      ctx.expect(
        message.toLowerCase().includes('complete all required'),
        'incomplete registration did not explain the missing fields',
        res,
      );
      const after = await ctx.ws.get('/me/profile/setup-status');
      const afterBody = ctx.data(after, 'profile setup after refusal');
      ctx.expect(
        afterBody?.is_complete === false,
        'incomplete save registered the company anyway',
        after,
      );
    });

    await ctx.test('team lifecycle', async () => {
      const create = await ctx.ws.post('/private/iam/teams', {
        name: tag(ctx.marker, 'QA Team'),
        description: 'QA automation fixture',
      });
      const body = ctx.data(create, 'create team');
      teamId = body?.id;
      ctx.expect(!!teamId, 'team id missing', create);
      ctx.dbRow('iam_teams', teamId);

      const read = await ctx.ws.get(`/private/iam/teams/${teamId}`, { retry: 1 });
      ctx.expectStatus(read, 200, 'read team');
      const update = await ctx.ws.put(`/private/iam/teams/${teamId}`, {
        description: 'QA automation fixture updated',
      });
      ctx.expectStatus(update, 200, 'update team');
      const del = await ctx.ws.del(`/private/iam/teams/${teamId}`);
      ctx.expectStatus(del, [200, 204], 'delete team');
      teamId = null;
    });

    await ctx.test('workspace preferences round-trip', async () => {
      const before = await ctx.ws.get('/private/settings/preferences');
      const original = ctx.data(before, 'preferences');
      const update = await ctx.ws.post('/private/settings/preferences', original || {});
      ctx.expectStatus(update, [200, 201], 'update preferences');
      const after = await ctx.ws.get('/private/settings/preferences');
      ctx.expectStatus(after, 200, 're-read preferences');
    });

    await ctx.test('organization coordinates and nearby', async () => {
      const before = await ctx.ws.get('/private/iam/organizations/my/coordinates');
      originalCoords = ctx.data(before, 'coordinates');
      const update = await ctx.ws.put('/private/iam/organizations/my/coordinates', {
        latitude: 19.076,
        longitude: 72.8777,
      });
      ctx.expectStatus(update, [200, 201], 'update coordinates');
      const nearby = await ctx.ws.get('/private/iam/organizations/nearby', {
        query: { lat: 19.076, lng: 72.8777, radius: 100 },
      });
      ctx.expectStatus(nearby, 200, 'nearby organizations');
    });

    await ctx.test('connection directory reads', async () => {
      for (const path of [
        '/private/iam/connections',
        '/private/iam/connections/suggestions',
        '/private/iam/connections/map',
      ]) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
      }
    });

    await ctx.test('connection invite honours the company-profile guard', async () => {
      // Clear any earlier request to the platform org so the guard is what
      // decides the outcome, not a leftover "already pending" conflict.
      const existing = await ctx.ws.get('/private/iam/connections');
      const listBody = ctx.data(existing, 'connections');
      const rows = Array.isArray(listBody) ? listBody : listBody?.connections || [];
      for (const row of rows) {
        if (`${row.sender_org_id}${row.receiver_org_id}`.includes(PLATFORM_ORG)) {
          await ctx.ws.del(`/private/iam/connections/${row.id}`);
        }
      }
      const setup = await ctx.ws.get('/me/profile/setup-status');
      const hasCompanyProfile = Boolean(
        ctx.data(setup, 'profile setup')?.is_complete,
      );
      const invite = await ctx.ws.post('/private/iam/connections', {
        receiver_org_id: PLATFORM_ORG,
      });
      if (
        invite.status === 404 &&
        String(invite.body?.message || '').includes('Target organization not found')
      ) {
        // The platform organisation exists in production but not in a
        // disposable local/CI database. The 404 is the expected answer for a
        // missing receiver, so do not report it as a guard failure.
        ctx.warn(
          'connection invite',
          'Platform organisation is not present in this database',
        );
        return;
      }
      if (hasCompanyProfile) {
        // A company workspace may legitimately send a request; clean it up.
        ctx.expectStatus(invite, [200, 201], 'connection invite');
        connectionId = ctx.data(invite, 'connection invite')?.id ?? null;
      } else {
        // Personal accounts are refused until a company profile exists.
        ctx.expectStatus(invite, 400, 'connection invite');
        ctx.warn(
          'connection invite',
          'Blocked because the QA workspace has no company profile',
        );
      }
    });

    await ctx.test('connection status for a non-connected org', async () => {
      const status = await ctx.ws.get(`/private/iam/connections/status/${PLATFORM_ORG}`);
      ctx.expectStatus(status, [200, 404], 'connection status');
    });
  },
};
