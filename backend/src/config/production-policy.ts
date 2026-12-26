import { isIP } from 'node:net';

/** Shared boot/deployment policy. Errors identify settings, never their values. */
export function productionConfigurationErrors(
  env: NodeJS.ProcessEnv,
): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const errors: string[] = [];
  for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    const secret = env[key] || '';
    if (
      secret.length < 32 ||
      /dev-only|changeme|change-me|your-secret|example-secret/i.test(secret)
    )
      errors.push(
        `${key} must contain at least 32 characters and must not use a development placeholder`,
      );
  }
  if (env.JWT_SECRET && env.JWT_SECRET === env.JWT_REFRESH_SECRET)
    errors.push('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  if (env.USE_SQLITE === 'true')
    errors.push('Production requires PostgreSQL; USE_SQLITE must be false');
  if (env.DB_SYNCHRONIZE === 'true')
    errors.push(
      'DB_SYNCHRONIZE must be false in production; use reviewed migrations',
    );
  if (!env.DATABASE_URL && !env.DB_PASSWORD)
    errors.push('DATABASE_URL or DB_PASSWORD is required');
  if (env.DATABASE_URL) {
    try {
      const url = new URL(env.DATABASE_URL);
      if (
        !['postgres:', 'postgresql:'].includes(url.protocol) ||
        !url.hostname ||
        !url.pathname.slice(1)
      )
        errors.push(
          'DATABASE_URL must identify a PostgreSQL host and database',
        );
      const sslModes = url.searchParams.getAll('sslmode');
      // The primary deployment backs up a loopback PostgreSQL instance on the
      // same VM. Never permit a query parameter to redirect a loopback URL.
      const hostOverride = [...url.searchParams.keys()].some((key) =>
        ['host', 'hostaddr', 'service'].includes(key.toLowerCase()),
      );
      if (hostOverride) errors.push('DATABASE_URL must not override its host in query parameters');
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase()) && !hostOverride;
      if (sslModes.length > 1)
        errors.push('DATABASE_URL must specify sslmode at most once');
      if (sslModes.some((mode) => !['require', 'verify-ca', 'verify-full'].includes(mode.toLowerCase()) &&
          !(loopback && mode.toLowerCase() === 'disable')))
        errors.push(
          'DATABASE_URL sslmode must require TLS or certificate verification except on loopback',
        );
    } catch {
      errors.push('DATABASE_URL is invalid');
    }
  }
  const integer = (key: string, minimum: number, maximum: number) => {
    if (env[key] === undefined) return;
    const value = Number(env[key]);
    if (
      !/^\d+$/.test(env[key] || '') ||
      !Number.isInteger(value) ||
      value < minimum ||
      value > maximum
    )
      errors.push(`${key} must be an integer from ${minimum} to ${maximum}`);
  };
  integer('PORT', 1, 65535);
  if (env.BIND_HOST && !isIP(env.BIND_HOST))
    errors.push('BIND_HOST must be an IPv4 or IPv6 address');
  integer('DB_PORT', 1, 65535);
  integer('DB_POOL_SIZE', 1, 100);
  integer('DB_POOL_MIN', 0, 100);
  integer('TRUST_PROXY_HOPS', 0, 10);
  integer('HTTP_KEEP_ALIVE_TIMEOUT_MS', 1000, 600000);
  integer('HTTP_HEADERS_TIMEOUT_MS', 1000, 600000);
  integer('HTTP_REQUEST_TIMEOUT_MS', 1000, 600000);
  integer('SHUTDOWN_DRAIN_MS', 0, 10000);
  if (Number(env.DB_POOL_MIN || 2) > Number(env.DB_POOL_SIZE || 30))
    errors.push('DB_POOL_MIN cannot exceed DB_POOL_SIZE');
  if (
    Number(env.HTTP_HEADERS_TIMEOUT_MS || 66000) <=
    Number(env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 65000)
  )
    errors.push(
      'HTTP_HEADERS_TIMEOUT_MS must exceed HTTP_KEEP_ALIVE_TIMEOUT_MS',
    );
  for (const origin of (env.CORS_ORIGINS || env.CORS_ORIGIN || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)) {
    try {
      const url = new URL(origin);
      if (url.protocol !== 'https:' || url.origin !== origin)
        errors.push(
          'Production CORS_ORIGINS entries must be HTTPS origins without paths',
        );
    } catch {
      errors.push('CORS_ORIGINS contains an invalid origin');
    }
  }
  return errors;
}

export function assertProductionConfiguration(env: NodeJS.ProcessEnv): void {
  const errors = productionConfigurationErrors(env);
  if (errors.length)
    throw new Error(`Production configuration rejected:\n${errors.join('\n')}`);
}
