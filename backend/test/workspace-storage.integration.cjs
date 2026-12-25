require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { workspaceStorageMb } = require('../dist/entitlements/workspace-storage');
const { EntitlementsService } = require('../dist/entitlements/entitlements.service');
const { DocumentService } = require('../dist/document/document.service');
const { Document, DocumentVersion } = require('../dist/document/entities');
const { Product } = require('../dist/catalog/entities/product.entity');
const { ProductImage } = require('../dist/catalog/entities/product-image.entity');
const { Subscription } = require('../dist/subscription/entities/subscription.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { Invitation } = require('../dist/auth/entities/invitation.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'storage_quota' });
  try {
    const repo = entity => db.getRepository(entity);
    const org = await repo(Organization).save({ name: 'Storage', type: 'Buyer', status: 'active', is_active: true });
    const other = await repo(Organization).save({ name: 'Other', type: 'Buyer', status: 'active', is_active: true });
    const actor = randomUUID();
    const doc = await repo(Document).save({ organization_id: org.id, name: 'Spec', type: 'other',
      url: '/uploads/documents/current.pdf', file_size_mb: 60, is_active: true, version: 3 });
    await repo(DocumentVersion).save([
      { document_id: doc.id, version: 1, url: '/uploads/documents/old.pdf', file_size_mb: 20, created_by: actor },
      { document_id: doc.id, version: 2, url: doc.url, file_size_mb: 60, created_by: actor },
      { document_id: doc.id, version: 3, url: doc.url, file_size_mb: 60, created_by: actor },
    ]);
    const foreignDoc = await repo(Document).save({ organization_id: other.id, name: 'Other', type: 'other',
      url: '/uploads/documents/other.pdf', file_size_mb: 90, is_active: true });
    const product = await repo(Product).save({ name: 'Listing', organization_id: org.id, visibility: 'public' });
    await repo(ProductImage).save({ product_id: product.id, url: '/image', size_bytes: 1048576 });
    assert.equal(await workspaceStorageMb(db.manager, org.id), 81);
    const entitlements = new EntitlementsService(repo(Subscription), repo(Product), repo(User),
      repo(Document), repo(ProductImage), repo(Invitation));
    const service = new DocumentService(repo(Document), repo(DocumentVersion),
      undefined, undefined, undefined, repo(require('../dist/document/entities').DocumentOcr),
      undefined, repo(require('../dist/document/entities').DocumentSignatureRequest), repo(User),
      { log: async () => {} }, entitlements);
    await service.restoreVersion(doc.id, 1, actor, org.id);
    assert.equal(await workspaceStorageMb(db.manager, org.id), 81);
    const upload = i => service.uploadDocument({ organization_id: org.id, name: 'Upload ' + i,
      type: 'other', url: '/uploads/documents/' + i + '.pdf', file_size_mb: 12 }, actor);
    const results = [];
    if (db.options.type === 'postgres') {
      results.push(...await Promise.allSettled([upload(1), upload(2)]));
    } else {
      for (const i of [1, 2]) results.push(...await Promise.allSettled([upload(i)]));
    }
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(await workspaceStorageMb(db.manager, org.id), 93);
    await assert.rejects(service.createNewVersion(doc.id, {
      url: '/uploads/documents/other.pdf', uploaded_by: actor, file_size_mb: 1,
    }, actor, org.id), /already attached|Upload a new version/);
    const revision = await service.uploadVersion(doc.id, {
      filename: randomUUID() + '.pdf', size: 1048576,
    }, 'Updated specification', actor, org.id);
    assert.equal(revision.file_size_mb, 1);
    assert.equal(await workspaceStorageMb(db.manager, org.id), 94);
    const download = await service.getDownloadRecord(org.id, doc.id);
    assert.equal(download.url, '/uploads/documents/' + revision.url.split('/').pop());
    await assert.rejects(service.getDownloadRecord(other.id, doc.id), /not found/i);
    const conflicting = await repo(DocumentVersion).save({ document_id: foreignDoc.id,
      version: 1, url: download.url, file_size_mb: 1, created_by: actor });
    await assert.rejects(service.getDownloadRecord(org.id, doc.id), /not found/i);
    await repo(DocumentVersion).delete(conflicting.id);
    await repo(Document).update(doc.id, { status: 'quarantined' });
    await assert.rejects(service.getDownloadRecord(org.id, doc.id), /not found/i);
    await assert.rejects(service.getDownloadRecord(org.id, doc.id, revision.version), /not found/i);
    console.log('Workspace storage integration passed (' + db.options.type + ')');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
