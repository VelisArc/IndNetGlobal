import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableIndex,
  TableCheck,
} from 'typeorm';

/** Additive, reversible PostgreSQL schema for the cost-allocation engine. */
export class CostAllocation20261218000000 implements MigrationInterface {
  name = 'CostAllocation20261218000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'cost_pools',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'period_key', type: 'varchar', length: '20', isNullable: false },
          {
            name: 'total_amount', type: 'decimal', precision: 18, scale: 2,
            isNullable: false, default: 0,
          },
          { name: 'currency', type: 'varchar', length: '8', default: "'INR'" },
          {
            name: 'status', type: 'enum',
            enum: ['draft', 'allocated', 'posted', 'cancelled'],
            default: "'draft'",
          },
          { name: 'frequency', type: 'varchar', length: '20', default: "'monthly'" },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('cost_pools', [
      new TableIndex({ name: 'IDX_cost_pools_org_period', columnNames: ['organization_id', 'period_key'] }),
      new TableIndex({ name: 'IDX_cost_pools_org_status', columnNames: ['organization_id', 'status'] }),
      new TableIndex({ name: 'IDX_cost_pools_org_code', columnNames: ['organization_id', 'code'], isUnique: true }),
    ]);
    await queryRunner.createCheckConstraint(
      'cost_pools',
      new TableCheck({ name: 'CHK_cost_pools_amount', expression: '"total_amount" >= 0' }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'cost_allocation_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'pool_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'driver_mode', type: 'varchar', length: '20', isNullable: false },
          { name: 'source_type', type: 'varchar', length: '40', isNullable: false },
          { name: 'priority', type: 'int', default: 100 },
          { name: 'enabled', type: 'boolean', default: true },
          { name: 'config', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'cost_allocation_rules',
      new TableIndex({ name: 'IDX_cost_rules_org_pool', columnNames: ['organization_id', 'pool_id'] }),
    );
    await queryRunner.createCheckConstraint(
      'cost_allocation_rules',
      new TableCheck({
        name: 'CHK_cost_rules_driver',
        expression: "\"driver_mode\" IN ('equal','quantity','value','usage','weight')",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'cost_allocation_runs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'pool_id', type: 'uuid', isNullable: false },
          { name: 'rule_id', type: 'uuid', isNullable: true },
          { name: 'period_key', type: 'varchar', length: '20', isNullable: false },
          {
            name: 'status', type: 'enum',
            enum: ['draft', 'approved', 'posted', 'void'],
            default: "'draft'",
          },
          { name: 'total_amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'allocated_amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'residual', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'allocation_hash', type: 'varchar', length: '16', isNullable: false },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'posted_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('cost_allocation_runs', [
      new TableIndex({ name: 'IDX_cost_runs_org_pool', columnNames: ['organization_id', 'pool_id'] }),
      new TableIndex({ name: 'IDX_cost_runs_org_status', columnNames: ['organization_id', 'status'] }),
    ]);

    await queryRunner.createTable(
      new Table({
        name: 'cost_allocation_lines',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'run_id', type: 'uuid', isNullable: false },
          { name: 'target_type', type: 'varchar', length: '40', default: "'cost_center'" },
          { name: 'target_id', type: 'varchar', length: '64', isNullable: false },
          { name: 'target_label', type: 'varchar', length: '255', isNullable: true },
          { name: 'driver_value', type: 'decimal', precision: 18, scale: 4, default: 0 },
          { name: 'share_bps', type: 'int', default: 0 },
          { name: 'amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'currency', type: 'varchar', length: '8', default: "'INR'" },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('cost_allocation_lines', [
      new TableIndex({ name: 'IDX_cost_lines_org_run', columnNames: ['organization_id', 'run_id'] }),
      new TableIndex({ name: 'IDX_cost_lines_org_target', columnNames: ['organization_id', 'target_id'] }),
    ]);
    await queryRunner.createCheckConstraint(
      'cost_allocation_lines',
      new TableCheck({ name: 'CHK_cost_lines_amount', expression: '"amount" >= 0' }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'cost_center_budgets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'center_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'center_name', type: 'varchar', length: '255', isNullable: true },
          { name: 'period_key', type: 'varchar', length: '20', isNullable: false },
          { name: 'budget_amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'actual_amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'currency', type: 'varchar', length: '8', default: "'INR'" },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'cost_center_budgets',
      new TableIndex({
        name: 'UQ_cost_budgets_org_center_period',
        columnNames: ['organization_id', 'center_code', 'period_key'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'cost_allocation_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'pool_id', type: 'uuid', isNullable: true },
          { name: 'run_id', type: 'uuid', isNullable: true },
          { name: 'action', type: 'varchar', length: '80', isNullable: false },
          { name: 'actor_user_id', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'cost_allocation_events',
      new TableIndex({ name: 'IDX_cost_events_org_run', columnNames: ['organization_id', 'run_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('cost_allocation_events', true);
    await queryRunner.dropTable('cost_center_budgets', true);
    await queryRunner.dropTable('cost_allocation_lines', true);
    await queryRunner.dropTable('cost_allocation_runs', true);
    await queryRunner.dropTable('cost_allocation_rules', true);
    await queryRunner.dropTable('cost_pools', true);
  }
}
