require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { CatalogService } = require('../dist/catalog/catalog.service');
const { MarketplaceService } = require('../dist/marketplace/marketplace.service');
const { MarketplaceOrder } = require('../dist/marketplace/entities/marketplace-order.entity');
const { MarketplaceShippingRequest } = require('../dist/marketplace/entities/marketplace-shipping-request.entity');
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
    const provider = randomUUID();
    await db.getRepository(Organization).save({ id: provider, name: 'Courier', type: 'Supplier', status: 'active' });
    const providerUser = await db.getRepository(User).save({ organization_id: provider, email: 'courier@example.com',
      first_name: 'Courier', last_name: 'Admin', password_hash: 'unused', role: 'org_admin', status: 'active' });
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
    });
    const user = { id: actor, organization_id: buyer };
    const order = { product_id: product.id, shipping_address: { name: 'Buyer', phone: '1234567890',
      address_line_1: 'Main Street', city: 'Mumbai', country: 'India' } };
    await assert.rejects(market.createOrder(user, { ...order, quantity: 1 }), e => e.status === 400);
    const request = { ...order, variant_id: variant.id, quantity: 3, client_request_id: randomUUID() };
    const result = await market.createOrder(user, request);
    const replay = await market.createOrder(user, request);
    assert.equal(replay.order.id, result.order.id);
    assert.equal(replay.order.request_fingerprint, undefined);
    await assert.rejects(market.createOrder(user, { ...request, quantity: 2 }), e => e.status === 409);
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
    assert.equal((await market.createOrder(user, request)).order.status, 'cancelled');
    await assert.rejects(market.cancelOrder(user, result.order.id), e => e.status === 400);
    await productRepo.update(product.id, { shipping_mode: 'third_party' });
    market.notifyOrgManagers = async () => {};
    const freightOrder = (await market.createOrder(user, { ...order, variant_id: variant.id, quantity: 1 })).order;
    const requests = db.getRepository(MarketplaceShippingRequest);
    const quotes = await requests.save([40, 55].map(amount => requests.create({
      order_id: freightOrder.id, seller_org_id: seller, requested_by_user_id: actor,
      provider_org_id: provider, provider_name: 'Courier', status: 'quoted',
      quote_amount: amount, currency: 'INR',
    })));
    const stage = market.notifications.stageWorkspaceNotification.bind(market.notifications);
    market.notifications.stageWorkspaceNotification = async (...args) => {
      if (args[2].type === 'marketplace_shipping') throw new Error('Simulated staging failure');
      return stage(...args);
    };
    try {
      await assert.rejects(market.acceptShippingQuote({ id: actor, organization_id: seller }, quotes[0].id), /Simulated staging failure/);
    } finally { market.notifications.stageWorkspaceNotification = stage; }
    assert.equal((await requests.findOneByOrFail({ id: quotes[0].id })).status, 'quoted');
    assert.equal(await notifications.countBy({ user_id: actor, title: 'Shipping charge added' }), 0);
    const accepted = await market.acceptShippingQuote({ id: actor, organization_id: seller }, quotes[0].id);
    assert.equal(accepted.order.shipping_amount, 40);
    assert.equal(accepted.order.total_amount, 165);
    assert.equal(await notifications.countBy({ user_id: actor, title: 'Shipping charge added' }), 1);
    assert.equal(await notifications.countBy({ user_id: providerUser.id, title: 'Shipping quote accepted' }), 1);
    assert.equal((await market.acceptShippingQuote({ id: actor, organization_id: seller }, quotes[0].id)).order.id, freightOrder.id);
    await assert.rejects(market.acceptShippingQuote({ id: actor, organization_id: seller }, quotes[1].id), e => e.status === 409);
    assert.equal((await requests.findOneByOrFail({ id: quotes[1].id })).status, 'quoted');
    assert.equal(await notifications.countBy({ user_id: providerUser.id, title: 'Shipping quote accepted' }), 1);
    await assert.rejects(market.acceptShippingQuote(user, quotes[0].id), e => e.status === 404);
    await db.getRepository(MarketplaceOrder).update(freightOrder.id, { status: 'delivered', payment_status: 'paid', payment_method: 'online' });
    const refunded = await market.refundOrder({ id: sellerUser.id, organization_id: seller }, freightOrder.id, { reason: 'Returned' });
    assert.equal(refunded.status, 'refunded');
    assert.equal(await notifications.countBy({ user_id: actor, title: 'Order refunded' }), 1);
    await assert.rejects(market.refundOrder({ id: sellerUser.id, organization_id: seller }, freightOrder.id, {}), e => e.status === 400);
    const history = await catalog.getVariantStockHistory(seller, product.id, variant.id);
    assert.equal(history.current_quantity, 4);
    assert.equal(history.history_matches_stock, true);
    assert.equal(history.history_continuous, true);
    assert.deepEqual(history.items.map(e => [e.type, e.quantity_change]),
      [['reservation', -1], ['release', 3], ['reservation', -3], ['opening', 5]]);
    assert.equal(history.items[1].order_id, result.order.id);
    assert.equal(history.items[0].actor_user_id, undefined);
    await assert.rejects(catalog.getVariantStockHistory(buyer, product.id, variant.id), e => e.status === 404);
    const current = await catalog.getVariants(seller, product.id);
    await catalog.replaceVariants(seller, product.id, actor,
      current.variants.map(v => ({ ...v, stock_quantity: 6 })), current.revision);
    const adjusted = await catalog.getVariantStockHistory(seller, product.id, variant.id, '4');
    assert.equal(adjusted.current_quantity, 6);
    assert.equal(adjusted.history_matches_stock, true);
    assert.deepEqual(adjusted.items.map(e => e.type), ['release', 'reservation', 'opening']);
    console.log('Catalog variants and freight acceptance passed');
    await db.getRepository(ProductVariant).update(variant.id, { stock_quantity: 7 });
    assert.equal((await catalog.getVariantStockHistory(seller, product.id, variant.id)).history_matches_stock, false);
    const drifted = await catalog.getVariants(seller, product.id);
    await assert.rejects(catalog.replaceVariants(seller, product.id, actor,
      drifted.variants.map(v => ({ ...v, stock_quantity: 8 })), drifted.revision), e => e.status === 409);
    await assert.rejects(catalog.reconcileVariantStock(buyer, product.id, variant.id, actor, 'Count confirmed in warehouse'), e => e.status === 404);
    await catalog.reconcileVariantStock(seller, product.id, variant.id, actor, 'Count confirmed in warehouse');
    const reconciled = await catalog.getVariantStockHistory(seller, product.id, variant.id);
    assert.equal(reconciled.history_matches_stock, true);
    assert.equal(reconciled.items[0].type, 'reconciliation');
    assert.equal(reconciled.items[0].reason, 'Count confirmed in warehouse');
    await assert.rejects(catalog.reconcileVariantStock(seller, product.id, variant.id, actor, 'Count confirmed in warehouse'), e => e.status === 409);
    if (db.options.type === 'postgres') {
      const { VariantStockHistory20261228001000 } = require('../dist/migrations/20261228001000-VariantStockHistory');
      const { VariantStockReconciliation20261228003000 } = require('../dist/migrations/20261228003000-VariantStockReconciliation');
      const runner = db.createQueryRunner();
      try {
        await runner.connect();
        await new VariantStockHistory20261228001000().up(runner);
        await new VariantStockReconciliation20261228003000().up(runner);
        const { MarketplaceVariantReturns20261229100000 } = require('../dist/migrations/20261229100000-MarketplaceVariantReturns');
        const { VariantStockEventTypes20261230100000 } = require('../dist/migrations/20261230100000-VariantStockEventTypes');
        await new MarketplaceVariantReturns20261229100000().up(runner);
        await new VariantStockEventTypes20261230100000().up(runner);
        const [constraint] = await runner.query("SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = 'CK_variant_stock_event_type' AND conrelid = 'catalog_variant_stock_events'::regclass");
        assert.match(constraint.definition, /reconciliation/);
        assert.match(constraint.definition, /return/);
        await assert.rejects(runner.query('UPDATE catalog_variant_stock_events SET quantity_after = quantity_after WHERE variant_id = $1', [variant.id]), /append-only/);
      } finally { await runner.release(); }
    }
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
