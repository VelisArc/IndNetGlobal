#!/usr/bin/env node
// Loads only the explicitly selected runtime file. Never print settings/secrets.
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const repoBackend = resolve(__dirname, '../backend');
const backend = existsSync(resolve(repoBackend, 'dist/config/production-policy.js'))
  ? repoBackend
  : resolve(__dirname, '..');
const dotenv = require(resolve(backend, 'node_modules/dotenv'));
const { assertProductionConfiguration } = require(resolve(backend, 'dist/config/production-policy.js'));
const file = process.argv[2];
if (!file) throw new Error('Usage: node scripts/check-production-config.cjs /absolute/runtime/.env');
let parsed;
try {
  parsed = dotenv.parse(readFileSync(resolve(file), 'utf8'));
} catch {
  throw new Error('The selected runtime environment file cannot be read');
}
try {
  // Validate the target file in isolation so pre-set shell variables cannot shadow it.
  const runtimeEnv = { ...parsed, NODE_ENV: 'production' };
  assertProductionConfiguration(runtimeEnv);
  if (process.argv.includes('--local-backup-target')) {
    const url = runtimeEnv.DATABASE_URL ? new URL(runtimeEnv.DATABASE_URL) : undefined;
    const host = url?.hostname || runtimeEnv.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host))
      throw new Error('Primary deployment requires a local PostgreSQL backup target; configure a separate deployment procedure for remote databases');
    const port = url?.port || runtimeEnv.DB_PORT || '5432';
    if (!/^\d{1,5}$/.test(String(port)) || Number(port) < 1 || Number(port) > 65535)
      throw new Error('Unsupported local PostgreSQL port');
    const database = url ? decodeURIComponent(url.pathname.slice(1)) : runtimeEnv.DB_NAME || 'indnetglobal';
    if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(database)) throw new Error('Unsupported local backup database name');
    console.log(database);
  } else console.log('[preflight] production configuration policy passed (values redacted)');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
