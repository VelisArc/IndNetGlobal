require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { Quote } = require('../dist/procurement/entities/quote.entity');
const { QuoteRequest } = require('../dist/procurement/entities/quote-request.entity');
const { AnalyticsService } = require('../dist/analytics/analytics.service');
const { parseCsv } = require('../dist/utils/csv.util');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'spend_cube' });
  try {
    const org = randomUUID(), other = randomUUID();
    const repo = db.getRepository(PurchaseOrder);
    await repo.save([
      { organization_id: org, po_number: 'PO-A', supplier_name: '=SUM(1)', category: 'Parts', currency: 'INR', total_amount: 100 },
      { organization_id: org, po_number: 'PO-B', supplier_name: '=SUM(1)', category: 'Parts', currency: 'USD', total_amount: 20 },
      { organization_id: other, po_number: 'PO-C', supplier_name: '=SUM(1)', category: 'Parts', currency: 'INR', total_amount: 999 },
    ]);
    const service = Object.assign(Object.create(AnalyticsService.prototype), { reportRepo: db.getRepository('analytics_reports') });
    const cube = await service.getSpendCube(org, ['supplier', 'category', 'time']);
    assert.equal(cube.data.length, 2);
    assert.equal(Number(cube.data.find(row => row.currency === 'INR').total_spend), 100);
    assert.equal(Number(cube.data.find(row => row.currency === 'USD').total_spend), 20);
    const csv = await service.exportSpendCube(org, ['supplier', 'category']);
    assert.equal(parseCsv(csv).rows.length, 2);
    assert.ok(csv.includes("'=SUM(1)"));
    await assert.rejects(service.getSpendCube(org, ['invalid']), e => e.status === 400);
    const request = await db.getRepository(QuoteRequest).save({ organization_id: org });
    const quotes = db.getRepository(Quote);
    const [linked, foreign, mismatch] = await quotes.save([
      { organization_id: other, supplier_profile_id: randomUUID(), quote_request_id: request.id, currency: 'INR', total_amount: 120 },
      { organization_id: other, supplier_profile_id: randomUUID(), currency: 'INR', total_amount: 999 },
      { organization_id: org, supplier_profile_id: randomUUID(), currency: 'USD', total_amount: 500 },
    ]);
    await repo.save([
      { organization_id: org, po_number: 'VAR-A', quote_id: linked.id, currency: 'INR', total_amount: 100, status: 'approved' },
      { organization_id: org, po_number: 'VAR-B', quote_id: foreign.id, currency: 'INR', total_amount: 50, status: 'approved' },
      { organization_id: org, po_number: 'VAR-C', quote_id: mismatch.id, currency: 'INR', total_amount: 25, status: 'approved' },
      { organization_id: org, po_number: 'VAR-D', currency: 'USD', total_amount: 10, status: 'approved' },
      { organization_id: org, po_number: 'VAR-E', currency: 'INR', total_amount: 100, status: 'cancelled' },
    ]);
    const variance = await service.getSavingsReport(org);
    assert.equal(variance.total_savings, null);
    assert.equal(variance.total, 4);
    const inr = variance.by_currency.find(row => row.currency === 'INR');
    assert.equal(inr.comparable_count, 1);
    assert.equal(Number(inr.gross_savings), 20);
    assert.equal(Number(inr.total_spend), 175);
    assert.equal(variance.details.filter(row => row.quoted_amount == null).length, 3);
    const filtered = await service.getSavingsReport(org, undefined, undefined, 'INR', 2, 2);
    assert.equal(filtered.total, 3);
    assert.equal(filtered.details.length, 1);
    assert.equal(parseCsv(await service.exportSavingsReport(org, undefined, undefined, 'INR')).rows.length, 3);
    await assert.rejects(service.getSavingsReport(org, undefined, undefined, 'bad'), e => e.status === 400);
    console.log('Spend cube integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
