import { MigrationInterface, QueryRunner } from 'typeorm';

/** Preserve fractional coordinates in existing PostgreSQL installations. */
export class GeoCoordinatePrecision20261227000000 implements MigrationInterface {
  name = 'GeoCoordinatePrecision20261227000000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    for (const column of ['center_lat', 'center_lng']) {
      const rows = await runner.query(
        `SELECT data_type FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'geo_entities' AND column_name = $1`,
        [column],
      );
      if (rows.length && rows[0].data_type !== 'double precision') {
        await runner.query(
          `ALTER TABLE geo_entities ALTER COLUMN ${column} TYPE double precision USING ${column}::double precision`,
        );
      }
    }
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const columns = await runner.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'geo_entities'
       AND column_name IN ('center_lat', 'center_lng')`,
    );
    if (!columns.length) return;
    // Prevent new fractional writes between validation and the type change.
    await runner.query('LOCK TABLE geo_entities IN ACCESS EXCLUSIVE MODE');
    // Validate both columns before changing either one.
    for (const { column_name: column } of columns) {
      const unsafe = await runner.query(
        `SELECT 1 FROM geo_entities WHERE ${column} <> trunc(${column})
         OR ${column} NOT BETWEEN -2147483648 AND 2147483647 LIMIT 1`,
      );
      if (unsafe.length) throw new Error(`Cannot revert ${column} without losing coordinate precision`);
    }
    for (const { column_name: column } of columns) {
      await runner.query(
        `ALTER TABLE geo_entities ALTER COLUMN ${column} TYPE integer USING ${column}::integer`,
      );
    }
  }
}
