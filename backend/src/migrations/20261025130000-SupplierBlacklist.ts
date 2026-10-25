import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Per-organisation supplier blocklist. The previous implementation toggled a
 * global flag on the supplier profile, letting any tenant hide a supplier from
 * the whole marketplace.
 */
export class SupplierBlacklist20261025130000 implements MigrationInterface {
  name = 'SupplierBlacklist20261025130000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('procurement_supplier_blacklists')) return;
    await queryRunner.query(`
      CREATE TABLE "procurement_supplier_blacklists" (
        "id" uuid NOT NULL,
        "organization_id" uuid NOT NULL,
        "supplier_profile_id" uuid NOT NULL,
        "reason" text,
        "created_by" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_procurement_supplier_blacklists" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_supplier_blacklist_org_supplier" ON "procurement_supplier_blacklists" ("organization_id", "supplier_profile_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_blacklist_org" ON "procurement_supplier_blacklists" ("organization_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('procurement_supplier_blacklists'))) return;
    await queryRunner.query(
      `DROP TABLE "procurement_supplier_blacklists"`,
    );
  }
}
