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
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'indnetglobal@gmail.com').toLowerCase().trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!process.argv.includes('--confirm-wipe')) {
  console.error(
    'REFUSING TO RUN: this utility DESTROYS all transactional and user data.\n' +
      'Re-run with --confirm-wipe (and ADMIN_PASSWORD set) only for a deliberate fresh start.\n' +
      'For test-fixture cleanup on a live database, use a scoped cleanup with a backup instead.',
  );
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

// All transactional and user data tables to truncate in FK-safe order
const TABLES_TO_TRUNCATE = [
  'activity_events',
  'api_keys',
  'audit_integrity_checkpoints',
  'audit_logs',
  'auth_email_verifications',
  'auth_invitations',
  'auth_password_resets',
  'auth_registration_otps',
  'auth_sessions',
  'auth_sso_providers',
  'catalog_attribute_values',
  'catalog_attributes',
  'catalog_brands',
  'catalog_oem_requests',
  'catalog_price_tiers',
  'catalog_product_groups',
  'catalog_product_images',
  'catalog_product_variants',
  'catalog_specifications',
  'catalog_supplier_product_links',
  'catalog_products',
  'catalog_categories',
  'company_addresses',
  'company_bank_details',
  'company_capabilities',
  'company_certifications',
  'company_contacts',
  'company_documents',
  'company_logo_assets',
  'company_profiles',
  'core_budgets',
  'core_cost_centers',
  'disputes',
  'feedback_reports',
  'iam_organization_connections',
  'iam_product_connections',
  'iam_teams',
  'marketplace_shipping_requests',
  'marketplace_orders',
  'notification_delivery_logs',
  'notifications',
  'platform_broadcasts',
  'platform_feature_flags',
  'procurement_approval_steps',
  'procurement_approvals',
  'procurement_approval_policies',
  'procurement_blueprint_items',
  'procurement_blueprints',
  'procurement_bom_items',
  'procurement_deliveries',
  'procurement_shipment_items',
  'procurement_shipments',
  'procurement_order_items',
  'procurement_purchase_orders',
  'procurement_quote_line_items',
  'procurement_quote_requests',
  'procurement_quotes',
  'procurement_supplier_blacklists',
  'procurement_supplier_product_matches',
  'product_specializations',
  'public_supplier_profiles',
  'public_verification_cases',
  'razorpay_webhook_events',
  'reviews',
  'search_synonyms',
  'shipments',
  'inquiry_replies',
  'inquiries',
  'subscriptions',
  'iam_users',
  'iam_organizations',
];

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
          ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
        },
  );

  await dataSource.initialize();
  console.log(' Connected to database successfully.');

  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();

  try {
    console.log(' Cleaning all test and mock records across all tables...');

    if (isSqlite) {
      await queryRunner.query('PRAGMA foreign_keys = OFF;');
      for (const table of TABLES_TO_TRUNCATE) {
        try {
          await queryRunner.query(`DELETE FROM "${table}";`);
          console.log(`  Cleaned: ${table}`);
        } catch (e) {
          // Table might not exist yet
        }
      }
      await queryRunner.query('PRAGMA foreign_keys = ON;');
    } else {
      // Postgres: CASCADE TRUNCATE
      for (const table of TABLES_TO_TRUNCATE) {
        try {
          await queryRunner.query(`TRUNCATE TABLE "${table}" RESTART IDENTITY CASCADE;`);
          console.log(`  Cleaned: ${table}`);
        } catch (e) {
          // Table might not exist in current schema
        }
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

