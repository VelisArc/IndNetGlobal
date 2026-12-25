require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentLegalHolds20261227091000 } = require('../dist/migrations/20261227091000-DocumentLegalHolds');
const { DocumentRevisionRequests20261227170000 } = require('../dist/migrations/20261227170000-DocumentRevisionRequests');
const { Document, DocumentVersion, DocumentSignatureRequest } = require('../dist/document/entities');
const { DocumentEvidenceService } = require('../dist/document/document-evidence.service');
const { appConfig } = require('../dist/config/app.config');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { DocumentHold } = require('../dist/document/entities/document-hold.entity');
const { DocumentHoldService } = require('../dist/document/document-hold.service');
const { DocumentService } = require('../dist/document/document.service');
const { AuditService } = require('../dist/audit/audit.service');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { AuditIntegrityCheckpoint } = require('../dist/audit/entities/audit-integrity-checkpoint.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'holds_test', migrations: [DocumentLegalHolds20261227091000, DocumentRevisionRequests20261227170000],
  });
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'indnet-evidence-'));
  try {
    appConfig.uploadDir = temp;
    await fs.mkdir(path.join(temp, 'documents'));
    await fs.writeFile(path.join(temp, 'documents', 'test.pdf'), 'evidence bytes');
    const org = randomUUID(), otherOrg = randomUUID(), actor = randomUUID();
    await db.getRepository(Organization).save([{ id: org, name: 'Workspace', type: 'buyer' },
      { id: otherOrg, name: 'Other workspace', type: 'seller' }]);
    const docs = db.getRepository(Document);
    const audit = new AuditService(db.getRepository(AuditLog), db.getRepository(AuditIntegrityCheckpoint));
    const holds = new DocumentHoldService(db, audit);
    const evidence = new DocumentEvidenceService(db, audit);
    const documents = Object.assign(Object.create(DocumentService.prototype), { docRepo: docs,
      versionRepo: db.getRepository(DocumentVersion), auditService: audit });
    const create = (organization_id, name, age) => docs.save({
      organization_id, name, url: `/uploads/documents/${name === 'Held contract' ? 'test.pdf' : randomUUID() + '.pdf'}`, type: 'contract',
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
    await db.getRepository(DocumentVersion).save({ document_id: held.id, version: 1,
      url: '/uploads/documents/test.pdf', created_by: actor });
    await db.getRepository(DocumentSignatureRequest).save({ document_id: held.id, signer_email: 'a@example.com',
      signer_name: 'Signer', token: 'secret-signing-token', status: 'pending' });
    await assert.rejects(evidence.export(otherOrg, actor, held.id), e => e.status === 404);
    await assert.rejects(evidence.export(org, actor, unheld.id), e => e.status === 404);
    const exported = await evidence.export(org, actor, held.id);
    assert.equal(exported.manifest.holds.length, 2);
    assert.equal(exported.manifest.revisions[0].file.sha256, createHash('sha256').update('evidence bytes').digest('hex'));
    assert.equal(exported.sha256, createHash('sha256').update(JSON.stringify(exported.manifest)).digest('hex'));
    assert.ok(!JSON.stringify(exported).includes('secret-signing-token'));
    await fs.unlink(path.join(temp, 'documents', 'test.pdf'));
    assert.equal((await evidence.export(org, actor, held.id)).manifest.document.file.status, 'unavailable');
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
    assert.equal(await db.getRepository(AuditLog).countBy({ organization_id: org }), 7);
    await docs.update(unheld.id, { url: '/uploads/documents/test.pdf' });
    assert.equal((await evidence.export(org, actor, held.id)).manifest.document.file.status, 'restricted');
    const revisionDoc = await create(org, 'Revision contract', 0);
    documents.entitlements = { assertStorageAvailable: async () => {} };
    const requestId = randomUUID();
    const change = { url: '/uploads/documents/new.pdf', uploaded_by: actor, notes: 'Updated',
      client_request_id: requestId, file_sha256: createHash('sha256').update('new file').digest('hex') };
    const file = { filename: '12345678-1234-1234-1234-123456789abc.pdf', size: 8 };
    const retryFile = { ...file, filename: '12345678-1234-1234-1234-123456789abd.pdf' };
    const version = await documents.uploadVersion(revisionDoc.id, file, change.notes, actor, org, requestId, change.file_sha256);
    const retry = await documents.uploadVersion(revisionDoc.id, retryFile, change.notes, actor, org, requestId, change.file_sha256);
    assert.equal(retry.id, version.id);
    await assert.rejects(documents.uploadVersion(revisionDoc.id, file, change.notes, actor, org, requestId, 'a'.repeat(64)), e => e.status === 409);
    await assert.rejects(documents.createNewVersion(revisionDoc.id, change, actor, org), e => e.status === 400);
    assert.equal((await documents.restoreVersion(revisionDoc.id, 1, actor, org)).version, 3);
    assert.equal((await documents.restoreVersion(revisionDoc.id, 2, actor, org)).version, 4);
    assert.equal((await documents.getVersion(revisionDoc.id, 4, org)).file_sha256, change.file_sha256);
    console.log('Document legal hold integration passed');
  } finally { await close(); await fs.rm(temp, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
