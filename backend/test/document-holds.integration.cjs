require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentLegalHolds20261227091000 } = require('../dist/migrations/20261227091000-DocumentLegalHolds');
const { Document } = require('../dist/document/entities');
const { DocumentHold } = require('../dist/document/entities/document-hold.entity');
const { DocumentHoldService } = require('../dist/document/document-hold.service');
const { DocumentService } = require('../dist/document/document.service');
const { AuditService } = require('../dist/audit/audit.service');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'holds_test', migrations: [DocumentLegalHolds20261227091000],
  });
  try {
    const org = randomUUID(), otherOrg = randomUUID(), actor = randomUUID();
    const docs = db.getRepository(Document);
    const audit = new AuditService(db.getRepository(AuditLog), db.getRepository(AuditIntegrityCheckpoint));
    const holds = new DocumentHoldService(db, audit);
    const documents = Object.assign(Object.create(DocumentService.prototype), { docRepo: docs, auditService: audit });
    const create = (organization_id, name, age) => docs.save({
      organization_id, name, url: '/uploads/documents/test.pdf', type: 'contract',
      status: 'active', is_active: true, created_at: new Date(Date.now() - age * 86400000),
    });
    const held = await create(org, 'Held contract', 90);
    const unheld = await create(org, 'Expired contract', 90);
    const foreign = await create(otherOrg, 'Foreign contract', 90);
    const request = randomUUID();
    const first = await holds.place(org, actor, held.id, request, 'Litigation review');
    assert.equal((await holds.place(org, actor, held.id, request, 'Litigation review')).id, first.id);
    await assert.rejects(holds.place(org, actor, held.id, request, 'Different reason'), e => e.status === 409);
    await assert.rejects(holds.place(org, actor, foreign.id, randomUUID(), 'Tenant isolation'), e => e.status === 404);
    await assert.rejects(holds.history(otherOrg, held.id), e => e.status === 404);
    const second = await holds.place(org, actor, held.id, randomUUID(), 'Independent review');
    assert.equal((await holds.list(org, 1)).total, 2);
    await assert.rejects(documents.deleteDocument(org, held.id, actor), e => e.status === 409);
    const retention = await documents.applyRetentionPolicy(org, 30);
    assert.equal(retention.deleted, 1);
    assert.equal((await docs.findOneBy({ id: unheld.id })).status, 'deleted');
    assert.equal((await docs.findOneBy({ id: held.id })).status, 'active');
    assert.equal((await docs.findOneBy({ id: foreign.id })).status, 'active');
    if (db.options.type === 'postgres') {
      await assert.rejects(db.query("UPDATE documents SET is_active = false, status = 'deleted' WHERE id = $1", [held.id]));
      await assert.rejects(db.query('DELETE FROM document_holds WHERE id = $1', [first.id]));
    }
    await assert.rejects(holds.release(otherOrg, actor, first.id, 'Wrong workspace'), e => e.status === 404);
    await holds.release(org, actor, first.id, 'Review finished');
    assert.ok((await holds.release(org, actor, first.id, 'Review finished')).released_at);
    await assert.rejects(documents.deleteDocument(org, held.id, actor), e => e.status === 409);
    await holds.release(org, actor, second.id, 'Second review finished');
    await documents.deleteDocument(org, held.id, actor);
    assert.equal((await holds.history(org, held.id)).length, 2);
    assert.equal((await holds.list(org, 1)).total, 0);
    assert.equal(await db.getRepository(DocumentHold).count(), 2);
    assert.equal(await db.getRepository(AuditLog).countBy({ organization_id: org }), 5);
    console.log('Document legal hold integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
