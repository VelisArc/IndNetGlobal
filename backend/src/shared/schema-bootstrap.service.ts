import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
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
 *   DB_BOOTSTRAP_SCHEMA=false      skip additive reconciliation (migration gate remains)
 *   DB_SCHEMA_RECONCILE=false      keep the fresh-database bootstrap, skip the
 *                                  incremental reconciliation pass
 *   DB_SCHEMA_RECONCILE_DRY_RUN=true  only report the detected drift
 *   DB_BOOTSTRAP_STRICT=false      explicit emergency override for additive
 *                                  reconciliation failures, not pending migrations
 */
@Injectable()
export class SchemaBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchemaBootstrapService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV !== 'production') return;
    if (process.env.USE_SQLITE === 'true') return;
    // TypeORM runs configured migrations before this hook. Never allow the
    // new slot to pass readiness while its migrations are still outstanding,
    // including installations which deliberately manage migrations externally.
    if (this.dataSource.options.type === 'postgres' && await this.dataSource.showMigrations()) {
      throw new Error('Database has pending migrations; run reviewed migrations before starting the API');
    }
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
      const dryRun = process.env.DB_SCHEMA_RECONCILE_DRY_RUN === 'true';
      const result = await reconcileSchema(this.dataSource, queryRunner, {
        dryRun,
        logger: this.logger,
      });

      if (!dryRun) {
        if (result.skipped.length > 0)
          throw new Error(`Database additive reconciliation was incomplete (${result.skipped.length} objects)`);
        await this.ensurePlatformStaffAndKey(queryRunner);
      }
    } catch (error: any) {
      const message = error?.message || String(error);
      this.logger.error(`Database schema bootstrap failed: ${message}`);
      // Fail closed by default so blue/green deployment cannot route traffic
      // to an incomplete schema. A deliberate operator override is available
      // for additive drift only; the migration gate above cannot be bypassed.
      if (process.env.DB_BOOTSTRAP_STRICT !== 'false') throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Optionally seeds the isolated platform administration organization, one
   * platform owner account, and platform-scoped API keys.
   *
   * This is deliberately opt-in (`PLATFORM_BOOTSTRAP_ENABLED=true`) and never
   * contains credentials in source control. In particular:
   *   - no API key secret is shipped in the repository any more;
   *   - existing customer accounts are never promoted to platform owner;
   *   - a revoked or disabled bootstrap key is never silently re-enabled;
   *   - without `PLATFORM_BOOTSTRAP_PASSWORD_HASH` the account gets an
   *     unguessable non-bcrypt value, so password login stays disabled until
   *     an operator sets a real hash or uses the normal invite flow.
   *
   * Required to do anything:
   *   PLATFORM_BOOTSTRAP_ENABLED=true
   *   PLATFORM_BOOTSTRAP_KEYS=<comma-separated secrets, min 32 chars>
   * Optional:
   *   PLATFORM_BOOTSTRAP_EMAIL (default platform.admin@indnet.in)
   *   PLATFORM_BOOTSTRAP_PASSWORD_HASH
   *   PLATFORM_BOOTSTRAP_KEY_EXPIRY_DAYS (default 365, max 3650)
   *   PLATFORM_BOOTSTRAP_SCOPES (comma-separated scope list)
   */
  private async ensurePlatformStaffAndKey(queryRunner: any): Promise<void> {
    if (!this.truthy(process.env.PLATFORM_BOOTSTRAP_ENABLED)) return;

    try {
      const hasOrgs = await queryRunner.hasTable('iam_organizations');
      const hasUsers = await queryRunner.hasTable('iam_users');
      const hasKeys = await queryRunner.hasTable('api_keys');
      if (!hasOrgs || !hasUsers || !hasKeys) return;

      const platformOrgId =
        String(process.env.PLATFORM_BOOTSTRAP_ORG_ID || '').trim() ||
        '00000000-0000-4000-8000-000000000001';
      if (!this.isUuid(platformOrgId)) {
        this.logger.warn(
          'PLATFORM_BOOTSTRAP_ORG_ID is not a valid UUID; platform bootstrap skipped.',
        );
        return;
      }

      const platformEmail = String(
        process.env.PLATFORM_BOOTSTRAP_EMAIL || 'platform.admin@indnet.in',
      )
        .trim()
        .toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(platformEmail)) {
        this.logger.warn(
          'PLATFORM_BOOTSTRAP_EMAIL is not a valid email address; platform bootstrap skipped.',
        );
        return;
      }

      const postgres = this.dataSource.options.type === 'postgres';
      const p = (i: number) => (postgres ? `$${i}` : '?');
      const keySecrets = String(process.env.PLATFORM_BOOTSTRAP_KEYS || '')
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length >= 32)
        .slice(0, 10);
      if (!keySecrets.length) {
        this.logger.warn(
          'PLATFORM_BOOTSTRAP_ENABLED is set but PLATFORM_BOOTSTRAP_KEYS has no usable secret (minimum 32 characters); platform bootstrap skipped.',
        );
        return;
      }

      // 1. Ensure the isolated platform organization exists and is active.
      const orgRows = await queryRunner.query(
        `SELECT id FROM iam_organizations WHERE id = ${p(1)} LIMIT 1`,
        [platformOrgId],
      );
      if (!orgRows || orgRows.length === 0) {
        await queryRunner.query(
          `INSERT INTO iam_organizations (id, name, type, status, verification_status, created_at, updated_at)
           VALUES (${p(1)}, 'IndNetGlobal Platform', 'Platform', 'active', 'verified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [platformOrgId],
        );
      } else {
        await queryRunner.query(
          `UPDATE iam_organizations SET status = 'active', verification_status = 'verified' WHERE id = ${p(1)}`,
          [platformOrgId],
        );
      }

      // 2. Ensure one platform owner user without hijacking an existing
      //    customer account that happens to share the configured email.
      let effectiveUserId = '';
      const userByEmail = await queryRunner.query(
        `SELECT id, organization_id FROM iam_users WHERE LOWER(email) = ${p(1)} LIMIT 1`,
        [platformEmail],
      );
      if (userByEmail && userByEmail.length > 0) {
        if (String(userByEmail[0].organization_id) === platformOrgId) {
          effectiveUserId = userByEmail[0].id;
          await queryRunner.query(
            `UPDATE iam_users SET role = 'owner', status = 'active', email_verified = ${p(1)} WHERE id = ${p(2)} AND organization_id = ${p(3)}`,
            [postgres ? true : 1, effectiveUserId, platformOrgId],
          );
        } else {
          this.logger.warn(
            `Platform bootstrap refused: ${platformEmail} belongs to an existing customer organization. Set PLATFORM_BOOTSTRAP_EMAIL to an unused address.`,
          );
          return;
        }
      } else {
        effectiveUserId = randomUUID();
        const passwordHash =
          String(process.env.PLATFORM_BOOTSTRAP_PASSWORD_HASH || '').trim() ||
          '!disabled!';
        await queryRunner.query(
          `INSERT INTO iam_users (id, email, password_hash, first_name, last_name, role, organization_id, status, email_verified, created_at, updated_at)
           VALUES (${p(1)}, ${p(2)}, ${p(3)}, 'Platform', 'Admin', 'owner', ${p(4)}, 'active', ${p(5)}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [effectiveUserId, platformEmail, passwordHash, platformOrgId, postgres ? true : 1],
        );
        if (!process.env.PLATFORM_BOOTSTRAP_PASSWORD_HASH) {
          this.logger.warn(
            'Platform bootstrap account created without a usable password. Set PLATFORM_BOOTSTRAP_PASSWORD_HASH or invite the operator normally.',
          );
        }
      }

      // 3. Idempotently register platform API keys. An existing key keeps its
      //    revoked/disabled state so operators can revoke a leaked secret.
      const scopes = String(process.env.PLATFORM_BOOTSTRAP_SCOPES || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      const platformScopes = JSON.stringify(
        scopes.length
          ? scopes
          : [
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
            ],
      );
      const expiryDays = Math.min(
        Math.max(
          Number(process.env.PLATFORM_BOOTSTRAP_KEY_EXPIRY_DAYS || 365) || 365,
          1,
        ),
        3650,
      );
      const expiresAt = new Date(
        Date.now() + expiryDays * 24 * 60 * 60 * 1000,
      ).toISOString();

      let created = 0;
      for (const keySecret of keySecrets) {
        const keyPrefix = keySecret.slice(0, 12);
        const secretHash = createHash('sha256').update(keySecret).digest('hex');
        const existingKey = await queryRunner.query(
          `SELECT id, owner_user_id, organization_id, key_scope, revoked_at, disabled_at FROM api_keys WHERE secret_hash = ${p(1)} LIMIT 1`,
          [secretHash],
        );

        if (!existingKey || existingKey.length === 0) {
          await queryRunner.query(
            `INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at)
             VALUES (${p(1)}, ${p(2)}, ${p(3)}, 'platform', 'Bootstrap-Platform-Key', 'custom', ${p(4)}, ${p(5)}, ${p(6)}, ${p(7)}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [randomUUID(), effectiveUserId, platformOrgId, keyPrefix, secretHash, platformScopes, expiresAt],
          );
          created += 1;
        } else {
          if (String(existingKey[0].owner_user_id) !== effectiveUserId ||
              String(existingKey[0].organization_id) !== platformOrgId || existingKey[0].key_scope !== 'platform') {
            this.logger.warn('Platform bootstrap refused to modify an API key owned by another account or scope.');
            continue;
          }
          if (existingKey[0].revoked_at || existingKey[0].disabled_at) {
            this.logger.warn(
              'An existing bootstrap API key is revoked or disabled; it was left untouched and inactive.',
            );
            continue;
          }
          const keyId = existingKey[0].id;
          await queryRunner.query(
            `UPDATE api_keys SET scopes = ${p(1)}, expires_at = ${p(2)} WHERE id = ${p(3)} AND owner_user_id = ${p(4)} AND organization_id = ${p(5)} AND key_scope = 'platform'`,
            [platformScopes, expiresAt, keyId, effectiveUserId, platformOrgId],
          );
        }
      }

      this.logger.warn(
        `Platform bootstrap completed for ${platformEmail}: ${created} new key(s) registered. Disable PLATFORM_BOOTSTRAP_ENABLED after the first boot and rotate the keys.`,
      );
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.logger.warn(`Platform staff and key reconciliation skipped: ${msg}`);
    }
  }

  private truthy(value: string | undefined): boolean {
    return ['1', 'true', 'yes', 'on'].includes(
      String(value || '')
        .trim()
        .toLowerCase(),
    );
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    );
  }
}
