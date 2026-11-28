import { MigrationInterface, QueryRunner } from 'typeorm';

export class ESGCarbonCreditDocuments20261128110000 implements MigrationInterface {
  name = 'ESGCarbonCreditDocuments20261128110000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        row_data RECORD;
        parsed_value jsonb;
      BEGIN
        IF to_regclass('esg_carbon_credits') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'esg_carbon_credits'
              AND column_name = 'certification_documents'
          ) THEN
          FOR row_data IN
            SELECT id, certification_documents
            FROM esg_carbon_credits
            WHERE certification_documents IS NOT NULL
          LOOP
            BEGIN
              parsed_value := row_data.certification_documents::jsonb;
            EXCEPTION WHEN others THEN
              parsed_value := jsonb_build_array(row_data.certification_documents);
            END;

            IF jsonb_typeof(parsed_value) <> 'array' THEN
              parsed_value := jsonb_build_array(parsed_value);
            END IF;

            UPDATE esg_carbon_credits
            SET certification_documents = parsed_value::text
            WHERE id = row_data.id;
          END LOOP;
        END IF;
      END $$;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // JSON serialized arrays are stored in the existing text column; no schema rollback is needed.
  }
}
