import { MigrationInterface, QueryRunner } from 'typeorm';

/** Links insurance claims to the freight booking whose cargo was damaged. */
export class InsuranceFreightClaimLink20261230110000 implements MigrationInterface {
  name = 'InsuranceFreightClaimLink20261230110000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`
      ALTER TABLE insurance_claims
      ADD COLUMN IF NOT EXISTS freight_booking_id uuid NULL
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_insurance_claims_freight_booking
      ON insurance_claims (organization_id, freight_booking_id)
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_insurance_active_freight_booking_policy
      ON insurance_policies (organization_id, insured_id)
      WHERE insured_type = 'freight_booking'
        AND status IN ('draft','active','suspended')
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(
      `DROP INDEX IF EXISTS IDX_insurance_claims_freight_booking`,
    );
    await runner.query(
      `DROP INDEX IF EXISTS UQ_insurance_active_freight_booking_policy`,
    );
    await runner.query(`
      ALTER TABLE insurance_claims
      DROP COLUMN IF EXISTS freight_booking_id
    `);
  }
}
