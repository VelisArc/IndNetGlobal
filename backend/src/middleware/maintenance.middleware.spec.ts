describe('MaintenanceMiddleware', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.resetModules();
  });

  function loadMiddleware() {
    // app.config freezes maintenance mode at import time, so reset modules and
    // set the flag before requiring either module.
    jest.resetModules();

    const { MaintenanceMiddleware } = require('./maintenance.middleware');
    return new MaintenanceMiddleware() as {
      use: (req: any, res: any, next: () => void) => void;
    };
  }

  function createResponse() {
    const res: any = {
      statusCode: 200,
      body: null,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(body: any) {
        this.body = body;
        return this;
      },
    };
    return res;
  }

  it('lets requests through when maintenance mode is disabled', () => {
    process.env.MAINTENANCE_MODE = 'false';
    const middleware = loadMiddleware();
    const next = jest.fn();
    middleware.use(
      { path: '/api/v1/foo', headers: {}, ip: '1.2.3.4' } as any,
      createResponse(),
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('returns 503 for API traffic when maintenance mode is enabled', () => {
    process.env.MAINTENANCE_MODE = 'true';
    const middleware = loadMiddleware();
    const next = jest.fn();
    const res = createResponse();
    middleware.use(
      { path: '/api/v1/foo', headers: {}, ip: '1.2.3.4', body: {} } as any,
      res,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body?.error).toBe('Service Unavailable');
  });

  it('keeps health probes reachable during maintenance', () => {
    process.env.MAINTENANCE_MODE = 'true';
    const middleware = loadMiddleware();
    for (const path of ['/healthz', '/readyz', '/', '/api/docs']) {
      const next = jest.fn();
      middleware.use(
        { path, headers: {}, ip: '1.2.3.4', body: {} } as any,
        createResponse(),
        next,
      );
      expect(next).toHaveBeenCalled();
    }
  });

  it('does not allow an email setting to bypass maintenance mode', () => {
    process.env.MAINTENANCE_MODE = 'true';
    process.env.ADMIN_EMAIL = 'admin@example.com';
    const middleware = loadMiddleware();
    const next = jest.fn();
    const res = createResponse();
    middleware.use(
      {
        path: '/api/v1/auth/login',
        headers: {},
        ip: '1.2.3.4',
        body: { email: 'Admin@Example.com' },
      } as any,
      res,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
  });
});
