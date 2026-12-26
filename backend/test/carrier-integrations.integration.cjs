require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { CarrierIntegrationService } = require('../dist/shipment/carrier-integration.service');
const { ShipmentService } = require('../dist/shipment/shipment.service');
const { Shipment } = require('../dist/shipment/entities/shipment.entity');
const { CarrierEvent } = require('../dist/shipment/entities/carrier-integration.entity');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { ShipmentCarrierIntegrations20261227230000 } = require('../dist/migrations/20261227230000-ShipmentCarrierIntegrations');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'carrier_test',
    migrations: [ShipmentCarrierIntegrations20261227230000] });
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
    await assert.rejects(service.revoke(other, actor, key.id), e => e.status === 404);
    await service.revoke(org, actor, key.id);
    await assert.rejects(service.receive(auth, event), e => e.status === 401);
    console.log('Carrier integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
