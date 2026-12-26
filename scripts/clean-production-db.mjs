/**
 * Production-Grade Database Wipe & Fresh Bootstrap Utility
 *
 * DESTRUCTIVE: truncates every transactional and user table. It exists for a
 * deliberate fresh start of a deployment, never for routine cleanup. For
 * removing QA/test fixtures from a live database use the scoped, reversible
 * `scripts/cleanup-test-data.sql` pattern instead (backup first).
 *
 * Safeguards:
 *  - requires an explicit `--confirm-wipe` flag; without it nothing runs,
 *  - requires ADMIN_PASSWORD from the environment (no shipped default),
 *  - preserves the plans catalog and currency rates.
 */

import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), 'backend/.env') });

const DATABASE_URL = process.env.DATABASE_URL;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!process.argv.includes('--confirm-wipe')) {
  console.error(
    'REFUSING TO RUN: this utility DESTROYS all transactional and user data.\n' +
      'Re-run with --confirm-wipe (and ADMIN_EMAIL + ADMIN_PASSWORD set) only for a deliberate fresh start.\n' +
      'For test-fixture cleanup on a live database, use a scoped cleanup with a backup instead.',
  );
  process.exit(1);
}
if (!ADMIN_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ADMIN_EMAIL)) {
  console.error('ERROR: ADMIN_EMAIL must be set to a valid email address in the environment.');
  process.exit(1);
}
if (!ADMIN_PASSWORD) {
  console.error('ERROR: ADMIN_PASSWORD must be set in the environment. No default password is shipped.');
  process.exit(1);
}

if (!DATABASE_URL && process.env.USE_SQLITE !== 'true') {
  console.error('ERROR: DATABASE_URL is not set.');
  process.exit(1);
}

// Tables preserved during a fresh wipe (migration history, plans catalog, FX rates).
const PRESERVED_TABLES = new Set([
  'migrations',
  'typeorm_metadata',
  'subscription_plans',
  'payment_currency_exchange_rates',
  'currency_exchange_rates',
  'sqlite_sequence',
]);

async function run() {
  console.log('---------------------------------------------------------');
  console.log(' IndNetGlobal - Production Database Fresh Reset Utility ');
  console.log('---------------------------------------------------------');

  const isSqlite = process.env.USE_SQLITE === 'true';
  const dataSource = new DataSource(
    isSqlite
      ? {
          type: 'better-sqlite3',
          database: process.env.SQLITE_PATH || './backend/data/indnetglobal_dev.sqlite',
        }
      : {
          type: 'postgres',
          url: DATABASE_URL,
          ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
        },
  );

  await dataSource.initialize();
  console.log(' Connected to database successfully.');

  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();

  try {
    console.log(' Cleaning all test and mock records across discovered tables...');

    if (isSqlite) {
      const tableRows = await queryRunner.query(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
      );
      const tables = tableRows
        .map((r) => String(r.name))
        .filter((name) => !PRESERVED_TABLES.has(name));
      await queryRunner.query('PRAGMA foreign_keys = OFF;');
      for (const table of tables) {
        const quoted = `"${table.replace(/"/g, '""')}"`;
        await queryRunner.query(`DELETE FROM ${quoted};`);
        console.log(`  Cleaned: ${table}`);
      }
      await queryRunner.query('PRAGMA foreign_keys = ON;');
    } else {
      const tableRows = await queryRunner.query(
        `SELECT tablename FROM pg_tables WHERE schemaname = current_schema()`,
      );
      const tables = tableRows
        .map((r) => String(r.tablename))
        .filter((name) => !PRESERVED_TABLES.has(name));
      if (tables.length > 0) {
        const quoted = tables.map((t) => `"${t.replace(/"/g, '""')}"`).join(', ');
        await queryRunner.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
        console.log(`  Truncated ${tables.length} tables.`);
      }
    }

    console.log('\n Seeding Clean Master Production Entities...');

    // 1. Seed Master Platform Organization
    const masterOrgId = '00000000-0000-4000-8000-000000000001';
    await queryRunner.query(`
      INSERT INTO iam_organizations (
        id, name, type, status, is_verified, country, created_at, updated_at
      ) VALUES (
        $1, 'IndNetGlobal Platform Operations', 'platform', 'active', true, 'India', NOW(), NOW()
      ) ON CONFLICT (id) DO NOTHING;
    `, [masterOrgId]);

    // 2. Seed Master Owner User
    const masterUserId = '00000000-0000-4000-8000-000000000002';
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await queryRunner.query(`
      INSERT INTO iam_users (
        id, email, password_hash, first_name, last_name, role, status,
        email_verified, organization_id, created_at, updated_at
      ) VALUES (
        $1, $2, $3, 'IndNet', 'Admin', 'owner', 'active',
        true, $4, NOW(), NOW()
      ) ON CONFLICT (id) DO NOTHING;
    `, [masterUserId, ADMIN_EMAIL, passwordHash, masterOrgId]);

    // 3. Seed Master Organization Subscription (Enterprise / Lifetime Active)
    await queryRunner.query(`
      INSERT INTO subscriptions (
        id, organization_id, plan, status, start_date, end_date, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), $1, 'enterprise', 'active', CURRENT_DATE, NULL, NOW(), NOW()
      ) ON CONFLICT DO NOTHING;
    `, [masterOrgId]);

    console.log(` Master Platform Owner seeded:`);
    console.log(`   Email: ${ADMIN_EMAIL}`);
    console.log(`   Role:  owner (Platform Staff Master Access)`);
    console.log('\n 100% Database Wipe & Fresh Bootstrap Complete.');
  } catch (error) {
    console.error(' Database wipe failed:', error);
    process.exit(1);
  } finally {
    await queryRunner.release();
    await dataSource.destroy();
  }
}

run();

