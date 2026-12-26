require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const {
  InboundReceiving20261113180000,
} = require('../dist/migrations/20261113180000-InboundReceiving');
const { InboundService } = require('../dist/inbound/inbound.service');
const { InboundPlanImportRequests20261231100000 } = require('../dist/migrations/20261231100000-InboundPlanImportRequests');
const {
  InboundPlan,
  InboundReceipt,
} = require('../dist/inbound/entities/inbound.entity');
const {
  PoInboundSubscriber,
} = require('../dist/inbound/po-inbound.subscriber');
const {
  InventoryConsistencySubscriber,
} = require('../dist/inventory/inventory-consistency.subscriber');
const { OperationsService } = require('../dist/operations/operations.service');
const {
  StockControlService,
} = require('../dist/stock-control/stock-control.service');
const {
  ProcurementService,
} = require('../dist/procurement/procurement.service');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const {
  Warehouse,
  InventoryItem,
  InventoryMovement,
  InventoryLot,
} = require('../dist/inventory/entities');
const {
  PurchaseOrder,
} = require('../dist/procurement/entities/purchase-order.entity');
const { OrderItem } = require('../dist/procurement/entities/order-item.entity');
const { ApiKeyService } = require('../dist/auth/services/api-key.service');
(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'inbound_test',
    migrations: [InboundReceiving20261113180000, InboundPlanImportRequests20261231100000],
  });
  new InventoryConsistencySubscriber(db);
  new PoInboundSubscriber(db);
  try {
    const org = await db
      .getRepository(Organization)
      .save({ name: 'Inbound Test', type: 'Buyer', status: 'active' });
    const other = await db
      .getRepository(Organization)
      .save({ name: 'Other Test', type: 'Buyer', status: 'active' });
    const actor = await db.getRepository(User).save({
      organization_id: org.id,
      email: 'receiver@example.test',
      first_name: 'Receiver',
      last_name: 'One',
      password_hash: 'test-only',
      role: 'procurement_manager',
    });
    const outsider = { ...actor, organization_id: other.id };
    const warehouse = await db
      .getRepository(Warehouse)
      .save({ organization_id: org.id, name: 'Receiving', code: 'RCV' });
    const itemRepo = db.getRepository(InventoryItem);
    const item = await itemRepo.save({
      warehouse_id: warehouse.id,
      sku: 'RCV-A',
      name: 'Components',
      quantity_on_hand: 5,
      quantity_reserved: 2,
      quantity_available: 3,
      quantity_on_order: 3,
      reorder_point: 5,
    });
    const operations = new OperationsService(db, {
      createNotification: async () => ({}),
    });
    const inbound = new InboundService(db, operations);
    let plan = await inbound.create(actor, {
      warehouse_id: warehouse.id,
      item_id: item.id,
      reference: 'Supplier delivery',
      expected_quantity: 10,
      expected_date: '2020-01-01',
    });
    assert.equal(
      Number((await itemRepo.findOneBy({ id: item.id })).quantity_on_order),
      13,
    );
    assert.equal((await operations.signals(actor)).totals.inbound_plan, 1);
    await assert.rejects(inbound.detail(outsider, plan.id), /not found/);
    const receiptRequest = {
      version: plan.version,
      client_request_id: randomUUID(),
      accepted_quantity: 4,
      rejected_quantity: 2,
      delivery_reference: 'SLIP-1',
      notes: 'Two units damaged',
      lot_number: 'LOT-RECEIPT-1',
      expiry_date: '2099-01-01',
    };
    const first = await inbound.receive(actor, plan.id, receiptRequest);
    plan = first.plan;
    assert.equal(plan.status, 'partial');
    assert.equal(plan.remaining_quantity, 6);
    let balance = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_hand), 9);
    assert.equal(Number(balance.quantity_available), 7);
    assert.equal(Number(balance.quantity_on_order), 9);
    assert.equal(
      (await inbound.receive(actor, plan.id, receiptRequest)).idempotent_replay,
      true,
    );
    assert.equal(await db.getRepository(InboundReceipt).count(), 1);
    assert.equal(await db.getRepository(InventoryLot).count(), 1);
    assert.equal(
      Number(
        (
          await db
            .getRepository(InventoryLot)
            .findOneBy({ lot_number: 'LOT-RECEIPT-1' })
        ).quantity,
      ),
      4,
    );
    await assert.rejects(
      inbound.receive(actor, plan.id, {
        ...receiptRequest,
        lot_number: 'DIFFERENT-LOT',
      }),
      /different receipt/,
    );
    await assert.rejects(
      inbound.receive(actor, plan.id, {
        ...receiptRequest,
        accepted_quantity: 5,
      }),
      /different receipt/,
    );
    await assert.rejects(
      inbound.receive(actor, plan.id, {
        ...receiptRequest,
        version: plan.version,
        client_request_id: randomUUID(),
        accepted_quantity: 7,
        rejected_quantity: 0,
      }),
      /exceed/,
    );
    const quality = await inbound.qualityTask(actor, plan.id);
    assert.equal(quality.resource_type, 'inbound_plan');
    assert.equal(quality.id, (await inbound.qualityTask(actor, plan.id)).id);
    const oldVersion = plan.version;
    plan = await inbound.cancel(actor, plan.id, {
      version: oldVersion,
      reason: 'Supplier cancelled replacement',
    });
    await inbound.cancel(actor, plan.id, {
      version: oldVersion,
      reason: 'Retry cancellation',
    });
    assert.equal(plan.remaining_quantity, 0);
    balance = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_order), 3);
    assert.equal(Number(balance.quantity_on_hand), 9);
    const po = await db.getRepository(PurchaseOrder).save({
      organization_id: org.id,
      po_number: 'PO-INBOUND',
      supplier_id: randomUUID(),
      status: 'acknowledged',
      supplier_name: 'Supplier',
    });
    const lines = await db.getRepository(OrderItem).save([
      {
        purchase_order_id: po.id,
        component_name: 'Line A',
        quantity: 6,
        unit_price: 1,
      },
      {
        purchase_order_id: po.id,
        component_name: 'Line B',
        quantity: 4,
        unit_price: 1,
      },
    ]);
    let a = await inbound.create(actor, {
      warehouse_id: warehouse.id,
      item_id: item.id,
      reference: 'PO-A',
      purchase_order_id: po.id,
      order_line_id: lines[0].id,
      expected_quantity: 6,
      expected_date: '2030-01-01',
    });
    let b = await inbound.create(actor, {
      warehouse_id: warehouse.id,
      item_id: item.id,
      reference: 'PO-B',
      purchase_order_id: po.id,
      order_line_id: lines[1].id,
      expected_quantity: 4,
      expected_date: '2030-01-01',
    });
    await assert.rejects(
      inbound.create(actor, {
        warehouse_id: warehouse.id,
        item_id: item.id,
        reference: 'Overbook',
        purchase_order_id: po.id,
        order_line_id: lines[0].id,
        expected_quantity: 1,
        expected_date: '2030-01-01',
      }),
      /available/,
    );
    const reserved = await itemRepo.findOneBy({ id: item.id });
    reserved.is_active = false;
    await assert.rejects(itemRepo.save(reserved), /reserved stock/);
    await itemRepo.update(item.id, { quantity_reserved: 0, quantity_available: Number(reserved.quantity_on_hand) });
    const deactivate = await itemRepo.findOneBy({ id: item.id });
    deactivate.is_active = false;
    await assert.rejects(itemRepo.save(deactivate), /incoming stock plans/);
    await itemRepo.update(item.id, { quantity_reserved: 2, quantity_available: Number(reserved.quantity_on_hand) - 2 });
    const cancelPo = await db
      .getRepository(PurchaseOrder)
      .findOneBy({ id: po.id });
    cancelPo.status = 'cancelled';
    await assert.rejects(
      db.getRepository(PurchaseOrder).save(cancelPo),
      /incoming stock plans/,
    );
    const procurement = new ProcurementService(db);
    if (db.options.type === 'postgres') {
      await assert.rejects(itemRepo.update(item.id, { quantity_on_order: 0 }), /incoming commitments/);
      await assert.rejects(db.getRepository(PurchaseOrder).update(po.id, { status: 'cancelled' }), /incoming commitments/);
      await assert.rejects(db.query(`UPDATE "${db.options.schema}".inventory_items SET quantity_on_hand = quantity_on_hand + 1 WHERE id = $1`, [item.id]), /advanced inventory version/);
    }
    await assert.rejects(
      procurement.bulkUpdatePoStatus(org.id, [po.id], 'cancelled', actor.id),
      /incoming commitments/,
    );
    a = (
      await inbound.receive(actor, a.id, {
        version: a.version,
        client_request_id: randomUUID(),
        accepted_quantity: 6,
        rejected_quantity: 0,
      })
    ).plan;
    assert.equal(
      (await db.getRepository(PurchaseOrder).findOneBy({ id: po.id })).status,
      'acknowledged',
    );
    b = (
      await inbound.receive(actor, b.id, {
        version: b.version,
        client_request_id: randomUUID(),
        accepted_quantity: 4,
        rejected_quantity: 0,
      })
    ).plan;
    const receivedPo = await db
      .getRepository(PurchaseOrder)
      .findOneBy({ id: po.id });
    assert.equal(receivedPo.status, 'received');
    assert.ok(receivedPo.actual_delivery_date);
    const scorecard = (
      await operations.scorecards(actor, '2020-01-01')
    ).items.find((row) => row.supplier_id === po.supplier_id);
    assert.equal(scorecard.receipt_samples, 2);
    assert.equal(scorecard.rejected_deliveries, 0);
    assert.equal(
      Number(
        (await db.getRepository(OrderItem).findOneBy({ id: lines[0].id }))
          .received_quantity,
      ),
      6,
    );
    const planner = await new StockControlService(db, operations).plan(actor, {
      history_days: 30,
      lead_days: 7,
      safety_days: 3,
      target_days: 30,
      page: 1,
      limit: 50,
    });
    assert.equal(planner.items[0].on_order, 3);
    assert.equal(await db.getRepository(InventoryMovement).count(), 3);
    assert.equal(
      ApiKeyService.roleCanUseScope('workspace', 'viewer', 'inbound:write'),
      false,
    );
    assert.equal(
      ApiKeyService.roleCanUseScope(
        'workspace',
        'procurement_manager',
        'inbound:write',
      ),
      true,
    );
    assert.equal((await inbound.receipts(actor, a.id)).total, 1);
    assert.ok((await db.getRepository(InboundPlan).count()) > 0);
    // Exercise the incoming-plan guard independently of the reservation guard.
    const guardedItem = await itemRepo.save({ warehouse_id: warehouse.id, sku: 'GUARD',
      name: 'Guard item', quantity_on_hand: 0, quantity_reserved: 0,
      quantity_available: 0, quantity_on_order: 0 });
    await inbound.create(actor, { warehouse_id: warehouse.id, item_id: guardedItem.id,
      reference: 'Guard plan', expected_quantity: 1, expected_date: '2030-01-01' });
    const guarded = await itemRepo.findOneBy({ id: guardedItem.id });
    guarded.is_active = false;
    await assert.rejects(itemRepo.save(guarded), /incoming stock plans/);
    const importPo = await db.getRepository(PurchaseOrder).save({
      organization_id: org.id, po_number: 'PO-IMPORT', supplier_id: randomUUID(),
      status: 'acknowledged', supplier_name: 'Import Supplier',
    });
    const importLine = await db.getRepository(OrderItem).save({ purchase_order_id: importPo.id,
      component_name: 'Imported line', quantity: 5, unit_price: 1 });
    const row = { sku: item.sku, reference: 'PO import', expected_quantity: 2, expected_date: '2030-01-01',
      purchase_order_id: importPo.id, order_line_id: importLine.id };
    const payload = { warehouse_id: warehouse.id, rows: [row, { ...row, expected_quantity: 3 }] };
    const overbooked = await inbound.validatePlansImport(actor, { ...payload, rows: [...payload.rows, { ...row, expected_quantity: 1 }] });
    assert.equal(overbooked.invalid_count, 1);
    await assert.rejects(inbound.commitPlansImport(actor, { ...payload, rows: [...payload.rows, { ...row, expected_quantity: 1 }] }), /Import aborted/);
    const invalid = await inbound.validatePlansImport(actor, { warehouse_id: warehouse.id, rows: [
      { ...row, expected_quantity: 0.00001, expected_date: '2030-02-31' },
      { ...row, order_line_id: '' }, { ...row, expected_quantity: 1.5 },
    ] });
    assert.equal(invalid.invalid_count, 3);
    await assert.rejects(inbound.validatePlansImport(outsider, payload), /not found/);
    const imported = await inbound.commitPlansImport(actor, payload);
    assert.equal(imported.created_count, 2);
    const importedPlans = await db.getRepository(InboundPlan).findBy({ purchase_order_id: importPo.id });
    assert.equal(importedPlans.length, 2);
    assert.ok(importedPlans.every(p => p.order_line_id === importLine.id && p.supplier_name === 'Import Supplier'));
    await assert.rejects(inbound.commitPlansImport(actor, payload), /Import aborted/);
    const importRequest = { warehouse_id: warehouse.id, client_request_id: randomUUID(), atomic: false, rows: [
      { sku: item.sku, reference: 'Retry safe', expected_quantity: 2, expected_date: '2030-01-01' },
      { sku: item.sku, reference: 'Simulated failure', expected_quantity: 3, expected_date: '2030-01-01' },
    ] };
    const beforeImport = Number((await itemRepo.findOneByOrFail({ id: item.id })).quantity_on_order);
    const createPlan = inbound.createPlan.bind(inbound);
    inbound.createPlan = async (user, row, manager) => {
      const created = await createPlan(user, row, manager);
      if (row.reference === 'Simulated failure') throw new Error('Simulated row failure');
      return created;
    };
    let firstImport;
    try { firstImport = await inbound.commitPlansImport(actor, importRequest); }
    finally { inbound.createPlan = createPlan; }
    assert.equal(firstImport.created_count, 1);
    assert.equal(firstImport.failed_count, 1);
    assert.equal(Number((await itemRepo.findOneByOrFail({ id: item.id })).quantity_on_order), beforeImport + 2);
    const replayImport = await inbound.commitPlansImport(actor, importRequest);
    assert.equal(replayImport.idempotent_replay, true);
    assert.deepEqual(replayImport.created, firstImport.created);
    assert.deepEqual(replayImport.failed, firstImport.failed);
    await assert.rejects(inbound.commitPlansImport(actor, { ...importRequest, atomic: true }), /different details/);
    assert.equal(Number((await itemRepo.findOneByOrFail({ id: item.id })).quantity_on_order), beforeImport + 2);
    const concurrentRequest = { warehouse_id: warehouse.id, client_request_id: randomUUID(),
      rows: [{ sku: item.sku, reference: 'Concurrent retry', expected_quantity: 1, expected_date: '2030-01-01' }] };
    const concurrent = await Promise.all([inbound.commitPlansImport(actor, concurrentRequest), inbound.commitPlansImport(actor, concurrentRequest)]);
    assert.equal(concurrent.filter(r => r.idempotent_replay).length, 1);
    assert.deepEqual(concurrent[0].created, concurrent[1].created);
    assert.equal(Number((await itemRepo.findOneByOrFail({ id: item.id })).quantity_on_order), beforeImport + 3);
    await assert.rejects(inbound.commitPlansImport({ ...actor, id: randomUUID() }, concurrentRequest), /different details/);
    console.log(
      'PASS inbound: atomic balances, partial/rejected receipts, linked lots, idempotency, PO allocations, supplier quality, legacy guards, tenant isolation, planner/Operations integration',
    );
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
