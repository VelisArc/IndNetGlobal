require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { CatalogService } = require('../dist/catalog/catalog.service');
const { MarketplaceService } = require('../dist/marketplace/marketplace.service');
const { MarketplaceOrder } = require('../dist/marketplace/entities/marketplace-order.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { ProductVariant } = require('../dist/catalog/entities/product-variant.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { CompanyProfile } = require('../dist/public-profile/entities/company-profile.entity');
const { Notification } = require('../dist/notifications/entities/notification.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'catalog_variants' });
  try {
    const seller = randomUUID(), buyer = randomUUID(), actor = randomUUID();
    await db.getRepository(Organization).save([
      { id: seller, name: 'Seller', type: 'Supplier', status: 'active' },
      { id: buyer, name: 'Buyer', type: 'Buyer', status: 'active' },
    ]);
    await db.getRepository(CompanyProfile).save({ org_id: seller, company_name: 'Seller',
      email: 'seller@example.com', phone: '123', company_type: 'Supplier', establishment_nature: 'Company',
      founded_year: 2000, employee_count_range: '<50', revenue_range: '<1_cr',
      logo_url: '/logo', latitude: 1, longitude: 1, description: 'Supplier' });
    await db.getRepository(User).save({ id: actor, organization_id: buyer, email: 'buyer@example.com',
      first_name: 'Buyer', last_name: 'User', password_hash: 'unused' });
    const sellerUser = await db.getRepository(User).save({ organization_id: seller, email: 'seller@example.com',
      first_name: 'Seller', last_name: 'User', password_hash: 'unused', role: 'org_admin', status: 'active' });
    const productRepo = db.getRepository(Product);
    const product = await productRepo.save({ organization_id: seller, name: 'Steel', status: 'active',
      visibility: 'public', base_price: 100, moq: 1 });
    const auditService = { log: async () => {} };
    const catalog = Object.assign(Object.create(CatalogService.prototype), { productRepo, auditService });
    const empty = await catalog.getVariants(seller, product.id);
    const row = { name: 'Large', sku: 'VAR-LARGE', price: 125, stock_quantity: 5, is_active: true };
    const saved = await catalog.replaceVariants(seller, product.id, actor, [row], empty.revision);
    await assert.rejects(catalog.replaceVariants(seller, product.id, actor, [row], empty.revision), e => e.status === 409);
    const variant = saved.variants[0];
    const market = Object.assign(Object.create(MarketplaceService.prototype), {
      productRepo, orderRepo: db.getRepository(MarketplaceOrder), userRepo: db.getRepository(User),
      profileRepo: db.getRepository(CompanyProfile), auditService, notifyOrderEvent: async () => {},
      notifications: require('./support/test-notifications.cjs').testNotifications(db),
      closeOpenShippingRequests: async () => {},
    });
    const user = { id: actor, organization_id: buyer };
    const order = { product_id: product.id, shipping_address: { name: 'Buyer', phone: '1234567890',
      address_line_1: 'Main Street', city: 'Mumbai', country: 'India' } };
    await assert.rejects(market.createOrder(user, { ...order, quantity: 1 }), e => e.status === 400);
    const result = await market.createOrder(user, { ...order, variant_id: variant.id, quantity: 3 });
    const notifications = db.getRepository(Notification);
    assert.equal(await notifications.countBy({ user_id: sellerUser.id, type: 'marketplace_order' }), 1);
    assert.equal(result.order.unit_price, 125);
    assert.equal(result.order.variant_name, 'Large');
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 2);
    await assert.rejects(catalog.replaceVariants(seller, product.id, actor, saved.variants, saved.revision), e => e.status === 409);
    await assert.rejects(market.createOrder(user, { ...order, variant_id: variant.id, quantity: 3 }), e => e.status === 409);
    await market.cancelOrder(user, result.order.id);
    assert.equal(await notifications.countBy({ user_id: sellerUser.id, type: 'marketplace_order', title: 'Order cancelled' }), 1);
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 5);
    await assert.rejects(market.cancelOrder(user, result.order.id), e => e.status === 400);
    console.log('Catalog variants passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
