require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { NotificationDeliveryWorker } = require('../dist/notifications/services/notification-delivery-worker.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryJob } = require('../dist/notifications/entities/notification-delivery-job.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { Approval } = require('../dist/procurement/entities/approval.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'notify_queue' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Queue workspace', type: 'Buyer', is_active: true });
    const other = await repo(Organization).save({ name: 'Other workspace', type: 'Buyer', is_active: true });
    const makeUser = (name, organization_id, emailEnabled, inApp = true) => repo(User).save({
      email: `${name}@example.test`, password_hash: 'unused', first_name: name, last_name: 'Test',
      organization_id, email_verified: true, status: 'active',
      preferences: { notifications: { email_enabled: emailEnabled, in_app_enabled: inApp } },
    });
    const a = await makeUser('alpha', org.id, true);
    const b = await makeUser('bravo', org.id, true, false);
    await makeUser('charlie', org.id, false);
    const d = await makeUser('delta', org.id, true);
    const outsider = await makeUser('outsider', other.id, true);
    const notifications = new NotificationService(repo(Notification), repo(User), repo(NotificationDeliveryLog), { emitNotification() {} });
    await assert.rejects(notifications.broadcast('', { type: 'quote_received', title: 'Quote', body: 'Review' }));
    assert.deepEqual(await notifications.broadcast(org.id, { type: 'quote_received', title: 'Quote', body: 'Review' }),
      { sent: 3, queued: 3 });
    const jobs = repo(NotificationDeliveryJob);
    assert.equal(await jobs.countBy({ recipient_org_id: other.id }), 0);
    assert.equal(await repo(Notification).countBy({ user_id: b.id }), 0);
    await repo(User).update(d.id, { preferences: { notifications: { email_enabled: false } } });
    const attempts = new Map();
    const sender = { sendEmail: async message => {
      const count = (attempts.get(message.recipient_user_id) || 0) + 1;
      attempts.set(message.recipient_user_id, count);
      assert.ok(message.idempotencyKey);
      return message.recipient_user_id !== b.id || count > 1;
    } };
    const auditCalls = [];
    const health = { begin: () => () => {} };
    const audit = { log: async entry => { auditCalls.push(entry); } };
    const worker = new NotificationDeliveryWorker(jobs, repo(User), sender, health, audit);
    const now = new Date(Date.now() + 2000);
    const first = await worker.run(now);
    assert.deepEqual(first, { claimed: 3, sent: 1, skipped: 1, retried: 1, failed: 0 });
    assert.equal(attempts.get(a.id), 1);
    assert.equal(attempts.has(d.id), false);
    const pending = await jobs.findOneByOrFail({ recipient_user_id: b.id });
    assert.equal(pending.status, 'pending');
    const second = await worker.run(new Date(new Date(pending.available_at).getTime() + 1000));
    assert.equal(second.sent, 1);
    const job = await jobs.findOneByOrFail({ recipient_user_id: b.id });
    assert.equal(job.status, 'sent');
    assert.equal(job.attempts, 2);
    assert.equal('email' in job, false);
    await jobs.update(job.id, { status: 'failed', completed_at: new Date() });
    await assert.rejects(worker.retryFailed(other.id, job.id, randomUUID()));
    await worker.retryFailed(org.id, job.id, randomUUID());
    assert.equal((await jobs.findOneByOrFail({ id: job.id })).status, 'pending');
    assert.equal(auditCalls.length, 1);
    const page = await worker.listForWorkspace(org.id, 1, 20);
    assert.equal(page.total, 3);
    assert.equal(Object.values(page.summary).reduce((a, b) => a + b, 0), 3);
    const filtered = await worker.listForWorkspace(org.id, 1, 20, { status: 'pending', channel: 'email' });
    assert.equal(filtered.total, 1);
    assert.equal(filtered.items[0].retryable, false);
    assert.equal('body' in page.items[0], false);
    assert.equal('recipient_fingerprint' in page.items[0], false);
    await assert.rejects(worker.cancelPending(other.id, job.id, randomUUID()), error => error.status === 404);
    await worker.cancelPending(org.id, job.id, randomUUID());
    const cancelled = await jobs.findOneByOrFail({ id: job.id });
    assert.equal(cancelled.status, 'skipped');
    assert.equal(cancelled.last_error, 'operator_cancelled');
    assert.equal(auditCalls.at(-1).action, 'notification.delivery.cancel');
    await assert.rejects(worker.cancelPending(org.id, job.id, randomUUID()), error => error.status === 409);
    assert.equal(await worker.claim(job.id, new Date()), null);
    const before = await repo(Notification).count();
    const beforeJobs = await jobs.count();
    await assert.rejects(db.transaction(async manager => {
      await notifications.stageWorkspaceNotification(manager, org.id,
        { type: 'marketplace_order', title: 'Order', body: 'Review order' }, { userId: a.id });
      throw new Error('rollback fixture');
    }), /rollback fixture/);
    assert.equal(await repo(Notification).count(), before);
    assert.equal(await jobs.count(), beforeJobs);
    const staged = await db.transaction(manager => notifications.stageWorkspaceNotification(manager, org.id,
      { type: 'marketplace_order', title: 'Order', body: 'Review order' }, { userId: a.id }));
    assert.equal(staged.rows.length, 1);
    assert.equal(staged.queued, 1);
    await notifications.publishStaged([staged]);
    const isolated = await db.transaction(manager => notifications.stageWorkspaceNotification(manager, org.id,
      { type: 'marketplace_order', title: 'Order', body: 'Review order' }, { userId: outsider.id }));
    assert.equal(isolated.rows.length, 0);
    const procurement = Object.assign(Object.create(ProcurementService.prototype), {
      dataSource: db, notificationService: notifications,
    });
    const approval = { resource_type: 'purchase_request', resource_id: randomUUID(), approver_user_id: a.id };
    await assert.rejects(procurement.requestApproval(org.id, { ...approval, approver_user_id: outsider.id }),
      error => error.status === 404);
    const approvalCount = await repo(Approval).count();
    const savedApproval = await procurement.requestApproval(org.id, approval, a.id);
    assert.equal(await repo(Approval).count(), approvalCount + 1);
    assert.equal(await repo(Notification).countBy({ user_id: a.id, type: 'approval_required' }), 1);
    assert.equal((await repo(Notification).findOneByOrFail({ user_id: a.id, type: 'approval_required' })).action_data.approval_id,
      savedApproval.id);
    // Exercise the real transactional outbox without contacting an external provider.
    const admin = await repo(User).save({ email: 'webhook-admin@example.test', password_hash: 'unused',
      first_name: 'Webhook', last_name: 'Admin', organization_id: org.id, role: 'org_admin', status: 'active',
      preferences: { webhookConsent: true, notifications: { in_app_enabled: false } } });
    const oldConfig = process.env.WORKSPACE_WEBHOOKS_JSON;
    const oldFetch = global.fetch;
    const requests = [];
    try {
      process.env.WORKSPACE_WEBHOOKS_JSON = JSON.stringify({ [org.id]: 'https://hooks.slack.com/services/T/B/test' });
      global.fetch = async (url, options) => { requests.push({ url: String(url), options }); return { ok: true }; };
      const event = await db.transaction(manager => notifications.stageWorkspaceNotification(manager, org.id,
        { type: 'approval_required', title: 'Private title', body: 'Private content' }, { userId: admin.id }));
      assert.equal(event.queued, 1);
      const webhookJob = await jobs.findOneByOrFail({ recipient_org_id: org.id, channel: 'webhook' });
      assert.equal(webhookJob.body, 'Event type: approval_required');
      const webhookWorker = new NotificationDeliveryWorker(jobs, repo(User), notifications, health, audit);
      const claimed = await webhookWorker.claim(webhookJob.id, new Date(Date.now() + 2000));
      assert.ok(claimed);
      assert.equal(await webhookWorker.deliver(claimed, new Date()), 'sent');
      assert.equal(requests.length, 1);
      assert.equal(requests[0].options.redirect, 'error');
      assert.doesNotMatch(requests[0].options.body, /Private/);
      const next = await db.transaction(manager => notifications.stageWorkspaceNotification(manager, org.id,
        { type: 'quote_received', title: 'Private title', body: 'Private content' }, { userId: admin.id }));
      assert.equal(next.queued, 1);
      const pendingWebhook = await jobs.findOneByOrFail({ recipient_org_id: org.id, channel: 'webhook', status: 'pending' });
      const secondAdmin = await repo(User).save({ email: 'webhook-owner@example.test', password_hash: 'unused',
        first_name: 'Webhook', last_name: 'Owner', organization_id: org.id, role: 'workspace_owner',
        status: 'active', preferences: { webhookConsent: true } });
      await repo(User).update(admin.id, { preferences: { webhookConsent: false } });
      const stillEnabled = await webhookWorker.claim(pendingWebhook.id, new Date(Date.now() + 2000));
      assert.equal(await webhookWorker.deliver(stillEnabled, new Date()), 'sent');
      assert.equal(requests.length, 2);
      const final = await db.transaction(manager => notifications.stageWorkspaceNotification(manager, org.id,
        { type: 'quote_received', title: 'Private title', body: 'Private content' }, { userId: admin.id }));
      assert.equal(final.queued, 1);
      const finalJob = await jobs.findOneByOrFail({ recipient_org_id: org.id, channel: 'webhook', status: 'pending' });
      await repo(User).update(secondAdmin.id, { preferences: { webhookConsent: false } });
      const revoked = await webhookWorker.claim(finalJob.id, new Date(Date.now() + 2000));
      assert.equal(await webhookWorker.deliver(revoked, new Date()), 'skipped');
      assert.equal(requests.length, 2);
      assert.equal(await jobs.countBy({ recipient_org_id: other.id, channel: 'webhook' }), 0);
    } finally {
      global.fetch = oldFetch;
      if (oldConfig === undefined) delete process.env.WORKSPACE_WEBHOOKS_JSON;
      else process.env.WORKSPACE_WEBHOOKS_JSON = oldConfig;
    }
    console.log('Notification queue integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
