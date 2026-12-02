import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Facilities management (workplace services definition) — SUPERSEDED.
 *
 * This migration created the `facility_facilities` / `facility_rooms` /
 * `facility_desks` / `facility_visitors` tables together with a second,
 * incompatible definition of `facility_work_orders` and `facility_assets`.
 * Because it used `CREATE TABLE IF NOT EXISTS`, the latter two were silently
 * skipped wherever the earlier `20261219020000` migration had already created
 * them with a different column layout.
 *
 * The whole facility domain is now consolidated on one canonical schema by
 * `20261231100000-FacilityManagementConsolidation`, which also salvages the
 * legacy rows. This migration is intentionally a no-op so that deployment
 * ledgers stay consistent.
 */
export class FacilityManagement20261231000000 implements MigrationInterface {
  name = 'FacilityManagement20261231000000';

  async up(_runner: QueryRunner): Promise<void> {
    // Intentionally empty - superseded by FacilityManagement20261231100000.
  }

  async down(_runner: QueryRunner): Promise<void> {
    // Intentionally empty - the consolidated migration owns the down path.
  }
}
