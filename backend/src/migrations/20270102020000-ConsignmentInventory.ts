import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Consignment Inventory Management.
 *
 * Additive, idempotent migration for PostgreSQL. Creates consignment
 * agreements, stock, consumption events and settlements so a supplier can
 * retain title to stock until it is consumed by the consignee. Safe to
 * re-run; never drops or renames existing objects.
 */
export class ConsignmentInventory20270102020000 implements MigrationInterface {
  name = 'ConsignmentInventory20270102020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidDefault = isPostgres ? 'gen_random_uuid()' : '(lower(hex(randomblob(16))))';

    // ==================== consignment_agreement ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consignment_agreement" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "agreement_code" varchar(40) NOT NULL,
        "supplier_id" varchar(100),
        "supplier_name" varchar(100),
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "terms" text DEFAULT '',
        "min_stock_value" decimal(18,2) NOT NULL DEFAULT 0,
        "reorder_trigger_value" decimal(18,2) NOT NULL DEFAULT 0,
        "effective_from" timestamptz,
        "effective_to" timestamptz,
        "signed_at" timestamptz,
        "notes" text DEFAULT '',
        "created_by" uuid,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_agreement_status" CHECK ("status" IN ('draft','active','suspended','expired','terminated'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_agreement_org_status" ON "consignment_agreement" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_agreement_org_supplier" ON "consignment_agreement" ("organization_id", "supplier_id")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_consignment_agreement_code" ON "consignment_agreement" ("organization_id", "agreement_code")`);

    // ==================== consignment_stock ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consignment_stock" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "agreement_id" uuid NOT NULL,
        "sku" varchar(100) NOT NULL,
        "sku_name" varchar(200),
        "location" varchar(100),
        "quantity" decimal(18,3) NOT NULL DEFAULT 0,
        "unit_cost" decimal(18,2) NOT NULL DEFAULT 0,
        "min_quantity" decimal(18,2) NOT NULL DEFAULT 0,
        "reorder_quantity" decimal(18,2) NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'on_hand',
        "received_at" timestamptz,
        "notes" text DEFAULT '',
        "created_by" uuid,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_consignment_stock_agreement" FOREIGN KEY ("agreement_id") REFERENCES "consignment_agreement"("id") ON DELETE CASCADE,
        CONSTRAINT "chk_stock_status" CHECK ("status" IN ('on_hand','consumed','returned','damaged'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_stock_org_status" ON "consignment_stock" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_stock_org_sku" ON "consignment_stock" ("organization_id", "sku")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_stock_agreement" ON "consignment_stock" ("agreement_id")`);

    // ==================== consignment_consumption ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consignment_consumption" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "consignment_stock_id" uuid NOT NULL,
        "sku" varchar(100),
        "quantity" decimal(18,3) NOT NULL DEFAULT 0,
        "unit_price" decimal(18,2) NOT NULL DEFAULT 0,
        "tax_rate" decimal(18,2) NOT NULL DEFAULT 0,
        "consumed_at" timestamptz,
        "reference" text DEFAULT '',
        "notes" text DEFAULT '',
        "settled" boolean NOT NULL DEFAULT false,
        "created_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_consignment_consumption_stock" FOREIGN KEY ("consignment_stock_id") REFERENCES "consignment_stock"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_consumption_org_date" ON "consignment_consumption" ("organization_id", "consumed_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_consumption_stock" ON "consignment_consumption" ("consignment_stock_id")`);

    // ==================== consignment_settlement ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consignment_settlement" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "settlement_code" varchar(40) NOT NULL,
        "supplier_id" varchar(100),
        "status" varchar(20) NOT NULL DEFAULT 'draft',
        "period_start" timestamptz,
        "period_end" timestamptz,
        "consumed_quantity" decimal(18,2) NOT NULL DEFAULT 0,
        "unit_price" decimal(18,2) NOT NULL DEFAULT 0,
        "gross_amount" decimal(18,2) NOT NULL DEFAULT 0,
        "tax_amount" decimal(18,2) NOT NULL DEFAULT 0,
        "net_amount" decimal(18,2) NOT NULL DEFAULT 0,
        "line_count" integer NOT NULL DEFAULT 0,
        "notes" text DEFAULT '',
        "created_by" uuid,
        "approved_at" timestamptz,
        "paid_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_settlement_status" CHECK ("status" IN ('draft','submitted','approved','paid','voided'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_settlement_org_status" ON "consignment_settlement" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consignment_settlement_org_period" ON "consignment_settlement" ("organization_id", "period_start", "period_end")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_consignment_settlement_code" ON "consignment_settlement" ("organization_id", "settlement_code")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "consignment_settlement"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "consignment_consumption"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "consignment_stock"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "consignment_agreement"`);
  }
}
