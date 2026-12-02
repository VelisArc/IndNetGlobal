import { MigrationInterface, QueryRunner } from 'typeorm';

export class ComplianceManagementMigration20270103000001 implements MigrationInterface {
  name = 'ComplianceManagementMigration20270103000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Compliance Requirements
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "compliance_requirements" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "code" varchar(200) NOT NULL,
        "title" varchar(500) NOT NULL,
        "description" text NOT NULL,
        "regulation_type" varchar(50) NOT NULL,
        "regulation_reference" varchar(100),
        "status" varchar(50) NOT NULL DEFAULT 'draft',
        "compliance_criteria" jsonb NOT NULL DEFAULT '{}',
        "affected_processes" jsonb NOT NULL DEFAULT '[]',
        "evidence_requirements" jsonb NOT NULL DEFAULT '{}',
        "effective_date" TIMESTAMP,
        "review_due_date" TIMESTAMP,
        "next_review_date" TIMESTAMP,
        "owner_id" uuid,
        "owner_name" varchar(200) NOT NULL DEFAULT '',
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_requirements_org" ON "compliance_requirements" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_requirements_status" ON "compliance_requirements" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_requirements_regulation" ON "compliance_requirements" ("regulation_type")
    `);

    // Compliance Assessments
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "compliance_assessments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "compliance_requirement_id" uuid NOT NULL,
        "requirement_code" varchar(200) NOT NULL,
        "title" varchar(500) NOT NULL,
        "status" varchar(50) NOT NULL DEFAULT 'not_started',
        "risk_level" varchar(50) NOT NULL DEFAULT 'low',
        "assessment_date" TIMESTAMP,
        "due_date" TIMESTAMP,
        "assessed_by_name" varchar(200) NOT NULL DEFAULT '',
        "findings" jsonb NOT NULL DEFAULT '{}',
        "evidence_documents" jsonb NOT NULL DEFAULT '[]',
        "conclusion" text NOT NULL DEFAULT '',
        "corrective_actions" jsonb NOT NULL DEFAULT '{}',
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "version" integer NOT NULL DEFAULT 1,
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_assessments_org_status" ON "compliance_assessments" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_assessments_requirement" ON "compliance_assessments" ("compliance_requirement_id")
    `);

    // Compliance Violations
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "compliance_violations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "code" varchar(200) NOT NULL,
        "title" varchar(500) NOT NULL,
        "description" text NOT NULL,
        "severity" varchar(50) NOT NULL DEFAULT 'major',
        "status" varchar(50) NOT NULL DEFAULT 'open',
        "detected_date" TIMESTAMP,
        "report_date" TIMESTAMP,
        "reported_by_id" uuid,
        "reported_by_name" varchar(200) NOT NULL DEFAULT '',
        "affected_areas" jsonb NOT NULL DEFAULT '{}',
        "owner_id" uuid,
        "owner_name" varchar(200) NOT NULL DEFAULT '',
        "investigation_report" text NOT NULL DEFAULT '',
        "root_cause" text NOT NULL DEFAULT '',
        "corrective_action" text NOT NULL DEFAULT '',
        "resolution_date" TIMESTAMP,
        "evidence_documents" jsonb NOT NULL DEFAULT '[]',
        "related_assessments" jsonb NOT NULL DEFAULT '{}',
        "related_incidents" jsonb NOT NULL DEFAULT '{}',
        "related_capas" jsonb NOT NULL DEFAULT '{}',
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_violations_org_status" ON "compliance_violations" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_violations_severity" ON "compliance_violations" ("severity")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_violations_created" ON "compliance_violations" ("organization_id", "created_at")
    `);

    // Compliance Policies
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "compliance_policies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "code" varchar(200) NOT NULL,
        "title" varchar(500) NOT NULL,
        "content" text NOT NULL,
        "category" varchar(50) NOT NULL,
        "status" varchar(50) NOT NULL DEFAULT 'draft',
        "effective_date" TIMESTAMP,
        "review_due_date" TIMESTAMP,
        "next_review_date" TIMESTAMP,
        "owner_id" uuid,
        "owner_name" varchar(200) NOT NULL DEFAULT '',
        "version" varchar(100) NOT NULL DEFAULT '1',
        "approval_workflow" jsonb NOT NULL DEFAULT '{}',
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_policies_org" ON "compliance_policies" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_policies_category" ON "compliance_policies" ("category")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compliance_policies_version" ON "compliance_policies" ("organization_id", "version")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "compliance_policies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "compliance_violations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "compliance_assessments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "compliance_requirements"`);
  }
}