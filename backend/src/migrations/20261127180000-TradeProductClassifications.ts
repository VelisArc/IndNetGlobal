import { MigrationInterface, QueryRunner } from 'typeorm';

export class TradeProductClassifications20261127180000 implements MigrationInterface {
  name = 'TradeProductClassifications20261127180000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS trade_product_classifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        product_id uuid NOT NULL,
        hs_code varchar(20) NOT NULL,
        hs_description text,
        eccn varchar(100),
        eccn_description text,
        usml_category varchar(100),
        eu_dual_use_code varchar(100),
        wassenaar_code varchar(100),
        customs_tariff_number varchar(100),
        customs_duty_rate numeric(8,4) NOT NULL DEFAULT 0,
        duty_currency varchar(3) NOT NULL DEFAULT 'USD',
        is_duty_free boolean NOT NULL DEFAULT false,
        classified_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        verified_at timestamptz,
        classified_by_id uuid,
        verified_by_id uuid,
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_trade_classifications_org_product UNIQUE (organization_id, product_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_trade_classifications_org_hs ON trade_product_classifications (organization_id, hs_code)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS idx_trade_classifications_org_hs');
    await queryRunner.query('DROP TABLE IF EXISTS trade_product_classifications');
  }
}
