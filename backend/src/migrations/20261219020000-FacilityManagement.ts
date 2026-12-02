import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Facilities management (legacy definition) — SUPERSEDED.
 *
 * This migration originally created a `facilities` / `facility_spaces` /
 * `facility_work_orders` / `facility_assets` / `facility_preventive_maintenance`
 * / `facility_vendors` schema that used a different column layout from the
 * workplace-services schema (`facility_facilities` / `facility_rooms` /
 * `facility_desks` / `facility_visitors`).
 *
 * Both definitions shipped in the same expansion cycle and targeted the same
 * table names with incompatible columns. Because the later migration used
 * `CREATE TABLE IF NOT EXISTS`, the second definition was silently skipped on
 * any database where this one had already run — leaving the entity metadata
 * pointing at columns that did not exist.
 *
 * The domain is now consolidated on a single canonical schema, created and
 * reconciled by `20261231100000-FacilityManagementConsolidation`. This
 * migration is intentionally a no-op: deployments that already applied it
 * keep a valid migration ledger entry, and fresh installs get exactly one
 * authoritative facility schema.
 */
export class FacilityManagement20261219020000 implements MigrationInterface {
  name = 'FacilityManagement20261219020000';

  async up(_runner: QueryRunner): Promise<void> {
    // Intentionally empty - superseded by FacilityManagement20261231100000.
  }

  async down(_runner: QueryRunner): Promise<void> {
    // Intentionally empty - the consolidated migration owns the down path.
  }
}
