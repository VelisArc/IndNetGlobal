import { productionConfigurationErrors } from './production-policy';

const baseline = () => ({
  NODE_ENV: 'production',
  JWT_SECRET: 'a'.repeat(48),
  JWT_REFRESH_SECRET: 'b'.repeat(48),
  DB_PASSWORD: 'configured',
});

describe('production configuration release gate', () => {
  it('accepts separate strong signing keys with PostgreSQL configuration', () => {
    expect(productionConfigurationErrors(baseline())).toEqual([]);
  });
  it('rejects unsafe database modes and reused signing keys without echoing values', () => {
    const env = { ...baseline(), USE_SQLITE: 'true', DB_SYNCHRONIZE: 'true' };
    env.JWT_REFRESH_SECRET = env.JWT_SECRET;
    const errors = productionConfigurationErrors(env).join('\n');
    expect(errors).toMatch(/must be different/);
    expect(errors).toMatch(/USE_SQLITE/);
    expect(errors).toMatch(/DB_SYNCHRONIZE/);
    expect(errors).not.toContain(env.JWT_SECRET);
  });
  it('rejects invalid timeout relationships, pool bounds and insecure origins', () => {
    const errors = productionConfigurationErrors({
      ...baseline(),
      DB_POOL_MIN: '50',
      DB_POOL_SIZE: '2',
      CORS_ORIGINS: 'http://example.com',
      HTTP_HEADERS_TIMEOUT_MS: '1000',
    });
    expect(errors.join(' ')).toMatch(/DB_POOL_MIN/);
    expect(errors.join(' ')).toMatch(/HTTPS/);
    expect(errors.join(' ')).toMatch(/must exceed/);
  });
  it('rejects weak or ambiguous database TLS modes', () => {
    const errors = productionConfigurationErrors({
      ...baseline(),
      DATABASE_URL: 'postgres://user:password@db/app?sslmode=disable&sslmode=require',
    }).join(' ');
    expect(errors).toMatch(/sslmode at most once/);
    expect(errors).toMatch(/must require TLS/);
    expect(errors).not.toContain('password');
    expect(productionConfigurationErrors({
      ...baseline(),
      DATABASE_URL: 'postgres://user:password@db/app?sslmode=verify-full',
    })).toEqual([]);
  });

  it('permits local PostgreSQL transport while requiring TLS for remote hosts', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      expect(productionConfigurationErrors({
        ...baseline(), DATABASE_URL: `postgres://user:password@${host}/app?sslmode=disable`,
      })).toEqual([]);
    }
    expect(productionConfigurationErrors({ ...baseline(),
      DATABASE_URL: 'postgres://user:password@localhost/app?sslmode=disable&host=db.example',
    }).join(' ')).toMatch(/must not override its host/);
    for (const mode of ['disable', 'allow', 'prefer', 'no-verify']) {
      expect(productionConfigurationErrors({
        ...baseline(), DATABASE_URL: `postgres://user:password@db.example/app?sslmode=${mode}`,
      }).join(' ')).toMatch(/must require TLS/);
    }
  });
});
