require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const {
  InboundReceiving20261113180000,
} = require('../dist/migrations/20261113180000-InboundReceiving');
const {
  SupplierReturns20261129120000,
} = require('../dist/migrations/20261129120000-SupplierReturns');
const {
  SupplyChainSettlementAndLandedCost20261129150000,
} = require('../dist/migrations/20261129150000-SupplyChainSettlementAndLandedCost');
const { InboundService } = require('../dist/inbound/inbound.service');
const {
  InboundPlan,
  InboundReceipt,
} = require('../dist/inbound/entities/inbound.entity');
const {
  InboundReturn,
} = require('../dist/inbound/entities/supplier-return.entity');
const {
  InboundLandedCost,
} = require('../dist/inbound/entities/landed-cost.entity');
const { Invoice } = require('../dist/payment/entities');
const { PaymentService } = require('../dist/payment/payment.service');
const { InventoryService } = require('../dist/inventory/inventory.service');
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
    migrations: [
      InboundReceiving20261113180000,
      SupplierReturns20261129120000,
      SupplyChainSettlementAndLandedCost20261129150000,
    ],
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
    const approver = await db.getRepository(User).save({
      organization_id: org.id,
      email: 'approver@example.test',
      first_name: 'Approver',
      last_name: 'Two',
      password_hash: 'test-only',
      role: 'org_admin',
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
    const deactivate = await itemRepo.findOneBy({ id: item.id });
    deactivate.is_active = false;
    await assert.rejects(itemRepo.save(deactivate), /incoming stock plans/);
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

    // ---------------------------------------------------------- supplier returns
    const receiptA = (await inbound.receipts(actor, a.id)).items[0];
    assert.equal(Number(receiptA.accepted_quantity), 6);
    assert.equal(receiptA.returnable_quantity, 6);
    const returnRequest = {
      receipt_id: receiptA.id,
      quantity: 2,
      reason: 'quality',
      disposition: 'replacement',
      notes: 'Two units failed incoming inspection',
      client_request_id: randomUUID(),
    };
    const createdReturn = await inbound.createReturn(
      actor,
      a.id,
      returnRequest,
    );
    assert.equal(createdReturn.return.status, 'pending');
    assert.equal(createdReturn.idempotent_replay, false);
    assert.equal(
      (await inbound.createReturn(actor, a.id, returnRequest)).idempotent_replay,
      true,
    );
    await assert.rejects(
      inbound.createReturn(actor, a.id, {
        ...returnRequest,
        quantity: 3,
      }),
      /different supplier return/,
    );
    await assert.rejects(
      inbound.createReturn(actor, a.id, {
        ...returnRequest,
        client_request_id: randomUUID(),
        quantity: 5,
      }),
      /available to return/,
    );
    assert.equal(
      (await inbound.receipts(actor, a.id)).items[0].returnable_quantity,
      4,
    );
    assert.equal((await inbound.returnSummary(actor)).statuses.pending, 1);
    await assert.rejects(
      inbound.approveReturn(actor, a.id, createdReturn.return.id, {
        version: createdReturn.return.version,
      }),
      /different workspace member/,
    );
    const approvedReturn = await inbound.approveReturn(
      approver,
      a.id,
      createdReturn.return.id,
      {
        version: createdReturn.return.version,
        notes: 'Replacement approved',
      },
    );
    assert.equal(approvedReturn.status, 'approved');
    const completedReturn = await inbound.completeReturn(
      actor,
      a.id,
      createdReturn.return.id,
      {
        version: approvedReturn.version,
        notes: 'Handed to courier',
      },
    );
    assert.equal(completedReturn.status, 'completed');
    assert.ok(completedReturn.movement_id);
    balance = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_hand), 17);
    assert.equal(Number(balance.quantity_available), 15);
    assert.equal(await db.getRepository(InventoryMovement).count(), 4);
    assert.equal(
      (await inbound.receipts(actor, a.id)).items[0].returnable_quantity,
      4,
    );
    assert.equal((await inbound.returnSummary(actor)).statuses.completed, 1);
    await assert.rejects(
      inbound.completeReturn(actor, a.id, createdReturn.return.id, {
        version: completedReturn.version,
      }),
      /completed/,
    );
    const secondReturn = await inbound.createReturn(actor, a.id, {
      ...returnRequest,
      quantity: 1,
      disposition: 'credit',
      client_request_id: randomUUID(),
    });
    const approvedSecond = await inbound.approveReturn(
      approver,
      a.id,
      secondReturn.return.id,
      { version: secondReturn.return.version },
    );
    const cancelledSecond = await inbound.cancelReturn(
      actor,
      a.id,
      secondReturn.return.id,
      {
        version: approvedSecond.version,
        reason: 'Supplier agreed to replace the unit instead',
      },
    );
    assert.equal(cancelledSecond.status, 'cancelled');
    assert.equal(
      (await inbound.receipts(actor, a.id)).items[0].returnable_quantity,
      4,
    );
    assert.equal((await inbound.returnSummary(actor)).statuses.cancelled, 1);
    balance = await itemRepo.findOneBy({ id: item.id });
    assert.equal(Number(balance.quantity_on_hand), 17);
    await assert.rejects(
      inbound.completeReturn(actor, a.id, secondReturn.return.id, {
        version: cancelledSecond.version,
      }),
      /cancelled/,
    );
    await assert.rejects(inbound.returns(outsider, a.id), /not found/);
    assert.equal(await db.getRepository(InboundReturn).count(), 2);

    // ---------------------------------------------------------- three-way match
    receivedPo.total_amount = 10;
    await db.getRepository(PurchaseOrder).save(receivedPo);
    let match = await procurement.performThreeWayMatch(org.id, po.id);
    assert.equal(match.matched, false);
    assert.ok(
      match.discrepancies.some(
        (row) =>
          row.type === 'UNDER_RECEIPT' &&
          row.order_item_id === lines[0].id &&
          Number(row.received) === 4,
      ),
    );
    assert.ok(
      match.discrepancies.some((row) => row.type === 'MISSING_INVOICE'),
    );
    assert.equal(match.summary.returned_quantity, 2);
    assert.equal(match.summary.net_received_quantity, 8);
    const invoiceRepo = db.getRepository(Invoice);
    let invoice = await invoiceRepo.save({
      organization_id: org.id,
      po_id: po.id,
      invoice_number: 'INV-RET-1',
      invoice_date: '2026-01-01',
      subtotal: 10,
      total_amount: 10,
      currency: 'INR',
      status: 'issued',
      supplier_name: 'Supplier',
    });
    match = await procurement.performThreeWayMatch(org.id, po.id);
    assert.ok(
      !match.discrepancies.some((row) => row.type === 'MISSING_INVOICE'),
    );
    assert.ok(
      !match.discrepancies.some((row) => row.type === 'PRICE_VARIANCE'),
    );
    invoice.subtotal = 20;
    invoice.total_amount = 20;
    await invoiceRepo.save(invoice);
    match = await procurement.performThreeWayMatch(org.id, po.id);
    assert.ok(
      match.discrepancies.some((row) => row.type === 'PRICE_VARIANCE'),
    );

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
    assert.equal(await db.getRepository(InventoryMovement).count(), 4);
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

    // ---------------------------------------------------------- recovery, credit notes, landed costs, line-level 3-way match
    assert.equal(completedReturn.recovery_status, 'awaiting_supplier');
    const ackedReturn = await inbound.acknowledgeReturnSupplier(
      actor,
      a.id,
      completedReturn.id,
      {
        version: completedReturn.version,
        supplier_rma_number: 'RMA-SUP-101',
        notes: 'Supplier confirmed replacement shipment',
      },
    );
    assert.equal(ackedReturn.recovery_status, 'acknowledged');
    assert.equal(ackedReturn.supplier_rma_number, 'RMA-SUP-101');

    const repResult = await inbound.createReplacementPlanForReturn(
      actor,
      a.id,
      ackedReturn.id,
      {
        version: ackedReturn.version,
        expected_date: '2030-02-01',
        notes: 'Replacement scheduled',
      },
    );
    assert.equal(repResult.return.recovery_status, 'in_replacement');
    assert.equal(
      repResult.replacement_plan.replacement_for_return_id,
      ackedReturn.id,
    );

    const repReceive = await inbound.receive(actor, repResult.replacement_plan.id, {
      version: repResult.replacement_plan.version,
      client_request_id: randomUUID(),
      accepted_quantity: 2,
      rejected_quantity: 0,
      unit_cost: 50,
    });
    assert.equal(repReceive.plan.status, 'received');
    const settledReturn = await db
      .getRepository(InboundReturn)
      .findOneBy({ id: ackedReturn.id });
    assert.equal(settledReturn.recovery_status, 'settled');
    assert.ok(settledReturn.settled_at);

    // Landed cost allocation + Moving Average Cost + Valuation
    const landedReq = {
      receipt_id: repReceive.receipt.id,
      cost_type: 'freight',
      description: 'Air freight charge',
      amount: 20,
      currency: 'INR',
      client_request_id: randomUUID(),
    };
    const landedRes = await inbound.addLandedCost(
      actor,
      repResult.replacement_plan.id,
      landedReq,
    );
    assert.equal(landedRes.idempotent_replay, false);
    assert.equal(
      Number(landedRes.landed_cost.allocated_unit_cost),
      10,
    );
    assert.equal(
      (
        await inbound.addLandedCost(
          actor,
          repResult.replacement_plan.id,
          landedReq,
        )
      ).idempotent_replay,
      true,
    );
    assert.equal(await db.getRepository(InboundLandedCost).count(), 1);
    const updatedReceipt = await db
      .getRepository(InboundReceipt)
      .findOneBy({ id: repReceive.receipt.id });
    assert.equal(Number(updatedReceipt.landed_cost_per_unit), 10);
    assert.equal(Number(updatedReceipt.effective_unit_cost), 60);

    // Credit return + credit note reconciliation + PO-to-Invoice + line-level 3-way match
    const creditRetReq = await inbound.createReturn(actor, a.id, {
      receipt_id: receiptA.id,
      quantity: 1,
      reason: 'damaged',
      disposition: 'credit',
      notes: 'One unit dented in transit',
      client_request_id: randomUUID(),
    });
    const approvedCreditRet = await inbound.approveReturn(
      approver,
      a.id,
      creditRetReq.return.id,
      { version: creditRetReq.return.version },
    );
    const completedCreditRet = await inbound.completeReturn(
      actor,
      a.id,
      creditRetReq.return.id,
      { version: approvedCreditRet.version },
    );
    assert.equal(completedCreditRet.recovery_status, 'awaiting_supplier');

    let matchPendingCredit = await procurement.performThreeWayMatch(
      org.id,
      po.id,
    );
    assert.ok(
      matchPendingCredit.discrepancies.some(
        (d) => d.type === 'RETURN_CREDIT_PENDING',
      ),
    );

    const reconciledRet = await inbound.reconcileReturnCredit(
      actor,
      a.id,
      completedCreditRet.id,
      {
        version: completedCreditRet.version,
        credit_amount: 1,
        currency: 'INR',
        reason: 'Transit damage credit note',
      },
    );
    assert.equal(reconciledRet.recovery_status, 'credited');
    assert.ok(reconciledRet.credit_note_invoice_id);

    const invService = new InventoryService(
      db.getRepository(Warehouse),
      db.getRepository(InventoryItem),
      db.getRepository(InventoryMovement),
      db.getRepository('inventory_adjustments'),
      db.getRepository(InventoryLot),
      { log: async () => ({}) },
      db,
    );
    const valuation = await invService.getValuationReport(org.id);
    assert.ok(valuation.total_on_hand_value > 0);
    assert.equal(valuation.total_landed_costs_allocated, 20);

    const payService = new PaymentService(
      db.getRepository(Invoice),
      db.getRepository('payment_transactions'),
      db.getRepository('payment_terms'),
      db.getRepository(Organization),
      db.getRepository('payment_currency_exchange_rates'),
      db.getRepository('payment_recurring_invoice_schedules'),
      { log: async () => ({}) },
      db,
    );
    const generatedInv = await payService.createInvoiceFromPo(
      org.id,
      po.id,
      { basis: 'net_received', issue: true },
      actor.id,
    );
    assert.ok(Array.isArray(generatedInv.line_items));
    assert.equal(generatedInv.line_items.length, 2);

    const lineMatch = await procurement.performThreeWayMatch(org.id, po.id);
    assert.ok(Array.isArray(lineMatch.line_matches));
    assert.equal(lineMatch.line_matches.length, 2);
    assert.equal(lineMatch.unreconciled_returns.length, 0);

    console.log(
      'PASS inbound: atomic balances, partial/rejected receipts, linked lots, idempotency, PO allocations, supplier quality, legacy guards, tenant isolation, return recovery, credit reconciliation, landed costs, line-level 3-way match, planner/Operations integration',
    );
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
