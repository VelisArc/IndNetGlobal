require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { CatalogService } = require('../dist/catalog/catalog.service');
const { resolveCatalogPrice } = require('../dist/catalog/catalog-pricing');
const { Product } = require('../dist/catalog/entities/product.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'catalog_pricing' });
  try {
    const org = randomUUID(), other = randomUUID(), actor = randomUUID();
    await db.getRepository(Organization).save([{ id: org, name: 'Seller', type: 'seller' },
      { id: other, name: 'Other', type: 'seller' }]);
    const productRepo = db.getRepository(Product);
    const product = await productRepo.save({ organization_id: org, name: 'Steel', visibility: 'public', base_price: 100 });
    let fail = false;
    const service = Object.assign(Object.create(CatalogService.prototype), { productRepo,
      auditService: { log: async (_event, manager) => { assert.ok(manager); if (fail) throw new Error('audit failed'); } } });
    const initial = await service.getPriceTiers(org, product.id);
    const tiers = [{ min_quantity: 10, max_quantity: 49, unit_price: 90, is_active: true },
      { min_quantity: 50, max_quantity: 0, unit_price: 80, is_active: true }];
    await assert.rejects(service.getPriceTiers(other, product.id), e => e.status === 404);
    await assert.rejects(service.replacePriceTiers(org, product.id, actor,
      [tiers[0], { ...tiers[1], min_quantity: 49 }], initial.revision), e => e.status === 400);
    fail = true;
    await assert.rejects(service.replacePriceTiers(org, product.id, actor, tiers, initial.revision), /audit failed/);
    assert.equal((await service.getPriceTiers(org, product.id)).tiers.length, 0);
    fail = false;
    const saved = await service.replacePriceTiers(org, product.id, actor, tiers, initial.revision);
    await assert.rejects(service.replacePriceTiers(org, product.id, actor, [], initial.revision), e => e.status === 409);
    const priced = { base_price: 100, price_tiers: saved.tiers };
    assert.equal(resolveCatalogPrice(priced, 9), 100);
    assert.equal(resolveCatalogPrice(priced, 10), 90);
    assert.equal(resolveCatalogPrice(priced, 50), 80);
    assert.equal(resolveCatalogPrice({ base_price: 100, price_tiers: [tiers[0]] }, 50), 100);
    console.log('Catalog pricing passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
