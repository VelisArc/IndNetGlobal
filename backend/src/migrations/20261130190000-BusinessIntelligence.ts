import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class BusinessIntelligence1699999999999 implements MigrationInterface {
  name = 'BusinessIntelligence1699999999999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create bi_dashboards table
    await queryRunner.createTable(
      new Table({
        name: 'bi_dashboards',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'layout', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'widgets', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'global_filters', type: 'jsonb', isNullable: true },
          { name: 'theme', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'is_active', type: 'boolean', isNullable: false, default: true },
          { name: 'is_public', type: 'boolean', isNullable: false, default: false },
          { name: 'is_system', type: 'boolean', isNullable: false, default: false },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'settings', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'view_count', type: 'int', isNullable: false, default: 0 },
          { name: 'last_viewed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create bi_reports table
    await queryRunner.createTable(
      new Table({
        name: 'bi_reports',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'layout', type: 'jsonb', isNullable: false },
          { name: 'sections', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'parameters', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'data_sources', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'schedule', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'deliveries', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'branding', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'schedule_enabled', type: 'boolean', isNullable: false, default: false },
          { name: 'next_run_at', type: 'timestamp', isNullable: true },
          { name: 'last_run_at', type: 'timestamp', isNullable: true },
          { name: 'last_run_result', type: 'jsonb', isNullable: true },
          { name: 'run_count', type: 'int', isNullable: false, default: 0 },
          { name: 'failure_count', type: 'int', isNullable: false, default: 0 },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'settings', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create bi_datasets table
    await queryRunner.createTable(
      new Table({
        name: 'bi_datasets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'connector', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'schema', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'transformations', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'partitioning', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'caching', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'incremental', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'quality', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'lineage', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'documentation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'type', type: 'varchar', length: '50', isNullable: false, default: "'physical'" },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'is_certified', type: 'boolean', isNullable: false, default: false },
          { name: 'certified_by', type: 'uuid', isNullable: true },
          { name: 'certified_at', type: 'timestamp', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'row_count', type: 'int', isNullable: false, default: 0 },
          { name: 'size_bytes', type: 'bigint', isNullable: false, default: 0 },
          { name: 'last_refreshed_at', type: 'timestamp', isNullable: true },
          { name: 'next_refresh_at', type: 'timestamp', isNullable: true },
          { name: 'refresh_count', type: 'int', isNullable: false, default: 0 },
          { name: 'error_count', type: 'int', isNullable: false, default: 0 },
          { name: 'last_error', type: 'jsonb', isNullable: true },
          { name: 'metrics', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'bi_dashboards',
      new TableIndex({ name: 'idx_bi_dashboards_org_active', columnNames: ['organization_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'bi_dashboards',
      new TableIndex({ name: 'idx_bi_dashboards_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );

    await queryRunner.createIndex(
      'bi_reports',
      new TableIndex({ name: 'idx_bi_reports_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'bi_reports',
      new TableIndex({ name: 'idx_bi_reports_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );
    await queryRunner.createIndex(
      'bi_reports',
      new TableIndex({ name: 'idx_bi_reports_schedule_next_run', columnNames: ['schedule_enabled', 'next_run_at'] }),
    );

    await queryRunner.createIndex(
      'bi_datasets',
      new TableIndex({ name: 'idx_bi_datasets_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'bi_datasets',
      new TableIndex({ name: 'idx_bi_datasets_org_connector', columnNames: ['organization_id', 'connector'] }),
    );
    await queryRunner.createIndex(
      'bi_datasets',
      new TableIndex({ name: 'idx_bi_datasets_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );

    // Create foreign keys
    await queryRunner.createForeignKey(
      'bi_dashboards',
      new TableForeignKey({
        name: 'fk_bi_dashboards_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_dashboards',
      new TableForeignKey({
        name: 'fk_bi_dashboards_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'bi_reports',
      new TableForeignKey({
        name: 'fk_bi_reports_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_reports',
      new TableForeignKey({
        name: 'fk_bi_reports_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_reports',
      new TableForeignKey({
        name: 'fk_bi_reports_updated_by',
        columnNames: ['updated_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'bi_datasets',
      new TableForeignKey({
        name: 'fk_bi_datasets_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_datasets',
      new TableForeignKey({
        name: 'fk_bi_datasets_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_datasets',
      new TableForeignKey({
        name: 'fk_bi_datasets_updated_by',
        columnNames: ['updated_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'bi_datasets',
      new TableForeignKey({
        name: 'fk_bi_datasets_certified_by',
        columnNames: ['certified_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('bi_datasets', 'fk_bi_datasets_certified_by');
    await queryRunner.dropForeignKey('bi_datasets', 'fk_bi_datasets_updated_by');
    await queryRunner.dropForeignKey('bi_datasets', 'fk_bi_datasets_created_by');
    await queryRunner.dropForeignKey('bi_datasets', 'fk_bi_datasets_organization');

    await queryRunner.dropForeignKey('bi_reports', 'fk_bi_reports_updated_by');
    await queryRunner.dropForeignKey('bi_reports', 'fk_bi_reports_created_by');
    await queryRunner.dropForeignKey('bi_reports', 'fk_bi_reports_organization');

    await queryRunner.dropForeignKey('bi_dashboards', 'fk_bi_dashboards_created_by');
    await queryRunner.dropForeignKey('bi_dashboards', 'fk_bi_dashboards_organization');

    await queryRunner.dropIndex('bi_datasets', 'idx_bi_datasets_org_created_by');
    await queryRunner.dropIndex('bi_datasets', 'idx_bi_datasets_org_connector');
    await queryRunner.dropIndex('bi_datasets', 'idx_bi_datasets_org_status');

    await queryRunner.dropIndex('bi_reports', 'idx_bi_reports_schedule_next_run');
    await queryRunner.dropIndex('bi_reports', 'idx_bi_reports_org_created_by');
    await queryRunner.dropIndex('bi_reports', 'idx_bi_reports_org_status');

    await queryRunner.dropIndex('bi_dashboards', 'idx_bi_dashboards_org_created_by');
    await queryRunner.dropIndex('bi_dashboards', 'idx_bi_dashboards_org_active');

    await queryRunner.dropTable('bi_datasets');
    await queryRunner.dropTable('bi_reports');
    await queryRunner.dropTable('bi_dashboards');
  }
}