describe('MaintenanceGuard', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.resetModules();
  });

  function loadGuard(flagEnabled: boolean) {
    jest.resetModules();
    const { MaintenanceGuard } = require('./maintenance.guard');
    const flags = {
      isEnabled: jest.fn().mockResolvedValue(flagEnabled),
    };
    return {
      guard: new MaintenanceGuard(flags as any),
      flags,
    };
  }

  function context(path: string) {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ path, headers: {}, ip: '1.2.3.4' }),
      }),
    } as any;
  }

  async function expectBlocked(guard: any, path: string) {
    try {
      await guard.canActivate(context(path));
    } catch (error: any) {
      expect(error?.getStatus?.()).toBe(503);
      return;
    }
    throw new Error(`Expected ${path} to be blocked by maintenance mode`);
  }

  it('allows traffic when both the env switch and the flag are off', async () => {
    process.env.MAINTENANCE_MODE = 'false';
    const { guard } = loadGuard(false);
    await expect(
      guard.canActivate(context('/api/v1/public/catalog/products')),
    ).resolves.toBe(true);
  });

  it('returns 503 for public API traffic when the live flag is enabled', async () => {
    process.env.MAINTENANCE_MODE = 'false';
    const { guard } = loadGuard(true);
    await expectBlocked(guard, '/api/v1/public/catalog/products');
  });

  it('returns 503 for API traffic when the env switch is enabled', async () => {
    process.env.MAINTENANCE_MODE = 'true';
    const { guard, flags } = loadGuard(false);
    await expectBlocked(guard, '/api/v1/private/iam/connections');
    expect(flags.isEnabled).not.toHaveBeenCalled();
  });

  it('keeps health probes, docs, uploads and the root reachable', async () => {
    process.env.MAINTENANCE_MODE = 'true';
    const { guard } = loadGuard(true);
    for (const path of [
      '/healthz',
      '/readyz',
      '/',
      '/api/docs',
      '/uploads/logo.png',
    ]) {
      await expect(guard.canActivate(context(path))).resolves.toBe(true);
    }
  });

  it('keeps auth, admin and webhook routes reachable so operators can recover', async () => {
    process.env.MAINTENANCE_MODE = 'true';
    const { guard } = loadGuard(true);
    for (const path of [
      '/api/v1/auth/login',
      '/api/v1/private/admin/feature-flags',
      '/api/v1/webhooks/razorpay',
    ]) {
      await expect(guard.canActivate(context(path))).resolves.toBe(true);
    }
  });

  it('does not allow an email setting to bypass maintenance mode', async () => {
    process.env.MAINTENANCE_MODE = 'true';
    process.env.ADMIN_EMAIL = 'admin@example.com';
    const { guard } = loadGuard(true);
    await expectBlocked(guard, '/api/v1/public/catalog');
  });

  it('fails open when the flag store is unavailable', async () => {
    process.env.MAINTENANCE_MODE = 'false';
    jest.resetModules();
    const { MaintenanceGuard } = require('./maintenance.guard');
    const guard = new MaintenanceGuard({
      isEnabled: jest.fn().mockRejectedValue(new Error('db down')),
    } as any);
    await expect(
      guard.canActivate(context('/api/v1/public/catalog')),
    ).resolves.toBe(true);
  });
});
