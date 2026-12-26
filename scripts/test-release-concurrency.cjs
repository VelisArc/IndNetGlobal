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
const { isCurrentRelease } = require('./check-release-head.cjs');

test('release head check rejects invalid input and detects stale releases', () => {
  const sha = 'a'.repeat(40);
  assert.equal(isCurrentRelease(sha, sha + '\trefs/heads/main\n'), true);
  assert.equal(isCurrentRelease(sha, 'b'.repeat(40) + '\trefs/heads/main\n'), false);
  assert.throws(() => isCurrentRelease('short', sha + '\trefs/heads/main'));
  assert.throws(() => isCurrentRelease(sha, sha + '\trefs/heads/other'));
});

test('each production deployment checks the current main head', () => {
  for (const job of [workflow.jobs.backend, workflow.jobs.frontend]) {
    const check = job.steps.find(step => step.run === 'node scripts/check-release-head.cjs');
    assert.equal(check.id, 'release_head');
    assert.equal(job.outputs.release_current, "${{ steps.release_head.outputs.current }}");
    const deploy = job.steps.find(step => step.name?.startsWith('Deploy '));
    assert.equal(deploy.if, "steps.release_head.outputs.current == 'true'");
    assert.ok(job.steps.indexOf(check) < job.steps.indexOf(deploy));
  }
});
