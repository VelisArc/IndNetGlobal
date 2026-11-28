import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds commercial quote fields used by quote parsing and negotiation. */
export class QuoteCommercialTerms20261127130000 implements MigrationInterface {
  name = 'QuoteCommercialTerms20261127130000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE IF EXISTS procurement_quotes
        ADD COLUMN IF NOT EXISTS payment_terms TEXT,
        ADD COLUMN IF NOT EXISTS delivery_terms TEXT,
        ADD COLUMN IF NOT EXISTS incoterms VARCHAR(50);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE IF EXISTS procurement_quotes
        DROP COLUMN IF EXISTS incoterms,
        DROP COLUMN IF EXISTS delivery_terms,
        DROP COLUMN IF EXISTS payment_terms;
    `);
  }
}
