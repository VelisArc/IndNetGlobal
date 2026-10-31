import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Product purchases no longer use the platform payment gateway. Sellers can
 * publish their own UPI id / payment link; buyers pay them directly and the
 * seller confirms receipt. Razorpay stays dedicated to subscription billing.
 */
export class MarketplaceDirectPayments20261031100000
  implements MigrationInterface
{
  name = 'MarketplaceDirectPayments20261031100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') {
      return;
    }

    await queryRunner.query(`
      ALTER TABLE company_profiles
        ADD COLUMN IF NOT EXISTS payment_upi_id varchar(120),
        ADD COLUMN IF NOT EXISTS payment_link varchar(500),
        ADD COLUMN IF NOT EXISTS payment_notes text
    `);

    await queryRunner.query(`
      ALTER TABLE marketplace_orders
        ADD COLUMN IF NOT EXISTS seller_payment_details text
    `);

    // New orders default to cash on delivery; online settlement is an
    // explicit seller-provided option.
    await queryRunner.query(`
      ALTER TABLE marketplace_orders
        ALTER COLUMN payment_method SET DEFAULT 'cod'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      ALTER TABLE marketplace_orders
        ALTER COLUMN payment_method SET DEFAULT 'online'
    `);
    await queryRunner.query(`
      ALTER TABLE marketplace_orders
        DROP COLUMN IF EXISTS seller_payment_details
    `);
    await queryRunner.query(`
      ALTER TABLE company_profiles
        DROP COLUMN IF EXISTS payment_upi_id,
        DROP COLUMN IF EXISTS payment_link,
        DROP COLUMN IF EXISTS payment_notes
    `);
  }
}
