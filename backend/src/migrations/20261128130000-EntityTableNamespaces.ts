import { MigrationInterface, QueryRunner } from 'typeorm';
import { reconcileSchema } from '../database/schema-reconciler';

/**
 * Add the feature-specific tables introduced when active entity classes that
 * previously shared a table name were given separate namespaces. This is
 * deliberately additive: old shared tables and their data are retained.
 */
export class EntityTableNamespaces20261128130000 implements MigrationInterface {
  name = 'EntityTableNamespaces20261128130000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await reconcileSchema(queryRunner.connection, queryRunner, {
      logger: {
        log: (message) => console.log(`[entity namespaces] ${message}`),
        warn: (message) => console.warn(`[entity namespaces] ${message}`),
      },
    });

    console.log(
      `[entity namespaces] schema reconciled: tables=${result.createdTables.length} ` +
        `columns=${result.createdColumns.length} indexes=${result.createdIndexes.length} ` +
        `uniques=${result.createdUniques.length} foreignKeys=${result.createdForeignKeys.length} ` +
        `skipped=${result.skipped.length}`,
    );
  }

  public async down(): Promise<void> {
    // The migration is additive; rollback must never delete tenant data.
  }
}
