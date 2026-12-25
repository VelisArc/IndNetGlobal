import { JwtAuthGuard } from './jwt-auth.guard';

describe('account credential version', () => {
  function guardFor(version: number, tokenVersion?: number) {
    const user = { id: 'user', organization_id: 'org', role: 'owner', status: 'active', credential_version: version };
    const guard = new JwtAuthGuard(
      { getAllAndOverride: () => false } as any,
      { verifyAccessToken: () => ({ sub: 'user', organization_id: 'org', credential_version: tokenVersion, session_id: 'session' }) } as any,
      { validateSession: async () => true } as any,
      { findOne: async () => user } as any, {} as any, {} as any, {} as any,
    );
    const request = { headers: { authorization: 'Bearer token' }, method: 'GET', path: '/api/v1/private/test' };
    const context = { getHandler: () => ({}), getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => request }) } as any;
    return guard.canActivate(context);
  }
  it('accepts legacy credentials only before the first lifecycle change', async () => {
    await expect(guardFor(1)).resolves.toBe(true);
    await expect(guardFor(2)).rejects.toThrow('Account credentials have been revoked');
    await expect(guardFor(2, 1)).rejects.toThrow('Account credentials have been revoked');
    await expect(guardFor(2, 2)).resolves.toBe(true);
  });
});
