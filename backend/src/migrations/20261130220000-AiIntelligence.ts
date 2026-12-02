import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class AiIntelligence1699999999999 implements MigrationInterface {
  name = 'AiIntelligence1699999999999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create ai_models table
    await queryRunner.createTable(
      new Table({
        name: 'ai_models',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', isNullable: false },
          { name: 'provider', type: 'varchar', length: '50', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'model_id', type: 'varchar', length: '255', isNullable: true },
          { name: 'version', type: 'varchar', length: '255', isNullable: true },
          { name: 'config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'hyperparameters', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'training_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'deployment', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'monitoring', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'pricing', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'limits', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'evaluation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'inference_count', type: 'int', isNullable: false, default: 0 },
          { name: 'tokens_processed', type: 'bigint', isNullable: false, default: 0 },
          { name: 'error_count', type: 'int', isNullable: false, default: 0 },
          { name: 'last_inference_at', type: 'timestamp', isNullable: true },
          { name: 'deployed_at', type: 'timestamp', isNullable: true },
          { name: 'last_error', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create ai_inference_logs table
    await queryRunner.createTable(
      new Table({
        name: 'ai_inference_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'request_id', type: 'varchar', length: '255', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: true },
          { name: 'input', type: 'jsonb', isNullable: false },
          { name: 'output', type: 'jsonb', isNullable: true },
          { name: 'tokens', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'latency', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'status', type: 'varchar', length: '50', isNullable: false },
          { name: 'error', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create ai_experiments table
    await queryRunner.createTable(
      new Table({
        name: 'ai_experiments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'pending'" },
          { name: 'config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'results', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'artifacts', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create ai_prompts table
    await queryRunner.createTable(
      new Table({
        name: 'ai_prompts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'template', type: 'text', isNullable: false },
          { name: 'variables', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'version', type: 'int', isNullable: false, default: 1 },
          { name: 'is_active', type: 'boolean', isNullable: false, default: true },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'category', type: 'varchar', length: '100', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'examples', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'evaluation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create ai_agents table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agents',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'prompt_id', type: 'uuid', isNullable: true },
          { name: 'tools', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'memory', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'planning', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'reasoning', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'guardrails', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'ai_models',
      new TableIndex({ name: 'idx_ai_models_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'ai_models',
      new TableIndex({ name: 'idx_ai_models_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'ai_models',
      new TableIndex({ name: 'idx_ai_models_org_provider', columnNames: ['organization_id', 'provider'] }),
    );
    await queryRunner.createIndex(
      'ai_models',
      new TableIndex({ name: 'idx_ai_models_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );

    await queryRunner.createIndex(
      'ai_inference_logs',
      new TableIndex({ name: 'idx_ai_inference_logs_model', columnNames: ['model_id'] }),
    );
    await queryRunner.createIndex(
      'ai_inference_logs',
      new TableIndex({ name: 'idx_ai_inference_logs_org_created', columnNames: ['organization_id', 'created_at'] }),
    );
    await queryRunner.createIndex(
      'ai_inference_logs',
      new TableIndex({ name: 'idx_ai_inference_logs_request', columnNames: ['request_id'] }),
    );

    await queryRunner.createIndex(
      'ai_experiments',
      new TableIndex({ name: 'idx_ai_experiments_model', columnNames: ['model_id'] }),
    );
    await queryRunner.createIndex(
      'ai_experiments',
      new TableIndex({ name: 'idx_ai_experiments_org_status', columnNames: ['organization_id', 'status'] }),
    );

    await queryRunner.createIndex(
      'ai_prompts',
      new TableIndex({ name: 'idx_ai_prompts_org_active', columnNames: ['organization_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'ai_prompts',
      new TableIndex({ name: 'idx_ai_prompts_org_category', columnNames: ['organization_id', 'category'] }),
    );

    await queryRunner.createIndex(
      'ai_agents',
      new TableIndex({ name: 'idx_ai_agents_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'ai_agents',
      new TableIndex({ name: 'idx_ai_agents_model', columnNames: ['model_id'] }),
    );

    // Create foreign keys
    await queryRunner.createForeignKey(
      'ai_models',
      new TableForeignKey({
        name: 'fk_ai_models_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_models',
      new TableForeignKey({
        name: 'fk_ai_models_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_models',
      new TableForeignKey({
        name: 'fk_ai_models_updated_by',
        columnNames: ['updated_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_inference_logs',
      new TableForeignKey({
        name: 'fk_ai_inference_logs_model',
        columnNames: ['model_id'],
        referencedTableName: 'ai_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_inference_logs',
      new TableForeignKey({
        name: 'fk_ai_inference_logs_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_inference_logs',
      new TableForeignKey({
        name: 'fk_ai_inference_logs_user',
        columnNames: ['user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_experiments',
      new TableForeignKey({
        name: 'fk_ai_experiments_model',
        columnNames: ['model_id'],
        referencedTableName: 'ai_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_experiments',
      new TableForeignKey({
        name: 'fk_ai_experiments_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_experiments',
      new TableForeignKey({
        name: 'fk_ai_experiments_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_prompts',
      new TableForeignKey({
        name: 'fk_ai_prompts_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_prompts',
      new TableForeignKey({
        name: 'fk_ai_prompts_model',
        columnNames: ['model_id'],
        referencedTableName: 'ai_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_prompts',
      new TableForeignKey({
        name: 'fk_ai_prompts_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agents',
      new TableForeignKey({
        name: 'fk_ai_agents_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_agents',
      new TableForeignKey({
        name: 'fk_ai_agents_model',
        columnNames: ['model_id'],
        referencedTableName: 'ai_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_agents',
      new TableForeignKey({
        name: 'fk_ai_agents_prompt',
        columnNames: ['prompt_id'],
        referencedTableName: 'ai_prompts',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'ai_agents',
      new TableForeignKey({
        name: 'fk_ai_agents_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('ai_agents', 'fk_ai_agents_created_by');
    await queryRunner.dropForeignKey('ai_agents', 'fk_ai_agents_prompt');
    await queryRunner.dropForeignKey('ai_agents', 'fk_ai_agents_model');
    await queryRunner.dropForeignKey('ai_agents', 'fk_ai_agents_organization');

    await queryRunner.dropForeignKey('ai_prompts', 'fk_ai_prompts_created_by');
    await queryRunner.dropForeignKey('ai_prompts', 'fk_ai_prompts_model');
    await queryRunner.dropForeignKey('ai_prompts', 'fk_ai_prompts_organization');

    await queryRunner.dropForeignKey('ai_experiments', 'fk_ai_experiments_created_by');
    await queryRunner.dropForeignKey('ai_experiments', 'fk_ai_experiments_organization');
    await queryRunner.dropForeignKey('ai_experiments', 'fk_ai_experiments_model');

    await queryRunner.dropForeignKey('ai_inference_logs', 'fk_ai_inference_logs_user');
    await queryRunner.dropForeignKey('ai_inference_logs', 'fk_ai_inference_logs_organization');
    await queryRunner.dropForeignKey('ai_inference_logs', 'fk_ai_inference_logs_model');

    await queryRunner.dropForeignKey('ai_models', 'fk_ai_models_updated_by');
    await queryRunner.dropForeignKey('ai_models', 'fk_ai_models_created_by');
    await queryRunner.dropForeignKey('ai_models', 'fk_ai_models_organization');

    await queryRunner.dropIndex('ai_agents', 'idx_ai_agents_model');
    await queryRunner.dropIndex('ai_agents', 'idx_ai_agents_org_status');

    await queryRunner.dropIndex('ai_prompts', 'idx_ai_prompts_org_category');
    await queryRunner.dropIndex('ai_prompts', 'idx_ai_prompts_org_active');

    await queryRunner.dropIndex('ai_experiments', 'idx_ai_experiments_org_status');
    await queryRunner.dropIndex('ai_experiments', 'idx_ai_experiments_model');

    await queryRunner.dropIndex('ai_inference_logs', 'idx_ai_inference_logs_request');
    await queryRunner.dropIndex('ai_inference_logs', 'idx_ai_inference_logs_org_created');
    await queryRunner.dropIndex('ai_inference_logs', 'idx_ai_inference_logs_model');

    await queryRunner.dropIndex('ai_models', 'idx_ai_models_org_created_by');
    await queryRunner.dropIndex('ai_models', 'idx_ai_models_org_provider');
    await queryRunner.dropIndex('ai_models', 'idx_ai_models_org_type');
    await queryRunner.dropIndex('ai_models', 'idx_ai_models_org_status');

    await queryRunner.dropTable('ai_agents');
    await queryRunner.dropTable('ai_prompts');
    await queryRunner.dropTable('ai_experiments');
    await queryRunner.dropTable('ai_inference_logs');
    await queryRunner.dropTable('ai_models');
  }
}