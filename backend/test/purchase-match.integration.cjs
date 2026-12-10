require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { PurchaseInvoiceReconciliation20261210120000 } = require('../dist/migrations/20261210120000-PurchaseInvoiceReconciliation');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { PaymentService } = require('../dist/payment/payment.service');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { Delivery } = require('../dist/procurement/entities/delivery.entity');
const { InboundPlan, InboundReceipt } = require('../dist/inbound/entities/inbound.entity');
const { Invoice } = require('../dist/payment/entities');

async function main() {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'purchase_match',
    migrations: [PurchaseInvoiceReconciliation20261210120000],
  });
  try {
    const org = randomUUID();
    const otherOrg = randomUUID();
    const actor = randomUUID();
    const orders = db.getRepository(PurchaseOrder);
    const order = await orders.save({
      organization_id: org, po_number: 'PO-MATCH-01', status: 'received', currency: 'USD',
      total_amount: 37.15,
      order_items: [{ component_name: 'Gasket', quantity: 2, unit_price: 17.55 }],
    });
    const line = order.order_items[0];
    const procurement = Object.assign(Object.create(ProcurementService.prototype), { dataSource: db });
    const invoices = db.getRepository(Invoice);
    const payments = new PaymentService(invoices, null, null, null, null, null, { log: async () => {} }, db);
    const plan = await db.getRepository(InboundPlan).save({
      organization_id: org, warehouse_id: randomUUID(), warehouse_name: 'Receiving',
      item_id: randomUUID(), sku: 'GSK', item_name: 'Gasket', reference: 'Test receiving',
      purchase_order_id: order.id, order_line_id: line.id, expected_quantity: 2,
      accepted_quantity: 1, rejected_quantity: 1, expected_date: '2026-01-01', created_by: actor,
      status: 'cancelled',
    });
    await db.getRepository(InboundReceipt).save({
      organization_id: org, plan_id: plan.id, client_request_id: randomUUID(),
      request_fingerprint: 'test-receipt', accepted_quantity: 1, rejected_quantity: 1,
      received_by: actor, receiver_name: 'Receiving team',
    });
    await db.getRepository(Delivery).save({
      shipment_id: randomUUID(), purchase_order_id: order.id, status: 'received',
      items_received: [{ order_item_id: line.id, quantity_received: 1 }],
    });

    let match = await procurement.performThreeWayMatch(org, order.id);
    assert.equal(match.status, 'pending');
    assert.equal(match.lines[0].accepted, 2);
    assert.equal(match.lines[0].rejected, 1);
    assert.equal(match.lines[0].inbound_receipts, 1);
    assert.ok(match.discrepancies.some((issue) => issue.type === 'INVOICE_MISSING'));
    await assert.rejects(procurement.performThreeWayMatch(otherOrg, order.id), /not found/i);

    const input = {
      organization_id: org, po_id: order.id, invoice_number: 'SUP-001', currency: 'USD',
      subtotal: '35.10', tax_amount: '2.05', total_amount: '37.15',
      line_items: [{ order_item_id: line.id, quantity: 2, unit_price: '17.55' }],
    };
    await assert.rejects(payments.createInvoice({ ...input, organization_id: otherOrg }), /not found/i);
    await assert.rejects(payments.createInvoice({ ...input, subtotal: '35.09' }), /add up/i);
    await assert.rejects(payments.createInvoice({
      ...input, line_items: [{ order_item_id: randomUUID(), quantity: 2, unit_price: '17.55' }],
    }), /reference a unique line/i);
    const invoice = await payments.createInvoice(input, actor);
    assert.equal(Number((await invoices.findOneByOrFail({ id: invoice.id })).amount_remaining), 37.15);
    assert.equal((await procurement.performThreeWayMatch(org, order.id)).status, 'pending');
    await assert.rejects(payments.createInvoice(input), /already exists/i);
    await invoices.update(invoice.id, { status: 'issued' });
    match = await procurement.performThreeWayMatch(org, order.id);
    assert.equal(match.matched, true);
    assert.equal(match.lines[0].invoiced, 2);

    const extra = await payments.createInvoice({ ...input, invoice_number: 'SUP-002', currency: 'EUR' });
    match = await procurement.performThreeWayMatch(org, order.id);
    assert.equal(match.status, 'variance');
    assert.ok(match.discrepancies.some((issue) => issue.type === 'OVER_BILLING'));
    assert.ok(match.discrepancies.some((issue) => issue.type === 'CURRENCY_MISMATCH'));
    await invoices.update(extra.id, { status: 'cancelled' });
    assert.equal((await procurement.performThreeWayMatch(org, order.id)).matched, true);
    console.log('Purchase match integration passed (' + db.options.type + ')');
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
