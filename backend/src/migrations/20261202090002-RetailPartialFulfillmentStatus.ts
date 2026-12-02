import { MigrationInterface, QueryRunner } from 'typeorm';

export class RetailPartialFulfillmentStatus20261202090002 implements MigrationInterface {
  name = 'RetailPartialFulfillmentStatus20261202090002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $migration$
      DECLARE enum_type text;
      BEGIN
        FOR enum_type IN
          SELECT DISTINCT t.typname
          FROM pg_type t
          JOIN pg_enum e ON e.enumtypid = t.oid
          JOIN pg_attribute a ON a.atttypid = t.oid
          JOIN pg_class c ON c.oid = a.attrelid
          WHERE c.relname IN ('retail_orders', 'retail_fulfillments')
            AND a.attname IN ('fulfillmentStatus', 'fulfillment_status', 'status')
            AND e.enumlabel = 'shipped'
        LOOP
          EXECUTE format('ALTER TYPE %I ADD VALUE IF NOT EXISTS %L', enum_type, 'partially_shipped');
        END LOOP;
      END
      $migration$;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL does not support removing an enum value without rebuilding every dependent column.
  }
}
