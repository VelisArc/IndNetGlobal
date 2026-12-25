require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { OperationScheduleService } = require('../dist/operations/operation-schedule.service');
const { OperationSchedule, OperationScheduleEvent } = require('../dist/operations/entities/operation-schedule.entity');
const { OperationTask, OperationTaskEvent } = require('../dist/operations/entities/operation-task.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { setUserLifecycleStatus } = require('../dist/iam/user-lifecycle');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { dueScheduleWindow } = require('../dist/operations/schedule-calendar');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'operations_schedules' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Schedule workspace', type: 'Buyer', is_active: true });
    const other = await repo(Organization).save({ name: 'Other workspace', type: 'Buyer', is_active: true });
    const user = await repo(User).save({ email: 'manager@example.test', password_hash: 'unused',
      first_name: 'Manager', last_name: 'Test', organization_id: org.id, role: 'org_admin', status: 'active' });
    const assignee = await repo(User).save({ email: 'assignee@example.test', password_hash: 'unused',
      first_name: 'Assignee', last_name: 'Test', organization_id: org.id, role: 'viewer', status: 'active' });
    const actor = { id: user.id, organization_id: org.id, role: 'org_admin' };
    const service = new OperationScheduleService(db);
    const dto = { title: 'Monthly review', description: 'Review receiving', priority: 'high', assignee_id: assignee.id,
      frequency: 'monthly', next_due_at: '2026-01-31T09:00:00.000Z', checklist: ['Review stock'], client_request_id: randomUUID() };
    const schedule = await service.create(actor, dto);
    assert.equal('request_hash' in schedule, false);
    assert.equal((await service.create(actor, dto)).id, schedule.id);
    await assert.rejects(service.create(actor, { ...dto, title: 'Different' }), /another schedule/);
    await assert.rejects(service.list({ ...actor, role: 'viewer' }), /manager required/);
    assert.equal((await service.list({ ...actor, organization_id: other.id })).total, 0);
    await assert.rejects(service.history({ ...actor, organization_id: other.id }, schedule.id), /not found/);
    const now = new Date('2026-03-31T10:00:00.000Z');
    const window = dueScheduleWindow(new Date(dto.next_due_at), 'monthly', 31, now);
    assert.equal(window.scheduled.toISOString(), '2026-03-31T09:00:00.000Z');
    assert.equal(window.next.toISOString(), '2026-04-30T09:00:00.000Z');
    assert.equal(window.skipped, 2);
    const generated = db.options.type === 'postgres'
      ? await Promise.all([service.generate(schedule.id, org.id, now), service.generate(schedule.id, org.id, now)])
      : [await service.generate(schedule.id, org.id, now), await service.generate(schedule.id, org.id, now)];
    assert.equal(generated.filter(Boolean).length, 1);
    const task = await repo(OperationTask).findOneBy({ organization_id: org.id });
    assert.equal(task.title, dto.title); assert.equal(task.checklist[0].done, false);
    assert.equal(await repo(OperationTaskEvent).countBy({ task_id: task.id }), 1);
    assert.equal(await repo(Notification).countBy({ user_id: assignee.id }), 1);
    const current = await repo(OperationSchedule).findOneBy({ id: schedule.id });
    assert.equal(new Date(current.next_due_at).toISOString(), '2026-04-30T09:00:00.000Z');
    await assert.rejects(service.update(actor, schedule.id, { ...dto, version: schedule.version, enabled: false }), /changed/);
    await db.transaction(manager => setUserLifecycleStatus(manager, assignee.id, 'suspended'));
    assert.equal(await service.generate(schedule.id, org.id, new Date('2026-04-30T10:00:00Z')), false);
    const paused = await repo(OperationSchedule).findOneBy({ id: schedule.id });
    assert.equal(paused.enabled, false); assert.equal(paused.last_error, 'assignee_inactive');
    const resumed = await service.update(actor, schedule.id, { ...dto, assignee_id: null,
      next_due_at: new Date(paused.next_due_at).toISOString(), version: paused.version, enabled: true });
    assert.equal(resumed.enabled, true);
    const failureNow = new Date('2026-04-30T10:00:00Z');
    await service.recordFailure(schedule.id, org.id, resumed.version, 0, failureNow);
    const deferred = await repo(OperationSchedule).findOneBy({ id: schedule.id });
    assert.equal(deferred.failure_count, 1);
    assert.equal(new Date(deferred.retry_after).getTime(), failureNow.getTime() + 60000);
    assert.equal(await service.generate(schedule.id, org.id, new Date(failureNow.getTime() + 30000)), false);
    assert.equal(await service.generate(schedule.id, org.id, new Date(failureNow.getTime() + 60000)), true);
    assert.equal(await repo(OperationTask).countBy({ organization_id: org.id }), 2);
    assert.ok(await repo(OperationScheduleEvent).countBy({ schedule_id: schedule.id }) >= 3);
    console.log('Operations schedules integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
