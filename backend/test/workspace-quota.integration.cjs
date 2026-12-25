require('reflect-metadata');
const assert = require('node:assert/strict');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { EntitlementsService } = require('../dist/entitlements/entitlements.service');
const { withWorkspaceQuotaLock } = require('../dist/utils/workspace-quota-lock');
const { Subscription } = require('../dist/subscription/entities/subscription.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { ProductImage } = require('../dist/catalog/entities/product-image.entity');
const { Document } = require('../dist/document/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Invitation } = require('../dist/auth/entities/invitation.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'workspace_quota' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({
      name: 'Workspace', type: 'Buyer', status: 'active', is_active: true,
    });
    const entitlements = new EntitlementsService(
      repo(Subscription), repo(Product), repo(User), repo(Document),
      repo(ProductImage), repo(Invitation),
    );
    const products = repo(Product);
    for (let i = 0; i < 9; i++) {
      await products.save(products.create({ name: 'Existing ' + i, organization_id: org.id }));
    }
    const create = i => withWorkspaceQuotaLock(products.manager, org.id, async manager => {
      await entitlements.assertCanAddProduct(org.id, 1, manager);
      const productRepo = manager.getRepository(Product);
      return productRepo.save(productRepo.create({
        name: 'Concurrent ' + i, organization_id: org.id,
      }));
    });
    const outcomes = db.options.type === 'postgres'
      ? await Promise.allSettled(Array.from({ length: 5 }, (_, i) => create(i)))
      : await (async () => {
          const rows = [];
          for (let i = 0; i < 5; i++) {
            try { rows.push({ status: 'fulfilled', value: await create(i) }); }
            catch (reason) { rows.push({ status: 'rejected', reason }); }
          }
          return rows;
        })();
    assert.equal(outcomes.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal(await products.countBy({ organization_id: org.id, is_active: true }), 10);
    await withWorkspaceQuotaLock(repo(User).manager, org.id, manager =>
      entitlements.assertCanInvite(org.id, 1, manager));
    await repo(Invitation).save({
      organization_id: org.id, invited_by_user_id: org.id, email: 'pending@example.test',
      role: 'viewer', token: 'test-token', status: 'pending',
      expires_at: new Date(Date.now() + 86400000),
    });
    await assert.rejects(withWorkspaceQuotaLock(repo(User).manager, org.id, manager =>
      entitlements.assertCanInvite(org.id, 1, manager)), /including pending invites/);
    await repo(Invitation).update(
      { organization_id: org.id, email: 'pending@example.test' },
      { expires_at: new Date(Date.now() - 1000) },
    );
    await withWorkspaceQuotaLock(repo(User).manager, org.id, manager =>
      entitlements.assertCanInvite(org.id, 1, manager));
    console.log('Workspace quota concurrency integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
