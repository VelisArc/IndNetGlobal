require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AnalyticsService } = require('../dist/analytics/analytics.service');
const { Report } = require('../dist/analytics/entities');
const { Warehouse, InventoryItem } = require('../dist/inventory/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { parseCsv } = require('../dist/utils/csv.util');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'workspace_reports' });
  try {
    const org = randomUUID(), other = randomUUID();
    await db.getRepository(Organization).save([{ id: org, name: 'A', type: 'buyer' }, { id: other, name: 'B', type: 'buyer' }]);
    const warehouse = await db.getRepository(Warehouse).save({ organization_id: org, name: 'Main', code: 'MAIN' });
    await db.getRepository(InventoryItem).save({ warehouse_id: warehouse.id, sku: 'A', name: 'Part', quantity_on_hand: 5 });
    const service = Object.assign(Object.create(AnalyticsService.prototype), { reportRepo: db.getRepository(Report) });
    for (const type of ['inventory', 'financial', 'supplier_performance']) {
      const definition = await service.createReport({ organization_id: org, name: type, type, parameters: {} });
      const snapshot = await service.generateSavedReport(org, definition.id, randomUUID());
      assert.equal(snapshot.status, 'generated');
      const summary = await service.getReports(org, type, true);
      assert.equal(summary.length, 2);
      assert.equal(summary.find(row => row.id === snapshot.id).data, undefined);
      await assert.rejects(service.getReport(snapshot.id, other), error => error.status === 404);
      const exported = await service.exportSavedReport(org, snapshot.id);
      assert.ok(parseCsv(exported.content).headers.length);
      await service.deleteReport(snapshot.id, org);
    }
    console.log('Workspace report lifecycle passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
