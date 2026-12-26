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
    const service = Object.assign(Object.create(AnalyticsService.prototype), { reportRepo: db.getRepository(Report), auditService: { log: async () => {} } });
    for (const type of ['inventory', 'financial', 'supplier_performance']) {
      const definition = await service.createReport({ organization_id: org, name: type, type, parameters: {} });
      const snapshot = await service.generateSavedReport(org, definition.id, randomUUID());
      assert.equal(snapshot.status, 'generated');
      assert.equal(snapshot.definition_id, definition.id);
      const second = await service.generateSavedReport(org, definition.id, randomUUID());
      const history = await service.getReportHistory(org, definition.id, 1, 1);
      assert.equal(history.total, 2);
      assert.equal(history.items.length, 1);
      assert.equal(history.items[0].data, undefined);
      assert.equal((await service.getReportHistory(org, definition.id, 2, 1)).items.length, 1);
      await assert.rejects(service.getReportHistory(other, definition.id, 1, 25), error => error.status === 404);
      await assert.rejects(service.getReportHistory(org, snapshot.id, 1, 25), error => error.status === 400);
      const summary = await service.getReports(org, type, true);
      assert.equal(summary.length, 3);
      assert.equal(summary.find(row => row.id === snapshot.id).data, undefined);
      await assert.rejects(service.getReport(snapshot.id, other), error => error.status === 404);
      const exported = await service.exportSavedReport(org, snapshot.id);
      assert.ok(parseCsv(exported.content).headers.length);
      await service.deleteReport(snapshot.id, org);
      assert.equal((await service.getReportHistory(org, definition.id, 1, 25)).total, 1);
      await service.deleteReport(definition.id, org);
      assert.equal((await service.getReport(second.id, org)).definition_id, definition.id);
    }
    console.log('Workspace report lifecycle passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
