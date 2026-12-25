require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { Dispute } = require('../dist/dispute/entities/dispute.entity');
const { DisputeService } = require('../dist/dispute/dispute.service');
const { DisputeProposalRevisions20261227120000 } = require('../dist/migrations/20261227120000-DisputeProposalRevisions');
const { DisputeSettlementTracking20261227140000 } = require('../dist/migrations/20261227140000-DisputeSettlementTracking');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'dispute_revisions',
    migrations: [DisputeProposalRevisions20261227120000, DisputeSettlementTracking20261227140000] });
  try {
    const repo = db.getRepository(Dispute), buyer = { id: randomUUID(), organization_id: randomUUID() };
    const seller = { id: randomUUID(), organization_id: randomUUID() };
    const order = { id: randomUUID(), order_number: 'ORD-1', product_name: 'Panel', total_amount: 100,
      currency: 'INR', buyer_org_id: buyer.organization_id, buyer_name: 'Buyer', seller_org_id: seller.organization_id,
      seller_name: 'Seller', status: 'delivered' };
    const service = new DisputeService(repo, { findOne: async () => order }, { find: async () => [] },
      { log: async () => {} }, { createNotification: async () => {} });
    const created = await service.create(buyer, { order_id: order.id, reason: 'damaged', description: 'Panel arrived damaged' });
    await assert.rejects(service.create(seller, { order_id: order.id, reason: 'other', description: 'Duplicate dispute' }));
    await Promise.all([service.addMessage(buyer, created.id, 'Buyer evidence'), service.addMessage(seller, created.id, 'Seller response')]);
    const first = await service.proposeResolution(seller, created.id, { resolution: 'refund', notes: 'Full refund' });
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
