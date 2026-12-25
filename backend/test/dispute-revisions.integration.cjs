require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Dispute } = require('../dist/dispute/entities/dispute.entity');
const { DisputeService } = require('../dist/dispute/dispute.service');
const { MarketplaceOrder } = require('../dist/marketplace/entities/marketplace-order.entity');
const { DisputeUnfinishedOrder20261227190000 } = require('../dist/migrations/20261227190000-DisputeUnfinishedOrder');
const { OperationsService } = require('../dist/operations/operations.service');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { DisputeProposalRevisions20261227120000 } = require('../dist/migrations/20261227120000-DisputeProposalRevisions');
const { DisputeSettlementTracking20261227140000 } = require('../dist/migrations/20261227140000-DisputeSettlementTracking');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'dispute_revisions',
    migrations: [DisputeProposalRevisions20261227120000, DisputeSettlementTracking20261227140000, DisputeUnfinishedOrder20261227190000] });
  try {
    const repo = db.getRepository(Dispute), buyer = { id: randomUUID(), organization_id: randomUUID(), role: 'owner' };
    const seller = { id: randomUUID(), organization_id: randomUUID(), role: 'owner' };
    const order = { id: randomUUID(), order_number: 'ORD-1', product_name: 'Panel', total_amount: 100,
      currency: 'INR', buyer_org_id: buyer.organization_id, buyer_name: 'Buyer', seller_org_id: seller.organization_id,
      seller_name: 'Seller', status: 'delivered' };
    const orders = db.getRepository(MarketplaceOrder);
    await orders.save({ ...order, buyer_user_id: buyer.id, buyer_email: 'buyer@example.test',
      product_id: randomUUID(), quantity: 1, unit_price: 100, subtotal: 100, payment_method: 'cod' });
    const service = new DisputeService(repo, orders, { find: async () => [] },
      { log: async () => {} }, { createNotification: async () => {} });
    const operations = new OperationsService(db, { createNotification: async () => {} });
    await db.getRepository(Organization).save([
      { id: buyer.organization_id, name: 'Buyer', type: 'buyer' },
      { id: seller.organization_id, name: 'Seller', type: 'seller' },
    ]);
    const request = { order_id: order.id, reason: 'damaged', description: 'Panel arrived damaged' };
    const attempts = await Promise.allSettled([service.create(buyer, request), service.create(seller, request)]);
    assert.equal(attempts.filter(a => a.status === 'fulfilled').length, 1);
    assert.equal(attempts.filter(a => a.status === 'rejected').length, 1);
    const created = attempts.find(a => a.status === 'fulfilled').value;
    assert.ok((await operations.signals(seller)).items.some(s => s.resource_type === 'dispute_case' && s.resource_id === created.id));
    const task = await operations.triage(seller, { resource_type: 'dispute_case', resource_id: created.id });
    assert.equal((await operations.detail(seller, task.id)).linked_href, `/workspace/disputes?dispute=${created.id}`);
    await assert.rejects(operations.detail({ ...seller, role: 'viewer' }, task.id));
    await assert.rejects(operations.triage({ id: randomUUID(), organization_id: randomUUID(), role: 'owner' },
      { resource_type: 'dispute_case', resource_id: created.id }));
    assert.equal((await operations.signals({ id: randomUUID(), organization_id: randomUUID() })).items.filter(s => s.resource_id === created.id).length, 0);
    await assert.rejects(service.create(seller, { order_id: order.id, reason: 'other', description: 'Duplicate dispute' }));
    await Promise.all([service.addMessage(buyer, created.id, 'Buyer evidence'), service.addMessage(seller, created.id, 'Seller response')]);
    const first = await service.proposeResolution(seller, created.id, { resolution: 'refund', notes: 'Full refund' });
    assert.ok((await operations.signals(buyer)).items.some(s => s.resource_type === 'dispute_case' && s.resource_id === created.id));
    const second = await service.proposeResolution(seller, created.id,
      { resolution: 'replacement', expected_proposal_id: first.proposal_id });
    await assert.rejects(service.acceptResolution(buyer, created.id, first.proposal_id));
    await assert.rejects(service.proposeResolution(seller, created.id, { resolution: 'repair', expected_proposal_id: first.proposal_id }));
    await assert.rejects(service.addMessage({ id: randomUUID(), organization_id: randomUUID() }, created.id, 'Intrusion'));
    const accepted = await service.acceptResolution(buyer, created.id, second.proposal_id);
    assert.equal(accepted.accepted_proposal_id, second.proposal_id);
    assert.equal(accepted.proposal_history.length, 2);
    assert.equal(accepted.messages.filter(m => ['Buyer evidence', 'Seller response'].includes(m.message)).length, 2);
    await assert.rejects(service.adminUpdate({ id: randomUUID(), organization_id: randomUUID() }, created.id, { status: 'under_review' }));
    assert.equal((await repo.findOneByOrFail({ id: created.id })).status, 'resolved');
    assert.equal(accepted.settlement_status, 'pending');
    await assert.rejects(service.create(buyer, request));
    await assert.rejects(repo.save(repo.create({ ...accepted, id: randomUUID(), dispute_number: 'DSP-DUPLICATE', status: 'open' })));
    assert.ok((await operations.signals(seller)).items.some(s => s.resource_type === 'dispute_settlement' && s.resource_id === created.id));
    await assert.rejects(service.submitSettlement(buyer, created.id, { revision: 0, reference: 'REF-1', notes: 'Invalid actor' }));
    await service.submitSettlement(seller, created.id, { revision: 0, reference: 'SHIP-1', notes: 'Replacement sent' });
    await assert.rejects(service.reviewSettlement(buyer, created.id, { revision: 0, decision: 'confirm', notes: 'Stale review' }));
    await service.reviewSettlement(buyer, created.id, { revision: 1, decision: 'challenge', notes: 'Wrong item received' });
    await service.platformReviewSettlement({ id: randomUUID(), organization_id: randomUUID() }, created.id,
      { revision: 2, decision: 'request_changes', notes: 'Send the agreed item' });
    await service.submitSettlement(seller, created.id, { revision: 3, reference: 'SHIP-2', notes: 'Correct item sent' });
    const settled = await service.reviewSettlement(buyer, created.id, { revision: 4, decision: 'confirm', notes: 'Item received' });
    assert.equal(settled.settlement_status, 'confirmed');
    assert.equal(settled.settlement_history.length, 5);
    console.log('Dispute proposal revisions integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
