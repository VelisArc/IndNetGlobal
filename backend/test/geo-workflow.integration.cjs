require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { GeoEntity, GeoListing, GeoLead } = require('../dist/geo/entities');
const { GeoLeadWorkflowService } = require('../dist/geo/geo-lead-workflow.service');
const { OperationsService } = require('../dist/operations/operations.service');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'geo_workflow' });
  try {
    const org = randomUUID(), otherOrg = randomUUID(), actorId = randomUUID();
    const place = await db.getRepository(GeoEntity).save({ name: 'Pune', type: 'city' });
    const listings = db.getRepository(GeoListing);
    const listing = await listings.save({ title: 'Warehouse', geo_entity_id: place.id, organization_id: org });
    const other = await listings.save({ title: 'Factory', geo_entity_id: place.id, organization_id: otherOrg });
    const leads = db.getRepository(GeoLead);
    const lead = await leads.save({ geo_listing_id: listing.id, name: 'Buyer', email: 'buyer@example.test', source: 'website' });
    await leads.save({ geo_listing_id: other.id, name: 'Other', email: 'other@example.test', source: 'website' });
    const workflow = new GeoLeadWorkflowService(db);
    const inbox = await workflow.inbox(org, actorId, { page: 1, limit: 1 });
    assert.equal(inbox.total, 1);
    assert.equal(inbox.items[0].listing_title, 'Warehouse');
    await assert.rejects(workflow.detail(otherOrg, lead.id), /not found/i);
    await assert.rejects(workflow.update(otherOrg, actorId, lead.id, { version: 1, status: 'closed' }), /not found/i);
    await assert.rejects(workflow.update(org, actorId, lead.id, { version: 1, status: 'follow_up' }), /timestamp/i);
    const due = new Date(Date.now() - 60000).toISOString();
    const updated = await workflow.update(org, actorId, lead.id, {
      version: 1, status: 'follow_up', follow_up_at: due, note: 'Call requested',
    });
    assert.equal(updated.workflow_version, 2);
    await assert.rejects(workflow.update(org, actorId, lead.id, { version: 1, status: 'closed' }), /changed/i);
    assert.equal((await workflow.inbox(org, actorId, { due: true })).total, 1);
    const detail = await workflow.detail(org, lead.id);
    assert.equal(detail.events[0].note, 'Call requested');
    const ops = new OperationsService(db, {});
    const signals = await ops.signals({ id: actorId, organization_id: org, role: 'org_admin' });
    assert.equal(signals.items.find(s => s.resource_id === lead.id).title, 'Follow up Geo listing enquiry');
    await workflow.update(org, actorId, lead.id, { version: 2, status: 'closed' });
    assert.equal((await workflow.inbox(org, actorId, { due: true })).total, 0);
    await assert.rejects(workflow.update(org, actorId, lead.id, { version: 3, status: 'contacted' }), /transition/i);
    assert.equal((await workflow.detail(org, lead.id)).events.length, 2);
    console.log('Geo enquiry workflow integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
