import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCbamComplianceEntities1735920000001
  implements MigrationInterface
{
  name = 'AddCbamComplianceEntities1735920000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "cbam_reports" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "report_reference" varchar(64) NOT NULL,
        "reporting_period" varchar(20) NOT NULL,
        "goods_category" varchar NOT NULL,
        "status" varchar NOT NULL DEFAULT 'draft',
        "installations" jsonb,
        "embedded_emissions" jsonb,
        "total_co2e_tonnes" numeric(14,4) NOT NULL DEFAULT 0,
        "direct_emissions_tonnes" numeric(14,4) NOT NULL DEFAULT 0,
        "indirect_emissions_tonnes" numeric(14,4) NOT NULL DEFAULT 0,
        "default_emission_factors_used" jsonb,
        "data_quality_share" numeric(5,2) NOT NULL DEFAULT 0,
        "submission_id" text,
        "submitted_at" timestamptz,
        "accepted_at" timestamptz,
        "rejection_reason" text,
        "correction_notes" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "cbam_emission_measurements" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "report_id" uuid NOT NULL,
        "goods_category" varchar NOT NULL,
        "source" varchar NOT NULL,
        "installation_id" varchar(128) NOT NULL,
        "measurement_date" timestamptz NOT NULL,
        "quantity" numeric(14,4) NOT NULL,
        "unit" varchar(32) NOT NULL,
        "emission_factor" numeric(10,6) NOT NULL,
        "co2e_tonnes" numeric(14,4) NOT NULL,
        "default_value_used" boolean NOT NULL DEFAULT false,
        "measured_value_used" boolean NOT NULL DEFAULT false,
        "measurement_method" text,
        "supporting_documents" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "cbam_supplier_declarations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "supplier_id" uuid,
        "supplier_name" varchar(255) NOT NULL,
        "goods_category" varchar NOT NULL,
        "embedded_emissions_tonnes_per_tonne" numeric(14,4) NOT NULL,
        "unit" varchar(32) NOT NULL,
        "declaration_reference" text,
        "valid_from" timestamptz NOT NULL,
        "valid_until" timestamptz,
        "supporting_documents" jsonb,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_reports_org_status" ON "cbam_reports" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_reports_org_period" ON "cbam_reports" ("organization_id", "reporting_period")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_reports_org_category" ON "cbam_reports" ("organization_id", "goods_category")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_cbam_reports_org_reference" ON "cbam_reports" ("organization_id", "report_reference")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_emission_measurements_org_report" ON "cbam_emission_measurements" ("organization_id", "report_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_emission_measurements_org_category" ON "cbam_emission_measurements" ("organization_id", "goods_category")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_emission_measurements_report_date" ON "cbam_emission_measurements" ("report_id", "measurement_date")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_supplier_declarations_org_supplier" ON "cbam_supplier_declarations" ("organization_id", "supplier_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_cbam_supplier_declarations_org_category" ON "cbam_supplier_declarations" ("organization_id", "goods_category")
    `);

    await queryRunner.query(`
      ALTER TABLE "cbam_emission_measurements"
        ADD CONSTRAINT "FK_cbam_emission_measurements_report"
        FOREIGN KEY ("report_id") REFERENCES "cbam_reports"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cbam_emission_measurements" DROP CONSTRAINT "FK_cbam_emission_measurements_report"`);
    await queryRunner.query(`DROP TABLE "cbam_supplier_declarations"`);
    await queryRunner.query(`DROP TABLE "cbam_emission_measurements"`);
    await queryRunner.query(`DROP TABLE "cbam_reports"`);
  }
}
