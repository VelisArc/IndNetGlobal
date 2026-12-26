/* Isolated integration smoke: real SQLite transactions; no production access. */
require('reflect-metadata');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { OperationsService } = require('../dist/operations/operations.service');
const {
  OperationsReminderService,
} = require('../dist/operations/operations-reminder.service');
const { JobHealthService } = require('../dist/observability/job-health.service');
const {
  OperationTask,
} = require('../dist/operations/entities/operation-task.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { ProductVariant } = require('../dist/catalog/entities/product-variant.entity');
const { VariantStockEvent } = require('../dist/catalog/entities/variant-stock-event.entity');
const { User } = require('../dist/iam/entities/user.entity');
const {
  Notification,
} = require('../dist/notifications/entities/notification.entity');
const { Warehouse, InventoryItem } = require('../dist/inventory/entities');
const {
  PurchaseOrder,
} = require('../dist/procurement/entities/purchase-order.entity');
const { GeoEntity, GeoListing, GeoLead } = require('../dist/geo/entities');

(async () => {
  const db = new DataSource({
    type: 'better-sqlite3',
    database: ':memory:',
    entities: [join(__dirname, '../dist/**/entities/*.js')],
    synchronize: true,
  });
  await db.initialize();
  try {
    const orgs = db.getRepository(Organization);
    const org = await orgs.save(
      orgs.create({ name: 'Integration A', type: 'Buyer', status: 'active' }),
    );
    const otherOrg = await orgs.save(
      orgs.create({ name: 'Integration B', type: 'Buyer', status: 'active' }),
    );
    const users = db.getRepository(User);
    const actor = await users.save(
      users.create({
        organization_id: org.id,
        email: 'a@example.test',
        first_name: 'Owner',
        last_name: 'A',
        password_hash: 'test-only',
        role: 'org_admin',
      }),
    );
    const member = await users.save(
      users.create({
        organization_id: org.id,
        email: 'b@example.test',
        first_name: 'Member',
        last_name: 'B',
        password_hash: 'test-only',
        role: 'procurement_manager',
      }),
    );
    const outsider = await users.save(
      users.create({
        organization_id: otherOrg.id,
        email: 'c@example.test',
        first_name: 'Other',
        last_name: 'C',
        password_hash: 'test-only',
        role: 'org_admin',
      }),
    );
    const notifications = require('./support/test-notifications.cjs').testNotifications(db);
    const operations = new OperationsService(db, notifications);
    {
    const place = await db.getRepository(GeoEntity).save({ name: 'Pune', type: 'city' });
    const listing = await db.getRepository(GeoListing).save({
      geo_entity_id: place.id, organization_id: org.id, title: 'Warehouse', status: 'active',
    });
    const enquiry = await db.getRepository(GeoLead).save({
      geo_listing_id: listing.id, name: 'Buyer', email: 'buyer@example.test', source: 'website',
    });
    const signals = await operations.signals(actor);
    const geoSignal = signals.items.find((item) => item.resource_id === enquiry.id);
    assert.equal(geoSignal.resource_type, 'geo_lead');
    assert.equal(geoSignal.href, `/workspace/geo?lead=${enquiry.id}`);
    assert.equal((await operations.signals(outsider)).totals.geo_lead, 0);
    await assert.rejects(
      operations.triage(outsider, { resource_type: 'geo_lead', resource_id: enquiry.id }),
      /Geo enquiry not found/,
    );
    const geoTask = await operations.triage(actor, { resource_type: 'geo_lead', resource_id: enquiry.id });
    assert.equal((await operations.triage(actor, { resource_type: 'geo_lead', resource_id: enquiry.id })).id, geoTask.id);
    assert.equal((await operations.detail(actor, geoTask.id)).linked_href, geoSignal.href);
    await db.getRepository(GeoLead).update(enquiry.id, { qualification_status: 'qualified' });
    assert.equal((await operations.signals(actor)).totals.geo_lead, 0);
    await assert.rejects(
      operations.triage(actor, { resource_type: 'geo_lead', resource_id: enquiry.id }),
      /no longer has an active exception/,
    );
    await db.getRepository(GeoLead).update(enquiry.id, {
      status: 'follow_up', follow_up_at: new Date(Date.now() + 60000),
    });
    assert.equal((await operations.signals(actor)).totals.geo_lead, 0);
    await db.getRepository(GeoLead).update(enquiry.id, {
      follow_up_at: new Date(Date.now() - 60000),
    });
    const due = (await operations.signals(actor)).items.find((item) => item.resource_id === enquiry.id);
    assert.equal(due.priority, 'high');
    assert.equal((await operations.triage(actor, { resource_type: 'geo_lead', resource_id: enquiry.id })).id, geoTask.id);
    }
    const first = await operations.create(actor, {
      title: 'Approve replenishment',
    });
    const child = await operations.create(actor, {
      title: 'Place replenishment order',
      assignee_id: member.id,
      blocked_by_id: first.id,
      checklist: [{ id: randomUUID(), text: 'Confirm quantity', done: false }],
    });
    assert.equal(await db.getRepository(Notification).countBy({ user_id: member.id, type: 'operations_task_assigned' }), 1);
    assert.equal(await db.getRepository(Notification).countBy({ user_id: outsider.id, type: 'operations_task_assigned' }), 0);
    await assert.rejects(
      operations.detail(outsider, first.id),
      /Task not found/,
    );
    await assert.rejects(
      operations.create(actor, {
        title: 'Invalid assignment',
        assignee_id: outsider.id,
      }),
      /active member/,
    );
    await assert.rejects(
      operations.update(actor, first.id, {
        version: 1,
        blocked_by_id: child.id,
      }),
      /cycle/,
    );
    await assert.rejects(
      operations.update(actor, child.id, { version: 1, status: 'done' }),
      /checklist/,
    );
    await assert.rejects(
      operations.update(actor, child.id, {
        version: 1,
        status: 'done',
        checklist: child.checklist.map((i) => ({ ...i, done: true })),
      }),
      /dependency/,
    );
    await operations.update(actor, first.id, { version: 1, status: 'done' });
    const completed = await operations.update(actor, child.id, {
      version: 1,
      status: 'done',
      checklist: child.checklist.map((i) => ({ ...i, done: true })),
    });
    assert.equal(completed.status, 'done');
    await assert.rejects(
      operations.update(actor, child.id, { version: 1, status: 'todo' }),
      /task changed/,
    );
    await operations.comment(member, child.id, 'Order ready for release');
    assert.equal((await operations.events(actor, child.id)).total, 3);
    const warehouse = await db
      .getRepository(Warehouse)
      .save({ organization_id: org.id, name: 'Main', code: 'MAIN' });
    const stock = await db
      .getRepository(InventoryItem)
      .save({
        warehouse_id: warehouse.id,
        name: 'Steel coils',
        sku: 'STEEL',
        quantity_available: 2,
        reorder_point: 10,
        reorder_quantity: 20,
      });
    const signals = await operations.signals(actor);
    assert.equal(signals.totals.inventory, 1);
    assert.equal((await operations.signals(outsider)).items.length, 0);
    const followup = await operations.triage(actor, {
      resource_type: 'inventory',
      resource_id: stock.id,
    });
    const repeated = await operations.triage(actor, {
      resource_type: 'inventory',
      resource_id: stock.id,
    });
    assert.equal(followup.id, repeated.id);
    const listingProduct = await db.getRepository(Product).save({ organization_id: org.id, name: 'Catalog steel',
      status: 'active', visibility: 'public', base_price: 100 });
    const variant = await db.getRepository(ProductVariant).save({ product_id: listingProduct.id,
      name: 'Large', sku: 'STOCK-DRIFT', price: 100, stock_quantity: 3 });
    await db.getRepository(VariantStockEvent).save({ organization_id: org.id, product_id: listingProduct.id,
      variant_id: variant.id, sequence: 1, type: 'opening', quantity_before: 0, quantity_after: 5, quantity_change: 5 });
    const stockSignal = (await operations.signals(actor)).items.find(item => item.resource_id === variant.id);
    assert.equal(stockSignal.resource_type, 'variant_stock');
    assert.equal((await operations.signals(outsider)).totals.variant_stock, 0);
    await assert.rejects(operations.triage(outsider, { resource_type: 'variant_stock', resource_id: variant.id }), /not found/);
    const stockTask = await operations.triage(actor, { resource_type: 'variant_stock', resource_id: variant.id });
    assert.equal((await operations.triage(actor, { resource_type: 'variant_stock', resource_id: variant.id })).id, stockTask.id);
    assert.equal((await operations.detail(actor, stockTask.id)).linked_href,
      `/workspace/products?variantProduct=${listingProduct.id}&variant=${variant.id}`);
    await db.getRepository(ProductVariant).update(variant.id, { stock_quantity: 5 });
    assert.equal((await operations.signals(actor)).totals.variant_stock, 0);
    await assert.rejects(operations.triage(actor, { resource_type: 'variant_stock', resource_id: variant.id }), /no longer/);
    await users.update(member.id, { email_verified: true, preferences: { notifications: {
      email_enabled: true, per_type: { operations_task_overdue: { email: true } },
    } } });
    const due = await operations.create(actor, {
      title: 'Urgent deadline',
      assignee_id: member.id,
      due_at: new Date(Date.now() - 10000).toISOString(),
    });
    const reminders = new OperationsReminderService(db, new JobHealthService(), notifications);
    assert.equal((await reminders.run()).reminded, 1);
    assert.equal((await reminders.run()).reminded, 0);
    assert.ok(
      (await db.getRepository(OperationTask).findOneBy({ id: due.id }))
        .overdue_notified_at,
    );
    const jobs = db.getRepository(require('../dist/notifications/entities/notification-delivery-job.entity').NotificationDeliveryJob);
    assert.equal(await jobs.countBy({ recipient_user_id: member.id, notification_type: 'operations_task_overdue', status: 'pending' }), 1);
    await users.update(member.id, { preferences: { notifications: { in_app_enabled: false, email_enabled: true } } });
    const muted = await operations.create(actor, { title: 'Muted deadline', assignee_id: member.id,
      due_at: new Date(Date.now() - 10000).toISOString() });
    assert.equal((await reminders.run()).reminded, 1);
    assert.equal(await db.getRepository(Notification).countBy({ user_id: member.id, type: 'operations_task_overdue' }), 1);
    assert.equal(await jobs.countBy({ recipient_user_id: member.id, notification_type: 'operations_task_overdue' }), 1);
    assert.ok((await db.getRepository(OperationTask).findOneBy({ id: muted.id })).overdue_notified_at);
    const pos = db.getRepository(PurchaseOrder);
    const supplier = randomUUID();
    await pos.save([
      {
        organization_id: org.id,
        po_number: 'TEST-INR',
        supplier_id: supplier,
        supplier_name: 'Steel Works',
        status: 'received',
        currency: 'INR',
        total_amount: 100,
        delivery_date: '2026-01-01',
        actual_delivery_date: new Date('2026-01-01'),
      },
      {
        organization_id: org.id,
        po_number: 'TEST-USD',
        supplier_id: supplier,
        supplier_name: 'Steel Works',
        status: 'acknowledged',
        currency: 'USD',
        total_amount: 50,
      },
    ]);
    const scorecards = await operations.scorecards(actor, '2020-01-01');
    assert.equal(scorecards.items.length, 2);
    assert.equal(
      scorecards.items.find((s) => s.currency === 'INR').on_time_percent,
      100,
    );
    assert.equal(
      scorecards.items.find((s) => s.currency === 'USD').on_time_percent,
      null,
    );
    assert.equal(
      (await operations.scorecards(outsider, '2020-01-01')).items.length,
      0,
    );
    console.log(
      'PASS operations integration: tenant isolation, assignees, dependencies, checklist completion, version conflicts, history, stock signals, idempotent triage, reminder deduplication, supplier currency separation',
    );
  } finally {
    await db.destroy();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
