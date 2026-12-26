require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { SubscriptionService } = require('../dist/subscription/subscription.service');
const { Subscription, Inquiry, InquiryReply } = require('../dist/subscription/entities/subscription.entity');
const { SubscriptionPlan } = require('../dist/subscription/entities/subscription-plan.entity');
const { RazorpayWebhookEvent } = require('../dist/subscription/entities/razorpay-webhook-event.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { ProductImage } = require('../dist/catalog/entities/product-image.entity');
const { Document } = require('../dist/document/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'inquiry_quota' });
  try {
    const repo = entity => db.getRepository(entity);
    const buyer = await repo(Organization).save({ name: 'Buyer', type: 'Buyer', is_active: true });
    const supplier = await repo(Organization).save({ name: 'Supplier', type: 'Supplier', is_active: true });
    const actor = randomUUID();
    const service = new SubscriptionService(
      repo(Subscription), repo(SubscriptionPlan), repo(RazorpayWebhookEvent), repo(Inquiry),
      repo(InquiryReply), repo(Product), repo(ProductImage), repo(Document), repo(User), repo(Organization),
      { log: async () => {} }, {}, { stageWorkspaceNotification: async () => ({}), publishStaged: async () => {} },
    );
    const request = {
      buyer_org_id: buyer.id, buyer_user_id: actor, supplier_org_id: supplier.id,
      subject: 'Steel coils', message: 'Please send a quote', client_request_id: randomUUID(),
    };
    const first = await service.createInquiry(request);
    assert.equal((await service.createInquiry(request)).id, first.id);
    assert.equal('request_hash' in first, false);
    await assert.rejects(service.createInquiry({ ...request, message: 'Changed request' }), /different details/);
    const attempts = Array.from({ length: 5 }, () => ({
      ...request, client_request_id: randomUUID(),
    }));
    // PostgreSQL uses separate connections and verifies the row lock under contention.
    const results = db.options.type === 'postgres'
      ? await Promise.allSettled(attempts.map(item => service.createInquiry(item)))
      : await (async () => {
          const out = [];
          for (const item of attempts) {
            try { out.push({ status: 'fulfilled', value: await service.createInquiry(item) }); }
            catch (reason) { out.push({ status: 'rejected', reason }); }
          }
          return out;
        })();
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 2);
    assert.equal(await repo(Inquiry).count({ where: { buyer_org_id: buyer.id } }), 3);
    assert.equal((await service.checkInquiryLimit(buyer.id)).allowed, false);
    assert.equal((await service.checkResourceLimit(buyer.id, 'inquiries')).current, 3);
    assert.equal((await service.createInquiry(request)).id, first.id);
    console.log('Inquiry quota and retry integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
