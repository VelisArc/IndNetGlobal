import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNatureBiodiversityRiskEntities1735920000003
  implements MigrationInterface
{
  name = 'AddNatureBiodiversityRiskEntities1735920000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "nbr_assessments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "assessment_reference" varchar(128) NOT NULL,
        "leap_step" varchar NOT NULL,
        "status" varchar NOT NULL DEFAULT 'draft',
        "site_name" varchar(255) NOT NULL,
        "biome" varchar NOT NULL,
        "country_code" varchar(10),
        "latitude" numeric(10,4),
        "longitude" numeric(10,4),
        "area_hectares" numeric(10,3),
        "assessment_date" timestamptz NOT NULL,
        "ecosystem_assets" jsonb,
        "dependencies" jsonb,
        "impacts" jsonb,
        "risk_metrics" jsonb,
        "nature_risk_score" numeric(5,2) NOT NULL DEFAULT 0,
        "biodiversity_impact_score" numeric(5,2) NOT NULL DEFAULT 0,
        "key_findings" text,
        "recommended_actions" jsonb,
        "review_notes" text,
        "reviewed_at" timestamptz,
        "reviewed_by" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "nbr_biodiversity_metrics" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "assessment_id" uuid NOT NULL,
        "metric_name" varchar(128) NOT NULL,
        "value" numeric(14,4) NOT NULL,
        "unit" varchar(32) NOT NULL,
        "metric_date" timestamptz NOT NULL,
        "source" text,
        "metadata" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "nbr_risk_register" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "risk_title" varchar(255) NOT NULL,
        "description" text NOT NULL,
        "biome" varchar NOT NULL,
        "risk_driver" varchar(128) NOT NULL,
        "risk_level" varchar(32) NOT NULL,
        "status" varchar NOT NULL DEFAULT 'open',
        "affected_assets" jsonb,
        "mitigation_actions" jsonb,
        "inherent_score" numeric(5,2) NOT NULL DEFAULT 0,
        "residual_score" numeric(5,2) NOT NULL DEFAULT 0,
        "review_date" timestamptz,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_assessments_org_status" ON "nbr_assessments" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_assessments_org_leap_step" ON "nbr_assessments" ("organization_id", "leap_step")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_assessments_org_date" ON "nbr_assessments" ("organization_id", "assessment_date")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_nbr_assessments_org_reference" ON "nbr_assessments" ("organization_id", "assessment_reference")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_biodiversity_metrics_org_assessment" ON "nbr_biodiversity_metrics" ("organization_id", "assessment_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_biodiversity_metrics_org_date" ON "nbr_biodiversity_metrics" ("organization_id", "metric_date")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_risk_register_org_level" ON "nbr_risk_register" ("organization_id", "risk_level")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_nbr_risk_register_org_status" ON "nbr_risk_register" ("organization_id", "status")
    `);

    await queryRunner.query(`
      ALTER TABLE "nbr_biodiversity_metrics"
        ADD CONSTRAINT "FK_nbr_biodiversity_metrics_assessment"
        FOREIGN KEY ("assessment_id") REFERENCES "nbr_assessments"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "nbr_biodiversity_metrics" DROP CONSTRAINT "FK_nbr_biodiversity_metrics_assessment"`);
    await queryRunner.query(`DROP TABLE "nbr_risk_register"`);
    await queryRunner.query(`DROP TABLE "nbr_biodiversity_metrics"`);
    await queryRunner.query(`DROP TABLE "nbr_assessments"`);
  }
}
