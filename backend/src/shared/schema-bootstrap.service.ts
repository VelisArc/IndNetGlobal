import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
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
   *   PLATFORM_BOOTSTRAP_KEYS=<comma-separated secrets, min 20 chars>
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

      const keySecrets = String(process.env.PLATFORM_BOOTSTRAP_KEYS || '')
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length >= 20)
        .slice(0, 10);
      if (!keySecrets.length) {
        this.logger.warn(
          'PLATFORM_BOOTSTRAP_ENABLED is set but PLATFORM_BOOTSTRAP_KEYS has no usable secret; platform bootstrap skipped.',
        );
        return;
      }

      // 1. Ensure the isolated platform organization exists and is active.
      const orgRows = await queryRunner.query(
        `SELECT id FROM iam_organizations WHERE id = '${this.esc(platformOrgId)}' LIMIT 1`,
      );
      if (!orgRows || orgRows.length === 0) {
        await queryRunner.query(
          `INSERT INTO iam_organizations (id, name, type, status, verification_status, created_at, updated_at)
           VALUES ('${this.esc(platformOrgId)}', 'IndNetGlobal Platform', 'Platform', 'active', 'verified', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        );
      } else {
        await queryRunner.query(
          `UPDATE iam_organizations SET status = 'active', verification_status = 'verified' WHERE id = '${this.esc(platformOrgId)}'`,
        );
      }

      // 2. Ensure one platform owner user without hijacking an existing
      //    customer account that happens to share the configured email.
      let effectiveUserId = '';
      const userById = await queryRunner.query(
        `SELECT id, organization_id FROM iam_users WHERE id = 'aa43267e-b594-44b0-af6b-e971f9c737a5' LIMIT 1`,
      );
      if (userById?.length && String(userById[0].organization_id) === platformOrgId) {
        effectiveUserId = userById[0].id;
        await queryRunner.query(
          `UPDATE iam_users SET role = 'super_admin', status = 'active', email_verified = true WHERE id = '${this.esc(effectiveUserId)}' AND organization_id = '${this.esc(platformOrgId)}'`,
        );
      } else {
        if (userById?.length) {
          this.logger.warn('Platform bootstrap ignored the legacy account ID because it belongs to another organization.');
        }
        const userByEmail = await queryRunner.query(
          `SELECT id, organization_id FROM iam_users WHERE LOWER(email) = '${this.esc(platformEmail)}' LIMIT 1`,
        );
        if (userByEmail && userByEmail.length > 0) {
          if (String(userByEmail[0].organization_id) === platformOrgId) {
            effectiveUserId = userByEmail[0].id;
            await queryRunner.query(
              `UPDATE iam_users SET role = 'super_admin', status = 'active', email_verified = true WHERE id = '${this.esc(effectiveUserId)}' AND organization_id = '${this.esc(platformOrgId)}'`,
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
            randomBytes(48).toString('hex');
          await queryRunner.query(
            `INSERT INTO iam_users (id, email, password_hash, first_name, last_name, role, organization_id, status, email_verified, created_at, updated_at)
             VALUES ('${this.esc(effectiveUserId)}', '${this.esc(platformEmail)}', '${this.esc(passwordHash)}', 'Platform', 'Admin', 'super_admin', '${this.esc(platformOrgId)}', 'active', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          );
          if (!process.env.PLATFORM_BOOTSTRAP_PASSWORD_HASH) {
            this.logger.warn(
              'Platform bootstrap account created without a usable password. Set PLATFORM_BOOTSTRAP_PASSWORD_HASH or invite the operator normally.',
            );
          }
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
      const escapedScopes = this.esc(platformScopes);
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
        const keyPrefix = keySecret.slice(0, 24);
        const secretHash = createHash('sha256').update(keySecret).digest('hex');
        const existingKey = await queryRunner.query(
          `SELECT id, owner_user_id, organization_id, key_scope, revoked_at, disabled_at FROM api_keys WHERE secret_hash = '${secretHash}' LIMIT 1`,
        );

        if (!existingKey || existingKey.length === 0) {
          await queryRunner.query(
            `INSERT INTO api_keys (id, owner_user_id, organization_id, key_scope, name, template_id, key_prefix, secret_hash, scopes, expires_at, created_at, updated_at)
             VALUES ('${randomUUID()}', '${this.esc(effectiveUserId)}', '${this.esc(platformOrgId)}', 'platform', 'Bootstrap-Platform-Key', 'custom', '${this.esc(keyPrefix)}', '${secretHash}', '${escapedScopes}', '${expiresAt}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          );
          created += 1;
        } else {
          if (String(existingKey[0].owner_user_id) !== effectiveUserId ||
              String(existingKey[0].organization_id) !== platformOrgId || existingKey[0].key_scope !== 'platform') {
            this.logger.warn('Platform bootstrap refused to modify an API key owned by another account or scope.');
            continue;
          }
          const keyId = existingKey[0].id;
          await queryRunner.query(
            `UPDATE api_keys SET scopes = '${escapedScopes}', expires_at = '${expiresAt}' WHERE id = '${this.esc(keyId)}' AND owner_user_id = '${this.esc(effectiveUserId)}' AND organization_id = '${this.esc(platformOrgId)}' AND key_scope = 'platform'`,
          );
          if (existingKey[0].revoked_at || existingKey[0].disabled_at) {
            this.logger.warn(
              'An existing bootstrap API key is revoked or disabled; it was left inactive.',
            );
          }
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

  /** Escape a value for the simple, constant-driven bootstrap SQL below. */
  private esc(value: string): string {
    return String(value).replace(/'/g, "''");
  }
}
