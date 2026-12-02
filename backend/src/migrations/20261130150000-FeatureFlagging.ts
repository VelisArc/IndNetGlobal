import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class FeatureFlagging20261130150000 implements MigrationInterface {
  name = 'FeatureFlagging20261130150000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create feature_flag_environments table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_environments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', default: "'custom'", isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'is_active', type: 'boolean', default: true, isNullable: false },
          { name: 'flag_count', type: 'int', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_environments',
      new TableIndex({ name: 'IDX_feature_flag_environments_org_key', columnNames: ['organization_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'feature_flag_environments',
      new TableIndex({ name: 'IDX_feature_flag_environments_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create feature_flags table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flags',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'project_id', type: 'uuid', isNullable: true },
          { name: 'key', type: 'varchar', length: '255', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', default: "'boolean'", isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'draft'", isNullable: false },
          { name: 'default_value', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'targeting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'tags', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'evaluation_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'unique_user_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'last_evaluated_at', type: 'timestamptz', isNullable: true },
          { name: 'activated_at', type: 'timestamptz', isNullable: true },
          { name: 'archived_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flags',
      new TableIndex({ name: 'IDX_feature_flags_org_key', columnNames: ['organization_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'feature_flags',
      new TableIndex({ name: 'IDX_feature_flags_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'feature_flags',
      new TableIndex({ name: 'IDX_feature_flags_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'feature_flags',
      new TableIndex({ name: 'IDX_feature_flags_project', columnNames: ['project_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flags',
      new TableIndex({ name: 'IDX_feature_flags_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create feature_flag_variants table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_variants',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'flag_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'value', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'weight', type: 'decimal', precision: 5, scale: 2, default: 0, isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'evaluation_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'unique_user_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_variants',
      new TableIndex({ name: 'IDX_feature_flag_variants_flag_key', columnNames: ['flag_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'feature_flag_variants',
      new TableIndex({ name: 'IDX_feature_flag_variants_flag', columnNames: ['flag_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_variants',
      new TableIndex({ name: 'IDX_feature_flag_variants_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_variants',
      new TableForeignKey({
        name: 'FK_feature_flag_variants_flag',
        columnNames: ['flag_id'],
        referencedTableName: 'feature_flags',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create feature_flag_rules table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'flag_id', type: 'uuid', isNullable: false },
          { name: 'variant_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'conditions', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'match_type', type: 'varchar', length: '50', default: "'all'", isNullable: false },
          { name: 'priority', type: 'int', default: 0, isNullable: false },
          { name: 'is_active', type: 'boolean', default: true, isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_rules',
      new TableIndex({ name: 'IDX_feature_flag_rules_flag_priority', columnNames: ['flag_id', 'priority'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_rules',
      new TableIndex({ name: 'IDX_feature_flag_rules_flag', columnNames: ['flag_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_rules',
      new TableIndex({ name: 'IDX_feature_flag_rules_variant', columnNames: ['variant_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_rules',
      new TableIndex({ name: 'IDX_feature_flag_rules_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_rules',
      new TableForeignKey({
        name: 'FK_feature_flag_rules_flag',
        columnNames: ['flag_id'],
        referencedTableName: 'feature_flags',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_rules',
      new TableForeignKey({
        name: 'FK_feature_flag_rules_variant',
        columnNames: ['variant_id'],
        referencedTableName: 'feature_flag_variants',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create feature_flag_evaluations table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_evaluations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'flag_id', type: 'uuid', isNullable: false },
          { name: 'variant_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'environment_id', type: 'uuid', isNullable: true },
          { name: 'user_id', type: 'varchar', length: '255', isNullable: false },
          { name: 'session_id', type: 'varchar', length: '255', isNullable: true },
          { name: 'context', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'matched_rules', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'result', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'timestamp', type: 'timestamptz', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_evaluations',
      new TableIndex({ name: 'IDX_feature_flag_evaluations_flag_user_env', columnNames: ['flag_id', 'user_id', 'environment_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_evaluations',
      new TableIndex({ name: 'IDX_feature_flag_evaluations_flag_timestamp', columnNames: ['flag_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_evaluations',
      new TableIndex({ name: 'IDX_feature_flag_evaluations_variant_timestamp', columnNames: ['variant_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_evaluations',
      new TableIndex({ name: 'IDX_feature_flag_evaluations_timestamp', columnNames: ['timestamp'] }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_evaluations',
      new TableForeignKey({
        name: 'FK_feature_flag_evaluations_flag',
        columnNames: ['flag_id'],
        referencedTableName: 'feature_flags',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_evaluations',
      new TableForeignKey({
        name: 'FK_feature_flag_evaluations_variant',
        columnNames: ['variant_id'],
        referencedTableName: 'feature_flag_variants',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_evaluations',
      new TableForeignKey({
        name: 'FK_feature_flag_evaluations_environment',
        columnNames: ['environment_id'],
        referencedTableName: 'feature_flag_environments',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create feature_flag_segments table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_segments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'flag_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'conditions', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'user_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_segments',
      new TableIndex({ name: 'IDX_feature_flag_segments_flag_key', columnNames: ['flag_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'feature_flag_segments',
      new TableIndex({ name: 'IDX_feature_flag_segments_flag', columnNames: ['flag_id'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_segments',
      new TableIndex({ name: 'IDX_feature_flag_segments_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_segments',
      new TableForeignKey({
        name: 'FK_feature_flag_segments_flag',
        columnNames: ['flag_id'],
        referencedTableName: 'feature_flags',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create feature_flag_audits table
    await queryRunner.createTable(
      new Table({
        name: 'feature_flag_audits',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'flag_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: true },
          { name: 'action', type: 'varchar', length: '100', isNullable: false },
          { name: 'old_value', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'new_value', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'timestamp', type: 'timestamptz', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'feature_flag_audits',
      new TableIndex({ name: 'IDX_feature_flag_audits_flag_timestamp', columnNames: ['flag_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'feature_flag_audits',
      new TableIndex({ name: 'IDX_feature_flag_audits_org_timestamp', columnNames: ['organization_id', 'timestamp'] }),
    );

    await queryRunner.createForeignKey(
      'feature_flag_audits',
      new TableForeignKey({
        name: 'FK_feature_flag_audits_flag',
        columnNames: ['flag_id'],
        referencedTableName: 'feature_flags',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('feature_flag_audits');
    await queryRunner.dropTable('feature_flag_segments');
    await queryRunner.dropTable('feature_flag_evaluations');
    await queryRunner.dropTable('feature_flag_rules');
    await queryRunner.dropTable('feature_flag_variants');
    await queryRunner.dropTable('feature_flags');
    await queryRunner.dropTable('feature_flag_environments');
  }
}