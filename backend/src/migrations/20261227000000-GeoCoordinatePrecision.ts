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

  async down() {
    // Narrowing to integer would discard coordinates recorded after this migration.
  }
}
