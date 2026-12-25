require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { FeedbackTriageHistory20261227160000 } = require('../dist/migrations/20261227160000-FeedbackTriageHistory');
const { FeedbackService, feedbackPagePath } = require('../dist/feedback/feedback.service');
const { FeedbackReport } = require('../dist/feedback/feedback-report.entity');
const { FeedbackEvent } = require('../dist/feedback/feedback-event.entity');
const { User } = require('../dist/iam/entities/user.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'feedback_test',
    migrations: [FeedbackTriageHistory20261227160000], extraEntities: [FeedbackReport, FeedbackEvent] });
  try {
    const service = new FeedbackService(db.getRepository(FeedbackReport), db.getRepository(User));
    const author = { id: randomUUID(), organization_id: randomUUID(), email: 'author@example.test' };
    const other = { id: randomUUID(), organization_id: randomUUID(), email: 'other@example.test' };
    const admin = randomUUID();
    const report = await service.create(author, { title: 'Receipt problem', description: 'Unable to view receipt',
      category: 'procurement', reporter_email: 'spoof@example.test',
      page_url: `https://example.test/workspace/${randomUUID()}?token=secret#private` }, []);
    assert.equal(report.reporter_email, author.email);
    assert.equal(report.page_url, '/workspace/[redacted]');
    assert.equal(feedbackPagePath('javascript:alert(1)'), '');
    const anonymous = await service.create(null, { title: 'Access issue', description: 'Sign-in failed', reporter_email: 'guest@example.test' }, []);
    assert.equal(anonymous.user_id, null);
    assert.equal((await service.mine(author, {})).total, 1);
    await assert.rejects(service.mineDetail(other, report.id), /not found/i);
    await assert.rejects(service.mineDetail(author, anonymous.id), /not found/i);
    await service.update(report.id, { status: 'in_review', priority: 'high', admin_notes: 'Private investigation' }, admin);
    const request = { client_request_id: randomUUID(), message: 'We are investigating.' };
    const reply = await service.reply(report.id, admin, request);
    assert.equal((await service.reply(report.id, admin, request)).id, reply.id);
    await assert.rejects(service.reply(report.id, admin, { ...request, message: 'Different reply' }), /different/);
    const detail = await service.mineDetail(author, report.id);
    assert.equal(detail.status, 'in_review');
    assert.equal('admin_notes' in detail, false);
    assert.equal(detail.events.filter(e => e.kind === 'reply').length, 1);
    assert.ok(detail.events.some(e => e.public_message === 'We are investigating.'));
    assert.equal(JSON.stringify(detail).includes('Private investigation'), false);
    assert.equal((await service.history(report.id)).length, 3);
    if (db.options.type === 'postgres') {
      await assert.rejects(db.getRepository(FeedbackEvent).update(reply.id, { public_message: 'Changed' }), /immutable/);
    }
    console.log('Feedback triage integration passed (' + db.options.type + ')');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
