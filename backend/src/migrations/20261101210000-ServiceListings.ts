import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Marketplace listings gain an explicit product/service kind. Existing rows
 * are physical products, so the default keeps every current listing valid.
 */
export class ServiceListings20261101210000 implements MigrationInterface {
  name = 'ServiceListings20261101210000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('catalog_products'))) return;
    if (!(await queryRunner.hasColumn('catalog_products', 'listing_type'))) {
      await queryRunner.query(`
        ALTER TABLE catalog_products
          ADD COLUMN listing_type varchar(20) NOT NULL DEFAULT 'product'
      `);
    }
    if (queryRunner.connection.options.type === 'postgres') {
      await queryRunner.query(`
        CREATE INDEX IF NOT EXISTS "IDX_catalog_products_listing_type"
          ON catalog_products (listing_type)
      `);
    }
    await queryRunner.query(`
      UPDATE catalog_products
         SET listing_type = 'product'
       WHERE listing_type IS NULL OR listing_type NOT IN ('product', 'service')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('catalog_products'))) return;
    if (!(await queryRunner.hasColumn('catalog_products', 'listing_type'))) {
      return;
    }
    if (queryRunner.connection.options.type === 'postgres') {
      await queryRunner.query(
        `DROP INDEX IF EXISTS "IDX_catalog_products_listing_type"`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE catalog_products DROP COLUMN listing_type`,
    );
  }
}
