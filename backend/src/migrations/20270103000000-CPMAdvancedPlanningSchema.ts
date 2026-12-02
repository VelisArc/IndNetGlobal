import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableIndex,
  TableForeignKey,
  TableCheck,
  Index,
} from 'typeorm';

export class CPMAdvancedPlanningSchema1672674000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // CPM MRP Plans Table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_mrp_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'plan_type', type: 'varchar', length: 50, isNullable: false },
          { name: 'status', type: 'varchar', length: 50, default: "'pending'" },
          { name: 'parent_plan_id', type: 'uuid', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'total_material_cost', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'total_capacity_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'total_labor_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'constraints', type: 'json', isNullable: true },
          { name: 'description', type: 'varchar', length: 500, isNullable: true },
          { name: 'started_at', type: 'timestamp', isNullable: true },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'results', type: 'json', isNullable: true },
          { name: 'error_details', type: 'json', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_mrp_plans_org_status',
        tableNames: ['cpm_mrp_plans'],
        columnNames: ['organization_id', 'status'],
      }),
    );

    await queryRunner.createCheckConstraint(
      'cpm_mrp_plans',
      "plan_type IN ('material_requirements','capacity_requirements','sales_forecast')",
    );

    await queryRunner.createCheckConstraint(
      'cpm_mrp_plans',
      "status IN ('pending','in_progress','completed','failed')",
    );

    // CPM Production Schedules Table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_production_schedules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'item_id', type: 'uuid', isNullable: false },
          { name: 'sku', type: 'varchar', length: 100, isNullable: false },
          { name: 'item_name', type: 'varchar', length: 300, isNullable: false },
          { name: 'status', type: 'varchar', length: 50, default: "'scheduled'" },
          { name: 'scheduled_start', type: 'varchar', length: 20, isNullable: false },
          { name: 'scheduled_end', type: 'varchar', length: 20, isNullable: false },
          { name: 'actual_start', type: 'varchar', length: 20, isNullable: true },
          { name: 'actual_end', type: 'varchar', length: 20, isNullable: true },
          { name: 'planned_quantity', type: 'varchar', length: 20, isNullable: true },
          { name: 'produced_quantity', type: 'varchar', length: 20, isNullable: true },
          { name: 'yield_target', type: 'varchar', length: 20, default: "'98.5'" },
          { name: 'setup_time', type: 'varchar', length: 20, default: '30' },
          { name: 'run_time', type: 'varchar', length: 20, default: '0' },
          { name: 'teardown_time', type: 'varchar', length: 20, default: '15' },
          { name: 'total_time', type: 'varchar', length: 20, default: '0' },
          { name: 'machine_id', type: 'varchar', length: 20, default: "'default-machine'" },
          { name: 'workcenter_id', type: 'varchar', length: 20, default: "'default-workcenter'" },
          { name: 'priority', type: 'varchar', length: 50, default: "'normal'" },
          { name: 'lot_size', type: 'varchar', length: 100, isNullable: true },
          { name: 'bottleneck_step', type: 'varchar', length: 50, isNullable: true },
          { name: 'operation_sequence', type: 'varchar', length: 50, default: "'1'" },
          { name: 'routing_id', type: 'varchar', length: 50, default: "'default-routing'" },
          { name: 'parent_job_id', type: 'varchar', length: 100, default: "''" },
          { name: 'constraints', type: 'varchar', length: 1000, isNullable: true },
          { name: 'dependencies', type: 'simple-array', isNullable: true },
          { name: 'progress', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'efficiency', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'scrap_rate', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'estimated_cost', type: 'decimal', precision: 14, scale: 4, default: 0 },
          { name: 'actual_cost', type: 'decimal', precision: 14, scale: 4, isNullable: true },
          { name: 'notes', type: 'varchar', length: 1000, isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_schedules_org_item',
        tableNames: ['cpm_production_schedules'],
        columnNames: ['organization_id', 'item_id'],
      }),
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_schedules_status',
        tableNames: ['cpm_production_schedules'],
        columnNames: ['organization_id', 'status'],
      }),
    );

    // CPM Capacity Plans Table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_capacity_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'resource_id', type: 'varchar', length: 50, isNullable: false },
          { name: 'resource_type', type: 'varchar', length: 50, isNullable: false },
          { name: 'resource_name', type: 'varchar', length: 200, isNullable: false },
          { name: 'status', type: 'varchar', length: 50, default: "'available'" },
          { name: 'period_start', type: 'timestamp', isNullable: false },
          { name: 'period_end', type: 'timestamp', isNullable: false },
          { name: 'capacity_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'used_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'available_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'utilization_rate', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'efficiency_percent', type: 'decimal', precision: 10, scale: 4, default: 100 },
          { name: 'constraints', type: 'json', isNullable: true },
          { name: 'breakdowns', type: 'json', isNullable: true },
          { name: 'next_maintenance_date', type: 'timestamp', isNullable: true },
          { name: 'planned_downtime_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'unplanned_downtime_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'cost_per_hour', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'total_cost', type: 'decimal', precision: 14, scale: 4, default: 0 },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_capacity_org_resource',
        tableNames: ['cpm_capacity_plans'],
        columnNames: ['organization_id', 'resource_id'],
      }),
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_capacity_date_range',
        tableNames: ['cpm_capacity_plans'],
        columnNames: ['organization_id', 'period_start', 'period_end'],
      }),
    );

    await queryRunner.createCheckConstraint(
      'cpm_capacity_plans',
      "resource_type IN ('machine','labor','floor_space','energy','raw_material')",
    );

    // CPM Demand Plans Table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_demand_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'item_id', type: 'uuid', isNullable: false },
          { name: 'sku', type: 'varchar', length: 100, isNullable: false },
          { name: 'item_name', type: 'varchar', length: 300, isNullable: false },
          { name: 'status', type: 'varchar', length: 50, default: "'planned'" },
          { name: 'source', type: 'varchar', length: 50, isNullable: false },
          { name: 'source_reference_id', type: 'varchar', length: 100, isNullable: true },
          { name: 'promised_date', type: 'timestamp', isNullable: false },
          { name: 'quantity', type: 'decimal', isNullable: false },
          { name: 'unit_price', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'extended_price', type: 'decimal', precision: 14, scale: 4, default: 0 },
          { name: 'customer_id', type: 'varchar', length: 100, isNullable: true },
          { name: 'customer_name', type: 'varchar', length: 200, isNullable: true },
          { name: 'sales_order_id', type: 'varchar', length: 100, isNullable: true },
          { name: 'po_id', type: 'varchar', length: 100, isNullable: true },
          { name: 'rfq_id', type: 'varchar', length: 100, isNullable: true },
          { name: 'confidence', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'fill_rate_target', type: 'decimal', precision: 5, scale: 2, default: 98 },
          { name: 'attributes', type: 'json', isNullable: true },
          { name: 'notes', type: 'varchar', length: 1000, isNullable: true },
          { name: 'commitment_status', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'committed_at', type: 'timestamp', isNullable: true },
          { name: 'released_at', type: 'timestamp', isNullable: true },
          { name: 'shipped_at', type: 'timestamp', isNullable: true },
          { name: 'delivered_at', type: 'timestamp', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_demand_org_sku',
        tableNames: ['cpm_demand_plans'],
        columnNames: ['organization_id', 'sku'],
      }),
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_demand_date_range',
        tableNames: ['cpm_demand_plans'],
        columnNames: ['organization_id', 'promise_date'],
      }),
    );

    await queryRunner.createCheckConstraint(
      'cpm_demand_plans',
      "status IN ('planned','buffered','committed','released','expailed')",
    );

    await queryRunner.createCheckConstraint(
      'cpm_demand_plans',
      "source IN ('forecast','sales_order','rfq','campaign','promotion','manual')",
    );

    // CPM BOM Lines Table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_bom_lines',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'parent_item_id', type: 'uuid', isNullable: false },
          { name: 'parent_sku', type: 'varchar', length: 100, isNullable: false },
          { name: 'parent_name', type: 'varchar', length: 300, isNullable: false },
          { name: 'component_item_id', type: 'uuid', isNullable: false },
          { name: 'component_sku', type: 'varchar', length: 100, isNullable: false },
          { name: 'component_name', type: 'varchar', length: 300, isNullable: false },
          { name: 'line_type', type: 'varchar', length: 50, default: "'standard'" },
          { name: 'quantity', type: 'decimal', precision: 10, scale: 4, default: 1 },
          { name: 'unit_of_measure', type: 'decimal', precision: 10, scale: 4, default: 1 },
          { name: 'uom_code', type: 'varchar', length: 50, isNullable: true },
          { name: 'scrap_allowance', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'yield_rate', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'lead_time', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'supplier_id', type: 'varchar', length: 500, isNullable: true },
          { name: 'supplier_name', type: 'varchar', length: 200, isNullable: true },
          { name: 'substitution_priority', type: 'varchar', length: 50, isNullable: true },
          { name: 'alternative_items', type: 'simple-array', isNullable: true },
          { name: 'fixed_cost', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'variable_cost', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'routing_operation', type: 'varchar', length: 500, isNullable: true },
          { name: 'setup_minutes', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'run_minutes', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'teardown_minutes', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'constraints', type: 'json', isNullable: true },
          { name: 'quality_target', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'compliance_required', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'sort_order', type: 'int', default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'effective_from', type: 'timestamp', isNullable: true },
          { name: 'effective_to', type: 'timestamp', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_bom_lines_parent',
        tableNames: ['cpm_bom_lines'],
        columnNames: ['parent_item_id'],
      }),
    );

    await queryRunner.createTableIndex(
      new TableIndex({
        name: 'IDX_cpm_bom_lines_component',
        tableNames: ['cpm_bom_lines'],
        columnNames: ['component_item_id'],
      }),
    );

    // Add foreign key constraints
    await queryRunner.createForeignKey(
      'cpm_mrp_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_production_schedules',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_capacity_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_demand_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_bom_lines',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    console.log('CPM Advanced Planning Schema Migration completed');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('cpm_bom_lines');
    await queryRunner.dropTable('cpm_demand_plans');
    await queryRunner.dropTable('cpm_capacity_plans');
    await queryRunner.dropTable('cpm_production_schedules');
    await queryRunner.dropTable('cpm_mrp_plans');
  }
}