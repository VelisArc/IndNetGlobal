const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const backendRequire = createRequire(path.resolve(__dirname, '../backend/package.json'));
const yaml = backendRequire('js-yaml');
const workflow = yaml.load(fs.readFileSync(path.resolve(__dirname, '../.github/workflows/ci.yml'), 'utf8'));

test('production releases share one non-cancelling workflow lock', () => {
  assert.equal(workflow.concurrency.group, 'indnet-ci-${{ github.ref }}');
  assert.equal(workflow.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
  assert.equal(workflow.jobs.backend.concurrency, undefined);
  assert.equal(workflow.jobs.frontend.concurrency, undefined);
  assert.deepEqual(workflow.jobs.frontend.needs, ['backend']);
  assert.deepEqual(workflow.jobs['verify-production'].needs, ['backend', 'frontend']);
});
