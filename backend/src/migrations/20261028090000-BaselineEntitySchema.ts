import { MigrationInterface, QueryRunner } from 'typeorm';
import { reconcileSchema } from '../database/schema-reconciler';

/**
 * Baseline entity schema.
 *
 * The historic migration set created a handful of feature tables but never the
 * core entity schema, so a fresh production database depended on
 * `DB_BOOTSTRAP_SCHEMA` (an all-or-nothing `synchronize()`). This migration
 * closes that gap: it reconciles every mapped entity against the live schema
 * and creates whatever is missing — tables first, then columns, indexes,
 * unique constraints and foreign keys.
 *
 * It is additive and idempotent. Running it against an existing database only
 * adds objects that are genuinely absent; nothing is dropped or re-typed. On a
 * brand-new database it builds the complete schema, so `DB_MIGRATIONS_RUN=true`
 * is sufficient to boot. SchemaBootstrapService remains as a runtime safety
 * net for deployments that boot without migrations.
 */
export class BaselineEntitySchema20261028090000
  implements MigrationInterface
{
  name = 'BaselineEntitySchema20261028090000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const connection = queryRunner.connection;
    const metadatas = connection?.entityMetadatas || [];
    if (!metadatas.length) {
      console.warn(
        '[baseline] No entity metadata registered on the migration connection; skipping schema reconciliation.',
      );
      return;
    }

    const result = await reconcileSchema(connection, queryRunner, {
      logger: {
        log: (message) => console.log(`[baseline] ${message}`),
        warn: (message) => console.warn(`[baseline] ${message}`),
      },
    });

    console.log(
      `[baseline] entity schema reconciled: tables=${result.createdTables.length} ` +
        `columns=${result.createdColumns.length} indexes=${result.createdIndexes.length} ` +
        `uniques=${result.createdUniques.length} foreignKeys=${result.createdForeignKeys.length} ` +
        `skipped=${result.skipped.length}`,
    );
  }

  public async down(): Promise<void> {
    // Forward-only: a rollback cannot distinguish tables this migration created
    // from tables that pre-existed, and dropping them would destroy data.
  }
}
