require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { GeoEntity, GeoListing, GeoRoutePlan, GeoRoutePlanEvent } = require('../dist/geo/entities');
const { GeoRoutePlanService, optimizeRoute, routeDistance } = require('../dist/geo/geo-route-plan.service');
const { GeoRoutePlans20270104100000 } = require('../dist/migrations/20270104100000-GeoRoutePlans');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'geo_routes' });
  try {
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try {
        await runner.query('DROP TABLE geo_route_plan_events');
        await runner.query('DROP TABLE geo_route_plans');
        await new GeoRoutePlans20270104100000().up(runner);
        await new GeoRoutePlans20270104100000().up(runner);
      } finally { await runner.release(); }
    }
    const org = randomUUID(), other = randomUUID(), actor = randomUUID();
    const places = db.getRepository(GeoEntity), listings = db.getRepository(GeoListing);
    async function listing(name, lat, lng, organization_id, status = 'active', active = true) {
      const place = await places.save({ name, type: 'city', center_lat: lat, center_lng: lng, is_active: active });
      return listings.save({ title: name, geo_entity_id: place.id, organization_id, status });
    }
    const a = await listing('A', 0, 1, org), b = await listing('B', 0, 2, org);
    const c = await listing('C', 0, 3, org), foreign = await listing('Foreign', 0, 4, other);
    await listing('Draft', 0, 5, org, 'draft');
    await listing('Inactive place', 0, 6, org, 'active', false);
    await listing('No coordinates', null, null, org);
    const service = new GeoRoutePlanService(db);
    assert.equal((await service.eligible(org)).total, 3);
    assert.equal((await service.eligible(org, 1, 'B')).items[0].id, b.id);
    assert.equal((await service.eligible(other)).total, 1);
    await assert.rejects(service.eligible('', 1), /workspace/i);
    const input = { origin: { lat: 0, lng: 0 }, listing_ids: [c.id, a.id, b.id], return_to_origin: false };
    await assert.rejects(service.preview(org, { ...input, listing_ids: [a.id, foreign.id] }), /unavailable/i);
    await assert.rejects(service.preview(org, { ...input, listing_ids: [a.id, a.id] }), /duplicate/i);
    await assert.rejects(service.preview(org, { ...input, origin: { lat: 91, lng: 0 } }), /coordinates/i);
    const preview = await service.preview(org, input);
    assert.deepEqual(preview.stops.map(s => s.listing_id), [a.id, b.id, c.id]);
    assert.ok(preview.distance_km < preview.original_distance_km);
    assert.ok(Math.abs(routeDistance({ lat: 0, lng: 179 }, { lat: 0, lng: -179 }) - 222.39) < 0.1);
    const round = optimizeRoute(input.origin, preview.stops, true);
    assert.ok(round.distance_km > preview.distance_km);
    const body = { ...input, name: 'Visits', client_request_id: randomUUID() };
    const plan = await service.create(org, actor, body);
    assert.equal((await service.create(org, actor, body)).id, plan.id);
    await assert.rejects(service.create(org, actor, { ...body, name: 'Different' }), /request id/i);
    await assert.rejects(service.detail(other, plan.id), /not found/i);
    await assert.rejects(service.change(other, actor, plan.id, { ...body, version: 1 }, false), /not found/i);
    const updated = await service.change(org, actor, plan.id, { ...body, name: 'Updated', version: 1 }, false);
    assert.equal(updated.version, 2);
    await assert.rejects(service.change(org, actor, plan.id, { ...body, version: 1 }, false), /changed/i);
    const archived = await service.change(org, actor, plan.id, { version: 2 }, true);
    assert.equal(archived.status, 'archived');
    await assert.rejects(service.change(org, actor, plan.id, { ...body, version: 3 }, false), /changed/i);
    assert.equal((await service.list(org)).total, 0);
    assert.equal((await service.list(org, 'archived')).total, 1);
    assert.deepEqual((await service.detail(org, plan.id)).events.map(e => e.kind), ['archived', 'updated', 'created']);
    assert.equal(await db.getRepository(GeoRoutePlan).count(), 1);
    assert.equal(await db.getRepository(GeoRoutePlanEvent).count(), 3);
    if (db.options.type === 'postgres') {
      const runner = db.createQueryRunner();
      try { await assert.rejects(new GeoRoutePlans20270104100000().down(runner), /preserve/i); }
      finally { await runner.release(); }
    }
    console.log('Geo route plan integration passed');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
