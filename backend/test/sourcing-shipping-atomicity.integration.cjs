require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { MarketplaceService } = require('../dist/marketplace/marketplace.service');
const { NotificationService } = require('../dist/notifications/services/notification.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { SupplierProfile } = require('../dist/public-profile/entities/supplier-profile.entity');
const { QuoteRequest } = require('../dist/procurement/entities/quote-request.entity');
const { Quote } = require('../dist/procurement/entities/quote.entity');
const { QuoteLineItem } = require('../dist/procurement/entities/quote-line-item.entity');
const { MarketplaceOrder } = require('../dist/marketplace/entities/marketplace-order.entity');
const { MarketplaceShippingRequest } = require('../dist/marketplace/entities/marketplace-shipping-request.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'workflow_atomic' });
  try {
    const repo = e => db.getRepository(e);
    const buyer = await repo(Organization).save({ name: 'Buyer', type: 'Buyer' });
    const seller = await repo(Organization).save({ name: 'Seller', type: 'Supplier' });
    const carrier = await repo(Organization).save({ name: 'Carrier', type: 'Supplier' });
    const user = async (org, name) => repo(User).save({
      organization_id: org.id, email: name + '@example.test', password_hash: 'unused',
      first_name: name, last_name: 'Test', role: 'org_admin', status: 'active',
    });
    const buyerUser = await user(buyer, 'buyer');
    const sellerUser = await user(seller, 'seller');
    const carrierUser = await user(carrier, 'carrier');
    const profile = await repo(SupplierProfile).save({ org_id: seller.id, company_name: 'Seller' });
    const notices = new NotificationService(repo(Notification), repo(User), repo(NotificationDeliveryLog), { emitNotification() {} });
    const audit = { log: async (entry, manager) => (manager || db.manager).getRepository(AuditLog).save(entry) };
    const procurement = Object.assign(Object.create(ProcurementService.prototype), {
      dataSource: db, quoteReqRepo: repo(QuoteRequest), quoteRepo: repo(Quote),
      supplierProfileRepo: repo(SupplierProfile), notificationService: notices, auditService: audit,
    });
    const rfq = await repo(QuoteRequest).save({
      organization_id: buyer.id, title: 'Steel', status: 'draft', invited_supplier_ids: [],
    });
    await procurement.sendQuoteRequest(buyer.id, rfq.id, [profile.id], buyerUser.id);
    await procurement.sendQuoteRequest(buyer.id, rfq.id, [profile.id], buyerUser.id);
    assert.equal(await repo(Notification).countBy({ user_id: sellerUser.id, type: 'rfq_received' }), 1);
    const input = { quote_request_id: rfq.id, supplier_profile_id: profile.id, currency: 'INR',
      line_items: [{ component_name: 'Steel', quantity: 2, unit_price: 5 }] };
    const stage = notices.stageWorkspaceNotification.bind(notices);
    notices.stageWorkspaceNotification = async () => { throw new Error('fixture failure'); };
    await assert.rejects(procurement.submitQuote(seller.id, input, sellerUser.id), /fixture failure/);
    assert.equal(await repo(Quote).count(), 0);
    assert.equal(await repo(QuoteLineItem).count(), 0);
    notices.stageWorkspaceNotification = stage;
    const submitted = await procurement.submitQuote(seller.id, input, sellerUser.id);
    assert.equal(Number(submitted.total_amount), 10);
    assert.equal(await repo(Notification).countBy({ user_id: buyerUser.id, type: 'quote_received' }), 1);
    await repo(QuoteRequest).update(rfq.id, { status: 'awarded' });
    await assert.rejects(procurement.submitQuote(seller.id, input, sellerUser.id), e => e.status === 409);

    const order = await repo(MarketplaceOrder).save({
      order_number: 'TEST-' + randomUUID().slice(0, 12), buyer_org_id: buyer.id, buyer_user_id: buyerUser.id,
      buyer_name: 'Buyer', buyer_email: buyerUser.email, seller_org_id: seller.id, seller_name: 'Seller',
      product_id: randomUUID(), product_name: 'Steel', quantity: 2, unit_price: 5, subtotal: 10,
      tax_amount: 0, total_amount: 10, currency: 'INR', status: 'awaiting_shipping_quote',
      shipping_mode: 'third_party', payment_method: 'cod', payment_status: 'unpaid',
    });
    const request = await repo(MarketplaceShippingRequest).save({
      order_id: order.id, seller_org_id: seller.id, requested_by_user_id: sellerUser.id,
      provider_org_id: carrier.id, provider_name: 'Carrier', status: 'requested', currency: 'INR',
    });
    const market = Object.assign(Object.create(MarketplaceService.prototype), {
      orderRepo: repo(MarketplaceOrder), shippingRepo: repo(MarketplaceShippingRequest), notifications: notices, auditService: audit,
    });
    await market.quoteShipping({ id: carrierUser.id, organization_id: carrier.id }, request.id, { quote_amount: 3 });
    await assert.rejects(market.quoteShipping({ id: sellerUser.id, organization_id: seller.id }, request.id, { quote_amount: 4 }),
      e => e.status === 404);
    await market.acceptShippingQuote({ id: sellerUser.id, organization_id: seller.id }, request.id);
    await assert.rejects(market.cancelShippingRequest({ id: sellerUser.id, organization_id: seller.id }, request.id),
      e => e.status === 409);
    await assert.rejects(market.quoteShipping({ id: carrierUser.id, organization_id: carrier.id }, request.id, { quote_amount: 4 }),
      e => e.status === 409);
    assert.equal((await repo(MarketplaceShippingRequest).findOneByOrFail({ id: request.id })).status, 'accepted');
    assert.equal(Number((await repo(MarketplaceOrder).findOneByOrFail({ id: order.id })).total_amount), 13);
    console.log('Sourcing and shipping atomicity checks passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
