require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { CarrierIntegrationService } = require('../dist/shipment/carrier-integration.service');
const { ShipmentService } = require('../dist/shipment/shipment.service');
const { Shipment } = require('../dist/shipment/entities/shipment.entity');
const { CarrierEvent, CarrierIntegration } = require('../dist/shipment/entities/carrier-integration.entity');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { ShipmentCarrierIntegrations20261227230000 } = require('../dist/migrations/20261227230000-ShipmentCarrierIntegrations');
const { CarrierEventTiming20261227231000 } = require('../dist/migrations/20261227231000-CarrierEventTiming');
const { CarrierCredentialRotation20261228002000 } = require('../dist/migrations/20261228002000-CarrierCredentialRotation');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'carrier_test',
    migrations: [ShipmentCarrierIntegrations20261227230000, CarrierEventTiming20261227231000, CarrierCredentialRotation20261228002000] });
  try {
    const org = randomUUID(), other = randomUUID(), actor = randomUUID();
    let failAudit = false;
    const audit = { log: async (_event, manager) => {
      assert.ok(manager);
      if (failAudit) throw new Error('audit unavailable');
    } };
    const shipments = new ShipmentService(db.getRepository(Shipment), db.getRepository(PurchaseOrder), audit);
    const service = new CarrierIntegrationService(db, shipments, audit);
    const repo = db.getRepository(Shipment);
    const shipment = await repo.save({ organization_id: org, po_id: randomUUID(), carrier: 'DHL',
      tracking_number: 'TRACK-1', status: 'pending' });
    await repo.save({ organization_id: other, po_id: randomUUID(), carrier: 'DHL',
      tracking_number: 'TRACK-OTHER', status: 'pending' });
    const key = await service.create(org, actor, 'DHL');
    assert.ok(!(await service.list(org))[0].secret_hash);
    assert.deepEqual(await service.list(other), []);
    const auth = 'Bearer ' + key.credential;
    const event = { event_id: 'event-1', tracking_number: 'TRACK-1', status: 'picked_up', location: 'Hub' };
    await assert.rejects(service.receive('Bearer invalid', event), e => e.status === 401);
    await assert.rejects(service.receive(auth, { ...event, tracking_number: 'TRACK-OTHER' }), e => e.status === 404);
    failAudit = true;
    await assert.rejects(service.receive(auth, event), /audit unavailable/);
    assert.equal((await repo.findOneBy({ id: shipment.id })).status, 'pending');
    failAudit = false;
    assert.equal((await service.receive(auth, event)).duplicate, false);
    assert.equal((await service.receive(auth, event)).duplicate, true);
    await assert.rejects(service.receive(auth, { ...event, status: 'delivered' }), e => e.status === 409);
    assert.equal(await db.getRepository(CarrierEvent).count(), 1);
    const deliveredAt = new Date(Date.now() + 1000).toISOString();
    const delivered = await service.receive(auth, { ...event, event_id: 'event-2',
      status: 'delivered', occurred_at: deliveredAt });
    assert.equal(delivered.outcome, 'applied');
    const staleAt = new Date(Date.now() - 60000).toISOString();
    const stale = await service.receive(auth, { ...event, event_id: 'event-3', occurred_at: staleAt });
    assert.equal(stale.outcome, 'stale');
    assert.equal((await repo.findOneBy({ id: shipment.id })).status, 'delivered');
    assert.equal((await service.receive(auth, { ...event, event_id: 'event-3',
      occurred_at: staleAt })).outcome, 'stale');
    assert.equal((await service.listEvents(org, key.id)).total, 3);
    await assert.rejects(service.listEvents(other, key.id), e => e.status === 404);
    await assert.rejects(service.revoke(other, actor, key.id), e => e.status === 404);
    await assert.rejects(service.rotate(other, actor, key.id), e => e.status === 404);
    await assert.rejects(service.rotate(org, actor, key.id, 0), e => e.status === 400);
    const replacement = await service.rotate(org, actor, key.id, 24);
    const replacementAuth = 'Bearer ' + replacement.credential;
    await assert.rejects(service.rotate(org, actor, key.id), e => e.status === 409);
    assert.equal((await service.receive(replacementAuth, event)).duplicate, true);
    await assert.rejects(service.receive(replacementAuth, { ...event, status: 'delivered' }), e => e.status === 409);
    await service.revoke(org, actor, key.id);
    await assert.rejects(service.receive(auth, event), e => e.status === 401);
    assert.equal((await service.receive(replacementAuth, event)).duplicate, true);
    await db.getRepository(CarrierIntegration).update(replacement.id, { expires_at: new Date(Date.now() - 1000) });
    await assert.rejects(service.receive(replacementAuth, event), e => e.status === 401);
    console.log('Carrier integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
