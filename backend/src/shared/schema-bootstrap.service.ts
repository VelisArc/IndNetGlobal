import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Production safety net for a brand-new database.
 *
 * The historical migration set only creates auxiliary tables/indexes; it does
 * not contain a baseline migration for the core entity schema. When the API is
 * deployed against an empty Postgres instance with `DB_MIGRATIONS_RUN=true`
 * and `synchronize=false`, every repository query used to fail immediately.
 *
 * This bootstrap runs before the HTTP server starts and, *only* when the core
 * `iam_users` table is missing, builds the entity schema once. Existing
 * databases are never touched, so this cannot silently mutate production data.
 * It can be disabled with `DB_BOOTSTRAP_SCHEMA=false`.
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
      if (hasCoreSchema) return;

      this.logger.warn(
        'Fresh database detected: no core schema found. Running one-time entity synchronisation before serving traffic.',
      );
      await this.dataSource.synchronize();
      this.logger.log('Database schema bootstrap completed successfully.');
    } catch (error: any) {
      this.logger.error(
        `Database schema bootstrap failed: ${error?.message || error}`,
      );
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
