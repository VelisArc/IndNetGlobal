require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { PoAutomationService } = require('../dist/procurement/po-automation.service');
const { PoAutomationJob } = require('../dist/procurement/entities/po-automation-job.entity');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { OrderItem } = require('../dist/procurement/entities/order-item.entity');
const { Approval } = require('../dist/procurement/entities/approval.entity');
const { ApprovalPolicy } = require('../dist/procurement/entities/approval-policy.entity');
const { Quote } = require('../dist/procurement/entities/quote.entity');
const { QuoteRequest } = require('../dist/procurement/entities/quote-request.entity');
const { SupplierProfile } = require('../dist/public-profile/entities/supplier-profile.entity');
const { PlatformFeatureFlag } = require('../dist/platform-flags/entities/platform-feature-flag.entity');
const { PlatformFlagsService } = require('../dist/platform-flags/platform-flags.service');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { PurchaseOrderAutomation20270101090000 } = require('../dist/migrations/20270101090000-PurchaseOrderAutomation');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'po_automation' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Buyer', type: 'Buyer' });
    const actor = await repo(User).save({ organization_id: org.id, email: 'buyer@example.test',
      first_name: 'Buyer', last_name: 'Test', password_hash: 'unused', role: 'procurement_manager', status: 'active' });
    const supplier = await repo(SupplierProfile).save({ org_id: randomUUID(), company_name: 'Supplier' });
    const flags = new PlatformFlagsService(repo(PlatformFeatureFlag));
    if (db.options.type === 'postgres') {
      await repo(PlatformFeatureFlag).save({ key: 'instant_po_generation', label: 'Legacy',
        description: 'Advisory', category: 'Procurement', enabled: true, enforced: false });
      const runner = db.createQueryRunner();
      try { await new PurchaseOrderAutomation20270101090000().up(runner); }
      finally { await runner.release(); }
      const migrated = await repo(PlatformFeatureFlag).findOneByOrFail({ key: 'instant_po_generation' });
      assert.equal(migrated.enabled, false);
      assert.equal(migrated.enforced, true);
    }
    const procurement = new ProcurementService(db);
    Object.assign(procurement, {
      flags, quoteRepo: repo(Quote), poRepo: repo(PurchaseOrder), orderItemRepo: repo(OrderItem),
      supplierProfileRepo: repo(SupplierProfile), approvalPolicyRepo: repo(ApprovalPolicy),
      notificationService: { stageWorkspaceNotification: async () => ({}), publishStaged: async () => {} },
    });
    const automation = new PoAutomationService(db, flags, procurement);
    const makeQuote = async () => {
      const request = await repo(QuoteRequest).save({ organization_id: org.id, title: 'Parts' });
      return repo(Quote).save({ organization_id: randomUUID(), quote_request_id: request.id,
        supplier_profile_id: supplier.id, status: 'submitted', total_amount: 100, currency: 'INR' });
    };
    const manual = await makeQuote();
    await procurement.acceptQuote(org.id, manual.id, actor.id);
    assert.equal(await repo(PoAutomationJob).count(), 0);
    await flags.setEnabled('instant_po_generation', true, actor.id);
    await repo(ApprovalPolicy).save({ organization_id: org.id, name: 'Review', is_active: true,
      rules: { min_amount: 50, required_approvers: 1 } });
    const quote = await makeQuote();
    await procurement.acceptQuote(org.id, quote.id, actor.id);
    await procurement.acceptQuote(org.id, quote.id, actor.id);
    assert.equal(await repo(PoAutomationJob).count(), 1);
    await flags.setEnabled('instant_po_generation', false, actor.id);
    await automation.sweep();
    assert.equal(await repo(PurchaseOrder).count(), 0);
    await flags.setEnabled('instant_po_generation', true, actor.id);
    const create = procurement.createPoFromQuote.bind(procurement);
    procurement.createPoFromQuote = async () => { throw new Error('temporary failure'); };
    await automation.sweep();
    let job = await repo(PoAutomationJob).findOneByOrFail({ quote_id: quote.id });
    assert.equal(job.status, 'pending');
    assert.equal(job.attempts, 1);
    await repo(PoAutomationJob).update(job.id, { retry_at: null });
    procurement.createPoFromQuote = create;
    await Promise.all([automation.sweep(), automation.sweep()]);
    job = await repo(PoAutomationJob).findOneByOrFail({ id: job.id });
    assert.equal(job.status, 'completed');
    assert.equal(await repo(PurchaseOrder).count(), 1);
    assert.equal((await repo(PurchaseOrder).findOneByOrFail({ id: job.purchase_order_id })).status, 'pending_approval');
    assert.equal(await repo(Approval).count(), 1);
    await assert.rejects(automation.retry(randomUUID(), job.id, actor.id), e => e.status === 404);
    await assert.rejects(automation.retry(org.id, job.id, actor.id), e => e.status === 409);
    console.log('Purchase order automation checks passed (' + db.options.type + ')');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
