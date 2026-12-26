require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { RetentionService } = require('../dist/maintenance/retention.service');
const { JobHealthService } = require('../dist/observability/job-health.service');
const { Session } = require('../dist/auth/entities/session.entity');
const { PasswordReset } = require('../dist/auth/entities/password-reset.entity');
const { EmailVerification } = require('../dist/auth/entities/email-verification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { NotificationDeliveryJob } = require('../dist/notifications/entities/notification-delivery-job.entity');
const { IntegrationSubscription } = require('../dist/integrations/entities/integration-subscription.entity');
const { IntegrationDelivery } = require('../dist/integrations/entities/integration-delivery.entity');
const { RetentionSweepIndexes20261227232000 } = require('../dist/migrations/20261227232000-RetentionSweepIndexes');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'retention_test', migrations: [RetentionSweepIndexes20261227232000] });
  try {
    const repo = entity => db.getRepository(entity);
    const health = new JobHealthService();
    const privacyDeletionStub = {
      applyScheduledDeletions: async () => 0,
      purgeExpiredDeletedUsers: async () => 0,
      pruneStaleOtpRows: async () => 0,
      sendLifecycleReminders: async () => 0,
    };
    const service = new RetentionService(health, repo(Session), repo(PasswordReset), repo(EmailVerification),
      repo(NotificationDeliveryLog), repo(NotificationDeliveryJob), privacyDeletionStub);
    const now = new Date(), old = new Date(now.getTime() - 100 * 86400000);
    const session = { user_id: randomUUID(), organization_id: randomUUID(), token_hash: 'hash', expires_at: old };
    await repo(Session).save([{ ...session, is_active: false }, { ...session, is_active: true }]);
    for (let i = 0; i < 1001; i += 100) {
      await repo(PasswordReset).save(Array.from({ length: Math.min(100, 1001 - i) },
        () => ({ user_id: randomUUID(), token: randomUUID(), expires_at: old })));
    }
    await repo(EmailVerification).save({ user_id: randomUUID(), email: 'test@example.test', token: randomUUID(), expires_at: old });
    await repo(NotificationDeliveryLog).save({ channel: 'email', status: 'sent', created_at: old });
    const job = { event_id: randomUUID(), recipient_user_id: randomUUID(), recipient_org_id: randomUUID(),
      recipient_fingerprint: 'hash', notification_type: 'test', subject: 'test', body: 'test', available_at: old };
    await repo(NotificationDeliveryJob).save([{ ...job, status: 'sent', completed_at: old },
      { ...job, event_id: randomUUID(), status: 'pending', completed_at: null }]);
    const subscription = await repo(IntegrationSubscription).save({ organization_id: randomUUID(),
      api_key_id: randomUUID(), topic: 'orders', created_by: randomUUID() });
    const delivery = { organization_id: subscription.organization_id, subscription_id: subscription.id,
      api_key_id: subscription.api_key_id, topic: 'orders', action: 'po.create',
      resource_type: 'purchase_order', resource_id: randomUUID(), occurred_at: old };
    await repo(IntegrationDelivery).save([{ ...delivery, audit_event_id: randomUUID(), acknowledged_at: old },
      { ...delivery, audit_event_id: randomUUID(), acknowledged_at: null }]);
    assert.deepEqual(await service.run(now), {
      sessions: 1,
      password_resets: 1001,
      email_verifications: 1,
      delivery_logs: 1,
      delivery_jobs: 1,
      integration_deliveries: 1,
      deletions_applied: 0,
      accounts_purged: 0,
      deletion_otps_pruned: 0,
      reminders_sent: 0,
    });
    assert.equal(await repo(Session).count(), 1);
    assert.equal(await repo(NotificationDeliveryJob).count(), 1);
    assert.equal(await repo(IntegrationDelivery).count(), 1);
    assert.equal(health.snapshot().find(job => job.name === 'retention').status, 'healthy');
    assert.equal((await service.run(now)).password_resets, 0);
    console.log('Retention sweep passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
