require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { GlobalSearchService, escapeSearchLike } = require('../dist/search/global-search.service');
const { SearchSynonym, SearchHistory } = require('../dist/search/entities/search.entity');
const { Product } = require('../dist/catalog/entities/product.entity');
const { SupplierProfile } = require('../dist/public-profile/entities/supplier-profile.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { WorkspaceSavedSearch } = require('../dist/search/entities/saved-search.entity');
const { SavedSearchService } = require('../dist/search/saved-search.service');
const { WorkspaceSavedSearches20261226210000 } = require('../dist/migrations/20261226210000-WorkspaceSavedSearches');
const { SavedSearchAlerts20261227200000 } = require('../dist/migrations/20261227200000-SavedSearchAlerts');
const { SavedSearchAlertRecovery20261229220000 } = require('../dist/migrations/20261229220000-SavedSearchAlertRecovery');
const { SavedSearchAlertsService } = require('../dist/search/saved-search-alerts.service');
const { JobHealthService } = require('../dist/observability/job-health.service');
const { User } = require('../dist/iam/entities/user.entity');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const { NotificationDeliveryLog } = require('../dist/notifications/entities/notification-delivery-log.entity');
const { NotificationDeliveryJob } = require('../dist/notifications/entities/notification-delivery-job.entity');
const { NotificationService } = require('../dist/notifications/services/notification.service');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'search_test', migrations: [WorkspaceSavedSearches20261226210000, SavedSearchAlerts20261227200000, SavedSearchAlertRecovery20261229220000] });
  try {
    const products = db.getRepository(Product);
    const synonyms = db.getRepository(SearchSynonym);
    const history = db.getRepository(SearchHistory);
    const service = new GlobalSearchService(synonyms, history, products, db.getRepository(SupplierProfile));
    const tenantA = randomUUID(), tenantB = randomUUID(), user = randomUUID();
    const seller = await db.getRepository(Organization).save({ name: 'Search seller', type: 'Supplier' });
    const base = { status: 'active', is_active: true, visibility: 'public', organization_id: seller.id };
    await products.save([
      { ...base, name: 'Steel fastener', sku: 'S1' },
      { ...base, name: 'STEEL', sku: 'S2' },
      { ...base, name: '100% steel', sku: 'S3' },
      { ...base, name: 'Private steel', sku: 'S4', visibility: 'private' },
      { ...base, name: 'Draft steel', sku: 'S5', status: 'draft' },
    ]);
    assert.equal(escapeSearchLike('!%_'), '!!!%!_');
    const exact = await service.globalSearch(null, 'steel', ['product'], 1);
    assert.equal(exact[0]?.title, 'STEEL');
    const literal = await service.globalSearch(null, '100%', ['product']);
    assert.deepEqual(literal.map(x => x.title), ['100% steel']);
    assert.equal((await service.globalSearch(null, 'steel', ['product'])).length, 3);
    await service.addSynonym('bolt', ['Fastener'], 'org', undefined, tenantA);
    assert.deepEqual(await service.getSynonyms('FASTENER', tenantA), ['fastener', 'bolt']);
    assert.deepEqual(await service.getSynonyms('fastener', tenantB), ['fastener']);
    assert.deepEqual(await service.getSynonyms('fastener', null), ['fastener']);
    assert.deepEqual(await service.autocomplete(null, 'stE'), ['STEEL', 'Steel fastener']);
    await service.globalSearch(tenantA, 'steel', ['product'], 2, user);
    assert.equal((await service.getRecentSearches(tenantA, user)).length, 1);
    assert.equal((await service.getRecentSearches(tenantB, user)).length, 0);
    const saved = new SavedSearchService(db.getRepository(WorkspaceSavedSearch));
    const first = await saved.save(tenantA, user, { name: 'Steel suppliers', query: 'steel', types: ['supplier'] });
    const retry = await saved.save(tenantA, user, { name: 'Retry', query: 'STEEL', types: ['supplier'] });
    assert.equal(first.id, retry.id);
    assert.equal((await saved.list(tenantA, user)).length, 1);
    assert.equal((await saved.list(tenantB, user)).length, 0);
    const second = await saved.save(tenantA, user, { name: 'Steel products', query: 'steel', types: ['product'] });
    const pageOne = await saved.listPage(tenantA, user, 1, 1);
    const pageTwo = await saved.listPage(tenantA, user, 2, 1);
    assert.equal(pageOne.total, 2);
    assert.notEqual(pageOne.searches[0].id, pageTwo.searches[0].id);
    assert.equal((await saved.listPage(tenantB, user, 1, 1)).total, 0);
    await saved.remove(tenantA, user, second.id);
    await assert.rejects(() => saved.remove(tenantB, user, first.id));
    await assert.rejects(() => saved.save(tenantA, user, { name: 'Invalid', query: 'steel', types: ['invalid'] }));
    await saved.remove(tenantA, user, first.id);
    assert.equal((await saved.list(tenantA, user)).length, 0);
    await db.getRepository(Organization).save({ id: tenantA, name: 'Buyer', type: 'buyer' });
    await db.getRepository(User).save({ id: user, organization_id: tenantA, email: 'buyer@example.com',
      password_hash: 'test', first_name: 'Buyer', last_name: 'User' });
    const alert = await saved.save(tenantA, user, { name: 'Steel alert', query: 'steel', types: ['product'] });
    await assert.rejects(() => saved.setAlert(tenantB, user, alert.id, true));
    await saved.setAlert(tenantA, user, alert.id, true);
    const notifications = new NotificationService(db.getRepository(Notification), db.getRepository(User),
      db.getRepository(NotificationDeliveryLog), { emitNotification() {} });
    const worker = new SavedSearchAlertsService(db, service, new JobHealthService(), notifications);
    assert.deepEqual(await worker.run(), { notified: 0, failures: 0 });
    await products.save({ ...base, name: 'Steel cable', sku: 'S6' });
    assert.deepEqual(await worker.run(), { notified: 1, failures: 0 });
    assert.deepEqual(await worker.run(), { notified: 0, failures: 0 });
    assert.equal(await db.getRepository(Notification).countBy({ user_id: user, type: 'saved_search_alert' }), 1);
    const beforeFailure = await saved.get(tenantA, user, alert.id);
    const brokenWorker = new SavedSearchAlertsService(db, { globalSearch: async () => { throw new Error('unavailable'); } }, new JobHealthService(), notifications);
    assert.deepEqual(await brokenWorker.run(), { notified: 0, failures: 1 });
    const failed = await saved.get(tenantA, user, alert.id);
    assert.equal(failed.consecutive_failures, 1);
    assert.deepEqual(failed.last_checked_at, beforeFailure.last_checked_at);
    await assert.rejects(() => saved.retryAlert(tenantB, user, alert.id));
    await saved.retryAlert(tenantA, user, alert.id);
    assert.equal((await saved.get(tenantA, user, alert.id)).last_attempt_at.getTime(), 0);
    assert.deepEqual(await worker.run(), { notified: 0, failures: 0 });
    assert.equal((await saved.get(tenantA, user, alert.id)).consecutive_failures, 0);
    await db.getRepository(User).update(user, { email_verified: true, preferences: {
      notifications: { email_enabled: true, per_type: { saved_search_alert: { email: true } } },
    } });
    await products.save({ ...base, name: 'Steel fitting', sku: 'S7' });
    assert.deepEqual(await worker.run(), { notified: 1, failures: 0 });
    const jobs = await db.getRepository(NotificationDeliveryJob).findBy({ recipient_user_id: user });
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].channel, 'email');
    assert.equal(jobs[0].subject, 'Discovery alert');
    assert.equal((await service.getRecentSearches(tenantA, user)).length, 1);
    await saved.setAlert(tenantA, user, alert.id, false);
    assert.equal((await saved.get(tenantA, user, alert.id)).alert_enabled, false);
    console.log('PASS search: ranking, literal matching, visibility and tenant isolation');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
