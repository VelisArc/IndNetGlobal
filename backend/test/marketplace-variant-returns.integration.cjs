require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Product } = require('../dist/catalog/entities/product.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { ProductVariant } = require('../dist/catalog/entities/product-variant.entity');
const { VariantStockEvent } = require('../dist/catalog/entities/variant-stock-event.entity');
const { recordVariantStockEvent } = require('../dist/catalog/variant-stock-history');
const { MarketplaceOrder } = require('../dist/marketplace/entities/marketplace-order.entity');
const { MarketplaceVariantReturn } = require('../dist/marketplace/entities/marketplace-variant-return.entity');
const { MarketplaceVariantReturnsService } = require('../dist/marketplace/marketplace-variant-returns.service');
const { MarketplaceVariantReturns20261229100000 } = require('../dist/migrations/20261229100000-MarketplaceVariantReturns');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'variant_returns', migrations: [MarketplaceVariantReturns20261229100000],
  });
  try {
    const seller = randomUUID(), buyer = randomUUID(), actor = randomUUID();
    await db.getRepository(Organization).save([
      { id: seller, name: 'Seller', type: 'Supplier', status: 'active' },
      { id: buyer, name: 'Buyer', type: 'Buyer', status: 'active' },
    ]);
    const product = await db.getRepository(Product).save({
      organization_id: seller, name: 'Steel', status: 'active', visibility: 'public', base_price: 10, moq: 1,
    });
    const variant = await db.getRepository(ProductVariant).save({
      product_id: product.id, name: 'Large', sku: 'RET-L', price: 10, stock_quantity: 2,
    });
    const order = await db.getRepository(MarketplaceOrder).save({
      order_number: 'RETURN-1', seller_org_id: seller, buyer_org_id: buyer, buyer_user_id: actor,
      buyer_name: 'Buyer', buyer_email: 'buyer@example.test', seller_name: 'Seller',
      product_id: product.id, product_name: 'Steel', variant_id: variant.id,
      quantity: 3, unit_price: 10, subtotal: 30, total_amount: 30, status: 'shipped',
    });
    await recordVariantStockEvent(db.manager, { organization_id: seller, product_id: product.id,
      variant_id: variant.id, order_id: order.id, type: 'reservation', quantity_before: 5, quantity_after: 2 });
    const service = new MarketplaceVariantReturnsService(db, { log: async () => {} });
    const request = { request_id: randomUUID(), quantity: 2, reason: 'Inspected and resalable' };
    await assert.rejects(service.receive(buyer, actor, order.id, request), e => e.status === 404);
    const first = await service.receive(seller, actor, order.id, request);
    assert.equal(first.replay, false);
    assert.equal((await service.receive(seller, actor, order.id, request)).receipt.id, first.receipt.id);
    await assert.rejects(service.receive(seller, actor, order.id, { ...request, quantity: 1 }), e => e.status === 409);
    await assert.rejects(service.receive(seller, actor, order.id, { ...request, request_id: randomUUID() }), e => e.status === 409);
    const history = await service.history(seller, order.id, 1);
    assert.equal(history.returned, 2);
    assert.equal(history.remaining, 1);
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 4);
    assert.equal(await db.getRepository(MarketplaceVariantReturn).count(), 1);
    assert.equal(await db.getRepository(VariantStockEvent).countBy({ type: 'return' }), 1);
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        await runner.connect();
        await assert.rejects(new MarketplaceVariantReturns20261229100000().down(runner), /Preserve marketplace return receipts/);
      } finally { await runner.release(); }
    }
    const failing = new MarketplaceVariantReturnsService(db, { log: async () => { throw new Error('audit failed'); } });
    await assert.rejects(failing.receive(seller, actor, order.id, { ...request, request_id: randomUUID(), quantity: 1 }));
    assert.equal((await db.getRepository(ProductVariant).findOneByOrFail({ id: variant.id })).stock_quantity, 4);
    await db.getRepository(MarketplaceOrder).update(order.id, { status: 'cancelled' });
    await assert.rejects(service.receive(seller, actor, order.id, { ...request, request_id: randomUUID(), quantity: 1 }), e => e.status === 409);
    console.log('Marketplace variant returns passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
