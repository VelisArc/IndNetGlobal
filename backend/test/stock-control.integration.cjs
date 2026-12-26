require('reflect-metadata');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const {
  StockControlService,
} = require('../dist/stock-control/stock-control.service');
const {
  InventoryConsistencySubscriber,
} = require('../dist/inventory/inventory-consistency.subscriber');
const { OperationsService } = require('../dist/operations/operations.service');
const {
  Stocktake,
  StocktakeLine,
} = require('../dist/stock-control/entities/stocktake.entity');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { User } = require('../dist/iam/entities/user.entity');
const {
  InventoryItem,
  Warehouse,
  InventoryMovement,
  InventoryAdjustment,
} = require('../dist/inventory/entities');
const { ApiKeyService } = require('../dist/auth/services/api-key.service');

(async () => {
  let bootstrap;
  let schema;
  let connection = { type: 'better-sqlite3', database: ':memory:' };
  if (process.env.STOCK_CONTROL_TEST_POSTGRES === 'true') {
    if (!process.env.STOCK_CONTROL_TEST_ENV_FILE)
      throw new Error(
        'An explicit runtime env file is required for the isolated PostgreSQL check',
      );
    require('dotenv').config({ path: process.env.STOCK_CONTROL_TEST_ENV_FILE });
    connection = {
      type: 'postgres',
      installExtensions: false,
      url: process.env.DATABASE_URL,
      host: process.env.DATABASE_URL
        ? undefined
        : process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      username: process.env.DATABASE_URL
        ? undefined
        : process.env.DB_USERNAME || 'postgres',
      password: process.env.DATABASE_URL ? undefined : process.env.DB_PASSWORD,
      database: process.env.DATABASE_URL
        ? undefined
        : process.env.DB_NAME || 'indnetglobal',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
      extra: { max: 2 },
    };
    schema = `stock_control_test_${randomUUID().replaceAll('-', '')}`;
    bootstrap = await new DataSource({
      ...connection,
      synchronize: false,
    }).initialize();
    await bootstrap.query(`CREATE SCHEMA "${schema}"`);
    // Match the isolated PostgreSQL harness without installing global extensions.
    await bootstrap.query(`CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid LANGUAGE SQL VOLATILE AS $$ SELECT gen_random_uuid() $$`);
  }
  const db = new DataSource({
    ...connection,
    schema,
    ...(schema ? { extra: { ...connection.extra, options: `-c search_path=${schema},public` } } : {}),
    entities: [join(__dirname, '../dist/**/entities/*.js')],
    synchronize: true,
  });
  try {
    if (bootstrap) {
      const {
        StockControl20261113170000,
      } = require('../dist/migrations/20261113170000-StockControl');
      await bootstrap.transaction(async (manager) => {
        await manager.query(`SET LOCAL search_path TO "${schema}", public`);
        await new StockControl20261113170000().up(manager.queryRunner);
      });
    }
    await db.initialize();
    new InventoryConsistencySubscriber(db);
    const org = await db
      .getRepository(Organization)
      .save({ name: 'Count Workspace', type: 'Buyer', status: 'active' });
    const foreign = await db
      .getRepository(Organization)
      .save({ name: 'Other Workspace', type: 'Buyer', status: 'active' });
    const counter = await db.getRepository(User).save({
      organization_id: org.id,
      email: 'counter@example.test',
      first_name: 'Counter',
      last_name: 'One',
      password_hash: 'test-only',
      role: 'procurement_manager',
    });
    const reviewer = await db.getRepository(User).save({
      organization_id: org.id,
      email: 'reviewer@example.test',
      first_name: 'Reviewer',
      last_name: 'Two',
      password_hash: 'test-only',
      role: 'org_admin',
    });
    const outsider = { ...reviewer, organization_id: foreign.id };
    const warehouse = await db
      .getRepository(Warehouse)
      .save({ organization_id: org.id, name: 'Main', code: 'MAIN' });
    const repo = db.getRepository(InventoryItem);
    const a = await repo.save({
      warehouse_id: warehouse.id,
      sku: 'A',
      name: 'Steel',
      quantity_on_hand: 10,
      quantity_reserved: 2,
      quantity_available: 8,
      reorder_point: 10,
      reorder_quantity: 20,
    });
    const b = await repo.save({
      warehouse_id: warehouse.id,
      sku: 'B',
      name: 'Bolts',
      quantity_on_hand: 5,
      quantity_available: 5,
    });
    const ops = new OperationsService(db, {
      createNotification: async () => ({}),
    });
    const stock = new StockControlService(db, ops);
    let count = await stock.create(counter, {
      warehouse_id: warehouse.id,
      title: 'Quarterly count',
    });
    assert.equal(count.blind, true);
    assert.equal('baseline_quantity' in count.lines[0], false);
    await assert.rejects(stock.detail(outsider, count.id), /not found/);
    count = await stock.saveCounts(counter, count.id, {
      version: count.version,
      lines: count.lines.map((line) => ({
        id: line.id,
        counted_quantity: line.sku === 'A' ? 8 : 6,
      })),
    });
    count = await stock.submit(counter, count.id, count.version);
    assert.equal(count.summary.variance_items, 2);
    await assert.rejects(
      stock.decide(
        counter,
        count.id,
        { version: count.version, reason: 'Self review' },
        true,
      ),
      /reviewer role/,
    );
    await assert.rejects(
      stock.decide(
        { ...counter, role: 'org_admin' },
        count.id,
        { version: count.version, reason: 'Self review' },
        true,
      ),
      /independent reviewer/,
    );
    const approvedVersion = count.version;
    count = await stock.decide(
      reviewer,
      count.id,
      { version: approvedVersion, reason: 'Counts independently verified' },
      true,
    );
    assert.equal(count.status, 'applied');
    assert.equal(
      Number((await repo.findOneBy({ id: a.id })).quantity_on_hand),
      8,
    );
    assert.equal(
      Number((await repo.findOneBy({ id: a.id })).quantity_available),
      6,
    );
    assert.equal(
      Number((await repo.findOneBy({ id: b.id })).quantity_on_hand),
      6,
    );
    assert.equal(await db.getRepository(InventoryAdjustment).count(), 1);
    await stock.decide(
      reviewer,
      count.id,
      { version: approvedVersion, reason: 'Retry after timeout' },
      true,
    );
    assert.equal(await db.getRepository(InventoryMovement).count(), 2);
    assert.equal(
      (await stock.followUp(counter, count.id)).resource_type,
      'stocktake',
    );
    let stale = await stock.create(counter, {
      warehouse_id: warehouse.id,
      title: 'Changing stock',
      item_ids: [a.id],
    });
    stale = await stock.saveCounts(counter, stale.id, {
      version: stale.version,
      lines: [{ id: stale.lines[0].id, counted_quantity: 8 }],
    });
    const old = await repo.findOneBy({ id: a.id });
    const fresh = await repo.findOneBy({ id: a.id });
    fresh.quantity_on_hand = 9;
    fresh.quantity_available = 7;
    await repo.save(fresh);
    old.quantity_on_hand = 100;
    await assert.rejects(repo.save(old), /Stock changed concurrently/);
    await assert.rejects(
      stock.submit(counter, stale.id, stale.version),
      /Stock changed after the snapshot/,
    );
    stale = await stock.rebase(counter, stale.id, {
      version: stale.version,
      line_ids: [stale.lines[0].id],
    });
    assert.equal(stale.lines[0].counted_quantity, null);
    stale = await stock.saveCounts(counter, stale.id, {
      version: stale.version,
      lines: [{ id: stale.lines[0].id, counted_quantity: 1 }],
    });
    stale = await stock.submit(counter, stale.id, stale.version);
    await assert.rejects(
      stock.decide(
        reviewer,
        stale.id,
        { version: stale.version, reason: 'Must preserve reservations' },
        true,
      ),
      /below reserved stock/,
    );
    assert.equal(
      (await db.getRepository(Stocktake).findOneBy({ id: stale.id })).status,
      'submitted',
    );
    assert.equal(
      Number((await repo.findOneBy({ id: a.id })).quantity_on_hand),
      9,
    );
    assert.equal(await db.getRepository(InventoryAdjustment).count(), 1);
    await db.getRepository(InventoryMovement).save({
      item_id: a.id,
      warehouse_id: warehouse.id,
      movement_type: 'out',
      quantity: 30,
      status: 'completed',
    });
    const assumptions = {
      history_days: 30,
      lead_days: 7,
      safety_days: 3,
      target_days: 30,
      page: 1,
      limit: 50,
    };
    const plan = await stock.plan(counter, assumptions);
    const row = plan.items.find((item) => item.id === a.id);
    assert.equal(row.average_daily_issue, 1);
    assert.equal(row.suggested_quantity, 23);
    assert.equal(row.needs_reorder, true);
    assert.equal((await stock.plan(outsider, assumptions)).items.length, 0);
    const task = await stock.replenishFollowUp(counter, a.id, assumptions);
    assert.equal(
      task.id,
      (await stock.replenishFollowUp(counter, a.id, assumptions)).id,
    );
    assert.equal(
      ApiKeyService.roleCanUseScope(
        'workspace',
        'procurement_manager',
        'stock-control:approve',
      ),
      false,
    );
    assert.equal(
      ApiKeyService.roleCanUseScope(
        'workspace',
        'approver',
        'stock-control:approve',
      ),
      true,
    );
    assert.equal(
      ApiKeyService.roleCanUseScope(
        'workspace',
        'viewer',
        'stock-control:write',
      ),
      false,
    );
    assert.ok((await db.getRepository(StocktakeLine).count()) > 0);
    console.log(
      'PASS stock control: blind counts, tenant isolation, independent review, atomic reconciliation, idempotent approval, stale-write protection, recounts, reservation safety, demand planning and scoped follow-ups',
    );
  } finally {
    if (db.isInitialized) await db.destroy();
    if (bootstrap) {
      try {
        await bootstrap.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        await bootstrap.destroy();
      }
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
