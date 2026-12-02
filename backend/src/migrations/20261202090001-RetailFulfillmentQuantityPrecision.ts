import { MigrationInterface, QueryRunner } from 'typeorm';

export class RetailFulfillmentQuantityPrecision20261202090001 implements MigrationInterface {
  name = 'RetailFulfillmentQuantityPrecision20261202090001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "retail_order_items"
      ALTER COLUMN "quantity_fulfilled" TYPE numeric(10,3)
      USING "quantity_fulfilled"::numeric
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "retail_order_items"
      ALTER COLUMN "quantity_fulfilled" TYPE integer
      USING ROUND("quantity_fulfilled")::integer
    `);
  }
}
