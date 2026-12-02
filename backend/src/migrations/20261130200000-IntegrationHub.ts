import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class IntegrationHub1699999999999 implements MigrationInterface {
  name = 'IntegrationHub1699999999999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create integration_connectors table
    await queryRunner.createTable(
      new Table({
        name: 'integration_connectors',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '100', isNullable: false },
          { name: 'category', type: 'varchar', length: '50', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'auth', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'endpoints', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'field_mappings', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'transformation_rules', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'sync_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'rate_limiting', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'error_handling', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'monitoring', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'webhooks', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'test_results', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'sync_count', type: 'int', isNullable: false, default: 0 },
          { name: 'success_count', type: 'int', isNullable: false, default: 0 },
          { name: 'error_count', type: 'int', isNullable: false, default: 0 },
          { name: 'last_sync_at', type: 'timestamp', isNullable: true },
          { name: 'last_success_at', type: 'timestamp', isNullable: true },
          { name: 'last_error_at', type: 'timestamp', isNullable: true },
          { name: 'last_error', type: 'jsonb', isNullable: true },
          { name: 'metrics', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create integration_sync_logs table
    await queryRunner.createTable(
      new Table({
        name: 'integration_sync_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'connector_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false },
          { name: 'trigger', type: 'varchar', length: '50', isNullable: false },
          { name: 'direction', type: 'varchar', length: '50', isNullable: false },
          { name: 'started_at', type: 'timestamp', isNullable: false },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'duration', type: 'int', isNullable: false, default: 0 },
          { name: 'records_processed', type: 'int', isNullable: false, default: 0 },
          { name: 'records_created', type: 'int', isNullable: false, default: 0 },
          { name: 'records_updated', type: 'int', isNullable: false, default: 0 },
          { name: 'records_deleted', type: 'int', isNullable: false, default: 0 },
          { name: 'records_skipped', type: 'int', isNullable: false, default: 0 },
          { name: 'records_failed', type: 'int', isNullable: false, default: 0 },
          { name: 'errors', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'warnings', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'integration_connectors',
      new TableIndex({ name: 'idx_integration_connectors_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'integration_connectors',
      new TableIndex({ name: 'idx_integration_connectors_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'integration_connectors',
      new TableIndex({ name: 'idx_integration_connectors_org_category', columnNames: ['organization_id', 'category'] }),
    );
    await queryRunner.createIndex(
      'integration_connectors',
      new TableIndex({ name: 'idx_integration_connectors_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );

    await queryRunner.createIndex(
      'integration_sync_logs',
      new TableIndex({ name: 'idx_integration_sync_logs_connector', columnNames: ['connector_id'] }),
    );
    await queryRunner.createIndex(
      'integration_sync_logs',
      new TableIndex({ name: 'idx_integration_sync_logs_org_started', columnNames: ['organization_id', 'started_at'] }),
    );
    await queryRunner.createIndex(
      'integration_sync_logs',
      new TableIndex({ name: 'idx_integration_sync_logs_status', columnNames: ['status'] }),
    );

    // Create foreign keys
    await queryRunner.createForeignKey(
      'integration_connectors',
      new TableForeignKey({
        name: 'fk_integration_connectors_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'integration_connectors',
      new TableForeignKey({
        name: 'fk_integration_connectors_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'integration_connectors',
      new TableForeignKey({
        name: 'fk_integration_connectors_updated_by',
        columnNames: ['updated_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'integration_sync_logs',
      new TableForeignKey({
        name: 'fk_integration_sync_logs_connector',
        columnNames: ['connector_id'],
        referencedTableName: 'integration_connectors',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'integration_sync_logs',
      new TableForeignKey({
        name: 'fk_integration_sync_logs_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('integration_sync_logs', 'fk_integration_sync_logs_organization');
    await queryRunner.dropForeignKey('integration_sync_logs', 'fk_integration_sync_logs_connector');

    await queryRunner.dropForeignKey('integration_connectors', 'fk_integration_connectors_updated_by');
    await queryRunner.dropForeignKey('integration_connectors', 'fk_integration_connectors_created_by');
    await queryRunner.dropForeignKey('integration_connectors', 'fk_integration_connectors_organization');

    await queryRunner.dropIndex('integration_sync_logs', 'idx_integration_sync_logs_status');
    await queryRunner.dropIndex('integration_sync_logs', 'idx_integration_sync_logs_org_started');
    await queryRunner.dropIndex('integration_sync_logs', 'idx_integration_sync_logs_connector');

    await queryRunner.dropIndex('integration_connectors', 'idx_integration_connectors_org_created_by');
    await queryRunner.dropIndex('integration_connectors', 'idx_integration_connectors_org_category');
    await queryRunner.dropIndex('integration_connectors', 'idx_integration_connectors_org_type');
    await queryRunner.dropIndex('integration_connectors', 'idx_integration_connectors_org_status');

    await queryRunner.dropTable('integration_sync_logs');
    await queryRunner.dropTable('integration_connectors');
  }
}