import { ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { invalidateOrganizationKind } from './personal-access';

describe('workspace API key company access', () => {
  const orgId = 'workspace-key-company-test';
  afterEach(() => invalidateOrganizationKind(orgId));

  function authenticate(profile: object | null) {
    const user = { id: 'owner', role: 'owner', status: 'active', organization_id: orgId };
    const key = { id: 'key', owner_user_id: user.id, key_scope: 'workspace', organization_id: orgId };
    const guard = new JwtAuthGuard(
      { getAllAndOverride: () => false } as any, {} as any, {} as any,
      { findOne: async () => user } as any,
      { createQueryBuilder: () => ({ addSelect() { return this; }, where() { return this; }, getOne: async () => key }), update: async () => undefined } as any,
      { findOne: async () => ({ id: orgId, type: 'manufacturer', status: 'active' }) } as any,
      { findOne: async () => profile } as any,
    );
    const request = { headers: { 'x-api-key': 'secret' }, method: 'GET', path: '/api/v1/auth/me' };
    return guard.canActivate({ getHandler: () => ({}), getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => request }) } as any);
  }

  it('rejects incomplete company profiles even for owners on identity routes', async () => {
    await expect(authenticate({ company_name: 'Acme' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows legacy companies without a profile', async () => {
    await expect(authenticate(null)).resolves.toBe(true);
  });
});
