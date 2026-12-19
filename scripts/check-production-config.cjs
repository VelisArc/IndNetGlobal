#!/usr/bin/env node
// Loads only the explicitly selected runtime file. Never print settings/secrets.
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const repoBackend = resolve(__dirname, '../backend');
const backend = existsSync(resolve(repoBackend, 'dist/config/production-policy.js'))
  ? repoBackend
  : resolve(__dirname, '..');
const dotenv = require(resolve(backend, 'node_modules/dotenv'));
const { assertProductionConfiguration } = require(resolve(backend, 'dist/config/production-policy.js'));
const file = process.argv[2];
if (!file) throw new Error('Usage: node scripts/check-production-config.cjs /absolute/runtime/.env');
const loaded = dotenv.config({ path: resolve(file) });
if (loaded.error) throw new Error('The selected runtime environment file cannot be read');
try {
  assertProductionConfiguration({ ...process.env, NODE_ENV: 'production' });
  if (process.argv.includes('--local-backup-target')) {
    const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : undefined;
    const host = url?.hostname || process.env.DB_HOST || 'localhost';
    if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host))
      throw new Error('Primary deployment requires a local PostgreSQL backup target; configure a separate deployment procedure for remote databases');
    const database = url ? decodeURIComponent(url.pathname.slice(1)) : process.env.DB_NAME || 'indnetglobal';
    if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(database)) throw new Error('Unsupported local backup database name');
    console.log(database);
  } else console.log('[preflight] production configuration policy passed (values redacted)');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
