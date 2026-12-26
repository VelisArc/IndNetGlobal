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
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { NotificationDeliveryJob } = require('../dist/notifications/entities/notification-delivery-job.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'sourcing_flow' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = name => repo(Organization).save({ name, type: 'Business', is_active: true, verification_status: 'verified' });
    const buyer = await org('Buyer');
    const supplier = await org('Supplier');
    const rival = await org('Rival');
    const user = organization_id => repo(User).save({
      organization_id, email: randomUUID() + '@example.test', password_hash: 'unused',
      first_name: 'Test', last_name: 'User', status: 'active', email_verified: true,
      preferences: { notifications: { email_enabled: true, in_app_enabled: true } },
    });
    const buyerUser = await user(buyer.id);
    const supplierUser = await user(supplier.id);
    const rivalUser = await user(rival.id);
    const notifications = new NotificationService(repo(Notification), repo(User), repo(NotificationDeliveryLog), { emitNotification() {} });
    const audits = [];
    const audit = { log: async (entry, manager) => { assert.ok(manager); audits.push(entry.action); } };
    const service = new SubscriptionService(repo(Subscription), repo(SubscriptionPlan), repo(RazorpayWebhookEvent),
      repo(Inquiry), repo(InquiryReply), repo(Product), repo(ProductImage), repo(Document), repo(User),
      repo(Organization), audit, {}, notifications);
    const request = { buyer_org_id: buyer.id, buyer_user_id: buyerUser.id,
      supplier_org_id: supplier.id, subject: 'Steel', message: 'Quote requested',
      client_request_id: randomUUID(), metadata: { request_type: 'b2b_sourcing_request' } };
    const first = await service.createInquiry(request);
    assert.equal((await service.createInquiry(request)).id, first.id);
    assert.equal(await repo(Notification).countBy({ user_id: supplierUser.id, type: 'inquiry_received' }), 1);
    assert.equal(await repo(NotificationDeliveryJob).countBy({ recipient_user_id: supplierUser.id }), 1);
    await assert.rejects(service.replyToInquiry(rival.id, rivalUser.id, first.id, 'Unauthorized'));
    await service.replyToInquiry(supplier.id, supplierUser.id, first.id, 'Quote details');
    assert.equal((await repo(Inquiry).findOneByOrFail({ id: first.id })).status, 'responded');
    assert.equal(await repo(Notification).countBy({ user_id: buyerUser.id, type: 'inquiry_reply' }), 1);
    await repo(InquiryReply).save({ inquiry_id: first.id, sender_user_id: rivalUser.id,
      sender_org_id: supplier.id, message: 'Historical mismatched identity' });
    const replies = await service.getInquiryReplies(buyer.id, first.id);
    assert.equal(replies.find(r => r.sender_user_id === supplierUser.id).sender_user.email, undefined);
    assert.equal(replies.find(r => r.sender_user_id === rivalUser.id).sender_user, null);
    await service.decideSourcingRequest(buyer.id, buyerUser.id, first.id, 'approved');
    await assert.rejects(service.cancelSourcingRequest(buyer.id, buyerUser.id, first.id));
    await assert.rejects(service.updateInquiryStatus(buyer.id, first.id, 'pending'));
    await assert.rejects(service.replyToInquiry(supplier.id, supplierUser.id, first.id, 'Late reply'));
    assert.equal(await repo(Notification).countBy({ user_id: supplierUser.id, type: 'inquiry_approved' }), 1);

    const open = await service.createInquiry({ ...request, supplier_org_id: null, client_request_id: randomUUID() });
    const claim = (id, actor) => service.claimSourcingRequest(id, actor, open.id);
    const results = db.options.type === 'postgres'
      ? await Promise.allSettled([claim(supplier.id, supplierUser.id), claim(rival.id, rivalUser.id)])
      : await (async () => { const out = []; for (const pair of [[supplier.id, supplierUser.id], [rival.id, rivalUser.id]]) {
          try { out.push({ status: 'fulfilled', value: await claim(...pair) }); }
          catch (reason) { out.push({ status: 'rejected', reason }); }
        } return out; })();
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await repo(Notification).countBy({ user_id: buyerUser.id, type: 'inquiry_claimed' }), 1);
    await service.cancelSourcingRequest(buyer.id, buyerUser.id, open.id, 'No longer needed');
    const count = await repo(Notification).count();
    await service.cancelSourcingRequest(buyer.id, buyerUser.id, open.id, 'Retry');
    assert.equal(await repo(Notification).count(), count);

    const rollback = await service.createInquiry({ ...request, supplier_org_id: null, client_request_id: randomUUID() });
    const stage = notifications.stageWorkspaceNotification.bind(notifications);
    notifications.stageWorkspaceNotification = async (...args) => { await stage(...args); throw Error('staging failed'); };
    await assert.rejects(service.assignSourcingRequest(buyer.id, buyerUser.id, rollback.id, supplier.id), /staging failed/);
    assert.equal((await repo(Inquiry).findOneByOrFail({ id: rollback.id })).supplier_org_id, null);
    assert.equal(await repo(Notification).count(), count);
    assert.ok(audits.includes('inquiry.claimed'));
    console.log('Sourcing lifecycle, isolation, rollback and delivery integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
