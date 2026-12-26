require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentSharingService } = require('../dist/document/document-sharing.service');
const { DocumentService } = require('../dist/document/document.service');
const { Document } = require('../dist/document/entities');
const { User } = require('../dist/iam/entities/user.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'doc_sharing' });
  try {
    const orgs = db.getRepository(Organization);
    const org = await orgs.save({ name: 'Sharing workspace', type: 'Buyer' });
    const other = await orgs.save({ name: 'Other workspace', type: 'Buyer' });
    const users = db.getRepository(User);
    const user = await users.save({ organization_id: org.id, email: 'member@example.test',
      first_name: 'Test', last_name: 'Member', password_hash: 'unused', role: 'viewer', status: 'active' });
    const outsider = await users.save({ organization_id: other.id, email: 'other@example.test',
      first_name: 'Other', last_name: 'Member', password_hash: 'unused', role: 'viewer', status: 'active' });
    const docs = db.getRepository(Document);
    const doc = await docs.save({ organization_id: org.id, name: 'Contract.pdf', type: 'contract',
      url: '/uploads/documents/original.pdf', status: 'active', version: 1 });
    const audit = { log: async () => undefined };
    const sharing = new DocumentSharingService(db, audit);
    const actor = randomUUID();
    await assert.rejects(sharing.grant(org.id, actor, doc.id, [outsider.id], 'view'), e => e.status === 400);
    await sharing.grant(org.id, actor, doc.id, [user.id], 'view');
    assert.equal(await sharing.permission(org.id, user.id, doc.id), 'view');
    const inbox = await sharing.shared(org.id, user.id);
    assert.equal(inbox.total, 1);
    assert.equal('url' in inbox.items[0], false);
    await assert.rejects(sharing.permission(other.id, outsider.id, doc.id), e => e.status === 404);
    await sharing.grant(org.id, actor, doc.id, [user.id], 'edit');
    const service = Object.assign(Object.create(DocumentService.prototype), {
      docRepo: docs, auditService: audit, entitlements: { assertStorageAvailable: async () => undefined },
    });
    const upload = () => service.uploadVersion(doc.id, { filename: randomUUID() + '.pdf', size: 20 },
      'Shared revision', user.id, org.id, randomUUID(), 'a'.repeat(64), true);
    assert.equal((await upload()).version, 2);
    await sharing.revoke(org.id, actor, doc.id, user.id);
    assert.equal((await sharing.shared(org.id, user.id)).total, 0);
    await assert.rejects(upload(), e => e.status === 404);
    await assert.rejects(sharing.permission(org.id, user.id, doc.id), e => e.status === 404);
    console.log('Document sharing lifecycle checks passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
