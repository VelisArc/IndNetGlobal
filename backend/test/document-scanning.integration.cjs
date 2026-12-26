require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentService } = require('../dist/document/document.service');
const { Document, DocumentOcr, DocumentSignatureRequest } = require('../dist/document/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'doc_scanning' });
  const fetchOriginal = global.fetch;
  const urlOriginal = process.env.VIRUS_SCAN_SERVICE_URL;
  process.env.VIRUS_SCAN_SERVICE_URL = 'https://scanner.example.test/scan';
  try {
    const org = await db.getRepository(Organization).save({ name: 'Scan workspace', type: 'Buyer' });
    const docs = db.getRepository(Document);
    const doc = await docs.save({ organization_id: org.id, name: 'Contract.pdf', type: 'contract',
      url: '/uploads/documents/first.pdf', status: 'active', version: 1 });
    const service = Object.assign(Object.create(DocumentService.prototype), {
      docRepo: docs, auditService: { log: async () => undefined }, virusSignatures: ['EICAR'],
    });
    const actor = randomUUID();
    await db.getRepository(DocumentOcr).save({ document_id: doc.id, text: 'cached', confidence: 0.9, page_count: 1 });
    await db.getRepository(DocumentSignatureRequest).save({ document_id: doc.id, signer_email: 'a@example.test',
      signer_name: 'Signer', token: randomUUID(), status: 'pending' });
    global.fetch = async () => ({ ok: true, json: async () => ({ clean: false, threats: ['Test threat'] }) });
    const infected = await service.scanForVirus(doc.id, org.id, actor);
    assert.equal(infected.is_clean, false);
    assert.deepEqual(infected.threats_found, ['Test threat']);
    assert.equal((await docs.findOneByOrFail({ id: doc.id })).status, 'quarantined');
    assert.equal(await db.getRepository(DocumentOcr).countBy({ document_id: doc.id }), 0);
    assert.equal((await db.getRepository(DocumentSignatureRequest).findOneByOrFail({ document_id: doc.id })).status, 'cancelled');
    delete process.env.VIRUS_SCAN_SERVICE_URL;
    assert.equal((await service.scanForVirus(doc.id, org.id)).scanned, false);
    assert.equal((await docs.findOneByOrFail({ id: doc.id })).status, 'quarantined');
    process.env.VIRUS_SCAN_SERVICE_URL = 'https://scanner.example.test/scan';
    global.fetch = async () => ({ ok: true, json: async () => ({ clean: true }) });
    await service.scanForVirus(doc.id, org.id, actor);
    assert.equal((await docs.findOneByOrFail({ id: doc.id })).status, 'active');
    let started, release;
    const requested = new Promise(resolve => { started = resolve; });
    const pending = new Promise(resolve => { release = resolve; });
    global.fetch = async () => { started(); await pending; return { ok: true, json: async () => ({ clean: false }) }; };
    const scan = service.scanForVirus(doc.id, org.id, actor);
    await requested;
    await docs.update(doc.id, { version: 2, url: '/uploads/documents/second.pdf' });
    release();
    await assert.rejects(scan, error => error.status === 409);
    const current = await docs.findOneByOrFail({ id: doc.id });
    assert.equal(current.version, 2);
    assert.equal(current.status, 'active');
    delete process.env.VIRUS_SCAN_SERVICE_URL;
    const batch = await service.bulkScan(org.id, actor, undefined, 1);
    assert.equal(batch.unscanned, 1);
    assert.equal(batch.clean, 0);
    console.log('Document scan lifecycle checks passed');
  } finally {
    global.fetch = fetchOriginal;
    if (urlOriginal === undefined) delete process.env.VIRUS_SCAN_SERVICE_URL;
    else process.env.VIRUS_SCAN_SERVICE_URL = urlOriginal;
    await close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
