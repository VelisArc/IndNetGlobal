import { MigrationInterface, QueryRunner } from 'typeorm';

export class B2bCommerceCheckoutSchema20270106000002 implements MigrationInterface {
  name = 'B2bCommerceCheckoutSchema20270106000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS b2b_shopping_carts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        buyer_user_id uuid,
        status varchar(20) NOT NULL DEFAULT 'active',
        currency varchar(10) NOT NULL DEFAULT 'INR',
        subtotal decimal(18,4) NOT NULL DEFAULT 0,
        grand_total decimal(18,4) NOT NULL DEFAULT 0,
        expires_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_b2b_shopping_carts_org_status ON b2b_shopping_carts (organization_id, status)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS b2b_cart_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        cart_id uuid NOT NULL REFERENCES b2b_shopping_carts(id) ON DELETE CASCADE,
        organization_id uuid NOT NULL,
        product_id uuid,
        sku varchar(200),
        name varchar(300) NOT NULL,
        description text,
        line_type varchar(20) NOT NULL DEFAULT 'product',
        quantity decimal(18,4) NOT NULL,
        unit_price decimal(18,4) NOT NULL DEFAULT 0,
        line_total decimal(18,4) NOT NULL DEFAULT 0,
        supplier_org_id uuid,
        attributes jsonb NOT NULL DEFAULT '{}',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_b2b_cart_lines_cart ON b2b_cart_lines (cart_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_b2b_cart_lines_org ON b2b_cart_lines (organization_id)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS b2b_checkouts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        cart_id uuid NOT NULL REFERENCES b2b_shopping_carts(id) ON DELETE CASCADE,
        status varchar(30) NOT NULL DEFAULT 'initiated',
        currency varchar(10) NOT NULL DEFAULT 'INR',
        subtotal decimal(18,4) NOT NULL DEFAULT 0,
        discount_total decimal(18,4) NOT NULL DEFAULT 0,
        grand_total decimal(18,4) NOT NULL DEFAULT 0,
        payment_method varchar(20),
        payment_status varchar(20),
        shipping_address jsonb NOT NULL DEFAULT '{}',
        paid_at timestamptz,
        expires_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_b2b_checkouts_org_status ON b2b_checkouts (organization_id, status)`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS b2b_checkout_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        checkout_id uuid NOT NULL REFERENCES b2b_checkouts(id) ON DELETE CASCADE,
        organization_id uuid NOT NULL,
        product_id uuid,
        name varchar(300) NOT NULL,
        quantity decimal(18,4) NOT NULL,
        unit_price decimal(18,4) NOT NULL DEFAULT 0,
        line_total decimal(18,4) NOT NULL DEFAULT 0,
        supplier_org_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS b2b_checkout_lines`);
    await queryRunner.query(`DROP TABLE IF EXISTS b2b_checkouts`);
    await queryRunner.query(`DROP TABLE IF EXISTS b2b_cart_lines`);
    await queryRunner.query(`DROP TABLE IF EXISTS b2b_shopping_carts`);
  }
}