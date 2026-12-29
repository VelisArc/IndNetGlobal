require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Subscription } = require('../dist/subscription/entities/subscription.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { SubscriptionPayment } = require('../dist/subscription/entities/subscription-payment.entity');
const { SubscriptionService } = require('../dist/subscription/subscription.service');
const { RazorpayWebhookEvent } = require('../dist/subscription/entities/razorpay-webhook-event.entity');
const { claimWebhookReceipt, completeWebhookReceipt } = require('../dist/subscription/webhook-receipt');
const { SubscriptionPayments20261227210000 } = require('../dist/migrations/20261227210000-SubscriptionPayments');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'sub_pay_test', migrations: [SubscriptionPayments20261227210000],
  });
  try {
    const webhookRepo = db.getRepository(RazorpayWebhookEvent);
    const event = { event_id: 'test:recovery', event_type: 'payment.captured', order_id: 'order', payment_id: 'pay' };
    const firstClaim = await claimWebhookReceipt(webhookRepo, event);
    await assert.rejects(claimWebhookReceipt(webhookRepo, event), error => error.status === 503);
    await webhookRepo.update(firstClaim.id, { received_at: new Date(0) });
    const recovered = await claimWebhookReceipt(webhookRepo, event);
    assert.notEqual(recovered.id, firstClaim.id);
    await assert.rejects(completeWebhookReceipt(webhookRepo, firstClaim.id, 'processed'), error => error.status === 503);
    await completeWebhookReceipt(webhookRepo, recovered.id, 'processed');
    assert.deepEqual(await claimWebhookReceipt(webhookRepo, event), { duplicate: 'processed' });
    const repo = db.getRepository(Subscription);
    const receipts = db.getRepository(SubscriptionPayment);
    const org = randomUUID(), otherOrg = randomUUID();
    await db.getRepository(Organization).save([{ id: org, name: 'Buyer', type: 'buyer' },
      { id: otherOrg, name: 'Other', type: 'buyer' }]);
    const pending = { provider: 'razorpay', order_id: 'order_one', payment_id: 'pay_one',
      amount: 999, amount_subunits: 99900, currency: 'INR', interval: 'monthly',
      status: 'captured' };
    const plan = { id: 'premium', features: ['export_data'], limits: { max_products: 100 } };
    const sub = await repo.save(repo.create({ organization_id: org, plan: 'free', status: 'active',
      billing: { pending_payment: { ...pending, plan_id: plan.id, status: 'created' } } }));
    const events = [];
    const service = Object.assign(Object.create(SubscriptionService.prototype), {
      subRepo: repo,
      auditService: { log: async (event, manager) => { assert.ok(manager); events.push(event); } },
    });
    const activate = () => service.activatePaidSubscription(sub, plan, pending);
    if (db.options.type === 'postgres') await Promise.all([activate(), activate()]);
    else { await activate(); await activate(); }
    assert.equal(await receipts.count(), 1);
    assert.equal(events.length, 1);
    const active = await repo.findOneBy({ id: sub.id });
    assert.equal(active.plan, 'premium');
    assert.equal(active.billing.last_payment.payment_id, 'pay_one');
    assert.deepEqual((await service.getPaymentHistory(otherOrg)).payments, []);
    assert.equal((await service.getPaymentHistory(org)).payments[0].amount, 999);
    const receiptId = (await service.getPaymentHistory(org)).payments[0].id;
    const receipt = await service.getPaymentReceipt(org, receiptId);
    assert.equal(receipt.amount, '999.00');
    assert.equal(receipt.payment_id, 'pay_one');
    await assert.rejects(service.getPaymentReceipt(otherOrg, receiptId), e => e.status === 404);
    await assert.rejects(service.activatePaidSubscription(sub, plan, { ...pending, amount_subunits: 1 }),
      e => e.status === 409);
    await repo.update(sub.id, { billing: { ...active.billing, pending_payment: {
      ...pending, order_id: 'order_two', plan_id: plan.id, status: 'created',
    } } });
    const originalAudit = service.auditService;
    service.auditService = { log: async () => { throw new Error('audit unavailable'); } };
    await assert.rejects(service.activatePaidSubscription(sub, plan,
      { ...pending, order_id: 'order_two', payment_id: 'pay_two' }), /audit unavailable/);
    assert.equal(await receipts.count(), 1);
    assert.equal((await repo.findOneBy({ id: sub.id })).billing.pending_payment.order_id, 'order_two');
    service.auditService = originalAudit;
    await service.activatePaidSubscription(sub, plan, { ...pending, order_id: 'order_two', payment_id: 'pay_two' });
    assert.equal((await service.getPaymentHistory(org)).payments.length, 2);
    if (db.options.type === 'postgres') {
      const receipt = await receipts.findOneByOrFail({ payment_id: 'pay_one' });
      await assert.rejects(receipts.update(receipt.id, { currency: 'USD' }));
      await assert.rejects(receipts.delete(receipt.id));
    }
    // Exercise both checkout entry points through distinct service instances
    // backed by the same database. Block a provider call to prove that the
    // other process/request cannot create a second payable order.
    for (const provider of ['payu', 'razorpay']) {
      const checkoutOrg = randomUUID();
      await db.getRepository(Organization).save({ id: checkoutOrg, name: 'Checkout test', type: 'buyer' });
      const orders = new Map();
      let orderCalls = 0;
      let enter, release;
      const entered = new Promise(resolve => { enter = resolve; });
      const blocked = new Promise(resolve => { release = resolve; });
      const gateway = {
        getRazorpayCheckoutKey: () => 'test-key',
        async createOrder(_org, data) {
          ++orderCalls;
          if (orderCalls === 1) {
            enter();
            await blocked;
          }
          const order_id = provider === 'payu' ? 'tx_test_' + orderCalls : 'order_test_' + orderCalls;
          const order = { order_id, provider, amount: data.amount, currency: data.currency,
            status: 'created', expires_at: new Date(Date.now() + 60000).toISOString(),
            metadata: { amount_subunits: Math.round(data.amount * 100), hash: 'test-hash', key: 'test-key' } };
          orders.set(order_id, order);
          return order;
        },
        getOrderForCheckout: async (_org, id) => orders.get(id),
      };
      const makeService = () => new SubscriptionService(repo, {}, webhookRepo, {}, {}, {}, {}, {}, {}, {},
        { log: async () => {} }, gateway, {});
      const firstService = makeService(), secondService = makeService();
      const method = provider === 'payu' ? 'createPayUCheckout' : 'createRazorpayCheckout';
      const args = [checkoutOrg, randomUUID(), { plan_id: 'premium', interval: 'monthly' }];
      const firstPromise = firstService[method](...args);
      try {
        await Promise.race([entered, firstPromise.then(() => { throw new Error('Checkout returned before provider hold'); })]);
        await assert.rejects(secondService[method](...args), error => error.status === 409);
        // Lock namespace is shared across providers.
        const otherMethod = provider === 'payu' ? 'createRazorpayCheckout' : 'createPayUCheckout';
        await assert.rejects(secondService[otherMethod](...args), error => error.status === 409);
      } finally { release(); }
      const first = await firstPromise;
      const retry = await secondService[method](...args);
      assert.equal(retry.reused, true);
      assert.equal(retry.order_id, first.order_id);
      assert.equal(orderCalls, 1);
      assert.equal((await repo.findOneByOrFail({ organization_id: checkoutOrg })).billing.pending_payment.order_id,
        first.order_id);
    }
    console.log('Subscription payment receipts and concurrent checkout passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
