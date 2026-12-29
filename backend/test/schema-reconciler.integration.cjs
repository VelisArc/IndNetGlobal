require('reflect-metadata');
const assert = require('node:assert/strict');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { reconcileSchema } = require('../dist/database/schema-reconciler');
const { VariantStockEvent } = require('../dist/catalog/entities/variant-stock-event.entity');

(async () => {
  // This reproduces a historical PostgreSQL migration's constraint-backed
  // index, not any live database. The helper creates a disposable schema.
  if (process.env.INTEGRATION_POSTGRES !== 'true') return;
  const { db, close } = await openIsolatedDatabase({ prefix: 'schema_reconcile' });
  const runner = db.createQueryRunner();
  try {
    await runner.connect();
    const name = 'UQ_variant_stock_event_sequence';
    const table = 'catalog_variant_stock_events';
    const scoped = {
      options: db.options,
      driver: db.driver,
      entityMetadatas: [db.getMetadata(VariantStockEvent)],
    };
    const verify = () => reconcileSchema(scoped, runner);
    const targetFailures = result => result.skipped.filter(line => line.includes(name));
    const targetCreates = result => result.createdIndexes.filter(line => line.includes(name));
    const fingerprint = async () => {
      const [row] = await runner.query(
        'SELECT oid::text AS oid, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid = $1::regclass AND conname = $2',
        [table, name],
      );
      return row;
    };
    // Convert the synchronized model's index to the exact shape created by
    // VariantStockHistory20261228001000, retaining its historical name.
    await runner.query('DROP INDEX "' + name + '"');
    await runner.query('ALTER TABLE ' + table + ' ADD CONSTRAINT "' + name + '" UNIQUE (variant_id, sequence)');
    const original = await fingerprint();
    assert.match(original.definition, /UNIQUE \(variant_id, sequence\)/);
    const existing = await runner.getTable(db.getMetadata(VariantStockEvent).tablePath);
    assert.ok(existing.uniques.some(unique => unique.name === name));
    assert.ok(!existing.indices.some(index => index.name === name));
    const pass = await verify();
    assert.deepEqual(targetFailures(pass), []);
    assert.deepEqual(targetCreates(pass), []);
    assert.deepEqual(await fingerprint(), original);
    assert.deepEqual(targetFailures(await verify()), []);

    // Same name with a different definition must still be reported as
    // incomplete additive reconciliation; startup strictness is unchanged.
    for (const definition of [
      'UNIQUE (sequence, variant_id)',
      'UNIQUE (variant_id, sequence) DEFERRABLE INITIALLY DEFERRED',
      'UNIQUE (variant_id)',
    ]) {
      await runner.query('ALTER TABLE ' + table + ' DROP CONSTRAINT "' + name + '"');
      await runner.query('ALTER TABLE ' + table + ' ADD CONSTRAINT "' + name + '" ' + definition);
      const before = await fingerprint();
      const mismatch = await verify();
      assert.equal(targetFailures(mismatch).length, 1);
      assert.deepEqual(targetCreates(mismatch), []);
      assert.deepEqual(await fingerprint(), before);
    }
    await runner.query('ALTER TABLE ' + table + ' DROP CONSTRAINT "' + name + '"');
    await runner.query('CREATE UNIQUE INDEX "' + name + '" ON ' + table + ' (variant_id, sequence) WHERE sequence > 1');
    assert.equal(targetFailures(await verify()).length, 1);
    await runner.query('DROP INDEX "' + name + '"');
    await runner.query('CREATE INDEX "' + name + '" ON ' + table + ' (variant_id, sequence)');
    assert.equal(targetFailures(await verify()).length, 1);
    await runner.query('DROP INDEX "' + name + '"');

    // Missing indexes continue to be created normally. A subsequent pass
    // is idempotent and no real mismatch is hidden.
    const missing = await verify();
    assert.deepEqual(targetCreates(missing), [table + ':' + name]);
    assert.deepEqual(targetFailures(missing), []);
    assert.deepEqual(targetCreates(await verify()), []);
    console.log('PostgreSQL historical unique-constraint reconciliation and drift rejection passed');
  } finally {
    await runner.release();
    await close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
