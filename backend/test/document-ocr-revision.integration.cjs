require('reflect-metadata');
const assert = require('node:assert/strict');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { DocumentService } = require('../dist/document/document.service');
const { Document, DocumentOcr } = require('../dist/document/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'ocr_revision' });
  const originalFetch = global.fetch;
  const originalUrl = process.env.OCR_SERVICE_URL;
  process.env.OCR_SERVICE_URL = 'https://ocr.example.test/extract';
  try {
    const docs = db.getRepository(Document);
    const ocr = db.getRepository(DocumentOcr);
    const org = await db.getRepository(Organization).save({ name: 'OCR workspace', type: 'Buyer' });
    const doc = await docs.save({ organization_id: org.id, name: 'Contract.pdf',
      url: '/uploads/documents/first.pdf', type: 'contract', version: 1, status: 'active' });
    const service = Object.assign(Object.create(DocumentService.prototype), { docRepo: docs, ocrRepo: ocr });
    let started, release;
    const requested = new Promise(resolve => { started = resolve; });
    const pending = new Promise(resolve => { release = resolve; });
    global.fetch = async () => { started(); await pending; return {
      ok: true, json: async () => ({ text: 'Old revision text', confidence: 0.9, page_count: 1 }),
    }; };
    const extraction = service.performOCR(doc.id, true, org.id);
    await requested;
    await docs.update(doc.id, { version: 2, url: '/uploads/documents/second.pdf' });
    release();
    await assert.rejects(extraction, error => error.status === 409);
    assert.equal(await ocr.countBy({ document_id: doc.id }), 0);
    global.fetch = async () => ({ ok: true, json: async () => ({ text: 'Current text', confidence: 0.95, page_count: 2 }) });
    assert.equal((await service.performOCR(doc.id, true, org.id)).text, 'Current text');
    assert.equal((await service.performOCR(doc.id, false, org.id)).page_count, 2);
    await docs.update(doc.id, { status: 'quarantined' });
    await assert.rejects(service.performOCR(doc.id, false, org.id), error => error.status === 404);
    console.log('Document OCR revision checks passed');
  } finally {
    global.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.OCR_SERVICE_URL;
    else process.env.OCR_SERVICE_URL = originalUrl;
    await close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
