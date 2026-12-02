import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * MRP Planning schema.
 *
 * Seven additive tenant-scoped tables: the planning item master, the
 * multi-level bill of materials, independent demand, immutable calculation
 * runs, the netted requirement output, releasable planned orders and an
 * append-only event log.
 */
export class MrpPlanning20261202010000 implements MigrationInterface {
  name = 'MrpPlanning20261202010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = async (table: string): Promise<boolean> => {
      const rows = await queryRunner.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1`,
        [table],
      );
      return rows.length > 0;
    };

    if (!(await has('mrp_items'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_items" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "item_code" varchar(60) NOT NULL,
          "description" varchar(240) NOT NULL,
          "lead_time_days" integer NOT NULL DEFAULT 0,
          "safety_stock" numeric(16,4) NOT NULL DEFAULT 0,
          "on_hand_qty" numeric(16,4) NOT NULL DEFAULT 0,
          "lot_rule" varchar(10) NOT NULL DEFAULT 'l4l',
          "fixed_order_qty" numeric(16,4) NOT NULL DEFAULT 0,
          "eoq_qty" numeric(16,4) NOT NULL DEFAULT 0,
          "moq" numeric(16,4) NOT NULL DEFAULT 0,
          "unit_cost" numeric(16,4) NOT NULL DEFAULT 0,
          "annual_demand" numeric(16,2) NOT NULL DEFAULT 0,
          "ordering_cost" numeric(12,2) NOT NULL DEFAULT 0,
          "holding_cost_per_unit_year" numeric(12,4) NOT NULL DEFAULT 0,
          "active" boolean NOT NULL DEFAULT true,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_items_org" ON "mrp_items" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_mrp_items_org_code" ON "mrp_items" ("organization_id", "item_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_items_org_active" ON "mrp_items" ("organization_id", "active")`,
      );
    }

    if (!(await has('mrp_boms'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_boms" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "parent_item_code" varchar(60) NOT NULL,
          "component_item_code" varchar(60) NOT NULL,
          "qty_per" numeric(16,4) NOT NULL,
          "scrap_pct" numeric(6,3) NOT NULL DEFAULT 0,
          "revision" varchar(20) NOT NULL DEFAULT 'A',
          "active" boolean NOT NULL DEFAULT true,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_boms_org" ON "mrp_boms" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_boms_org_parent" ON "mrp_boms" ("organization_id", "parent_item_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_boms_org_component" ON "mrp_boms" ("organization_id", "component_item_code")`,
      );
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_mrp_boms_org_unique" ON "mrp_boms" ("organization_id", "parent_item_code", "component_item_code", "revision")`,
      );
    }

    if (!(await has('mrp_demands'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_demands" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "source" varchar(20) NOT NULL,
          "ref_number" varchar(60) NOT NULL,
          "item_code" varchar(60) NOT NULL,
          "qty" numeric(16,4) NOT NULL,
          "due_date" TIMESTAMP NOT NULL,
          "priority" integer NOT NULL DEFAULT 5,
          "status" varchar(20) NOT NULL DEFAULT 'open',
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_demands_org" ON "mrp_demands" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_demands_org_item" ON "mrp_demands" ("organization_id", "item_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_demands_org_status" ON "mrp_demands" ("organization_id", "status")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_demands_org_due" ON "mrp_demands" ("organization_id", "due_date")`,
      );
    }

    if (!(await has('mrp_runs'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_runs" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "run_number" varchar(30) NOT NULL,
          "horizon_days" integer NOT NULL DEFAULT 90,
          "status" varchar(20) NOT NULL DEFAULT 'calculated',
          "requirement_count" integer NOT NULL DEFAULT 0,
          "planned_order_count" integer NOT NULL DEFAULT 0,
          "warning_count" integer NOT NULL DEFAULT 0,
          "bom_cycle_count" integer NOT NULL DEFAULT 0,
          "calculated_at" TIMESTAMPTZ,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_runs_org" ON "mrp_runs" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE UNIQUE INDEX "idx_mrp_runs_org_number" ON "mrp_runs" ("organization_id", "run_number")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_runs_org_status" ON "mrp_runs" ("organization_id", "status")`,
      );
    }

    if (!(await has('mrp_requirements'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_requirements" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "run_id" uuid NOT NULL,
          "item_code" varchar(60) NOT NULL,
          "due_date" TIMESTAMP NOT NULL,
          "gross_qty" numeric(16,4) NOT NULL,
          "on_hand_applied" numeric(16,4) NOT NULL DEFAULT 0,
          "scheduled_receipts" numeric(16,4) NOT NULL DEFAULT 0,
          "net_qty" numeric(16,4) NOT NULL DEFAULT 0,
          "planned_order_qty" numeric(16,4) NOT NULL DEFAULT 0,
          "pegged_demand" text,
          "warning" text,
          "created_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_req_org" ON "mrp_requirements" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_req_org_run" ON "mrp_requirements" ("organization_id", "run_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_req_org_run_item" ON "mrp_requirements" ("organization_id", "run_id", "item_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_req_org_item_due" ON "mrp_requirements" ("organization_id", "item_code", "due_date")`,
      );
    }

    if (!(await has('mrp_planned_orders'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_planned_orders" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "run_id" uuid NOT NULL,
          "requirement_id" uuid,
          "item_code" varchar(60) NOT NULL,
          "qty" numeric(16,4) NOT NULL,
          "order_date" TIMESTAMP NOT NULL,
          "due_date" TIMESTAMP NOT NULL,
          "lot_rule" varchar(10) NOT NULL DEFAULT 'l4l',
          "status" varchar(20) NOT NULL DEFAULT 'planned',
          "released_po_ref" varchar(60),
          "released_at" TIMESTAMPTZ,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_po_org" ON "mrp_planned_orders" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_po_org_run" ON "mrp_planned_orders" ("organization_id", "run_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_po_org_item" ON "mrp_planned_orders" ("organization_id", "item_code")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_po_org_status" ON "mrp_planned_orders" ("organization_id", "status")`,
      );
    }

    if (!(await has('mrp_events'))) {
      await queryRunner.query(`
        CREATE TABLE "mrp_events" (
          "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
          "organization_id" varchar(100) NOT NULL,
          "run_id" uuid,
          "action" varchar(80) NOT NULL,
          "detail" text,
          "actor_id" varchar(100),
          "created_at" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_events_org" ON "mrp_events" ("organization_id")`,
      );
      await queryRunner.query(
        `CREATE INDEX "idx_mrp_events_org_run" ON "mrp_events" ("organization_id", "run_id")`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'mrp_events',
      'mrp_planned_orders',
      'mrp_requirements',
      'mrp_runs',
      'mrp_demands',
      'mrp_boms',
      'mrp_items',
    ];
    for (const table of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}" CASCADE`);
    }
  }
}
