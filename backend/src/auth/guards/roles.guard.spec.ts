import { ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const context = (role?: string) => ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  }) as any;
  const guardFor = (roles: string[]) =>
    new RolesGuard({ getAllAndOverride: () => roles } as any);

  it('requires an authenticated user when roles are declared', () => {
    expect(() => guardFor(['platform_admin']).canActivate(context())).toThrow(ForbiddenException);
  });

  it('denies a viewer access to an administrative mutation', () => {
    expect(() => guardFor(['platform_admin']).canActivate(context('platform_viewer')))
      .toThrow(ForbiddenException);
  });

  it('honors owner aliases and workspace administrator aliases', () => {
    expect(guardFor(['org_admin']).canActivate(context('workspace_owner'))).toBe(true);
    expect(guardFor(['org_admin']).canActivate(context('super_admin'))).toBe(true);
    expect(guardFor(['platform_admin']).canActivate(context('owner'))).toBe(true);
  });

  it('leaves routes without a role restriction to the authentication guard', () => {
    expect(guardFor([]).canActivate(context())).toBe(true);
  });
});
