import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promotions, coupons & discounts — workspace coupon codes with a percentage or
 * flat amount, optional validity window, category/product scope, global and
 * per-organisation usage caps, and an append-only redemption ledger.
 */
export class PromotionCoupons20261130110000 implements MigrationInterface {
  name = 'PromotionCoupons20261130110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS promotion_coupons (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      code varchar(24) NOT NULL,
      name varchar(200) NOT NULL,
      description text NOT NULL DEFAULT '',
      discount_type varchar(10) NOT NULL DEFAULT 'percent',
      value numeric(15,2) NOT NULL,
      max_discount_amount numeric(15,2),
      min_order_amount numeric(15,2) NOT NULL DEFAULT 0,
      usage_limit_total integer,
      usage_limit_per_org integer DEFAULT 1,
      redemption_count integer NOT NULL DEFAULT 0,
      scope_type varchar(10) NOT NULL DEFAULT 'all',
      scope_values text NOT NULL DEFAULT '[]',
      valid_from timestamp NOT NULL DEFAULT now(),
      valid_until timestamp,
      status varchar(24) NOT NULL DEFAULT 'draft',
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_promotion_coupon_discount_type" CHECK (discount_type IN ('percent','amount')),
      CONSTRAINT "CHK_promotion_coupon_scope" CHECK (scope_type IN ('all','category','products')),
      CONSTRAINT "CHK_promotion_coupon_status" CHECK (status IN ('draft','active','paused','expired','archived')),
      CONSTRAINT "CHK_promotion_coupon_value" CHECK (
        (discount_type = 'percent' AND value >= 1 AND value <= 90)
        OR (discount_type = 'amount' AND value > 0)
      ),
      CONSTRAINT "CHK_promotion_coupon_min_order" CHECK (min_order_amount >= 0),
      CONSTRAINT "CHK_promotion_coupon_usage_total" CHECK (usage_limit_total IS NULL OR usage_limit_total >= 1),
      CONSTRAINT "CHK_promotion_coupon_usage_org" CHECK (usage_limit_per_org IS NULL OR usage_limit_per_org >= 1)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promotion_coupon_code" ON promotion_coupons (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_promotion_coupon_org_status" ON promotion_coupons (organization_id, status, valid_until)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS coupon_redemptions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      coupon_id uuid NOT NULL REFERENCES promotion_coupons(id) ON DELETE CASCADE,
      redeemed_by_user_id uuid,
      reference_type varchar(20) NOT NULL DEFAULT 'manual',
      reference_id varchar(120),
      order_amount numeric(15,2) NOT NULL,
      discount_amount numeric(15,2) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      note varchar(300),
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_coupon_redemption_reference" CHECK (reference_type IN ('purchase_order','quote','manual')),
      CONSTRAINT "CHK_coupon_redemption_amounts" CHECK (
        order_amount >= 0 AND discount_amount >= 0 AND discount_amount <= order_amount
      )
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_redemption_org_created" ON coupon_redemptions (organization_id, created_at DESC)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_coupon_redemption_coupon_created" ON coupon_redemptions (coupon_id, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS coupon_redemptions');
    await runner.query('DROP TABLE IF EXISTS promotion_coupons');
  }
}