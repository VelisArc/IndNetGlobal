require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { GatewayOrderEntity, PaymentTransaction } = require('../dist/payment/entities');
const { GatewayRefund } = require('../dist/payment/entities/gateway-refund.entity');
const { PaymentGatewayService } = require('../dist/payment/payment-gateway.service');
const { AdminRefundCoordinator } = require('../dist/admin/admin-refund-coordinator');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { GatewayRefundLedger20261227010000 } = require('../dist/migrations/20261227010000-GatewayRefundLedger');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'gateway_refunds', migrations: [GatewayRefundLedger20261227010000] });
  try {
    const org = randomUUID(), other = randomUUID();
    const orders = db.getRepository(GatewayOrderEntity);
    const audit = { log: async () => {} };
    const service = new PaymentGatewayService(orders, audit);
    let calls = 0;
    service.getRazorpayClient = () => ({ payments: { refund: async () => {
      calls++; await new Promise(resolve => setTimeout(resolve, 20)); return { id: 'rf_1', status: 'processed' };
    } } });
    const create = (order_id, provider = 'razorpay') => orders.save(orders.create({ organization_id: org,
      order_id, provider, amount: 100, currency: 'INR', status: 'captured', metadata: { captured_payment_id: 'pay_' + order_id } }));
    await create('order_1');
    const request_id = randomUUID();
    const input = { original_transaction_id: 'order_1', amount: 60, reason: 'Return', request_id };
    const [a, b] = await Promise.all([service.refundViaGateway(org, input), service.refundViaGateway(org, input)]);
    assert.equal(a.refund_id, b.refund_id); assert.equal(calls, 1);
    await assert.rejects(service.refundViaGateway(org, { ...input, amount: 61 }));
    await assert.rejects(service.refundViaGateway(org, { ...input, request_id: randomUUID(), amount: 41 }));
    await assert.rejects(service.refundViaGateway(other, input));
    service.getRazorpayClient = () => ({ payments: { refund: async () => { throw Error('timeout'); } } });
    const uncertain = { ...input, request_id: randomUUID(), amount: 40 };
    await assert.rejects(service.refundViaGateway(org, uncertain));
    const review = (await service.listGatewayRefunds(org, 'order_1')).find(r => r.request_id === uncertain.request_id);
    assert.equal(review.status, 'review_required');
    await assert.rejects(service.refundViaGateway(org, { ...input, request_id: randomUUID(), amount: 1 }));
    await service.reconcileGatewayRefund(org, 'order_1', review.refund_id,
      { status: 'processed', evidence: 'Provider settlement statement', provider_refund_id: 'rf_2' }, 'finance');
    assert.equal((await orders.findOneByOrFail({ order_id: 'order_1' })).status, 'refunded');

    await create('order_manual', 'manual');
    await db.getRepository(Organization).save({ id: org, name: 'Finance workspace', type: 'buyer' });
    const txns = db.getRepository(PaymentTransaction);
    const txn = await txns.save(txns.create({ organization_id: org, amount: 100, currency: 'INR',
      payment_method: 'card', transaction_type: 'payment', transaction_reference: 'order_manual', status: 'completed' }));
    const coordinator = new AdminRefundCoordinator(txns, service, audit);
    const adminInput = { amount: 70, reason: 'Return', request_id: randomUUID() };
    const result = await coordinator.process(txn.id, adminInput, 'finance');
    assert.equal(result.refund.status, 'pending');
    const replay = await coordinator.process(txn.id, adminInput, 'finance');
    assert.equal(replay.refund.id, result.refund.id);
    await assert.rejects(coordinator.process(txn.id, { amount: 31, reason: 'More', request_id: randomUUID() }, 'finance'));
    await coordinator.reconcile(txn.id, result.gateway.refund_id,
      { status: 'processed', evidence: 'Bank transfer confirmed' }, 'finance');
    assert.equal((await txns.findOneByOrFail({ id: txn.id })).status, 'partial');
    assert.equal(await db.getRepository(GatewayRefund).count(), 3);
    console.log('Gateway refund integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
