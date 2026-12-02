import { MigrationInterface, QueryRunner } from 'typeorm';
import { reconcileSchema } from '../database/schema-reconciler';

/**
 * Enterprise expansion schema (2026-11-29 cycle).
 *
 * Every module added in this cycle ships its own additive migration, and this
 * final reconciler pass backs them up: it creates any mapped entity table that
 * is still absent on the target database (with the entity's own CHECK
 * constraints, indexes, unique constraints and foreign keys) and adds missing
 * columns to pre-existing tables. It never drops, renames or re-types objects,
 * so it is safe to run on top of a populated production database.
 *
 * This is the same machinery the baseline reconciliation uses, applied after
 * the hand-written feature migrations of this cycle.
 */
export class EnterpriseExpansionSchema20261130230000
  implements MigrationInterface
{
  name = 'EnterpriseExpansionSchema20261130230000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const connection = queryRunner.connection;
    const metadatas = connection?.entityMetadatas || [];
    if (!metadatas.length) {
      console.warn(
        '[expansion-schema] No entity metadata registered on the migration connection; skipping schema reconciliation.',
      );
      return;
    }

    const result = await reconcileSchema(connection, queryRunner, {
      logger: {
        log: (message) => console.log(`[expansion-schema] ${message}`),
        warn: (message) => console.warn(`[expansion-schema] ${message}`),
      },
    });

    console.log(
      `[expansion-schema] entity schema reconciled: tables=${result.createdTables.length} ` +
        `columns=${result.createdColumns.length} indexes=${result.createdIndexes.length} ` +
        `uniques=${result.createdUniques.length} foreignKeys=${result.createdForeignKeys.length} ` +
        `skipped=${result.skipped.length}`,
    );
  }

  public async down(): Promise<void> {
    // Forward-only: the objects this migration creates are additive and may
    // already contain live data, so they are never dropped automatically.
  }
}