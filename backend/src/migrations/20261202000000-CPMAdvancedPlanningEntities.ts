import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class CPMAdvancedPlanningEntities1698888000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create MRP Plans table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_mrp_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'plan_type', type: 'varchar', length: '50' },
          { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
          { name: 'parent_plan_id', type: 'uuid', isNullable: true },
          { name: 'created_by', type: 'uuid' },
          { name: 'total_material_cost', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'total_capacity_hours', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'total_labor_hours', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'constraints', type: 'json', isNullable: true },
          { name: 'description', type: 'varchar', length: '500', isNullable: true },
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

    await queryRunner.createIndex(
      'cpm_mrp_plans',
      new TableIndex({
        name: 'IDX_cpm_mrp_plans_org_status',
        columnNames: ['organization_id', 'status'],
      }),
    );

    // Create Production Schedules table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_production_schedules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'item_id', type: 'uuid', isNullable: false },
          { name: 'sku', type: 'varchar', length: '100' },
          { name: 'item_name', type: 'varchar', length: '300', isNullable: true },
          { name: 'status', type: 'varchar', length: '50', default: "'scheduled'" },
          { name: 'scheduled_start', type: 'timestamp' },
          { name: 'scheduled_end', type: 'timestamp' },
          { name: 'actual_start', type: 'timestamp', isNullable: true },
          { name: 'actual_end', type: 'timestamp', isNullable: true },
          { name: 'planned_quantity', type: 'decimal', precision: 15, scale: 4 },
          { name: 'produced_quantity', type: 'decimal', precision: 15, scale: 4, isNullable: true },
          { name: 'yield_target', type: 'decimal', precision: 5, scale: 2, default: 98.5 },
          { name: 'setup_time', type: 'integer', default: 30 },
          { name: 'run_time', type: 'integer', default: 0 },
          { name: 'teardown_time', type: 'integer', default: 15 },
          { name: 'total_time', type: 'integer', default: 0 },
          { name: 'machine_id', type: 'varchar', length: '100' },
          { name: 'workcenter_id', type: 'varchar', length: '100', isNullable: true },
          { name: 'priority', type: 'varchar', length: '50', default: "'normal'" },
          { name: 'lot_size', type: 'decimal', precision: 15, scale: 4, isNullable: true },
          { name: 'bottleneck_step', type: 'varchar', length: '100', isNullable: true },
          { name: 'operation_sequence', type: 'varchar', length: '50', isNullable: true },
          { name: 'routing_id', type: 'varchar', length: '100', isNullable: true },
          { name: 'parent_job_id', type: 'varchar', length: '100', isNullable: true },
          { name: 'constraints', type: 'json', isNullable: true },
          { name: 'dependencies', type: 'simple-array', isNullable: true },
          { name: 'progress', type: 'decimal', precision: 5, scale: 2, default: 0 },
          { name: 'efficiency', type: 'decimal', precision: 5, scale: 2, default: 0 },
          { name: 'scrap_rate', type: 'decimal', precision: 5, scale: 2, default: 0 },
          { name: 'estimated_cost', type: 'decimal', precision: 14, scale: 4, default: 0 },
          { name: 'actual_cost', type: 'decimal', precision: 14, scale: 4, isNullable: true },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'created_by', type: 'uuid' },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'cpm_production_schedules',
      new TableIndex({
        name: 'IDX_cpm_schedules_org_item',
        columnNames: ['organization_id', 'item_id'],
      }),
    );

    await queryRunner.createIndex(
      'cpm_production_schedules',
      new TableIndex({
        name: 'IDX_cpm_schedules_status',
        columnNames: ['organization_id', 'status'],
      }),
    );

    // Create Capacity Plans table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_capacity_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'resource_id', type: 'varchar', length: '50' },
          { name: 'resource_type', type: 'varchar', length: '50' },
          { name: 'resource_name', type: 'varchar', length: '200' },
          { name: 'status', type: 'varchar', length: '50' },
          { name: 'period_start', type: 'timestamp' },
          { name: 'period_end', type: 'timestamp' },
          { name: 'capacity_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'used_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'available_hours', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'utilization_rate', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'efficiency_percent', type: 'decimal', precision: 5, scale: 2, default: 0 },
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

    await queryRunner.createIndex(
      'cpm_capacity_plans',
      new TableIndex({
        name: 'IDX_cpm_capacity_org_resource',
        columnNames: ['organization_id', 'resource_id'],
      }),
    );

    // Create Demand Plans table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_demand_plans',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'item_id', type: 'uuid' },
          { name: 'sku', type: 'varchar', length: '100' },
          { name: 'item_name', type: 'varchar', length: '300', isNullable: true },
          { name: 'status', type: 'varchar', length: '50', default: "'planned'" },
          { name: 'source', type: 'varchar', length: '50' },
          { name: 'source_reference_id', type: 'uuid', isNullable: true },
          { name: 'promised_date', type: 'timestamp' },
          { name: 'quantity', type: 'decimal' },
          { name: 'unit_price', type: 'decimal', precision: 10, scale: 4, default: 0 },
          { name: 'extended_price', type: 'decimal', precision: 14, scale: 4, default: 0 },
          { name: 'customer_id', type: 'uuid', isNullable: true },
          { name: 'customer_name', type: 'varchar', length: '200', isNullable: true },
          { name: 'sales_order_id', type: 'uuid', isNullable: true },
          { name: 'po_id', type: 'uuid', isNullable: true },
          { name: 'rfq_id', type: 'uuid', isNullable: true },
          { name: 'confidence', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'fill_rate_target', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'attributes', type: 'json', isNullable: true },
          { name: 'notes', type: 'varchar', length: '1000', isNullable: true },
          { name: 'commitment_status', type: 'decimal', precision: 5, scale: 2, default: 100 },
          { name: 'committed_at', type: 'timestamp', isNullable: true },
          { name: 'released_at', type: 'timestamp', isNullable: true },
          { name: 'shipped_at', type: 'timestamp', isNullable: true },
          { name: 'delivered_at', type: 'timestamp', isNullable: true },
          { name: 'created_by', type: 'uuid' },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'cpm_demand_plans',
      new TableIndex({
        name: 'IDX_cpm_demand_org_sku',
        columnNames: ['organization_id', 'sku'],
      }),
    );

    // Create BOM Lines table
    await queryRunner.createTable(
      new Table({
        name: 'cpm_bom_lines',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'parent_item_id', type: 'uuid' },
          { name: 'parent_sku', type: 'varchar', length: '100' },
          { name: 'parent_name', type: 'varchar', length: '300' },
          { name: 'component_item_id', type: 'uuid' },
          { name: 'component_sku', type: 'varchar', length: '100' },
          { name: 'component_name', type: 'varchar', length: '300' },
          { name: 'quantity', type: 'decimal' },
          { name: 'uom_code', type: 'varchar', length: '10' },
          { name: 'lead_time', type: 'integer' },
          { name: 'sort_order', type: 'integer' },
          { name: 'created_by', type: 'uuid' },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'cpm_bom_lines',
      new TableIndex({
        name: 'IDX_cpm_bom_parent',
        columnNames: ['organization_id', 'parent_item_id'],
      }),
    );

    // Create foreign key constraints
    await queryRunner.createForeignKey(
      'cpm_mrp_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'iam_organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_production_schedules',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'iam_organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_capacity_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'iam_organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_demand_plans',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'iam_organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'cpm_bom_lines',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'iam_organizations',
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('cpm_bom_lines');
    await queryRunner.dropTable('cpm_demand_plans');
    await queryRunner.dropTable('cpm_capacity_plans');
    await queryRunner.dropTable('cpm_production_schedules');
    await queryRunner.dropTable('cpm_mrp_plans');
  }
}