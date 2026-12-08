import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDigitalProductPassportEntities1735920000000
  implements MigrationInterface
{
  name = 'AddDigitalProductPassportEntities1735920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "dpp_passports" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "product_name" varchar(255) NOT NULL,
        "gtin" varchar(64),
        "serial_number" varchar(128) NOT NULL,
        "category" varchar NOT NULL DEFAULT 'other',
        "brand" varchar(255),
        "manufacturer" varchar(255),
        "batch_number" varchar(128),
        "country_of_origin" varchar(2),
        "status" varchar NOT NULL DEFAULT 'draft',
        "data_carrier_type" varchar NOT NULL DEFAULT 'qr',
        "data_carrier_payload" text,
        "materials" jsonb,
        "circularity" jsonb,
        "carbon_footprint_kg" numeric(12,3),
        "recycled_content_percentage" numeric(5,2),
        "repairability_score" numeric(5,2),
        "durability_score" numeric(5,2),
        "certifications" jsonb,
        "compliance_summary" jsonb,
        "current_event_hash" text,
        "event_count" integer NOT NULL DEFAULT 0,
        "last_event_at" timestamptz,
        "issued_at" timestamptz,
        "expires_at" timestamptz,
        "revocation_reason" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "dpp_passport_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "passport_id" uuid NOT NULL,
        "event_type" varchar NOT NULL,
        "actor" varchar(255),
        "location" varchar(255),
        "description" text,
        "metadata" jsonb,
        "previous_hash" text NOT NULL,
        "event_hash" text NOT NULL,
        "occurred_at" timestamptz NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "dpp_access_grants" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "passport_id" uuid NOT NULL,
        "tier" varchar NOT NULL,
        "grantee" varchar(255) NOT NULL,
        "granted_by" varchar(255),
        "scopes" jsonb,
        "revoked" boolean NOT NULL DEFAULT false,
        "expires_at" timestamptz,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "dpp_compliance_checks" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "passport_id" uuid NOT NULL,
        "rule_code" varchar(64) NOT NULL,
        "rule_name" varchar(255) NOT NULL,
        "regulation" varchar(64) NOT NULL,
        "status" varchar NOT NULL,
        "detail" text,
        "checked_at" timestamptz NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passports_org_status" ON "dpp_passports" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passports_org_gtin" ON "dpp_passports" ("organization_id", "gtin")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_dpp_passports_org_serial" ON "dpp_passports" ("organization_id", "serial_number")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passports_org_category" ON "dpp_passports" ("organization_id", "category")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passport_events_org_passport" ON "dpp_passport_events" ("organization_id", "passport_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passport_events_org_type" ON "dpp_passport_events" ("organization_id", "event_type")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_passport_events_passport_occurred" ON "dpp_passport_events" ("passport_id", "occurred_at")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_access_grants_org_passport" ON "dpp_access_grants" ("organization_id", "passport_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_access_grants_org_tier" ON "dpp_access_grants" ("organization_id", "tier")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_compliance_checks_org_passport" ON "dpp_compliance_checks" ("organization_id", "passport_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_dpp_compliance_checks_org_status" ON "dpp_compliance_checks" ("organization_id", "status")
    `);

    await queryRunner.query(`
      ALTER TABLE "dpp_passport_events"
        ADD CONSTRAINT "FK_dpp_passport_events_passport"
        FOREIGN KEY ("passport_id") REFERENCES "dpp_passports"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "dpp_access_grants"
        ADD CONSTRAINT "FK_dpp_access_grants_passport"
        FOREIGN KEY ("passport_id") REFERENCES "dpp_passports"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "dpp_compliance_checks"
        ADD CONSTRAINT "FK_dpp_compliance_checks_passport"
        FOREIGN KEY ("passport_id") REFERENCES "dpp_passports"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "dpp_compliance_checks" DROP CONSTRAINT "FK_dpp_compliance_checks_passport"`);
    await queryRunner.query(`ALTER TABLE "dpp_access_grants" DROP CONSTRAINT "FK_dpp_access_grants_passport"`);
    await queryRunner.query(`ALTER TABLE "dpp_passport_events" DROP CONSTRAINT "FK_dpp_passport_events_passport"`);
    await queryRunner.query(`DROP TABLE "dpp_compliance_checks"`);
    await queryRunner.query(`DROP TABLE "dpp_access_grants"`);
    await queryRunner.query(`DROP TABLE "dpp_passport_events"`);
    await queryRunner.query(`DROP TABLE "dpp_passports"`);
  }
}
