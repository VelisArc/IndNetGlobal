import { MigrationInterface, QueryRunner } from 'typeorm';

export class SdkGenerationTables1698880000000 implements MigrationInterface {
  name = 'SdkGenerationTables1698880000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Generated SDKs table
    await queryRunner.query(`
      CREATE TABLE "generated_sdks" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "api_id" UUID NOT NULL,
        "language" VARCHAR(50) NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT,
        "package_name" TEXT NOT NULL,
        "version" VARCHAR(50),
        "download_url" TEXT,
        "download_token" TEXT,
        "expires_at" TIMESTAMP,
        "download_count" INTEGER NOT NULL DEFAULT 0,
        "is_featured" BOOLEAN NOT NULL DEFAULT false,
        "config" JSONB,
        "created_by" TEXT,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "deleted_at" TIMESTAMP,
        CONSTRAINT "PK_generated_sdks_id" PRIMARY KEY ("id")
      )
    `);

    // SDK Templates table
    await queryRunner.query(`
      CREATE TABLE "sdk_templates" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "language" VARCHAR(50) NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "template_content" TEXT,
        "metadata" JSONB NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_by" TEXT,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_sdk_templates_id" PRIMARY KEY ("id")
      )
    `);

    // SDK Generation Configs table
    await queryRunner.query(`
      CREATE TABLE "sdk_generation_configs" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "organization_id" UUID NOT NULL,
        "api_id" UUID,
        "language" VARCHAR(50) NOT NULL,
        "config" JSONB NOT NULL,
        "created_by" TEXT,
        "created_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_sdk_generation_configs_id" PRIMARY KEY ("id")
      )
    `);

    // Indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_generated_sdks_organization_id" ON "generated_sdks" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_generated_sdks_language" ON "generated_sdks" ("language")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_generated_sdks_download_token" ON "generated_sdks" ("download_token")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_generated_sdks_api_id" ON "generated_sdks" ("api_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sdk_generation_configs_organization_id" ON "sdk_generation_configs" ("organization_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sdk_generation_configs_api_id" ON "sdk_generation_configs" ("api_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_sdk_templates_language" ON "sdk_templates" ("language")
    `);

    // Insert default templates
    await queryRunner.query(`
      INSERT INTO "sdk_templates" ("id", "language", "name", "description", "template_content", "metadata", "is_active", "created_by", "created_at", "updated_at")
      VALUES 
        ('00000000-0000-0000-0000-000000000001', 'javascript', 'JavaScript SDK Template', 'Template for JavaScript SDK generation', '{}', '{}', true, 'system', NOW(), NOW()),
        ('00000000-0000-0000-0000-000000000002', 'typescript', 'TypeScript SDK Template', 'Template for TypeScript SDK generation', '{}', '{}', true, 'system', NOW(), NOW()),
        ('00000000-0000-0000-0000-000000000003', 'python', 'Python SDK Template', 'Template for Python SDK generation', '{}', '{}', true, 'system', NOW(), NOW())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "sdk_generation_configs"`);
    await queryRunner.query(`DROP TABLE "sdk_templates"`);
    await queryRunner.query(`DROP TABLE "generated_sdks"`);
  }
}