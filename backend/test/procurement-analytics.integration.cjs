require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { AnalyticsService } = require('../dist/analytics/analytics.service');
const { Report } = require('../dist/analytics/entities');
const { PurchaseOrder } = require('../dist/procurement/entities/purchase-order.entity');
const { Invoice, PaymentTransaction } = require('../dist/payment/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'proc_analytics' });
  try {
    const org = randomUUID(), other = randomUUID(), poRepo = db.getRepository(PurchaseOrder);
    await db.getRepository(Organization).save([{ id: org, name: 'Buyer', type: 'buyer' },
      { id: other, name: 'Other', type: 'buyer' }]);
    await poRepo.save([
      { organization_id: org, po_number: 'A', currency: 'INR', total_amount: 100, status: 'approved' },
      { organization_id: org, po_number: 'B', currency: 'USD', total_amount: 25, status: 'approved' },
      { organization_id: other, po_number: 'C', currency: 'INR', total_amount: 999, status: 'approved' },
      { organization_id: org, po_number: 'D', currency: 'INR', total_amount: 50, status: 'draft',
        created_at: new Date('2000-01-01T00:00:00Z') },
    ]);
    const service = Object.assign(Object.create(AnalyticsService.prototype), {
      poRepo, reportRepo: db.getRepository(Report), auditService: { log: async () => {} },
    });
    const inr = await service.getDashboard(org, 'month', 'INR');
    assert.equal(inr.summary.total_procurement_value, 100);
    assert.equal(inr.summary.total_orders, 1);
    assert.equal((await service.getDashboard(org, 'all', 'INR')).summary.total_procurement_value, 150);
    assert.equal((await service.getDashboard(org, 'month', 'USD')).summary.total_procurement_value, 25);
    assert.deepEqual(await service.getDashboardCurrencies(org), ['INR', 'USD']);
    await assert.rejects(service.getDashboard(org, 'bogus', 'INR'), e => e.status === 400);
    await assert.rejects(service.getDashboard(org, 'month', 'bad'), e => e.status === 400);
    const definition = await service.createReport({ organization_id: org, name: 'Monthly USD',
      type: 'procurement', parameters: { range: 'month', currency: 'USD' } });
    await assert.rejects(service.generateSavedReport(other, definition.id, randomUUID()), e => e.status === 404);
    const snapshot = await service.generateSavedReport(org, definition.id, randomUUID());
    await poRepo.update({ organization_id: org, po_number: 'B' }, { total_amount: 500 });
    const exported = await service.exportSavedReport(org, snapshot.id);
    assert.match(exported.content, /25/);
    assert.doesNotMatch(exported.content, /500/);
    await assert.rejects(service.exportSavedReport(other, snapshot.id), e => e.status === 404);
    await db.getRepository(Invoice).save([
      { organization_id: org, invoice_number: 'INR-1', invoice_date: '2026-01-01', currency: 'INR', subtotal: 100, total_amount: 100, status: 'paid' },
      { organization_id: org, invoice_number: 'USD-1', invoice_date: '2026-01-01', currency: 'USD', subtotal: 25, total_amount: 25, status: 'issued' },
    ]);
    await db.getRepository(PaymentTransaction).save([
      { organization_id: org, currency: 'INR', amount: 100, transaction_reference: 'p1', transaction_type: 'payment', status: 'completed' },
      { organization_id: org, currency: 'INR', amount: 20, transaction_reference: 'r1', transaction_type: 'refund', status: 'completed' },
    ]);
    const financial = await service.getFinancialAnalytics(org);
    assert.equal(financial.by_currency.find(b => b.currency === 'INR').payments.net_payments, 80);
    assert.equal(financial.by_currency.find(b => b.currency === 'USD').invoices.pending, 25);
    assert.deepEqual((await service.getFinancialAnalytics(other)).by_currency, []);
    const csv = await service.exportToCSV(org, 'financial');
    assert.match(csv.content, /USD,Invoice pending,25/);
    console.log('Procurement analytics scopes and snapshots passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
