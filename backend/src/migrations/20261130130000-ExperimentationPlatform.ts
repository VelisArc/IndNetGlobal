import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class ExperimentationPlatform20261130130000 implements MigrationInterface {
  name = 'ExperimentationPlatform20261130130000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create experiments table
    await queryRunner.createTable(
      new Table({
        name: 'experiments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', default: "'ab_test'", isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'draft'", isNullable: false },
          { name: 'hypothesis', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'targeting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'traffic_type', type: 'varchar', length: '50', default: "'percentage'", isNullable: false },
          { name: 'traffic_allocation', type: 'decimal', precision: 5, scale: 2, default: 100, isNullable: false },
          { name: 'assignment_algorithm', type: 'varchar', length: '50', default: "'deterministic'", isNullable: false },
          { name: 'assignment_config', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'scheduling', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'tags', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'participant_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_rate', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'results', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'statistical_significance', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'started_at', type: 'timestamptz', isNullable: true },
          { name: 'ended_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiments',
      new TableIndex({ name: 'IDX_experiments_org_key', columnNames: ['organization_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'experiments',
      new TableIndex({ name: 'IDX_experiments_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'experiments',
      new TableIndex({ name: 'IDX_experiments_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'experiments',
      new TableIndex({ name: 'IDX_experiments_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create experiment_variants table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_variants',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'weight', type: 'decimal', precision: 5, scale: 2, default: 0, isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'payload', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'is_control', type: 'boolean', default: false, isNullable: false },
          { name: 'participant_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_rate', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'total_revenue', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'avg_revenue_per_user', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'metrics', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'statistical_results', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_variants',
      new TableIndex({ name: 'IDX_experiment_variants_exp_key', columnNames: ['experiment_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'experiment_variants',
      new TableIndex({ name: 'IDX_experiment_variants_exp_control', columnNames: ['experiment_id', 'is_control'] }),
    );
    await queryRunner.createIndex(
      'experiment_variants',
      new TableIndex({ name: 'IDX_experiment_variants_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_variants',
      new TableForeignKey({
        name: 'FK_experiment_variants_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create experiment_assignments table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_assignments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'variant_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'varchar', length: '255', isNullable: false },
          { name: 'session_id', type: 'varchar', length: '255', isNullable: true },
          { name: 'context', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'attributes', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'assigned_at', type: 'timestamptz', isNullable: false },
          { name: 'converted_at', type: 'timestamptz', isNullable: true },
          { name: 'conversion_data', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'revenue', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_assignments',
      new TableIndex({ name: 'IDX_experiment_assignments_exp_user', columnNames: ['experiment_id', 'user_id'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'experiment_assignments',
      new TableIndex({ name: 'IDX_experiment_assignments_variant_user', columnNames: ['variant_id', 'user_id'] }),
    );
    await queryRunner.createIndex(
      'experiment_assignments',
      new TableIndex({ name: 'IDX_experiment_assignments_exp_assigned', columnNames: ['experiment_id', 'assigned_at'] }),
    );
    await queryRunner.createIndex(
      'experiment_assignments',
      new TableIndex({ name: 'IDX_experiment_assignments_variant_assigned', columnNames: ['variant_id', 'assigned_at'] }),
    );
    await queryRunner.createIndex(
      'experiment_assignments',
      new TableIndex({ name: 'IDX_experiment_assignments_converted', columnNames: ['converted_at'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_assignments',
      new TableForeignKey({
        name: 'FK_experiment_assignments_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'experiment_assignments',
      new TableForeignKey({
        name: 'FK_experiment_assignments_variant',
        columnNames: ['variant_id'],
        referencedTableName: 'experiment_variants',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create experiment_events table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'variant_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'varchar', length: '255', isNullable: false },
          { name: 'session_id', type: 'varchar', length: '255', isNullable: true },
          { name: 'event_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'event_data', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'value', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'context', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'timestamp', type: 'timestamptz', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_events',
      new TableIndex({ name: 'IDX_experiment_events_exp_user_type', columnNames: ['experiment_id', 'user_id', 'event_type'] }),
    );
    await queryRunner.createIndex(
      'experiment_events',
      new TableIndex({ name: 'IDX_experiment_events_exp_timestamp', columnNames: ['experiment_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'experiment_events',
      new TableIndex({ name: 'IDX_experiment_events_variant_timestamp', columnNames: ['variant_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'experiment_events',
      new TableIndex({ name: 'IDX_experiment_events_timestamp', columnNames: ['timestamp'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_events',
      new TableForeignKey({
        name: 'FK_experiment_events_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'experiment_events',
      new TableForeignKey({
        name: 'FK_experiment_events_variant',
        columnNames: ['variant_id'],
        referencedTableName: 'experiment_variants',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create experiment_segments table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_segments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'conditions', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'participant_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_rate', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_segments',
      new TableIndex({ name: 'IDX_experiment_segments_exp_key', columnNames: ['experiment_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'experiment_segments',
      new TableIndex({ name: 'IDX_experiment_segments_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_segments',
      new TableForeignKey({
        name: 'FK_experiment_segments_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create experiment_goals table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_goals',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', default: "'conversion'", isNullable: false },
          { name: 'definition', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'is_primary', type: 'boolean', default: true, isNullable: false },
          { name: 'aggregation', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'minimum_detectable_effect', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'results', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_goals',
      new TableIndex({ name: 'IDX_experiment_goals_exp_key', columnNames: ['experiment_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'experiment_goals',
      new TableIndex({ name: 'IDX_experiment_goals_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_goals',
      new TableForeignKey({
        name: 'FK_experiment_goals_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create experiment_analytics table
    await queryRunner.createTable(
      new Table({
        name: 'experiment_analytics',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'experiment_id', type: 'uuid', isNullable: false },
          { name: 'variant_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'participants', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversions', type: 'bigint', default: 0, isNullable: false },
          { name: 'conversion_rate', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'total_revenue', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'avg_revenue_per_user', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'goal_metrics', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'segment_metrics', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'statistical_results', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'experiment_analytics',
      new TableIndex({ name: 'IDX_experiment_analytics_exp_date', columnNames: ['experiment_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'experiment_analytics',
      new TableIndex({ name: 'IDX_experiment_analytics_variant_date', columnNames: ['variant_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'experiment_analytics',
      new TableIndex({ name: 'IDX_experiment_analytics_org_date', columnNames: ['organization_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'experiment_analytics',
      new TableIndex({ name: 'IDX_experiment_analytics_exp_variant_date', columnNames: ['experiment_id', 'variant_id', 'date'] }),
    );

    await queryRunner.createForeignKey(
      'experiment_analytics',
      new TableForeignKey({
        name: 'FK_experiment_analytics_experiment',
        columnNames: ['experiment_id'],
        referencedTableName: 'experiments',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'experiment_analytics',
      new TableForeignKey({
        name: 'FK_experiment_analytics_variant',
        columnNames: ['variant_id'],
        referencedTableName: 'experiment_variants',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('experiment_analytics');
    await queryRunner.dropTable('experiment_goals');
    await queryRunner.dropTable('experiment_segments');
    await queryRunner.dropTable('experiment_events');
    await queryRunner.dropTable('experiment_assignments');
    await queryRunner.dropTable('experiment_variants');
    await queryRunner.dropTable('experiments');
  }
}