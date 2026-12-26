require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ReportScheduleService } = require('../dist/analytics/report-schedule.service');
const { AnalyticsService } = require('../dist/analytics/analytics.service');
const { ReportSchedule, ReportScheduleRun } = require('../dist/analytics/entities/report-schedule.entity');
const { Report } = require('../dist/analytics/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { setUserLifecycleStatus } = require('../dist/iam/user-lifecycle');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryJob } = require('../dist/notifications/entities/notification-delivery-job.entity');
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { NotificationDeliveryWorker } = require('../dist/notifications/services/notification-delivery-worker.service');
const { workspaceNotificationChannels } = require('../dist/notifications/notification-channel-policy');
const { ReportSchedules20261230120000 } = require('../dist/migrations/20261230120000-ReportSchedules');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'report_schedules' });
  try {
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        // Simulate an older bootstrapped table with real schedules and no request columns.
        await runner.query(`ALTER TABLE analytics_report_schedules
          DROP COLUMN request_id CASCADE, DROP COLUMN request_hash, DROP COLUMN enabled CASCADE,
          DROP COLUMN definition_id CASCADE, DROP COLUMN owner_id, DROP COLUMN frequency,
          DROP COLUMN next_due_at, DROP COLUMN anchor_day`);
        const legacyId = randomUUID();
        await runner.query(`INSERT INTO analytics_report_schedules
          (id, organization_id) VALUES ($1, $2)`, [legacyId, randomUUID()]);
        await new ReportSchedules20261230120000().up(runner);
        await new ReportSchedules20261230120000().up(runner);
        const [legacy] = await runner.query('SELECT request_id, request_hash, enabled, archived FROM analytics_report_schedules WHERE id = $1', [legacyId]);
        assert.equal(legacy.request_id, legacyId);
        assert.match(legacy.request_hash, /^[0-9a-f]{64}$/);
        assert.equal(legacy.enabled, false);
        assert.equal(legacy.archived, true);
        await runner.query('DELETE FROM analytics_report_schedules WHERE id = $1', [legacyId]);
      } finally { await runner.release(); }
    }
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Reports', type: 'Buyer' });
    const other = await repo(Organization).save({ name: 'Other', type: 'Buyer' });
    const user = await repo(User).save({ email: 'reports@example.test', password_hash: 'unused',
      first_name: 'Report', last_name: 'Manager', organization_id: org.id, role: 'org_admin', status: 'active',
      email_verified: true, preferences: { notifications: { email_enabled: true, per_type: { report_generated: { email: true } } } } });
    const definition = await repo(Report).save({ organization_id: org.id, name: 'Weekly stock',
      type: 'inventory', parameters: {}, status: 'saved' });
    const notifications = Object.create(NotificationService.prototype);
    notifications.publishStaged = async () => {};
    let failAudit = false;
    const service = new ReportScheduleService(db, { generateReport: async () => ({ stock: 42 }) },
      { log: async () => { if (failAudit) throw new Error('audit unavailable'); } }, notifications);
    const due = new Date(Date.now() + 120000);
    const input = { frequency: 'weekly', next_due_at: due.toISOString(), enabled: true };
    const request = randomUUID();
    const schedule = await service.create(org.id, user.id, definition.id, request, input);
    assert.equal('request_hash' in schedule, false);
    assert.equal((await service.create(org.id, user.id, definition.id, request, input)).id, schedule.id);
    await assert.rejects(service.create(org.id, user.id, definition.id, request,
      { ...input, frequency: 'daily' }), e => e.status === 409);
    await assert.rejects(service.create(other.id, user.id, definition.id, randomUUID(), input), e => e.status === 404);
    assert.equal((await service.list(other.id, definition.id)).total, 0);
    await assert.rejects(service.history(other.id, schedule.id, 1, 25), e => e.status === 404);

    assert.equal(workspaceNotificationChannels({ notifications: { email_enabled: true } }, 'report_generated').email, false);
    assert.deepEqual(workspaceNotificationChannels({ notifications: { email_enabled: false, in_app_enabled: false } }, 'report_generated'), { inApp: false, email: false });
    failAudit = true;
    await assert.rejects(service.generate(schedule, new Date(due.getTime() + 1000)), /audit unavailable/);
    assert.equal(await repo(ReportScheduleRun).countBy({ schedule_id: schedule.id }), 0);
    assert.equal(await repo(Report).countBy({ definition_id: definition.id }), 0);
    assert.equal(await repo(Notification).countBy({ user_id: user.id }), 0);
    assert.equal(await repo(NotificationDeliveryJob).countBy({ recipient_user_id: user.id }), 0);
    failAudit = false;
    const now = new Date(due.getTime() + 8 * 86400000);
    if (db.options.type === 'postgres') await Promise.all([service.generate(schedule, now), service.generate(schedule, now)]);
    else { await service.generate(schedule, now); await service.generate(schedule, now); }
    const history = await service.history(org.id, schedule.id, 1, 25);
    assert.equal(history.total, 1);
    assert.equal(history.items[0].skipped, 1);
    const snapshot = await repo(Report).findOneByOrFail({ id: history.items[0].snapshot_id });
    assert.deepEqual(snapshot.data, { stock: 42 });
    assert.equal(await repo(Notification).countBy({ user_id: user.id }), 1);
    const delivery = await repo(NotificationDeliveryJob).findOneByOrFail({ recipient_user_id: user.id });
    assert.equal(delivery.notification_type, 'report_generated');
    assert.equal(delivery.channel, 'email');
    assert.doesNotMatch(delivery.subject + delivery.body, /Weekly stock/);
    await db.transaction(manager => setUserLifecycleStatus(manager, user.id, 'active', 'viewer'));
    const worker = new NotificationDeliveryWorker(repo(NotificationDeliveryJob), repo(User),
      { sendEmail: async () => { throw new Error('Must not send after role downgrade'); } },
      { begin: () => () => {} }, { log: async () => {} });
    const claimed = await worker.claim(delivery.id, new Date(Date.now() + 2000));
    assert.ok(claimed);
    assert.equal(await worker.deliver(claimed, new Date()), 'skipped');
    let current = await repo(ReportSchedule).findOneByOrFail({ id: schedule.id });
    await service.failure(current, now);
    current = await repo(ReportSchedule).findOneByOrFail({ id: schedule.id });
    assert.equal(current.failure_count, 1);
    assert.equal(new Date(current.retry_after).getTime(), now.getTime() + 60000);
    await assert.rejects(service.update(org.id, user.id, schedule.id, 1, { ...input, enabled: false }), e => e.status === 409);
    await db.transaction(manager => setUserLifecycleStatus(manager, user.id, 'suspended'));
    await service.generate(current, new Date(current.next_due_at));
    current = await repo(ReportSchedule).findOneByOrFail({ id: schedule.id });
    assert.equal(current.enabled, false);
    assert.match(current.last_error, /authorized/);
    const analytics = Object.assign(Object.create(AnalyticsService.prototype), {
      reportRepo: repo(Report), auditService: { log: async () => { if (failAudit) throw new Error('audit unavailable'); } },
    });
    await assert.rejects(analytics.deleteReport(definition.id, org.id, user.id), e => e.status === 409);
    await service.archive(org.id, user.id, schedule.id, current.version);
    assert.equal((await service.list(org.id, definition.id)).total, 0);
    assert.equal((await service.history(org.id, schedule.id, 1, 25)).total, 1);
    await assert.rejects(analytics.deleteReport(snapshot.id, other.id, user.id), e => e.status === 404);
    await assert.rejects(analytics.deleteReport(snapshot.id, org.id, user.id), e => e.status === 409);
    failAudit = true;
    await assert.rejects(analytics.deleteReport(definition.id, org.id, user.id), /audit unavailable/);
    assert.ok(await repo(Report).findOneBy({ id: definition.id }));
    failAudit = false;
    await analytics.deleteReport(definition.id, org.id, user.id);
    assert.ok(await repo(Report).findOneBy({ id: snapshot.id }));
    if (db.options.type === 'postgres') {
      // Simulate a table created by an older schema bootstrap before request keys existed.
      await db.query('ALTER TABLE analytics_report_schedules DROP COLUMN request_id CASCADE, DROP COLUMN request_hash');
      const runner = db.createQueryRunner();
      try {
        await runner.connect();
        await new ReportSchedules20261230120000().up(runner);
        const [recovered] = await runner.query('SELECT request_id, request_hash FROM analytics_report_schedules WHERE id = $1', [schedule.id]);
        assert.equal(recovered.request_id, schedule.id);
        assert.match(recovered.request_hash, /^[0-9a-f]{64}$/);
      } finally { await runner.release(); }
    }
    console.log('Report schedules integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
