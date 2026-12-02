import { MigrationInterface, QueryRunner, Table, TableIndex, TableCheck } from 'typeorm';

/** Additive, reversible PostgreSQL schema for masking policies and token vault. */
export class DataProtection20261218020000 implements MigrationInterface {
  name = 'DataProtection20261218020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'masking_policies',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'field_name', type: 'varchar', length: '255', isNullable: false },
          { name: 'pii_kind', type: 'varchar', length: '20', isNullable: false },
          { name: 'strategy', type: 'varchar', length: '20', isNullable: false },
          { name: 'version', type: 'int', default: 1 },
          { name: 'enabled', type: 'boolean', default: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('masking_policies', [
      new TableIndex({ name: 'UQ_masking_policies_field', columnNames: ['organization_id', 'field_name'], isUnique: true }),
      new TableIndex({ name: 'IDX_masking_policies_enabled', columnNames: ['organization_id', 'enabled'] }),
    ]);
    await queryRunner.createCheckConstraint(
      'masking_policies',
      new TableCheck({
        name: 'CHK_masking_policies_strategy',
        expression: "\"strategy\" IN ('mask','tokenize','redact')",
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'token_mappings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'token', type: 'varchar', length: '80', isNullable: false },
          { name: 'fingerprint', type: 'varchar', length: '64', isNullable: false },
          { name: 'encrypted_value', type: 'text', isNullable: false },
          { name: 'iv', type: 'varchar', length: '32', isNullable: false },
          { name: 'auth_tag', type: 'varchar', length: '32', isNullable: false },
          { name: 'policy_id', type: 'uuid', isNullable: true },
          { name: 'version', type: 'int', default: 1 },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('token_mappings', [
      new TableIndex({ name: 'UQ_token_mappings_token', columnNames: ['organization_id', 'token'], isUnique: true }),
      new TableIndex({ name: 'IDX_token_mappings_fingerprint', columnNames: ['organization_id', 'fingerprint'] }),
    ]);

    await queryRunner.createTable(
      new Table({
        name: 'masking_runs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'records_processed', type: 'int', default: 0 },
          { name: 'fields_protected', type: 'int', default: 0 },
          { name: 'tokens_created', type: 'int', default: 0 },
          { name: 'created_by', type: 'varchar', length: '64', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'masking_runs',
      new TableIndex({ name: 'IDX_masking_runs_org_created', columnNames: ['organization_id', 'created_at'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'protection_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'action', type: 'varchar', length: '80', isNullable: false },
          { name: 'actor_user_id', type: 'varchar', length: '64', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'protection_events',
      new TableIndex({ name: 'IDX_protection_events_org_created', columnNames: ['organization_id', 'created_at'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('protection_events', true);
    await queryRunner.dropTable('masking_runs', true);
    await queryRunner.dropTable('token_mappings', true);
    await queryRunner.dropTable('masking_policies', true);
  }
}
