import { MigrationInterface, QueryRunner } from 'typeorm';

export class CarbonTransactionBlockNumber20261128120000 implements MigrationInterface {
  name = 'CarbonTransactionBlockNumber20261128120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF to_regclass('carbon_transactions') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'carbon_transactions'
              AND column_name = 'block_number'
              AND data_type <> 'bigint'
          ) THEN
          ALTER TABLE carbon_transactions
            ALTER COLUMN block_number TYPE bigint
            USING NULLIF(block_number::text, '')::bigint;
        END IF;
      END $$;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Keep the widened integer type to avoid truncating blockchain heights.
  }
}
