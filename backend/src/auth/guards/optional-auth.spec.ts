import { JwtAuthGuard } from './jwt-auth.guard';
import { OPTIONAL_AUTH_KEY } from '../decorators/public.decorator';

describe('optional authentication', () => {
  const context = (headers: Record<string, string>) => ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  }) as any;
  const reflector = { getAllAndOverride: jest.fn((key: string) => key === OPTIONAL_AUTH_KEY) };
  const jwt = { verifyAccessToken: jest.fn(() => { throw new Error('invalid'); }) };
  const guard = new JwtAuthGuard(reflector as any, jwt as any, {} as any, {} as any, {} as any, {} as any, {} as any);

  it('allows an anonymous request only on an optional route', async () => {
    await expect(guard.canActivate(context({}))).resolves.toBe(true);
    const required = new JwtAuthGuard({ getAllAndOverride: () => false } as any, jwt as any,
      {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(required.canActivate(context({}))).rejects.toThrow('Missing bearer token');
  });

  it('rejects invalid supplied credentials instead of treating them as anonymous', async () => {
    await expect(guard.canActivate(context({ authorization: 'Bearer invalid' }))).rejects.toThrow();
    expect(jwt.verifyAccessToken).toHaveBeenCalledWith('invalid');
  });
});
