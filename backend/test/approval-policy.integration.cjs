// Exercise dual approvals against an isolated transactional database.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { Approval } = require('../dist/procurement/entities/approval.entity');
const { ApprovalPolicy } = require('../dist/procurement/entities/approval-policy.entity');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { Quote } = require('../dist/procurement/entities/quote.entity');
const { QuoteRequest } = require('../dist/procurement/entities/quote-request.entity');
const { OrderItem } = require('../dist/procurement/entities/order-item.entity');
const { SupplierProfile } = require('../dist/public-profile/entities/supplier-profile.entity');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'approval_policy' });
  try {
    const org = randomUUID();
    const policy = await db.getRepository(ApprovalPolicy).save({ organization_id: org, name: 'Dual',
      is_active: true, rules: { min_amount: 100, currency: 'INR', required_approvers: 2 } });
    const po = await db.getRepository(PurchaseOrder).save({ organization_id: org, po_number: 'PO-DUAL',
      status: 'pending_approval', total_amount: 200, currency: 'INR', supplier_id: randomUUID() });
    const approval = await db.getRepository(Approval).save({ organization_id: org, resource_type: 'purchase_order',
      resource_id: po.id, policy_id: policy.id, requested_by_user_id: 'requester', status: 'pending',
      metadata: { required_approvers: 2 } });
    const service = new ProcurementService(db);
    Object.assign(service, { approvalRepo: db.getRepository(Approval), approvalPolicyRepo: db.getRepository(ApprovalPolicy),
      poRepo: db.getRepository(PurchaseOrder), notificationService: { publishStaged: async () => {} },
      auditService: { log: entry => db.getRepository(AuditLog).save(entry) } });
    await assert.rejects(service.decideApproval(org, approval.id, { status: 'approved' }, 'requester'));
    const first = await service.decideApproval(org, approval.id, { status: 'approved' }, 'reviewer-1');
    assert.equal(first.status, 'pending');
    assert.equal((await db.getRepository(PurchaseOrder).findOneByOrFail({ id: po.id })).status, 'pending_approval');
    await assert.rejects(service.decideApproval(org, approval.id, { status: 'approved' }, 'reviewer-1'));
    await assert.rejects(service.decideApproval(randomUUID(), approval.id, { status: 'approved' }, 'reviewer-2'));
    const escalated = await service.escalateApproval(org, approval.id, 'Review required', 'manager');
    assert.equal(escalated.status, 'escalated');
    const second = await service.decideApproval(org, approval.id, { status: 'approved' }, 'reviewer-2');
    assert.equal(second.status, 'approved');
    assert.equal(second.metadata.approval_votes.length, 2);
    assert.equal((await db.getRepository(PurchaseOrder).findOneByOrFail({ id: po.id })).status, 'pending_acknowledgement');
    assert.equal(await db.getRepository(AuditLog).countBy({ resource_id: approval.id }), 3);
    const singlePolicy = await db.getRepository(ApprovalPolicy).save({ organization_id: org, name: 'Single',
      is_active: true, rules: { min_amount: 0, required_approvers: 1 } });
    const cancelled = await db.getRepository(PurchaseOrder).save({ organization_id: org, po_number: 'PO-CANCELLED',
      status: 'cancelled', total_amount: 20, currency: 'INR', supplier_id: randomUUID() });
    const stale = await db.getRepository(Approval).save({ organization_id: org, resource_type: 'purchase_order',
      resource_id: cancelled.id, policy_id: singlePolicy.id, requested_by_user_id: 'requester', status: 'pending' });
    await assert.rejects(service.decideApproval(org, stale.id, { status: 'approved' }, 'reviewer-1'));
    assert.equal((await db.getRepository(Approval).findOneByOrFail({ id: stale.id })).status, 'pending');
    const singlePo = await db.getRepository(PurchaseOrder).save({ organization_id: org, po_number: 'PO-SINGLE',
      status: 'pending_approval', total_amount: 20, currency: 'INR', supplier_id: randomUUID() });
    const single = await db.getRepository(Approval).save({ organization_id: org, resource_type: 'purchase_order',
      resource_id: singlePo.id, policy_id: singlePolicy.id, requested_by_user_id: 'requester', status: 'pending' });
    await assert.rejects(service.decideApproval(org, single.id, { status: 'approved' }, 'requester'));
    assert.equal((await service.decideApproval(org, single.id, { status: 'approved' }, 'reviewer-1')).status, 'approved');
    assert.equal((await db.getRepository(PurchaseOrder).findOneByOrFail({ id: singlePo.id })).status, 'pending_acknowledgement');
    const buyer = randomUUID();
    const rfq = await db.getRepository(QuoteRequest).save({ organization_id: buyer, title: 'Parts' });
    const quote = await db.getRepository(Quote).save({ organization_id: randomUUID(), quote_request_id: rfq.id,
      supplier_profile_id: randomUUID(), status: 'accepted', total_amount: 50, currency: 'INR' });
    Object.assign(service, { quoteRepo: db.getRepository(Quote), supplierProfileRepo: db.getRepository(SupplierProfile),
      orderItemRepo: db.getRepository(OrderItem) });
    service.notificationService.stageWorkspaceNotification = async () => null;
    const created = await service.createPoFromQuote(buyer, { quote_id: quote.id, po_number: 'PO-SAFE',
      id: singlePo.id, status: 'closed', closed_at: new Date(), auto_release: true, released_amount: 999,
      parent_po_id: singlePo.id, order_items: [{ component_name: 'Injected' }] });
    assert.notEqual(created.id, singlePo.id);
    assert.equal(created.status, 'pending_acknowledgement');
    assert.equal(created.auto_release, false);
    assert.equal(Number(created.released_amount), 0);
    assert.equal(created.parent_po_id, null);
    assert.equal(created.order_items.length, 0);
    assert.equal((await db.getRepository(PurchaseOrder).findOneByOrFail({ id: singlePo.id })).status, 'pending_acknowledgement');
    if (db.options.type === 'postgres') {
      const concurrentPo = await db.getRepository(PurchaseOrder).save({ organization_id: org, po_number: 'PO-CONCURRENT',
        status: 'pending_approval', total_amount: 200, currency: 'INR', supplier_id: randomUUID() });
      const concurrent = await db.getRepository(Approval).save({ organization_id: org, resource_type: 'purchase_order',
        resource_id: concurrentPo.id, policy_id: policy.id, requested_by_user_id: 'requester', status: 'pending',
        metadata: { required_approvers: 2 } });
      await Promise.all(['reviewer-1', 'reviewer-2'].map(actor =>
        service.decideApproval(org, concurrent.id, { status: 'approved' }, actor)));
      const final = await db.getRepository(Approval).findOneByOrFail({ id: concurrent.id });
      assert.equal(final.status, 'approved');
      assert.equal(final.metadata.approval_votes.length, 2);
      assert.equal((await db.getRepository(PurchaseOrder).findOneByOrFail({ id: concurrentPo.id })).status, 'pending_acknowledgement');
    }
    console.log('PASS purchase order approvals (' + db.options.type + '): separation of duties, tenant isolation and atomic release');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
