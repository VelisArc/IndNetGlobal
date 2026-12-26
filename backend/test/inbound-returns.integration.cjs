require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const {
  InboundReceiving20261113180000,
} = require('../dist/migrations/20261113180000-InboundReceiving');
const {
  InboundReturnsAndDunning20261225180000,
} = require('../dist/migrations/20261225180000-InboundReturnsAndDunning');
const { ReturnRecovery20261227090000 } = require('../dist/migrations/20261227090000-ReturnRecovery');
const { PartialReturnRecovery20261229210000 } = require('../dist/migrations/20261229210000-PartialReturnRecovery');
const { ReceiptLotAllocations20261227100000 } = require('../dist/migrations/20261227100000-ReceiptLotAllocations');
const { ReceiptLotEvidenceSafety20261227130000 } = require('../dist/migrations/20261227130000-ReceiptLotEvidenceSafety');
const { ReceiptLotAllocation } = require('../dist/inbound/entities/receipt-lot-allocation.entity');
const { InboundReceipt } = require('../dist/inbound/entities/inbound.entity');
const { ReceiptLotAllocationService } = require('../dist/inbound/receipt-lot-allocation.service');
const { InboundService } = require('../dist/inbound/inbound.service');
const {
  InboundReturnsService,
} = require('../dist/inbound/inbound-returns.service');
const {
  PoInboundSubscriber,
} = require('../dist/inbound/po-inbound.subscriber');
const {
  InventoryConsistencySubscriber,
} = require('../dist/inventory/inventory-consistency.subscriber');
const { OperationsService } = require('../dist/operations/operations.service');
const {
  ProcurementService,
} = require('../dist/procurement/procurement.service');
const { PaymentService } = require('../dist/payment/payment.service');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const {
  Warehouse,
  InventoryItem,
  InventoryLot,
  InventoryMovement,
} = require('../dist/inventory/entities');
const {
  PurchaseOrder,
} = require('../dist/procurement/entities/purchase-order.entity');
const { OrderItem } = require('../dist/procurement/entities/order-item.entity');
const {
  Invoice,
  PaymentTransaction,
  PaymentTerm,
  CurrencyExchangeRate,
  RecurringInvoiceSchedule,
  DunningLog,
} = require('../dist/payment/entities');
const {
  Stocktake,
} = require('../dist/stock-control/entities/stocktake.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'returns_test',
    migrations: [
      InboundReceiving20261113180000,
      InboundReturnsAndDunning20261225180000,
      ReturnRecovery20261227090000,
      ReceiptLotAllocations20261227100000,
      ReceiptLotEvidenceSafety20261227130000,
      PartialReturnRecovery20261229210000,
    ],
  });
  new InventoryConsistencySubscriber(db);
  new PoInboundSubscriber(db);
  try {
    const org = await db
      .getRepository(Organization)
      .save({ name: 'Returns Test Org', type: 'Buyer', status: 'active' });
    const otherOrg = await db
      .getRepository(Organization)
      .save({ name: 'Other Org', type: 'Buyer', status: 'active' });
    const actor = await db.getRepository(User).save({
      organization_id: org.id,
      email: 'ops@returns.test',
      first_name: 'Ops',
      last_name: 'Lead',
      password_hash: 'test-only',
      role: 'org_admin',
      status: 'active',
    });
    const outsider = { ...actor, organization_id: otherOrg.id };

    const warehouse = await db
      .getRepository(Warehouse)
      .save({ organization_id: org.id, name: 'Main WH', code: 'MAIN' });
    const itemRepo = db.getRepository(InventoryItem);
    const item = await itemRepo.save({
      warehouse_id: warehouse.id,
      sku: 'RET-SKU-1',
      name: 'Valve Assembly',
      unit_of_measure: 'pcs',
      quantity_on_hand: 2,
      quantity_reserved: 2,
      quantity_available: 0,
      quantity_on_order: 0,
      reorder_point: 5,
    });

    const po = await db.getRepository(PurchaseOrder).save({
      organization_id: org.id,
      po_number: 'PO-RET-001',
      status: 'acknowledged',
      currency: 'INR',
      supplier_id: randomUUID(),
      supplier_name: 'Acme Valves',
      total_amount: 1000,
      order_items: [
        { component_name: 'Valve Assembly', quantity: 10, unit_price: 100 },
      ],
    });
    const poLine = po.order_items[0];

    const notified = [];
    const notifier = {
      createNotification: async (payload) => {
        notified.push(payload);
        return payload;
      },
    };
    const operations = new OperationsService(db, notifier);
    const payments = new PaymentService(
      db.getRepository(Invoice),
      db.getRepository(PaymentTransaction),
      db.getRepository(PaymentTerm),
      db.getRepository(Organization),
      db.getRepository(CurrencyExchangeRate),
      db.getRepository(RecurringInvoiceSchedule),
      { log: async () => {} },
      db,
      db.getRepository(DunningLog),
      db.getRepository(User),
      notifier,
    );
    const inbound = new InboundService(db, operations);
    const returns = new InboundReturnsService(db, operations, payments);
    const procurement = Object.assign(
      Object.create(ProcurementService.prototype),
      { dataSource: db },
    );

    // 1. Plan & receive all 10 units with lot
    let plan = await inbound.create(actor, {
      warehouse_id: warehouse.id,
      item_id: item.id,
      reference: 'ASN-RET-1',
      purchase_order_id: po.id,
      order_line_id: poLine.id,
      expected_quantity: 10,
      expected_date: '2026-12-01',
    });
    const received = await inbound.receive(actor, plan.id, {
      version: plan.version,
      client_request_id: randomUUID(),
      accepted_quantity: 10,
      rejected_quantity: 0,
      delivery_reference: 'DN-1',
      notes: 'Full delivery',
      lot_number: 'LOT-V1',
    });
    plan = received.plan;
    const receipt = received.receipt;
    assert.equal(plan.status, 'received');
    assert.equal(
      (await db.getRepository(PurchaseOrder).findOneBy({ id: po.id })).status,
      'received',
    );

    // 2. Create & issue supplier invoice for 10 units = 1000 INR
    const invoice = await payments.createInvoice(
      {
        organization_id: org.id,
        po_id: po.id,
        invoice_number: 'SUP-RET-1',
        currency: 'INR',
        subtotal: '1000.00',
        total_amount: '1000.00',
        invoice_date: '2019-12-01',
        due_date: '2020-01-01',
        line_items: [{ order_item_id: poLine.id, quantity: 10, unit_price: '100.00' }],
      },
      actor.id,
    );
    await payments.updateInvoiceStatus(invoice.id, 'issued', actor.id, org.id);
    assert.equal((await procurement.performThreeWayMatch(org.id, po.id)).matched, true);

    // 3. Return 3 defective units with reopen_commitment=true & expect_credit=true
    const retReq = {
      receipt_id: receipt.id,
      client_request_id: randomUUID(),
      returned_quantity: 3,
      return_type: 'supplier_return',
      reopen_commitment: true,
      reason_category: 'quality_failure',
      reason_notes: 'Three valves failed pressure test',
      expect_credit: true,
      credit_amount: 300,
      credit_currency: 'INR',
      expected_resolution_date: '2020-02-01',
    };
    const retCreated = await returns.create(actor, retReq);
    assert.equal(retCreated.idempotent_replay, false);
    assert.equal((await returns.create(actor, retReq)).idempotent_replay, true);
    let ret = retCreated.return_record;

    // Cross-tenant blocked
    await assert.rejects(returns.detail(outsider, ret.id), /not found/i);

    // Verify stock, lot, PO line, plan reopened safely (reservations intact!)
    let bal = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(bal.quantity_on_hand), 9); // 2 + 10 - 3
    assert.equal(Number(bal.quantity_reserved), 2);
    assert.equal(Number(bal.quantity_available), 7);
    assert.equal(Number(bal.quantity_on_order), 3);
    assert.equal(
      Number((await db.getRepository(InventoryLot).findOneBy({ id: receipt.lot_id })).quantity),
      7,
    );
    assert.equal(
      Number((await db.getRepository(OrderItem).findOneBy({ id: poLine.id })).received_quantity),
      7,
    );
    assert.equal(
      (await db.getRepository(PurchaseOrder).findOneBy({ id: po.id })).status,
      'acknowledged',
    );
    assert.equal((await inbound.detail(actor, plan.id)).status, 'partial');

    // Cannot over-return past accepted quantity
    await assert.rejects(
      returns.create(actor, {
        ...retReq,
        client_request_id: randomUUID(),
        returned_quantity: 8,
      }),
      /Only 7 accepted units remain returnable/,
    );

    // 4. Three-way match now detects over-billing after return + pending credit claim
    const matchAfterReturn = await procurement.performThreeWayMatch(org.id, po.id);
    assert.equal(matchAfterReturn.matched, false);
    assert.equal(matchAfterReturn.status, 'variance');
    assert.equal(matchAfterReturn.lines[0].gross_accepted, 10);
    assert.equal(matchAfterReturn.lines[0].returned, 3);
    assert.equal(matchAfterReturn.lines[0].accepted, 7);
    assert.ok(
      matchAfterReturn.discrepancies.some((d) => d.type === 'OVER_BILLING_AFTER_RETURN'),
    );
    assert.ok(
      matchAfterReturn.discrepancies.some((d) => d.type === 'RETURN_CREDIT_PENDING'),
    );

    // 5. Operations signals now include inbound_return, overdue invoice, submitted stocktake!
    await db.getRepository(Stocktake).save({
      organization_id: org.id,
      warehouse_id: warehouse.id,
      warehouse_name: warehouse.name,
      title: 'Cycle Q4',
      status: 'submitted',
      created_by: actor.id,
    });
    const sigs = await operations.signals(actor);
    assert.equal(sigs.totals.inbound_return, 1);
    assert.equal(sigs.totals.invoice, 1);
    assert.equal(sigs.totals.stocktake, 1);

    // 6. Supplier scorecard reflects RMA count & pending claim
    const scorecard = await operations.scorecards(actor, '2020-01-01');
    const sc = scorecard.items.find((row) => row.supplier_id === po.supplier_id);
    assert.equal(sc.return_count, 1);
    assert.equal(sc.pending_return_claims, 1);

    // 7. Dispatch -> acknowledge -> issue linked credit note -> close
    ret = await returns.dispatch(actor, ret.id, {
      version: ret.version,
      carrier: 'BlueDart',
      tracking_reference: 'BD-123',
    });
    assert.equal(ret.status, 'dispatched');
    ret = await returns.acknowledge(actor, ret.id, {
      version: ret.version,
      supplier_rma_reference: 'SRMA-99',
    });
    assert.equal(ret.status, 'acknowledged');
    const credited = await returns.linkOrCreateCreditNote(actor, ret.id, {
      version: ret.version,
      original_invoice_id: invoice.id,
      amount: 300,
    });
    assert.equal(credited.return_record.status, 'credited');
    assert.equal(credited.return_record.credit_status, 'credited');
    assert.equal(credited.credit_note.currency, 'INR');
    const closed = await returns.close(actor, ret.id, {
      version: credited.return_record.version,
      notes: 'Settled',
    });
    assert.equal(closed.status, 'closed');

    // 8. Verify match shows credit_notes_total = 300 & net_invoiced_amount = 700
    const matchAfterCredit = await procurement.performThreeWayMatch(org.id, po.id);
    assert.equal(matchAfterCredit.credit_notes_total, 300);
    assert.equal(matchAfterCredit.net_invoiced_amount, 700);

    // 9. Verify cancellation of a requested return restores stock, lot, and on_order
    const ret2 = (
      await returns.create(actor, {
        receipt_id: receipt.id,
        client_request_id: randomUUID(),
        returned_quantity: 2,
        reopen_commitment: true,
        reason_category: 'duplicate_receipt',
        reason_notes: 'Entered twice by mistake',
      })
    ).return_record;
    const cancelled = await returns.cancel(actor, ret2.id, {
      version: ret2.version,
      reason: 'False alarm',
    });
    assert.equal(cancelled.status, 'cancelled');
    bal = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(bal.quantity_on_hand), 9);
    assert.equal(Number(bal.quantity_on_order), 3);

    // 10. Bulk import dry-run & atomic commit + CSV export
    const csv =
      'sku,reference,expected_quantity,expected_date,supplier_name\nRET-SKU-1,BULK-1,4,2027-01-15,Acme Valves';
    const preview = await inbound.validatePlansImport(actor, {
      warehouse_id: warehouse.id,
      csv,
    });
    assert.equal(preview.valid_count, 1);
    const committed = await inbound.commitPlansImport(actor, {
      warehouse_id: warehouse.id,
      csv,
      atomic: true,
    });
    assert.equal(committed.created_count, 1);
    const exported = await returns.exportCsv(actor, { page: 1, limit: 25 });
    assert.ok(exported.content.includes('RMA-'));
    assert.equal(exported.count, 2);

    // A dispatched return can be recovered only after physical receipt and
    // confirmation that no credit was issued. Replays must not add stock twice.
    const beforeRecovery = await itemRepo.findOneBy({ id: item.id });
    let recovery = (await returns.create(actor, {
      receipt_id: receipt.id, client_request_id: randomUUID(), returned_quantity: 2,
      return_type: 'supplier_return', reopen_commitment: true, expect_credit: true,
      reason_category: 'quality_failure', reason_notes: 'Supplier requested return',
    })).return_record;
    recovery = await returns.dispatch(actor, recovery.id, { version: recovery.version });
    const confirmation = {
      version: recovery.version, reason: 'Supplier returned both usable units',
      physical_return_confirmed: true, no_credit_confirmed: true,
    };
    await assert.rejects(returns.recover(outsider, recovery.id, confirmation), /not found/i);
    await assert.rejects(returns.recover(actor, recovery.id, { ...confirmation, no_credit_confirmed: false }));
    const partial = { ...confirmation, client_request_id: randomUUID(), quantity: 1 };
    recovery = await returns.recover(actor, recovery.id, partial);
    assert.equal(recovery.status, 'dispatched');
    assert.equal(Number(recovery.recovered_quantity), 1);
    assert.equal(recovery.stock_reversed, true);
    assert.equal(Number((await itemRepo.findOneBy({ id: item.id })).quantity_on_hand),
      Number(beforeRecovery.quantity_on_hand) - 1);
    assert.equal((await procurement.performThreeWayMatch(org.id, po.id)).lines[0].returned, 4);
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query('UPDATE inbound_return_recoveries SET reason = $1 WHERE return_id = $2', ['changed', recovery.id]));
      await assert.rejects(db.query('DELETE FROM inbound_return_recoveries WHERE return_id = $1', [recovery.id]));
    }
    await returns.recover(actor, recovery.id, partial);
    await assert.rejects(returns.recover(actor, recovery.id, { ...partial, quantity: 2 }));
    await assert.rejects(returns.recover(actor, recovery.id, { ...partial, client_request_id: randomUUID(), quantity: 2, version: recovery.version }));
    const finalRecovery = { ...confirmation, version: recovery.version, client_request_id: randomUUID(), quantity: 1 };
    recovery = await returns.recover(actor, recovery.id, finalRecovery);
    assert.equal(recovery.status, 'recovered');
    assert.equal(recovery.credit_status, 'waived');
    assert.equal(recovery.stock_reversed, false);
    assert.equal(Number(recovery.recovered_quantity), 2);
    await returns.recover(actor, recovery.id, finalRecovery);

    bal = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(bal.quantity_on_hand), 9);
    assert.equal(Number(bal.quantity_reserved), 2);
    assert.equal(Number(bal.quantity_on_order), Number(beforeRecovery.quantity_on_order));
    assert.equal(Number((await db.getRepository(InventoryLot).findOneBy({ id: receipt.lot_id })).quantity), 7);
    assert.equal(Number((await db.getRepository(OrderItem).findOneBy({ id: poLine.id })).received_quantity), 7);
    const recoveredMatch = await procurement.performThreeWayMatch(org.id, po.id);
    assert.equal(recoveredMatch.lines[0].returned, 3);
    await assert.rejects(returns.recover(actor, closed.id, { ...confirmation, version: closed.version }));

    // 11. Payments: FX CRUD, recurring schedule CRUD, dunning persistence & notifications, currency summary
    await payments.upsertExchangeRate(
      org.id,
      { from_currency: 'USD', to_currency: 'INR', rate: 84.5 },
      actor.id,
    );
    const rates = await payments.listExchangeRates();
    assert.equal(rates.length, 1);
    const schedule = await payments.createRecurringInvoice(
      org.id,
      {
        template_invoice_id: invoice.id,
        frequency: 'monthly',
        start_date: '2026-12-25',
      },
      actor.id,
    );
    const listSched = await payments.listRecurringInvoices(org.id);
    assert.equal(listSched.length, 1);
    const paused = await payments.updateRecurringInvoice(
      org.id,
      schedule.id,
      { is_active: false },
      actor.id,
    );
    assert.equal(paused.is_active, false);
    await payments.deleteRecurringInvoice(org.id, schedule.id, actor.id);

    const dunning = await payments.runDunning(org.id, actor.id, { notify: true });
    assert.equal(dunning.reminders_sent, 1);
    assert.equal(dunning.notified_users, 1);
    const dunningHist = await payments.getDunningHistory(org.id);
    assert.equal(dunningHist.total, 1);

    const curSummary = await payments.getSummaryByCurrency(org.id);
    assert.equal(curSummary.currencies[0].currency, 'INR');
    assert.equal(curSummary.currencies[0].credit_notes, 300);

    // Cannot pay draft or regress paid -> draft
    const draftInv = await payments.createInvoice(
      {
        organization_id: org.id,
        invoice_number: 'DRAFT-1',
        currency: 'INR',
        total_amount: '50.00',
      },
      actor.id,
    );
    await assert.rejects(
      payments.recordPayment(
        {
          organization_id: org.id,
          invoice_id: draftInv.id,
          amount: 10,
          payment_method: 'upi',
          transaction_reference: 'UTR-1',
        },
        actor.id,
      ),
      /draft/i,
    );
    await assert.rejects(
      payments.updateInvoiceStatus(invoice.id, 'draft', actor.id, org.id),
      /Cannot transition/,
    );

    // Bulk Ops task update
    const t1 = await operations.create(actor, { title: 'Task 1' });
    const t2 = await operations.create(actor, { title: 'Task 2' });
    const bulkRes = await operations.bulkUpdate(actor, {
      task_ids: [t1.id, t2.id],
      priority: 'high',
      status: 'in_progress',
    });
    assert.equal(bulkRes.updated_count, 2);

    // Return movements recorded cleanly
    const movements = await db.getRepository(InventoryMovement).find();
    assert.ok(movements.some((m) => m.reference_type === 'inbound_return'));
    assert.ok(
      movements.some((m) => m.reference_type === 'inbound_return_cancel'),
    );

    // Assign an existing untracked receipt without increasing aggregate stock.
    const extraPlan = await inbound.create(actor, {
      warehouse_id: warehouse.id, item_id: item.id, reference: 'ASN-LOT-RECON',
      expected_quantity: 2, expected_date: '2026-12-01',
    });
    const extra = (await inbound.receive(actor, extraPlan.id, {
      version: extraPlan.version, client_request_id: randomUUID(), accepted_quantity: 2, rejected_quantity: 0,
    })).receipt;
    const allocations = new ReceiptLotAllocationService(db);
    const request = { client_request_id: randomUUID(), lot_number: 'RECON-1',
      reason: 'Verified original delivery labels', physical_stock_confirmed: true };
    const before = Number((await itemRepo.findOneBy({ id: item.id })).quantity_on_hand);
    await assert.rejects(allocations.allocate(outsider, extra.id, request));
    await assert.rejects(allocations.allocate(actor, extra.id, { ...request, physical_stock_confirmed: false }));
    const allocation = await allocations.allocate(actor, extra.id, request);
    assert.equal((await allocations.allocate(actor, extra.id, request)).id, allocation.id);
    assert.equal(Number((await itemRepo.findOneBy({ id: item.id })).quantity_on_hand), before);
    assert.equal((await inbound.receipts(actor, extraPlan.id)).items[0].lot_allocation.lot.lot_number, 'RECON-1');
    const allocatedReturn = (await returns.create(actor, {
      receipt_id: extra.id, client_request_id: randomUUID(), returned_quantity: 1,
      return_type: 'supplier_return', reopen_commitment: false, expect_credit: false,
      reason_category: 'quality_failure', reason_notes: 'One unit failed inspection',
    })).return_record;
    assert.equal(allocatedReturn.lot_id, allocation.lot_id);
    await assert.rejects(allocations.revoke(actor, extra.id, allocation.id, 'Incorrect label'));
    await returns.cancel(actor, allocatedReturn.id, { version: allocatedReturn.version, reason: 'Inspection corrected' });
    await allocations.revoke(actor, extra.id, allocation.id, 'Correcting lot label');
    assert.equal(Number((await db.getRepository(InventoryLot).findOneBy({ id: allocation.lot_id })).quantity), 0);
    const replacement = await allocations.allocate(actor, extra.id, {
      ...request, client_request_id: randomUUID(), lot_number: 'RECON-2',
    });
    assert.notEqual(replacement.lot_id, allocation.lot_id);
    await allocations.revoke(actor, extra.id, allocation.id, 'Retry earlier revocation');
    assert.equal(Number((await db.getRepository(InventoryLot).findOneBy({ id: replacement.lot_id })).quantity), 2);
    assert.equal((await allocations.history(actor, extra.id)).length, 2);
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query('DELETE FROM inbound_receipt_lot_allocations WHERE id = $1', [allocation.id]));
      await assert.rejects(db.getRepository(InboundReceipt).update(extra.id, { notes: 'Changed' }), /immutable/);
      await assert.rejects(db.getRepository(InventoryLot).update(replacement.lot_id, { lot_number: 'Changed' }), /immutable/);
    }

    const reservedItem = await itemRepo.save({ warehouse_id: warehouse.id, sku: 'LOT-RESERVED', name: 'Reserved lot test' });
    const reservedPlan = await inbound.create(actor, {
      warehouse_id: warehouse.id, item_id: reservedItem.id, reference: 'Reserved receipt',
      expected_quantity: 2, expected_date: '2030-01-01',
    });
    const reservedReceipt = (await inbound.receive(actor, reservedPlan.id, {
      version: reservedPlan.version, client_request_id: randomUUID(), accepted_quantity: 2, rejected_quantity: 0,
    })).receipt;
    const balance = await itemRepo.findOneByOrFail({ id: reservedItem.id });
    balance.quantity_reserved = 1;
    balance.quantity_available = 1;
    await itemRepo.save(balance);
    await assert.rejects(allocations.allocate(actor, reservedReceipt.id, {
      ...request, client_request_id: randomUUID(), lot_number: 'RESERVED-1',
    }), /unreserved/);
    if (db.options.type === 'postgres') {
      await assert.rejects(db.transaction(async manager => {
        const lot = await manager.getRepository(InventoryLot).save({ item_id: reservedItem.id, lot_number: 'RESERVED-1', quantity: 2 });
        await manager.getRepository(ReceiptLotAllocation).save({
          organization_id: org.id, receipt_id: reservedReceipt.id, lot_id: lot.id,
          client_request_id: randomUUID(), request_fingerprint: 'a'.repeat(64), quantity: 2,
          reason: 'Direct writer test', allocated_by: actor.id,
        });
      }), /unreserved/);
    }

    console.log('Inbound returns & full expansion integration passed (' + db.options.type + ')');
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
