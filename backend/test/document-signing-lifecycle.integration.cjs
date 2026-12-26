require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentService } = require('../dist/document/document.service');
const { Document, DocumentSignatureRequest } = require('../dist/document/entities');
const { AuditLog } = require('../dist/audit/entities/audit-log.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'signature_flow' });
  try {
    const repo = e => db.getRepository(e);
    const org = await repo(Organization).save({ name: 'Signing workspace', type: 'Buyer' });
    const other = await repo(Organization).save({ name: 'Other workspace', type: 'Buyer' });
    const doc = await repo(Document).save({ organization_id: org.id, name: 'Contract.pdf',
      url: '/uploads/documents/contract.pdf', type: 'contract', version: 1 });
    const service = Object.assign(Object.create(DocumentService.prototype), {
      docRepo: repo(Document), signatureRepo: repo(DocumentSignatureRequest),
      auditService: { log: (entry, manager) => manager.getRepository(AuditLog).save(entry) },
    });
    const actor = randomUUID();
    const first = await service.requestSignature(doc.id, { signer_name: 'Test Signer', signer_email: 'signer@example.test' }, actor, org.id);
    assert.equal((await service.getSigningDownload(first.token)).url, doc.url);
    await assert.rejects(service.listSignatureRequests(doc.id, other.id), e => e.status === 404);
    await assert.rejects(service.manageSignatureRequest(doc.id, first.id, other.id, actor, 'cancel'), e => e.status === 404);
    const list = await service.listSignatureRequests(doc.id, org.id);
    assert.equal(list.total, 1);
    assert.equal('token' in list.items[0], false);
    assert.equal('signing_url' in list.items[0], false);
    const replacement = await service.manageSignatureRequest(doc.id, first.id, org.id, actor, 'reissue');
    assert.notEqual(replacement.token, first.token);
    await assert.rejects(service.getSigningDownload(first.token), e => e.status === 404);
    await assert.rejects(service.signDocument(first.token, { signature_data: 'Test Signer' }), e => e.status === 409);
    await assert.rejects(service.manageSignatureRequest(doc.id, first.id, org.id, actor, 'reissue'), e => e.status === 409);
    const signed = await service.signDocument(replacement.token, { signature_data: 'Test Signer', ip_address: '127.0.0.1', user_agent: 'test' });
    assert.equal(signed.status, 'signed');
    assert.equal('token' in signed, false);
    await assert.rejects(service.getSigningDownload(replacement.token), e => e.status === 404);
    await assert.rejects(service.manageSignatureRequest(doc.id, replacement.id, org.id, actor, 'cancel'), e => e.status === 409);
    const third = await service.requestSignature(doc.id, { signer_name: 'Second Signer', signer_email: 'second@example.test' }, actor, org.id);
    await service.manageSignatureRequest(doc.id, third.id, org.id, actor, 'cancel');
    await assert.rejects(service.getSigningDownload(third.token), e => e.status === 404);
    assert.equal(await repo(AuditLog).countBy({ organization_id: org.id }), 5);
    console.log('Document signing lifecycle checks passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
