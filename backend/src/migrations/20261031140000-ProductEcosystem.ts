import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Product Ecosystem upgrade:
 *  - product-level connections live in their own table so My Network keeps
 *    only direct company relationships and personal accounts can connect to
 *    a listing,
 *  - sourcing requests may start without a supplier (open pool) and be
 *    claimed by a verified supplier later.
 *
 * Additive and idempotent; development builds the schema with synchronize().
 */
export class ProductEcosystem20261031140000 implements MigrationInterface {
  name = 'ProductEcosystem20261031140000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS iam_product_connections (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        buyer_org_id varchar(100) NOT NULL,
        supplier_org_id varchar(100) NOT NULL,
        product_id varchar(100) NOT NULL,
        status varchar(50) NOT NULL DEFAULT 'pending',
        requested_by varchar(100),
        requested_by_name varchar(200),
        responded_by varchar(100),
        responded_by_name varchar(200),
        responded_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_product_conn_buyer_product
         ON iam_product_connections (buyer_org_id, product_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_product_conn_supplier
         ON iam_product_connections (supplier_org_id, status)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_product_conn_buyer
         ON iam_product_connections (buyer_org_id, created_at DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_product_conn_product
         ON iam_product_connections (product_id)`,
    );

    if (await queryRunner.hasTable('inquiries')) {
      await queryRunner.query(
        `ALTER TABLE inquiries ALTER COLUMN supplier_org_id DROP NOT NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS iam_product_connections`);
    // supplier_org_id intentionally stays nullable: reverting would require
    // deleting open sourcing requests first.
  }
}
