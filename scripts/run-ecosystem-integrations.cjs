// Run the isolated SQLite integration tests against the compiled backend.
// Build first with npm run build in backend. PostgreSQL checks remain in CI.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const backend = path.resolve(__dirname, '../backend');
const testDir = path.join(backend, 'test');
const tests = fs.readdirSync(testDir)
  .filter(name => name.endsWith('.integration.cjs'))
  .sort();
const env = { ...process.env, NODE_ENV: 'test', INTEGRATION_POSTGRES: 'false', STOCK_CONTROL_TEST_POSTGRES: 'false', SQLITE_PATH: ':memory:' };
delete env.INTEGRATION_ENV_FILE;
delete env.STOCK_CONTROL_TEST_ENV_FILE;
delete env.DATABASE_URL;
let failed = 0;
for (const test of tests) {
  const result = spawnSync(process.execPath, [path.join(testDir, test)], {
    cwd: backend, env, encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024,
  });
  const passed = result.status === 0 && !result.error;
  console.log(`${passed ? 'PASS' : 'FAIL'} ${test}`);
  if (!passed) {
    failed++;
    console.error(result.error?.message || '', (result.stderr || result.stdout || '').slice(-6000));
  }
}
console.log(`${tests.length - failed}/${tests.length} integrations passed`);
process.exitCode = failed ? 1 : 0;
