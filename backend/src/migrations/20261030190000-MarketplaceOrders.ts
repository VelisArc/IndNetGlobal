import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One-time marketplace purchases, separate from procurement purchase orders.
 * A personal account can buy a listed product without a company profile,
 * quote, approval chain or connection.
 */
export class MarketplaceOrders20261030190000 implements MigrationInterface {
  name = 'MarketplaceOrders20261030190000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') {
      return;
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS marketplace_orders (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_number varchar(40) NOT NULL,
        buyer_org_id varchar(100) NOT NULL,
        buyer_user_id varchar(100) NOT NULL,
        buyer_name varchar(200) NOT NULL,
        buyer_email varchar(255) NOT NULL,
        buyer_phone varchar(30),
        seller_org_id varchar(100) NOT NULL,
        seller_name varchar(200) NOT NULL,
        product_id varchar(100) NOT NULL,
        product_name varchar(300) NOT NULL,
        product_sku varchar(120),
        quantity integer NOT NULL,
        unit_price numeric(15,2) NOT NULL,
        subtotal numeric(15,2) NOT NULL,
        shipping_amount numeric(15,2) NOT NULL DEFAULT 0,
        tax_amount numeric(15,2) NOT NULL DEFAULT 0,
        total_amount numeric(15,2) NOT NULL,
        currency varchar(10) NOT NULL DEFAULT 'INR',
        status varchar(30) NOT NULL DEFAULT 'pending_payment',
        payment_method varchar(30) NOT NULL DEFAULT 'online',
        payment_status varchar(30) NOT NULL DEFAULT 'unpaid',
        payment_provider varchar(30),
        payment_order_id varchar(120),
        payment_id varchar(120),
        shipping_address text,
        notes text,
        seller_note text,
        paid_at timestamptz,
        delivered_at timestamptz,
        cancelled_at timestamptz,
        cancelled_by varchar(100),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_marketplace_orders_number
        ON marketplace_orders (order_number)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_marketplace_orders_buyer
        ON marketplace_orders (buyer_org_id, created_at DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_marketplace_orders_seller
        ON marketplace_orders (seller_org_id, created_at DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_marketplace_orders_buyer_user
        ON marketplace_orders (buyer_user_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_marketplace_orders_status
        ON marketplace_orders (status)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS marketplace_orders`);
  }
}
