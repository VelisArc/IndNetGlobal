import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hazardous Materials / Dangerous Goods management.
 *
 * Additive, idempotent migration for PostgreSQL. Creates the dangerous goods
 * register, SDS library, shipping declarations, class incompatibility rules
 * and warehouse storage zones. Safe to re-run; never drops or renames
 * existing objects.
 */
export class HazmatManagement20270102000000 implements MigrationInterface {
  name = 'HazmatManagement20270102000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidDefault = isPostgres ? 'gen_random_uuid()' : '(lower(hex(randomblob(16))))';

    // ==================== hazmat_register ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hazmat_register" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "un_number" varchar(4) NOT NULL,
        "proper_shipping_name" varchar(200) NOT NULL,
        "hazmat_class" varchar(10) NOT NULL,
        "division" varchar(10),
        "packing_group" varchar(3) NOT NULL,
        "labels" text[] DEFAULT '{}',
        "emergency_phone" varchar(100),
        "handling_instructions" text DEFAULT '',
        "status" varchar(20) NOT NULL DEFAULT 'active',
        "notes" text DEFAULT '',
        "created_by" uuid,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_register_org_status" ON "hazmat_register" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_register_un" ON "hazmat_register" ("un_number")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hazmat_register_un_psn" ON "hazmat_register" ("organization_id", "un_number", "proper_shipping_name")`);

    // ==================== hazmat_sds ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hazmat_sds" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "register_id" uuid NOT NULL,
        "title" varchar(200) NOT NULL,
        "manufacturer" varchar(100),
        "version" text DEFAULT '',
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "document_url" text DEFAULT '',
        "page_count" integer NOT NULL DEFAULT 0,
        "effective_from" timestamptz,
        "effective_to" timestamptz,
        "created_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_sds_register" FOREIGN KEY ("register_id") REFERENCES "hazmat_register"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_sds_org_register" ON "hazmat_sds" ("organization_id", "register_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_sds_register_status" ON "hazmat_sds" ("register_id", "status")`);

    // ==================== hazmat_declaration ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hazmat_declaration" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "declaration_code" varchar(40) NOT NULL,
        "consignment_reference" varchar(100),
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "transport_mode" varchar(20) NOT NULL,
        "items" jsonb DEFAULT '[]',
        "total_quantity_kg" decimal(18,3) NOT NULL DEFAULT 0,
        "emergency_response_instructions" text DEFAULT '',
        "notes" text DEFAULT '',
        "created_by" uuid,
        "submitted_at" timestamptz,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_declaration_status" CHECK ("status" IN ('draft','submitted','accepted','rejected')),
        CONSTRAINT "chk_declaration_mode" CHECK ("transport_mode" IN ('road','rail','sea','air'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_declaration_org_status" ON "hazmat_declaration" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_declaration_org_created" ON "hazmat_declaration" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hazmat_declaration_code" ON "hazmat_declaration" ("organization_id", "declaration_code")`);

    // ==================== hazmat_incompatibility ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hazmat_incompatibility" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "class_a" varchar(10) NOT NULL,
        "class_b" varchar(10) NOT NULL,
        "transport_mode" varchar(20) NOT NULL,
        "min_segregation_distance_meters" integer NOT NULL,
        "reason" text DEFAULT '',
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_incompatibility_mode" CHECK ("transport_mode" IN ('road','rail','sea','air'))
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hazmat_incompatibility_pair" ON "hazmat_incompatibility" ("class_a", "class_b", "transport_mode")`);

    // ==================== hazmat_storage_zone ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hazmat_storage_zone" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "zone_code" varchar(40) NOT NULL,
        "zone_type" varchar(40) NOT NULL,
        "allowed_classes" text[] DEFAULT '{}',
        "prohibited_classes" text[] DEFAULT '{}',
        "max_quantity_kg" integer,
        "description" text DEFAULT '',
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_storage_zone_type" CHECK ("zone_type" IN ('general','flammable','corrosive','toxic','oxidizer','restricted'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_hazmat_storage_zone_org" ON "hazmat_storage_zone" ("organization_id", "zone_code")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hazmat_storage_zone_org_code" ON "hazmat_storage_zone" ("organization_id", "zone_code")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "hazmat_storage_zone"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hazmat_incompatibility"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hazmat_declaration"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hazmat_sds"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hazmat_register"`);
  }
}
