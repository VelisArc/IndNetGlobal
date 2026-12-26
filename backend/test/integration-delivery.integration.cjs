require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { IntegrationEventSubscriber } = require('../dist/integrations/integration-event.subscriber');
const { IntegrationDeliveryService } = require('../dist/integrations/integration-delivery.service');
const { IntegrationDelivery } = require('../dist/integrations/entities/integration-delivery.entity');
const { ApiKey } = require('../dist/auth/entities/api-key.entity');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');
const { AuditService } = require('../dist/audit/audit.service');
const { IntegrationDeliveries20270101090000 } = require('../dist/migrations/20270101090000-IntegrationDeliveries');
const { IntegrationDeliveryRecovery20270102100000 } = require('../dist/migrations/20270102100000-IntegrationDeliveryRecovery');
const { IntegrationDeliveryHistory20270103100000 } = require('../dist/migrations/20270103100000-IntegrationDeliveryHistory');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'integration_events' });
  try {
    db.subscribers.push(new IntegrationEventSubscriber());
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        await new IntegrationDeliveries20270101090000().up(runner);
        await new IntegrationDeliveries20270101090000().up(runner);
        await new IntegrationDeliveryRecovery20270102100000().up(runner);
        await new IntegrationDeliveryRecovery20270102100000().up(runner);
        await new IntegrationDeliveryHistory20270103100000().up(runner);
        await new IntegrationDeliveryHistory20270103100000().up(runner);
      } finally { await runner.release(); }
    }
    const repo = e => db.getRepository(e);
    const audit = new AuditService(repo(AuditLog), repo(AuditIntegrityCheckpoint));
    const service = new IntegrationDeliveryService(db, audit);
    const org = randomUUID(), other = randomUUID(), actor = randomUUID();
    const key = await repo(ApiKey).save({ owner_user_id: actor, organization_id: org, key_scope: 'workspace',
      name: 'ERP', template_id: 'integration-events', key_prefix: 'test', secret_hash: 'a'.repeat(64),
      scopes: ['integrations:write', 'orders:read'], expires_at: new Date(Date.now() + 3600000) });
    const sub = await service.subscribe(org, actor, key.id, 'orders');
    assert.equal((await service.subscribe(org, actor, key.id, 'orders')).id, sub.id);
    await assert.rejects(service.subscribe(other, actor, key.id, 'orders'));
    await assert.rejects(service.subscribe(org, actor, key.id, 'invoices'));
    const event = { organization_id: org, actor_user_id: actor, action: 'po.create',
      resource_type: 'purchase_order', resource_id: randomUUID(), metadata: { private: 'secret' } };
    await assert.rejects(db.transaction(async manager => {
      await audit.log(event, manager);
      throw new Error('rollback');
    }));
    assert.equal(await repo(IntegrationDelivery).count(), 0);
    await db.transaction(manager => manager.getRepository(AuditLog).save(event));
    await audit.log({ ...event, organization_id: other });
    await audit.log({ ...event, action: 'po.unapproved' });
    assert.equal(await repo(IntegrationDelivery).count(), 1);
    const config = await service.configuration(org);
    assert.equal(config.subscriptions[0].pending, 1);
    assert.ok(config.subscriptions[0].oldest_pending);
    const [first, second] = db.options.type === 'postgres'
      ? await Promise.all([service.claim(org, key.id, 10), service.claim(org, key.id, 10)])
      : [await service.claim(org, key.id, 10), await service.claim(org, key.id, 10)];
    const claimed = first.events.length ? first : second;
    assert.equal(first.events.length + second.events.length, 1);
    assert.equal('metadata' in claimed.events[0], false);
    const id = claimed.events[0].id;
    const leasedHistory = await service.history(org, sub.id, 1, 25, 'leased');
    assert.equal(leasedHistory.total, 1);
    assert.equal(leasedHistory.items[0].state, 'leased');
    assert.equal('lease_token' in leasedHistory.items[0], false);
    await assert.rejects(service.history(other, sub.id, 1, 25));
    await assert.rejects(service.history(org, sub.id, 1, 25, 'invalid'));
    await assert.rejects(service.settle(other, key.id, claimed.lease_token, [id], 'acknowledge'));
    await service.settle(org, key.id, claimed.lease_token, [id], 'retry');
    assert.equal((await service.history(org, sub.id, 1, 25, 'retrying')).total, 1);
    assert.equal((await service.claim(org, key.id, 10)).events.length, 0);
    await repo(IntegrationDelivery).update(id, { available_at: new Date(Date.now() - 1000) });
    const retried = await service.claim(org, key.id, 10);
    assert.equal(retried.events[0].attempt, 2);
    await assert.rejects(service.settle(org, key.id, claimed.lease_token, [id], 'acknowledge'));
    await service.settle(org, key.id, retried.lease_token, [id], 'acknowledge');
    assert.equal((await service.history(org, sub.id, 1, 25, 'acknowledged')).total, 1);
    await service.settle(org, key.id, retried.lease_token, [id], 'acknowledge');
    await audit.log(event);
    const exhausted = await repo(IntegrationDelivery).findOneByOrFail({ subscription_id: sub.id, acknowledged_at: require('typeorm').IsNull() });
    await repo(IntegrationDelivery).update(exhausted.id, { attempts: 10 });
    assert.equal((await service.claim(org, key.id, 10)).events.length, 0);
    assert.equal((await service.configuration(org)).subscriptions[0].dead_lettered, 1);
    assert.equal((await service.configuration(org)).subscriptions[0].pending, 0);
    assert.equal((await service.configuration(org)).subscriptions[0].oldest_pending, null);
    assert.equal((await service.history(org, sub.id, 1, 25, 'failed')).total, 1);
    await assert.rejects(service.requeue(org, actor, sub.id, [exhausted.id, randomUUID()]));
    await assert.rejects(service.requeue(org, actor, sub.id, [exhausted.id, exhausted.id]));
    assert.equal((await service.history(org, sub.id, 1, 25, 'failed')).total, 1);
    const historyPage = await service.history(org, sub.id, 2, 1);
    assert.equal(historyPage.total, 2);
    assert.equal(historyPage.totalPages, 2);
    assert.equal(historyPage.items.length, 1);
    await assert.rejects(service.requeue(other, actor, sub.id));
    await repo(ApiKey).update(key.id, { scopes: ['integrations:write'] });
    await assert.rejects(service.requeue(org, actor, sub.id, [exhausted.id]));
    await repo(ApiKey).update(key.id, { scopes: ['integrations:write', 'orders:read'] });
    assert.equal((await service.requeue(org, actor, sub.id)).requeued, 1);
    const recovered = await service.claim(org, key.id, 10);
    assert.equal(recovered.events[0].attempt, 1);
    await service.settle(org, key.id, recovered.lease_token, [recovered.events[0].id], 'acknowledge');
    await audit.log(event);
    const selectedFailure = await repo(IntegrationDelivery).findOneByOrFail({ subscription_id: sub.id, acknowledged_at: require('typeorm').IsNull() });
    await repo(IntegrationDelivery).update(selectedFailure.id, { attempts: 10 });
    assert.equal((await service.claim(org, key.id, 10)).events.length, 0);
    assert.equal((await service.requeue(org, actor, sub.id, [selectedFailure.id])).requeued, 1);
    const selectedRecovery = await service.claim(org, key.id, 10);
    await service.settle(org, key.id, selectedRecovery.lease_token, [selectedFailure.id], 'acknowledge');
    await service.setEnabled(org, actor, sub.id, false);
    await audit.log(event);
    assert.equal(await repo(IntegrationDelivery).count(), 3);
    await service.setEnabled(org, actor, sub.id, true);
    await audit.log(event);
    await repo(ApiKey).update(key.id, { scopes: ['integrations:write'] });
    assert.equal((await service.claim(org, key.id, 10)).events.length, 0);
    console.log('Integration delivery lifecycle passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
