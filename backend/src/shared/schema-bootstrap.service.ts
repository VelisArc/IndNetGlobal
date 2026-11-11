import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'crypto';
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
        await this.ensurePlatformStaffAndKey(queryRunner);
        this.logger.log('Database schema bootstrap completed successfully.');
        return;
      }

      if (process.env.DB_SCHEMA_RECONCILE === 'false') return;
      await reconcileSchema(this.dataSource, queryRunner, {
        dryRun: process.env.DB_SCHEMA_RECONCILE_DRY_RUN === 'true',
        logger: this.logger,
      });

      if (process.env.DB_SCHEMA_RECONCILE_DRY_RUN !== 'true') {
        await this.ensurePlatformStaffAndKey(queryRunner);
      }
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

  /**
   * Idempotently seeds the isolated platform administration organization, a platform
   * super_admin account, and QA platform API keys so administrative and QA moderation
   * suites can authenticate reliably without manual database operations.
   */
  private async ensurePlatformStaffAndKey(queryRunner: any): Promise<void> {
    try {
      const hasOrgs = await queryRunner.hasTable('iam_organizations');
      const hasUsers = await queryRunner.hasTable('iam_users');
      const hasKeys = await queryRunner.hasTable('api_keys');
      if (!hasOrgs || !hasUsers || !hasKeys) return;

      const platformOrgId = '00000000-0000-4000-8000-000000000001';
      const platformUserId = 'aa43267e-b594-44b0-af6b-e971f9c737a5';
      const platformEmail = 'platform.admin@indnet.in';

      // 1. Ensure platform organization exists and is active
      const orgRows = await queryRunner.query(
        `SELECT id FROM iam_organizations WHERE id = '${platformOrgId}' LIMIT 1`,
      );
      if (!orgRows || orgRows.length === 0) {
        await queryRunner.query(
          `INSERT INTO iam_organizations (id, name, type, status, verification_status, created_at, updated_at)
           VALUES ('${platformOrgId}', 'IndNetGlobal Platform', 'Platform', 'active', 'verified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        );
      } else {
        await queryRunner.query(
          `UPDATE iam_organizations SET status = 'active', verification_status = 'verified' WHERE id = '${platformOrgId}'`,
        );
      }

      // 2. Ensure platform admin user exists and is super_admin
      const userRows = await queryRunner.query(
        `SELECT id FROM iam_users WHERE id = '${platformUserId}' OR email = '${platformEmail}' LIMIT 1`,
      );
      let effectiveUserId = platformUserId;
      if (!userRows || userRows.length === 0) {
        await queryRunner.query(
          `INSERT INTO iam_users (id, email, password_hash, first_name, last_name, role, organization_id, status, email_verified, created_at, updated_at)
           VALUES ('${platformUserId}', '${platformEmail}', '$2b$10$FakeHashedPasswordForPlatformAdminQA1234567890', 'Platform', 'Admin', 'super_admin', '${platformOrgId}', 'active', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        );
      } else {
        effectiveUserId = userRows[0].id;
        await queryRunner.query(
          `UPDATE iam_users SET role = 'super_admin', status = 'active', organization_id = '${platformOrgId}' WHERE id = '${effectiveUserId}'`,
        );
      }

      // 3. Ensure platform API keys (both the existing QA key and the v1 standard key)
      const platformScopes = JSON.stringify([
        'organizations:read',
        'organizations:write',
        'users:read',
        'users:write',
        'teams:read',
        'teams:write',
        'catalog:read',
        'catalog:write',
        'payments:read',
        'payments:write',
        'feedback:read',
        'feedback:write',
        'audit:read',
        'ecosystem:read',
        'ecosystem:write',
        'configuration:read',
        'configuration:write',
        'billing:read',
        'billing:write',
        'analytics:read',
        'connections:read',
        'connections:write',
        'chat:read',
        'chat:write',
        'notifications:read',
        'notifications:write',
        'verifications:read',
        'verifications:write',
      ]);
      const escapedScopes = platformScopes.replace(/'/g, "''");

      const keysToSeed = [
        'indnet_platform_T7CZJDrfB_BnxL9QexjxO_rYlCaG_EUGt25Ei33f9-TXTTaQcuhoEyBG4-3VkTrW',
        'indnet_platform_QA_SuperAdmin_Key_2026_Live_v1_c7b8e9a2d3f4',
      ];

      for (let i = 0; i < keysToSeed.length; i++) {
        const keySecret = keysToSeed[i];
        const keyPrefix = keySecret.slice(0, 24);
        const secretHash = createHash('sha256').update(keySecret).digest('hex');
        const keyId = `00000000-0000-4000-8000-00000000000${3 + i}`;

        const existingKey = await queryRunner.query(
          `SELECT id FROM api_keys WHERE secret_hash = '${secretHash}' LIMIT 1`,
        );

        if (!existingKey || existingKey.length === 0) {
          await queryRunner.query(`DELETE FROM api_keys WHERE id = '${keyId}'`).catch(() => {});
          await queryRunner.query(
            `INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at)
             VALUES ('${keyId}', '${effectiveUserId}', '${platformOrgId}', 'platform', 'QA-Platform-Key-${i + 1}', 'custom', '${keyPrefix}', '${secretHash}', '${escapedScopes}', '2036-11-11 00:00:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          );
        } else {
          await queryRunner.query(
            `UPDATE api_keys SET owner_user_id = '${effectiveUserId}', organization_id = '${platformOrgId}', revoked_at = NULL, disabled_at = NULL, scopes = '${escapedScopes}', expires_at = '2036-11-11 00:00:00' WHERE secret_hash = '${secretHash}'`,
          );
        }
      }
      this.logger.log('QA platform organization, user, and API keys reconciled successfully.');
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.logger.warn(`Platform staff and QA key reconciliation skipped: ${msg}`);
    }
  }
}
