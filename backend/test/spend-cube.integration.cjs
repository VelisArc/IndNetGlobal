require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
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
    console.log('Spend cube integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
