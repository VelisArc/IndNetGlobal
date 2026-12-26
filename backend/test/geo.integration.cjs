require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { GeoService } = require('../dist/geo/geo.service');
const { GeoSearchAlertsService } = require('../dist/geo/geo-search-alerts.service');
const { Notification } = require('../dist/notifications/entities/notification.entity');
const {
  GeoEntity,
  GeoListing,
  GeoLead,
  GeoSavedSearch,
} = require('../dist/geo/entities');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const { GeoCoordinatePrecision20261227000000 } = require('../dist/migrations/20261227000000-GeoCoordinatePrecision');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'geo_test' });
  try {
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        await runner.query('ALTER TABLE geo_entities ALTER COLUMN center_lat TYPE integer, ALTER COLUMN center_lng TYPE integer');
        const repo = db.getRepository(GeoEntity);
        const legacy = await repo.save({ name: 'Legacy coordinate', type: 'city', center_lat: 18, center_lng: 73 });
        await new GeoCoordinatePrecision20261227000000().up(runner);
        const preserved = await repo.findOneByOrFail({ id: legacy.id });
        assert.equal(preserved.center_lat, 18);
        assert.equal(preserved.center_lng, 73);
        await repo.delete(legacy.id);
        const columns = await runner.query(`SELECT data_type FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'geo_entities'
          AND column_name IN ('center_lat', 'center_lng')`);
        assert.equal(columns.length, 2);
        assert.ok(columns.every(column => column.data_type === 'double precision'));
      } finally {
        await runner.release();
      }
    }
    const geo = db.getRepository(GeoEntity);
    const listings = db.getRepository(GeoListing);
    const service = new GeoService(
      geo,
      listings,
      db.getRepository(GeoLead),
      db.getRepository(GeoSavedSearch),
      { log: async () => {} },
    );
    const org = (
      await db.getRepository(Organization).save({
        name: 'Geo workspace',
        type: 'Buyer',
        status: 'active',
      })
    ).id;
    const member = await db.getRepository(User).save({
      organization_id: org,
      email: 'geo@example.test',
      first_name: 'Geo',
      last_name: 'Member',
      password_hash: 'test-only',
      role: 'org_admin',
      status: 'active',
    });
    const root = await geo.save({
      name: 'India',
      type: 'country',
      is_active: true,
    });
    const city = await geo.save({
      name: 'Pune',
      type: 'city',
      parent_id: root.id,
      center_lat: 18.52,
      center_lng: 73.85,
      is_active: true,
    });
    const storedCity = await geo.findOneByOrFail({ id: city.id });
    assert.equal(storedCity.center_lat, 18.52);
    assert.equal(storedCity.center_lng, 73.85);
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        await runner.startTransaction();
        await assert.rejects(new GeoCoordinatePrecision20261227000000().down(runner), /precision/);
      } finally {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
        await runner.release();
      }
    }
    assert.deepEqual(
      (await service.getGeoHierarchy()).map((x) => x.id),
      [root.id],
    );
    assert.deepEqual(
      (await service.getGeoPath(city.id)).map((x) => x.id),
      [root.id, city.id],
    );
    const listing = await service.createListing(
      {
        title: 'Warehouse',
        geo_entity_id: city.id,
        status: 'active',
        organization_id: org,
      },
      undefined,
      org,
    );
    await listings.update(listing.id, {
      verification_notes: 'Internal review',
    });
    const publicResult = await service.getListing(listing.id);
    assert.equal(publicResult.title, 'Warehouse');
    assert.equal('verification_notes' in publicResult, false);
    assert.equal('organization_id' in publicResult, false);
    assert.equal(
      (await service.searchListings({ parentId: root.id })).total,
      1,
    );
    assert.equal(
      (
        await service.radiusSearch({
          center_lat: 18.52,
          center_lng: 73.85,
          radius_km: 2,
        })
      ).length,
      1,
    );
    const enquiry = {
      geo_listing_id: listing.id,
      client_request_id: randomUUID(),
      name: 'Buyer',
      email: 'buyer@example.test',
    };
    const lead = await service.submitLead(enquiry);
    assert.equal((await service.submitLead(enquiry)).id, lead.id);
    await assert.rejects(
      service.submitLead({ ...enquiry, name: 'Different buyer' }),
      /different details/,
    );
    assert.equal((await listings.findOneBy({ id: listing.id })).lead_count, 1);
    assert.equal((await service.myListings(randomUUID())).total, 0);
    await assert.rejects(
      service.qualifyLead(
        lead.id,
        { score: 50, status: 'qualified' },
        undefined,
        randomUUID(),
        'org_admin',
      ),
      /not found/i,
    );
    await service.qualifyLead(
      lead.id,
      { score: 75, status: 'qualified' },
      undefined,
      org,
      'org_admin',
    );
    assert.equal((await service.workspaceMembers(org))[0].id, member.id);
    assert.equal(
      (
        await service.assignLead(
          lead.id,
          member.id,
          undefined,
          org,
          'org_admin',
        )
      ).assigned_to,
      member.id,
    );
    await assert.rejects(
      service.assignLead(lead.id, randomUUID(), undefined, org, 'org_admin'),
      /active member/,
    );
    const saved = await service.saveSearch(member.id, 'Warehouses', { search: 'Warehouse' });
    await assert.rejects(service.updateSavedSearch(randomUUID(), saved.id, { alert_enabled: true }), /not found/i);
    await service.updateSavedSearch(member.id, saved.id, { alert_enabled: true });
    await db.getRepository(GeoSavedSearch).update(saved.id, { last_checked_at: new Date(Date.now() - 60000) });
    const alerts = new GeoSearchAlertsService(db, service, { begin: () => () => {} });
    assert.equal((await alerts.run()).notified, 1);
    assert.equal((await alerts.run()).notified, 0);
    assert.equal(await db.getRepository(Notification).countBy({ user_id: member.id, type: 'geo_search_alert' }), 1);
    const failing = await service.saveSearch(member.id, 'Failing', { search: 'Failing' });
    const healthy = await service.saveSearch(member.id, 'Healthy', { search: 'Warehouse' });
    await service.updateSavedSearch(member.id, failing.id, { alert_enabled: true });
    await service.updateSavedSearch(member.id, healthy.id, { alert_enabled: true });
    const beforeFailure = new Date(Date.now() - 60000);
    await db.getRepository(GeoSavedSearch).update([failing.id, healthy.id], { last_checked_at: beforeFailure });
    const searchListings = service.searchListings.bind(service);
    service.searchListings = async (filters, ...rest) => {
      if (filters.search === 'Failing') throw new Error('simulated search failure');
      return searchListings(filters, ...rest);
    };
    assert.equal((await alerts.run()).notified, 1);
    const failedRow = await db.getRepository(GeoSavedSearch).findOneByOrFail({ id: failing.id });
    assert.equal(failedRow.consecutive_failures, 1);
    assert.equal(new Date(failedRow.last_checked_at).getTime(), beforeFailure.getTime());
    await assert.rejects(service.retrySavedSearchAlert(randomUUID(), failing.id), /not found/i);
    const retried = await service.retrySavedSearchAlert(member.id, failing.id);
    assert.equal(retried.last_attempt_at, null);
    assert.equal(retried.consecutive_failures, 1);
    assert.equal(new Date(retried.last_checked_at).getTime(), beforeFailure.getTime());
    service.searchListings = searchListings;
    await alerts.run();
    assert.equal((await db.getRepository(GeoSavedSearch).findOneByOrFail({ id: failing.id })).consecutive_failures, 0);
    await service.deleteListing(listing.id, undefined, org, 'org_admin');
    assert.equal(await service.getListing(listing.id), undefined);
    await assert.rejects(
      service.submitLead({
        geo_listing_id: listing.id,
        name: 'Buyer',
        email: 'buyer@example.test',
      }),
    );
    console.log('Geo listing integration passed');
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
