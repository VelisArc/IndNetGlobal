require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { OwnerActionCenterService } = require('../dist/admin/owner-action-center.service');
const { VerificationCase } = require('../dist/public-profile/entities/verification-case.entity');
const { FeedbackReport } = require('../dist/feedback/feedback-report.entity');
const { Dispute } = require('../dist/dispute/entities/dispute.entity');
const { GatewayRefundReview } = require('../dist/payment/entities/gateway-refund-review.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'action_center', extraEntities: [FeedbackReport] });
  try {
    await db.getRepository(VerificationCase).save([
      { org_id: randomUUID(), verification_type: 'kyb', status: 'pending' },
      { org_id: randomUUID(), verification_type: 'kyb', status: 'approved' },
    ]);
    await db.getRepository(FeedbackReport).save({ title: 'QA', description: 'Review', status: 'in_review' });
    await db.getRepository(Dispute).save({ dispute_number: 'QA-1', order_id: randomUUID(),
      order_number: 'QA-1', product_name: 'Item', buyer_org_id: randomUUID(), seller_org_id: randomUUID(),
      raised_by_user_id: randomUUID(), raised_by_role: 'buyer', reason: 'other', description: 'QA',
      status: 'resolved', settlement_status: 'challenged' });
    await db.getRepository(GatewayRefundReview).save({ event_fingerprint: 'a'.repeat(64), provider: 'razorpay',
      provider_order_id: 'order', provider_payment_id: 'payment', provider_refund_id: 'refund',
      amount_minor: '100', currency: 'INR', outcome: 'processed', reason: 'unmatched', status: 'open' });
    const service = new OwnerActionCenterService(db);
    const queues = await service.getQueues('owner');
    assert.equal(queues.length, 7);
    assert.ok(queues.every(queue => Number.isInteger(queue.count)), JSON.stringify(queues));
    const counts = Object.fromEntries(queues.map(queue => [queue.id, queue.count]));
    assert.equal(counts.verification, 1);
    assert.equal(counts.feedback, 1);
    assert.equal(counts.disputes, 0);
    assert.equal(counts.settlements, 1);
    assert.equal(counts.refunds, 1);
    assert.deepEqual((await service.getQueues('platform_finance')).map(queue => queue.id), ['refunds']);
    assert.deepEqual(await service.getQueues('platform_viewer'), []);
    console.log('Owner action center integration passed (' + db.options.type + ')');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
