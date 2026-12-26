require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Shipment } = require('../dist/shipment/entities/shipment.entity');
const {
  ShipmentIncidentEvent,
} = require('../dist/shipment/entities/shipment-incident.entity');
const {
  ShipmentIncidentService,
} = require('../dist/shipment/shipment-incident.service');
const { ShipmentService } = require('../dist/shipment/shipment.service');
const { OperationsService } = require('../dist/operations/operations.service');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { InboundPlan } = require('../dist/inbound/entities/inbound.entity');
const { OperationsReminderService } = require('../dist/operations/operations-reminder.service');
const { JobHealthService } = require('../dist/observability/job-health.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { NotificationService } = require('../dist/notifications/services/notification.service');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'shipment_incident',
  });
  try {
    const orgs = db.getRepository(Organization);
    const org = await orgs.save({
      name: 'Shipment A',
      type: 'Buyer',
      status: 'active',
    });
    const other = await orgs.save({
      name: 'Shipment B',
      type: 'Buyer',
      status: 'active',
    });
    const users = db.getRepository(User);
    const actor = await users.save({
      organization_id: org.id,
      email: 'ship-a@example.test',
      first_name: 'A',
      last_name: 'User',
      password_hash: 'test-only',
      role: 'org_admin',
      status: 'active',
    });
    const outsider = await users.save({
      organization_id: other.id,
      email: 'ship-b@example.test',
      first_name: 'B',
      last_name: 'User',
      password_hash: 'test-only',
      role: 'org_admin',
      status: 'active',
    });
    const shipmentRepo = db.getRepository(Shipment);
    const initialEta = new Date(Date.now() + 86400000);
    const shipment = await shipmentRepo.save({
      organization_id: org.id,
      po_id: randomUUID(),
      tracking_number: 'TEST-SHIPMENT',
      carrier: 'DHL',
      status: 'in_transit',
      estimated_delivery: initialEta,
      tracking_events: [
        {
          timestamp: new Date(),
          status: 'in_transit',
          location: 'Private street',
          description: 'Private note',
        },
      ],
    });
    const audit = { log: async () => undefined };
    const assignee = await users.save({
      organization_id: org.id, email: 'ship-assignee@example.test', first_name: 'C',
      last_name: 'User', password_hash: 'test-only', role: 'viewer', status: 'active',
    });
    const notifications = new NotificationService(db.getRepository(Notification), users,
      db.getRepository(NotificationDeliveryLog), { emitNotification() {} });
    const incidents = new ShipmentIncidentService(db, audit, notifications);
    const shipping = new ShipmentService(shipmentRepo, null, audit);
    await db.getRepository(InboundPlan).save({
      organization_id: org.id, purchase_order_id: shipment.po_id,
      warehouse_id: randomUUID(), warehouse_name: 'Main', item_id: randomUUID(),
      sku: 'SKU-1', item_name: 'Item', reference: 'IN-1', expected_quantity: 5,
      accepted_quantity: 2, rejected_quantity: 0, expected_date: '2030-01-01', created_by: actor.id,
    });
    assert.equal((await incidents.receiving(org.id, shipment.id)).items[0].outstanding_quantity, 3);
    await assert.rejects(incidents.receiving(other.id, shipment.id), /not found/i);
    const register = await shipping.searchShipments(org.id, { page: '1', q: 'TEST-SHIPMENT' });
    assert.equal(register.total, 1);
    assert.equal(register.summary.reduce((n, row) => n + Number(row.count), 0), 1);
    await assert.rejects(
      incidents.create(other.id, outsider.id, shipment.id, {
        type: 'delay',
        description: 'Late',
      }),
      /not found/i,
    );
    await assert.rejects(
      incidents.create(org.id, actor.id, shipment.id, {
        type: 'delay',
        description: 'Late',
        assignee_id: outsider.id,
      }),
      /workspace member/i,
    );
    const incident = await incidents.create(org.id, actor.id, shipment.id, {
      type: 'delay',
      description: 'Late',
      assignee_id: actor.id,
      due_at: new Date(Date.now() - 60000).toISOString(),
    });
    await incidents.update(org.id, actor.id, incident.id, {
      version: 1, assignee_id: assignee.id, note: 'Assign investigation',
    });
    assert.equal(await db.getRepository(Notification).countBy({
      user_id: assignee.id, type: 'shipment_incident_assigned',
    }), 1);
    await users.update(assignee.id, { email_verified: true, preferences: { notifications: {
      email_enabled: true, per_type: { shipment_incident_overdue: { email: true } },
    } } });
    const reminders = new OperationsReminderService(db, new JobHealthService(), notifications);
    assert.equal((await reminders.run()).reminded, 1);
    assert.equal((await reminders.run()).reminded, 0);
    assert.equal(await db.getRepository(Notification).countBy({
      user_id: assignee.id, type: 'shipment_incident_overdue',
    }), 1);
    const jobs = db.getRepository(require('../dist/notifications/entities/notification-delivery-job.entity').NotificationDeliveryJob);
    assert.equal(await jobs.countBy({ recipient_user_id: assignee.id, notification_type: 'shipment_incident_overdue', status: 'pending' }), 1);
    await assert.rejects(
      incidents.create(org.id, actor.id, shipment.id, {
        type: 'delay',
        description: 'Duplicate',
      }),
      /already exists/i,
    );
    await assert.rejects(incidents.detail(other.id, incident.id), /not found/i);
    const ops = new OperationsService(db, {});
    const signal = (await ops.signals(actor)).items.find(
      (s) => s.resource_id === incident.id,
    );
    assert.equal(signal.resource_type, 'shipment_incident');
    const task = await ops.triage(actor, {
      resource_type: 'shipment_incident',
      resource_id: incident.id,
    });
    assert.equal((await ops.detail(actor, task.id)).linked_href, signal.href);
    await assert.rejects(
      ops.triage(outsider, {
        resource_type: 'shipment_incident',
        resource_id: incident.id,
      }),
      /not found/i,
    );
    await incidents.update(org.id, actor.id, incident.id, {
      version: 2,
      status: 'investigating',
      note: 'Carrier contacted',
      due_at: new Date(Date.now() - 120000).toISOString(),
    });
    assert.equal((await reminders.run()).reminded, 1);
    await assert.rejects(
      incidents.update(org.id, actor.id, incident.id, {
        version: 2,
        status: 'resolved',
        note: 'Stale',
      }),
      /changed/i,
    );
    await incidents.update(org.id, actor.id, incident.id, {
      version: 3,
      status: 'resolved',
      note: 'Delivered to hub',
    });
    assert.equal(
      await db
        .getRepository(ShipmentIncidentEvent)
        .countBy({ incident_id: incident.id }),
      4,
    );
    assert.equal((await ops.signals(actor)).totals.shipment_incident, 0);
    assert.equal((await reminders.run()).reminded, 0);
    await assert.rejects(
      incidents.reforecast(org.id, actor.id, shipment.id, {
        estimated_delivery: new Date(Date.now() + 172800000).toISOString(),
        previous_estimated_delivery: null,
        reason: 'Carrier update',
      }),
      /changed/i,
    );
    await incidents.reforecast(org.id, actor.id, shipment.id, {
      estimated_delivery: new Date(Date.now() + 172800000).toISOString(),
      previous_estimated_delivery: initialEta.toISOString(),
      reason: 'Carrier update',
    });
    const publicTracking = await shipping.getPublicTracking('TEST-SHIPMENT');
    assert.ok(
      publicTracking.tracking_events.every(
        (e) => !('location' in e) && !('description' in e),
      ),
    );
    await shipmentRepo.save({
      organization_id: other.id,
      po_id: randomUUID(),
      tracking_number: 'TEST-SHIPMENT',
      carrier: 'DHL',
    });
    await assert.rejects(
      shipping.getPublicTracking('TEST-SHIPMENT'),
      /not found/i,
    );
    console.log('Shipment incident integration passed');
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
