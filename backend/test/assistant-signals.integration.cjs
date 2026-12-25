require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AssistantService } = require('../dist/assistant/assistant.service');
const { InboundPlan } = require('../dist/inbound/entities/inbound.entity');
const { Stocktake } = require('../dist/stock-control/entities/stocktake.entity');
const { OperationTask } = require('../dist/operations/entities/operation-task.entity');
const { Shipment } = require('../dist/shipment/entities/shipment.entity');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { Dispute } = require('../dist/dispute/entities/dispute.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'assistant_signals' });
  try {
    const org = randomUUID(), other = randomUUID(), actor = randomUUID();
    const now = new Date(), yesterday = new Date(now.getTime() - 86400000);
    const day = yesterday.toISOString().slice(0, 10);
    for (const organization_id of [org, other]) {
      await db.getRepository(InboundPlan).save({ organization_id, warehouse_id: randomUUID(), warehouse_name: 'WH',
        item_id: randomUUID(), sku: 'SKU', item_name: 'Item', reference: 'ref', expected_quantity: 1, expected_date: day, created_by: actor });
    }
    await db.getRepository(Stocktake).save({ organization_id: org, warehouse_id: randomUUID(), warehouse_name: 'WH', title: 'Count', created_by: actor, status: 'submitted' });
    await db.getRepository(OperationTask).save({ organization_id: org, creator_id: actor, title: 'Review', status: 'blocked', due_at: yesterday });
    await db.getRepository(OperationTask).save({ organization_id: org, creator_id: actor, title: 'Private case',
      status: 'blocked', due_at: yesterday, resource_type: 'dispute_case', resource_id: randomUUID() });
    await db.getRepository(Dispute).save([
      { dispute_number: 'D-1', order_id: randomUUID(), order_number: 'PO-1', product_name: 'Item',
        buyer_org_id: other, seller_org_id: org, raised_by_user_id: actor, raised_by_role: 'buyer', reason: 'quality', description: 'Review', status: 'open' },
      { dispute_number: 'D-2', order_id: randomUUID(), order_number: 'PO-2', product_name: 'Item',
        buyer_org_id: org, seller_org_id: other, raised_by_user_id: actor, raised_by_role: 'buyer', reason: 'quality', description: 'Review', status: 'resolved', settlement_status: 'submitted' },
    ]);
    await db.getRepository(Shipment).save({ organization_id: org, po_id: randomUUID(), tracking_number: 'TEST', carrier: 'Test', status: 'lost' });
    await db.getRepository(PurchaseOrder).save([{ organization_id: org, po_number: 'PO-1', total_amount: 10, currency: 'INR' },
      { organization_id: org, po_number: 'PO-2', total_amount: 20, currency: 'USD' }]);
    const result = await new AssistantService(db).getOverview(org);
    assert.equal(result.metrics.overdue_inbound, 1); assert.equal(result.metrics.submitted_stocktakes, 1);
    assert.equal(result.metrics.overdue_operations, 1); assert.equal(result.metrics.blocked_operations, 1);
    assert.equal(result.metrics.shipment_exceptions, 1); assert.equal(result.metrics.po_value_30d, 0);
    assert.equal(result.spend_by_currency.INR, '10.00'); assert.equal(result.spend_by_currency.USD, '20.00');
    assert.ok(result.attention.find(x => x.type === 'overdue_inbound').evidence);
    assert.equal((await new AssistantService(db).getOverview(other)).metrics.overdue_operations, 0);
    const manager = await new AssistantService(db).getOverview(org, 'procurement_manager');
    assert.equal(manager.metrics.dispute_actions, 1); assert.equal(manager.metrics.settlement_actions, 1);
    assert.equal(manager.metrics.blocked_operations, 2);
    assert.ok(manager.attention.find(x => x.type === 'settlement_actions').evidence);
    const viewer = await new AssistantService(db).getOverview(org, 'viewer');
    assert.equal(viewer.metrics.dispute_actions, undefined); assert.equal(viewer.metrics.blocked_operations, 1);
    assert.equal(viewer.metrics.overdue_operations, 1);
    console.log('Assistant signals integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
