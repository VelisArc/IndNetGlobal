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
      closeOpenShippingRequests: async () => {},
    });
    const user = { id: actor, organization_id: buyer };
    const order = { product_id: product.id, shipping_address: { name: 'Buyer', phone: '1234567890',
      address_line_1: 'Main Street', city: 'Mumbai', country: 'India' } };
    await assert.rejects(market.createOrder(user, { ...order, quantity: 1 }), e => e.status === 400);
    const result = await market.createOrder(user, { ...order, variant_id: variant.id, quantity: 3 });
    assert.equal(result.order.unit_price, 125);
    assert.equal(result.order.variant_name, 'Large');
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 2);
    await assert.rejects(catalog.replaceVariants(seller, product.id, actor, saved.variants, saved.revision), e => e.status === 409);
    await assert.rejects(market.createOrder(user, { ...order, variant_id: variant.id, quantity: 3 }), e => e.status === 409);
    await market.cancelOrder(user, result.order.id);
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 5);
    await assert.rejects(market.cancelOrder(user, result.order.id), e => e.status === 400);
    const history = await catalog.getVariantStockHistory(seller, product.id, variant.id);
    assert.equal(history.current_quantity, 5);
    assert.equal(history.history_matches_stock, true);
    assert.equal(history.history_continuous, true);
    assert.deepEqual(history.items.map(e => [e.type, e.quantity_change]),
      [['release', 3], ['reservation', -3], ['opening', 5]]);
    assert.equal(history.items[0].order_id, result.order.id);
    assert.equal(history.items[0].actor_user_id, undefined);
    await assert.rejects(catalog.getVariantStockHistory(buyer, product.id, variant.id), e => e.status === 404);
    const current = await catalog.getVariants(seller, product.id);
    await catalog.replaceVariants(seller, product.id, actor,
      current.variants.map(v => ({ ...v, stock_quantity: 6 })), current.revision);
    const older = await catalog.getVariantStockHistory(seller, product.id, variant.id, '3');
    assert.equal(older.current_quantity, 6);
    assert.deepEqual(older.items.map(e => e.type), ['reservation', 'opening']);
    if (db.options.type === 'postgres') {
      const { VariantStockHistory20261228001000 } = require('../dist/migrations/20261228001000-VariantStockHistory');
      const runner = db.createQueryRunner();
      try {
        await runner.connect();
        await new VariantStockHistory20261228001000().up(runner);
        await assert.rejects(runner.query('UPDATE catalog_variant_stock_events SET quantity_after = quantity_after WHERE variant_id = $1', [variant.id]), /append-only/);
      } finally { await runner.release(); }
    }
    console.log('Catalog variants passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
