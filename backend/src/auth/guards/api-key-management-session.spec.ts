import { ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('API key management authentication', () => {
  it.each(['/api/v1/private/api-keys', '/api/v1/private/admin/api-keys/id/rotate'])(
    'rejects API key credentials on %s before accessing storage', async path => {
      const guard = Object.create(JwtAuthGuard.prototype) as JwtAuthGuard;
      (guard as any).reflector = { getAllAndOverride: () => false };
      const context = {
        getHandler: () => undefined, getClass: () => undefined,
        switchToHttp: () => ({ getRequest: () => ({ path, headers: { 'x-api-key': 'test' } }) }),
      };
      await expect(guard.canActivate(context as any)).rejects.toBeInstanceOf(ForbiddenException);
    },
  );
});

describe('Account privacy authentication', () => {
  it.each([
    '/api/v1/auth/gdpr/export',
    '/api/v1/auth/gdpr/export/records/chat-messages',
    '/api/v1/auth/gdpr/delete',
    '/api/v1/auth/account/delete/confirm',
  ])('rejects API key credentials on %s before accessing storage', async path => {
    const guard = Object.create(JwtAuthGuard.prototype) as JwtAuthGuard;
    (guard as any).reflector = { getAllAndOverride: () => false };
    const context = {
      getHandler: () => undefined, getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ path, headers: { 'x-api-key': 'test' } }) }),
    };
    await expect(guard.canActivate(context as any)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
