import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Trade Compliance & Export Control schema.
 *
 * Additive and reversible: eight new tenant-scoped tables with explicit
 * indexes for every access path used by the service. Nothing in this
 * migration touches an existing table, so it can be rolled back safely even
 * after production traffic has started using the module.
 */
export class TradeCompliance20261202000000 implements MigrationInterface {
  name = 'TradeCompliance20261202000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = async (table: string): Promise<boolean> => {
      const rows = await queryRunner.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1`,
        [table],
      );
      return rows.length > 0;
    };

    if (!(await has('trade_compliance_screening_lists'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_screening_lists" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "list_type" varchar NOT NULL,
          "list_name" varchar(200) NOT NULL,
          "source_url" text,
          "last_updated" TIMESTAMP,
          "record_count" integer NOT NULL DEFAULT 0,
          "is_active" boolean NOT NULL DEFAULT true,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_lists_org_type" ON "trade_compliance_screening_lists" ("organization_id", "list_type")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_lists_org_active" ON "trade_compliance_screening_lists" ("organization_id", "is_active")`,
      );
    }

    if (!(await has('trade_compliance_denied_parties'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_denied_parties" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "list_type" varchar NOT NULL,
          "name" varchar(500) NOT NULL,
          "aliases" jsonb,
          "address" text,
          "country" varchar(100),
          "id_numbers" text,
          "remarks" text,
          "raw_data" jsonb,
          "is_active" boolean NOT NULL DEFAULT true,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_parties_org_type" ON "trade_compliance_denied_parties" ("organization_id", "list_type")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_parties_org_name" ON "trade_compliance_denied_parties" ("organization_id", "name")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_parties_org_country" ON "trade_compliance_denied_parties" ("organization_id", "country")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_parties_org_active" ON "trade_compliance_denied_parties" ("organization_id", "is_active")`,
      );
    }

    if (!(await has('trade_compliance_screenings'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_screenings" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "screened_entity_type" varchar(100) NOT NULL,
          "screened_entity_id" uuid,
          "screened_name" varchar(255) NOT NULL,
          "screened_details" jsonb,
          "disposition" varchar NOT NULL DEFAULT 'pending',
          "match_score" numeric(5,2),
          "match_type" varchar,
          "matched_party_id" uuid,
          "matched_fields" jsonb,
          "resolution_notes" text,
          "resolved_by" uuid,
          "resolved_at" TIMESTAMP,
          "is_batch" boolean NOT NULL DEFAULT false,
          "batch_id" uuid,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_screen_org_disposition" ON "trade_compliance_screenings" ("organization_id", "disposition")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_screen_org_entity_type" ON "trade_compliance_screenings" ("organization_id", "screened_entity_type")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_screen_org_entity" ON "trade_compliance_screenings" ("organization_id", "screened_entity_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_screen_org_created" ON "trade_compliance_screenings" ("organization_id", "created_at")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_screen_org_batch" ON "trade_compliance_screenings" ("organization_id", "batch_id")`,
      );
    }

    if (!(await has('trade_compliance_export_classifications'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_export_classifications" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "product_name" varchar(200) NOT NULL,
          "classification" varchar NOT NULL,
          "eccn" varchar(50),
          "usml_category" varchar(50),
          "description" text,
          "controls" jsonb,
          "license_requirements" jsonb,
          "is_active" boolean NOT NULL DEFAULT true,
          "classified_by" uuid,
          "classified_at" TIMESTAMP,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_class_org_classification" ON "trade_compliance_export_classifications" ("organization_id", "classification")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_class_org_eccn" ON "trade_compliance_export_classifications" ("organization_id", "eccn")`,
      );
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_tc_class_org_product" ON "trade_compliance_export_classifications" ("organization_id", "product_name")`,
      );
    }

    if (!(await has('trade_compliance_licenses'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_licenses" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "license_number" varchar(100) NOT NULL,
          "status" varchar NOT NULL DEFAULT 'draft',
          "license_type" varchar NOT NULL,
          "description" varchar(500) NOT NULL,
          "commodity_details" jsonb NOT NULL,
          "parties" jsonb NOT NULL,
          "end_use_certificates" jsonb,
          "issue_date" TIMESTAMP,
          "expiry_date" TIMESTAMP,
          "conditions" text,
          "denial_reason" text,
          "approved_by" uuid,
          "approved_at" TIMESTAMP,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_tc_licenses_number" ON "trade_compliance_licenses" ("license_number")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_licenses_org_status" ON "trade_compliance_licenses" ("organization_id", "status")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_licenses_org_type" ON "trade_compliance_licenses" ("organization_id", "license_type")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_licenses_org_expiry" ON "trade_compliance_licenses" ("organization_id", "expiry_date")`,
      );
    }

    if (!(await has('trade_compliance_end_use_certificates'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_end_use_certificates" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "type" varchar NOT NULL,
          "certificate_number" varchar(100) NOT NULL,
          "issuing_authority" varchar(200) NOT NULL,
          "issuing_country" varchar(100) NOT NULL,
          "issue_date" TIMESTAMP NOT NULL,
          "expiry_date" TIMESTAMP NOT NULL,
          "commodity_description" text,
          "end_user_name" text,
          "end_user_address" text,
          "end_use_description" text,
          "file_path" varchar(500),
          "status" varchar NOT NULL DEFAULT 'pending_verification',
          "verification_results" jsonb,
          "verified_by" uuid,
          "verified_at" TIMESTAMP,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_cert_org_type" ON "trade_compliance_end_use_certificates" ("organization_id", "type")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_cert_org_status" ON "trade_compliance_end_use_certificates" ("organization_id", "status")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_cert_org_expiry" ON "trade_compliance_end_use_certificates" ("organization_id", "expiry_date")`,
      );
    }

    if (!(await has('trade_compliance_country_risk'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_country_risk" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "country_code" varchar(3) NOT NULL,
          "country_name" varchar(100) NOT NULL,
          "risk_level" varchar NOT NULL DEFAULT 'low',
          "sanctions_programs" jsonb,
          "is_embargoed" boolean NOT NULL DEFAULT false,
          "requires_license" boolean NOT NULL DEFAULT false,
          "restricted_parties_count" jsonb,
          "special_requirements" jsonb,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_tc_country_org_code" ON "trade_compliance_country_risk" ("organization_id", "country_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_country_org_embargo" ON "trade_compliance_country_risk" ("organization_id", "is_embargoed")`,
      );
    }

    if (!(await has('trade_compliance_audit_trail'))) {
      await queryRunner.query(`
        CREATE TABLE "trade_compliance_audit_trail" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" uuid NOT NULL,
          "entity_type" varchar(100) NOT NULL,
          "entity_id" uuid NOT NULL,
          "action" varchar(100) NOT NULL,
          "actor_user_id" uuid,
          "before_state" jsonb,
          "after_state" jsonb,
          "notes" text,
          "metadata" jsonb,
          "created_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_tc_trail_org_entity" ON "trade_compliance_audit_trail" ("organization_id", "entity_type", "entity_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_tc_trail_org_created" ON "trade_compliance_audit_trail" ("organization_id", "created_at")`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'trade_compliance_audit_trail',
      'trade_compliance_country_risk',
      'trade_compliance_end_use_certificates',
      'trade_compliance_licenses',
      'trade_compliance_export_classifications',
      'trade_compliance_screenings',
      'trade_compliance_denied_parties',
      'trade_compliance_screening_lists',
    ];
    for (const table of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
    }
  }
}
