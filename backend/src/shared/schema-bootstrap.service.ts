import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { reconcileSchema } from '../database/schema-reconciler';

/**
 * Production schema integrity guard.
 *
 * History: the migration set never contained a baseline for the core entity
 * schema, so a brand-new database was built by a single `synchronize()` call
 * that only ran while `iam_users` was missing. Consequence: every entity,
 * column, index or foreign key added *after* that first bootstrap was absent
 * on production databases, and the endpoints backed by it failed at runtime
 * ("relation does not exist").
 *
 * The baseline migration (`BaselineEntitySchema`) now creates every mapped
 * table, so `DB_MIGRATIONS_RUN=true` is sufficient for a fresh database. This
 * service remains as a runtime safety net for deployments that boot without
 * running migrations:
 *
 *   1. brand-new database      -> full entity synchronisation
 *   2. existing database       -> additive reconciliation of missing tables,
 *                                 columns, indexes, uniques and foreign keys
 *
 * Reconciliation is strictly additive. It never drops, renames or re-types an
 * existing object, so it cannot destroy production data.
 *
 * Escape hatches:
 *   DB_BOOTSTRAP_SCHEMA=false      disable the whole service
 *   DB_SCHEMA_RECONCILE=false      keep the fresh-database bootstrap, skip the
 *                                  incremental reconciliation pass
 *   DB_SCHEMA_RECONCILE_DRY_RUN=true  only report the detected drift
 *   DB_BOOTSTRAP_STRICT=true       rethrow reconciliation failures instead of
 *                                  booting with a known-incomplete schema
 */
@Injectable()
export class SchemaBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchemaBootstrapService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV !== 'production') return;
    if (process.env.USE_SQLITE === 'true') return;
    if (process.env.DB_BOOTSTRAP_SCHEMA === 'false') return;

    const queryRunner = this.dataSource.createQueryRunner();
    try {
      const hasCoreSchema = await queryRunner.hasTable('iam_users');
      if (!hasCoreSchema) {
        this.logger.warn(
          'Fresh database detected: no core schema found. Running one-time entity synchronisation before serving traffic.',
        );
        await this.dataSource.synchronize();
        this.logger.log('Database schema bootstrap completed successfully.');
        return;
      }

      if (process.env.DB_SCHEMA_RECONCILE === 'false') return;
      await reconcileSchema(this.dataSource, queryRunner, {
        dryRun: process.env.DB_SCHEMA_RECONCILE_DRY_RUN === 'true',
        logger: this.logger,
      });
    } catch (error: any) {
      const message = error?.message || String(error);
      this.logger.error(`Database schema bootstrap failed: ${message}`);
      // A partial reconciliation must not take the whole API down; operators
      // get the drift report in the boot log. Set DB_BOOTSTRAP_STRICT=true to
      // turn any drift into a hard deploy failure instead.
      if (process.env.DB_BOOTSTRAP_STRICT === 'true') {
        throw error;
      }
    } finally {
      await queryRunner.release();
    }
  }
}
