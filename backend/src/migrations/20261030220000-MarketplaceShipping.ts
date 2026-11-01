import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fulfilment upgrade:
 *  - every listing declares who ships it (seller or a third-party courier),
 *  - sellers can request a logistics partner for a marketplace order,
 *  - the partner answers with a distance-aware quote that joins the order total,
 *  - company profiles publish a business email/phone and can opt into the
 *    logistics directory.
 *
 * Additive and idempotent; development builds the schema with synchronize().
 */
export class MarketplaceShipping20261030220000 implements MigrationInterface {
  name = 'MarketplaceShipping20261030220000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(
      `ALTER TABLE catalog_products
         ADD COLUMN IF NOT EXISTS shipping_mode varchar(20) NOT NULL DEFAULT 'self'`,
    );
    await queryRunner.query(
      `ALTER TABLE catalog_products
         ADD COLUMN IF NOT EXISTS shipping_fee numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE catalog_products
         ADD COLUMN IF NOT EXISTS shipping_notes text`,
    );

    await queryRunner.query(
      `ALTER TABLE marketplace_orders
         ADD COLUMN IF NOT EXISTS shipping_mode varchar(20) NOT NULL DEFAULT 'self'`,
    );
    await queryRunner.query(
      `ALTER TABLE marketplace_orders
         ADD COLUMN IF NOT EXISTS shipping_provider_name varchar(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE marketplace_orders
         ADD COLUMN IF NOT EXISTS shipping_tracking_number varchar(120)`,
    );

    await queryRunner.query(
      `ALTER TABLE company_profiles
         ADD COLUMN IF NOT EXISTS email varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE company_profiles
         ADD COLUMN IF NOT EXISTS phone varchar(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE company_profiles
         ADD COLUMN IF NOT EXISTS offers_logistics boolean NOT NULL DEFAULT false`,
    );

    // Seed the new business contact columns from the organisation row so
    // existing companies do not lose the email/phone they already published.
    await queryRunner.query(
      `UPDATE company_profiles p
          SET email = COALESCE(p.email, o.email),
              phone = COALESCE(p.phone, o.phone)
         FROM iam_organizations o
        WHERE p.org_id = o.id
          AND (p.email IS NULL OR p.phone IS NULL)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS marketplace_shipping_requests (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id varchar(100) NOT NULL,
        seller_org_id varchar(100) NOT NULL,
        requested_by_user_id varchar(100) NOT NULL,
        provider_org_id varchar(100),
        provider_name varchar(200),
        pickup_address text,
        delivery_address text,
        distance_km numeric(10,2),
        status varchar(30) NOT NULL DEFAULT 'requested',
        quote_amount numeric(15,2),
        currency varchar(10),
        eta_days integer,
        tracking_number varchar(120),
        quote_note text,
        seller_note text,
        provider_user_id varchar(100),
        quoted_at timestamptz,
        accepted_at timestamptz,
        rejected_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_marketplace_shipping_order
         ON marketplace_shipping_requests (order_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_marketplace_shipping_seller
         ON marketplace_shipping_requests (seller_org_id, created_at DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_marketplace_shipping_provider
         ON marketplace_shipping_requests (provider_org_id, status)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(
      `DROP TABLE IF EXISTS marketplace_shipping_requests`,
    );
    await queryRunner.query(
      `ALTER TABLE company_profiles DROP COLUMN IF EXISTS offers_logistics`,
    );
    await queryRunner.query(
      `ALTER TABLE company_profiles DROP COLUMN IF EXISTS phone`,
    );
    await queryRunner.query(
      `ALTER TABLE company_profiles DROP COLUMN IF EXISTS email`,
    );
    await queryRunner.query(
      `ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS shipping_tracking_number`,
    );
    await queryRunner.query(
      `ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS shipping_provider_name`,
    );
    await queryRunner.query(
      `ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS shipping_mode`,
    );
    await queryRunner.query(
      `ALTER TABLE catalog_products DROP COLUMN IF EXISTS shipping_notes`,
    );
    await queryRunner.query(
      `ALTER TABLE catalog_products DROP COLUMN IF EXISTS shipping_fee`,
    );
    await queryRunner.query(
      `ALTER TABLE catalog_products DROP COLUMN IF EXISTS shipping_mode`,
    );
  }
}
