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
const { isEligibleRelease } = require('./check-release-head.cjs');

test('release eligibility advances along main without rolling production back', () => {
  const [a, b, c, other] = ['a', 'b', 'c', 'd'].map(x => x.repeat(40));
  const ancestry = (older, newer) => older === newer || [a + b, a + c, b + c].includes(older + newer);
  const check = (expected, head, live, mode = 'backend') =>
    isEligibleRelease({ expected, head, live, mode }, ancestry);
  assert.equal(check(b, c, a), true);
  assert.equal(check(a, c, b), false);
  assert.equal(check(other, c, a), false);
  assert.equal(check(b, c, other), false);
  assert.equal(check(b, c, b, 'frontend'), true);
  assert.equal(check(b, c, c, 'frontend'), false);
  assert.throws(() => check('short', c, a));
  assert.throws(() => check(b, c, a, 'invalid'));
});

test('each production deployment checks release eligibility', () => {
  for (const [mode, job] of [['backend', workflow.jobs.backend], ['frontend', workflow.jobs.frontend]]) {
    const check = job.steps.find(step => step.run === 'node scripts/check-release-head.cjs ' + mode);
    assert.equal(check.id, 'release_head');
    assert.equal(job.outputs.release_current, "${{ steps.release_head.outputs.current }}");
    const deploy = job.steps.find(step => step.name?.startsWith('Deploy '));
    assert.equal(deploy.if, "steps.release_head.outputs.current == 'true'");
    assert.ok(job.steps.indexOf(check) < job.steps.indexOf(deploy));
  }
});
