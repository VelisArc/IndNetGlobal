import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class AiAgentMarketplace20261130150000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ai_agent_templates table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_templates',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'name', type: 'varchar', length: '200' },
          { name: 'slug', type: 'varchar', length: '100', isUnique: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'long_description', type: 'text', isNullable: true },
          {
            name: 'category',
            type: 'enum',
            enum: ['procurement', 'supply_chain', 'finance', 'hr', 'customer_service', 'marketing', 'sales', 'operations', 'compliance', 'security', 'data_analysis', 'automation', 'integration', 'custom'],
            default: "'custom'",
          },
          { name: 'tags', type: 'jsonb', default: '[]' },
          { name: 'metadata', type: 'jsonb', default: '{}' },
          {
            name: 'pricing_model',
            type: 'enum',
            enum: ['free', 'subscription', 'usage_based', 'one_time', 'freemium'],
            default: "'free'",
          },
          { name: 'price', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'subscription_price', type: 'decimal', precision: 10, scale: 2, isNullable: true },
          { name: 'pricing_tiers', type: 'jsonb', isNullable: true },
          {
            name: 'status',
            type: 'enum',
            enum: ['draft', 'pending_review', 'approved', 'rejected', 'published', 'deprecated', 'archived'],
            default: "'draft'",
          },
          {
            name: 'visibility',
            type: 'enum',
            enum: ['private', 'organization', 'public', 'partner'],
            default: "'private'",
          },
          { name: 'configuration', type: 'jsonb', default: '{}' },
          { name: 'manifest', type: 'jsonb', default: '{}' },
          { name: 'analytics', type: 'jsonb', default: '{}' },
          { name: 'branding', type: 'jsonb', default: '{}' },
          { name: 'support', type: 'jsonb', default: '{}' },
          { name: 'seo', type: 'jsonb', default: '{}' },
          { name: 'compliance', type: 'jsonb', default: '{}' },
          { name: 'organization_id', type: 'uuid', isNullable: true },
          { name: 'author_id', type: 'uuid', isNullable: true },
          { name: 'reviewer_id', type: 'uuid', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'deprecated_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // ai_agent_versions table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_versions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'version', type: 'varchar', length: '50' },
          { name: 'changelog', type: 'text', isNullable: true },
          {
            name: 'status',
            type: 'enum',
            enum: ['draft', 'testing', 'staging', 'production', 'deprecated', 'archived'],
            default: "'draft'",
          },
          { name: 'manifest', type: 'jsonb', default: '{}' },
          { name: 'configuration', type: 'jsonb', default: '{}' },
          { name: 'test_results', type: 'jsonb', default: '{}' },
          { name: 'deployment', type: 'jsonb', default: '{}' },
          { name: 'template_id', type: 'uuid' },
          { name: 'published_by', type: 'uuid', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'deprecated_at', type: 'timestamptz', isNullable: true },
          { name: 'rollback_info', type: 'jsonb', default: '{}' },
          { name: 'metrics', type: 'jsonb', default: '{}' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // ai_agent_reviews table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_reviews',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'rating', type: 'int' },
          { name: 'title', type: 'text', isNullable: true },
          { name: 'content', type: 'text', isNullable: true },
          { name: 'pros', type: 'jsonb', default: '[]' },
          { name: 'cons', type: 'jsonb', default: '[]' },
          { name: 'ratings', type: 'jsonb', default: '{}' },
          { name: 'context', type: 'jsonb', default: '{}' },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'approved', 'rejected', 'flagged'],
            default: "'pending'",
          },
          { name: 'template_id', type: 'uuid' },
          { name: 'user_id', type: 'uuid' },
          { name: 'moderator_id', type: 'uuid', isNullable: true },
          { name: 'moderation_notes', type: 'text', isNullable: true },
          { name: 'moderated_at', type: 'timestamptz', isNullable: true },
          { name: 'helpful', type: 'jsonb', default: '{"count": 0, "users": []}' },
          { name: 'unhelpful', type: 'jsonb', default: '{"count": 0, "users": []}' },
          { name: 'reports', type: 'jsonb', default: '{"count": 0, "reasons": [], "users": []}' },
          { name: 'reported_at', type: 'timestamptz', isNullable: true },
          { name: 'installation_id', type: 'uuid', isNullable: true },
          { name: 'response', type: 'jsonb', default: '{}' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // ai_agent_installations table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_installations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'installing', 'active', 'paused', 'error', 'uninstalling', 'uninstalled', 'updating', 'rolling_back'],
            default: "'pending'",
          },
          {
            name: 'source',
            type: 'enum',
            enum: ['marketplace', 'private_registry', 'local', 'git', 'docker', 'custom'],
            default: "'marketplace'",
          },
          { name: 'source_details', type: 'jsonb', default: '{}' },
          { name: 'configuration', type: 'jsonb', default: '{}' },
          { name: 'secrets', type: 'jsonb', default: '{}' },
          { name: 'environment_variables', type: 'jsonb', default: '{}' },
          { name: 'resources', type: 'jsonb', default: '{}' },
          { name: 'networking', type: 'jsonb', default: '{}' },
          { name: 'scheduling', type: 'jsonb', default: '{}' },
          { name: 'autoscaling', type: 'jsonb', default: '{}' },
          { name: 'monitoring', type: 'jsonb', default: '{}' },
          { name: 'backup', type: 'jsonb', default: '{}' },
          { name: 'security', type: 'jsonb', default: '{}' },
          { name: 'organization_id', type: 'uuid' },
          { name: 'template_id', type: 'uuid', isNullable: true },
          { name: 'version_id', type: 'uuid', isNullable: true },
          { name: 'installed_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'installed_at', type: 'timestamptz', isNullable: true },
          { name: 'activated_at', type: 'timestamptz', isNullable: true },
          { name: 'last_executed_at', type: 'timestamptz', isNullable: true },
          { name: 'last_error_at', type: 'timestamptz', isNullable: true },
          { name: 'last_error', type: 'text', isNullable: true },
          { name: 'health', type: 'jsonb', default: '{}' },
          { name: 'metrics', type: 'jsonb', default: '{}' },
          { name: 'billing', type: 'jsonb', default: '{}' },
          { name: 'integrations', type: 'jsonb', default: '{}' },
          { name: 'feature_flags', type: 'jsonb', default: '{}' },
          { name: 'ab_testing', type: 'jsonb', default: '{}' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // ai_agent_executions table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_executions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'name', type: 'varchar', length: '100' },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'queued', 'running', 'completed', 'failed', 'cancelled', 'timeout', 'retrying'],
            default: "'pending'",
          },
          {
            name: 'trigger',
            type: 'enum',
            enum: ['manual', 'schedule', 'event', 'webhook', 'api', 'chain', 'automation'],
            default: "'manual'",
          },
          { name: 'input', type: 'jsonb', default: '{}' },
          { name: 'output', type: 'jsonb', isNullable: true },
          { name: 'context', type: 'jsonb', default: '{}' },
          { name: 'configuration', type: 'jsonb', default: '{}' },
          { name: 'installation_id', type: 'uuid', isNullable: true },
          { name: 'version_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid' },
          { name: 'triggered_by', type: 'uuid', isNullable: true },
          { name: 'correlation_id', type: 'uuid', isNullable: true },
          { name: 'parent_execution_id', type: 'uuid', isNullable: true },
          { name: 'metrics', type: 'jsonb', default: '{}' },
          { name: 'steps', type: 'jsonb', default: '[]' },
          { name: 'events', type: 'jsonb', default: '[]' },
          { name: 'logs', type: 'jsonb', default: '[]' },
          { name: 'error', type: 'jsonb', default: '{}' },
          { name: 'retry_policy', type: 'jsonb', default: '{}' },
          { name: 'checkpoint', type: 'jsonb', default: '{}' },
          { name: 'streaming', type: 'jsonb', default: '{}' },
          { name: 'artifacts', type: 'jsonb', default: '[]' },
          { name: 'feedback', type: 'jsonb', default: '{}' },
          { name: 'billing', type: 'jsonb', default: '{}' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // ai_agent_configurations table
    await queryRunner.createTable(
      new Table({
        name: 'ai_agent_configurations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'name', type: 'varchar', length: '200' },
          { name: 'key', type: 'varchar', length: '100' },
          { name: 'description', type: 'text', isNullable: true },
          {
            name: 'scope',
            type: 'enum',
            enum: ['global', 'organization', 'installation', 'user', 'environment'],
            default: "'installation'",
          },
          {
            name: 'type',
            type: 'enum',
            enum: ['settings', 'secrets', 'environment_variables', 'feature_flags', 'prompts', 'models', 'tools', 'workflows', 'permissions', 'integrations', 'custom'],
            default: "'settings'",
          },
          { name: 'value', type: 'jsonb', default: '{}' },
          { name: 'schema', type: 'jsonb', default: '{}' },
          { name: 'ui_schema', type: 'jsonb', default: '{}' },
          { name: 'validation', type: 'jsonb', default: '{}' },
          { name: 'metadata', type: 'jsonb', default: '{}' },
          { name: 'environment', type: 'jsonb', default: '{}' },
          { name: 'secrets_config', type: 'jsonb', default: '{}' },
          { name: 'feature_flags', type: 'jsonb', default: '{}' },
          { name: 'installation_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'parent_configuration_id', type: 'uuid', isNullable: true },
          { name: 'audit', type: 'jsonb', default: '{}' },
          { name: 'deployment', type: 'jsonb', default: '{}' },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    // Indexes for ai_agent_templates
    await queryRunner.createIndex('ai_agent_templates', new TableIndex({ name: 'IDX_ai_agent_templates_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_templates', new TableIndex({ name: 'IDX_ai_agent_templates_category_status', columnNames: ['category', 'status'] }));
    await queryRunner.createIndex('ai_agent_templates', new TableIndex({ name: 'IDX_ai_agent_templates_visibility_status', columnNames: ['visibility', 'status'] }));
    await queryRunner.createIndex('ai_agent_templates', new TableIndex({ name: 'IDX_ai_agent_templates_author_status', columnNames: ['author_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_templates', new TableIndex({ name: 'IDX_ai_agent_templates_slug', columnNames: ['slug'], isUnique: true }));

    // Indexes for ai_agent_versions
    await queryRunner.createIndex('ai_agent_versions', new TableIndex({ name: 'IDX_ai_agent_versions_template_version_status', columnNames: ['template_id', 'version', 'status'] }));
    await queryRunner.createIndex('ai_agent_versions', new TableIndex({ name: 'IDX_ai_agent_versions_template_status', columnNames: ['template_id', 'status'] }));

    // Indexes for ai_agent_reviews
    await queryRunner.createIndex('ai_agent_reviews', new TableIndex({ name: 'IDX_ai_agent_reviews_template_status', columnNames: ['template_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_reviews', new TableIndex({ name: 'IDX_ai_agent_reviews_user_template', columnNames: ['user_id', 'template_id'], isUnique: true }));
    await queryRunner.createIndex('ai_agent_reviews', new TableIndex({ name: 'IDX_ai_agent_reviews_status_created', columnNames: ['status', 'created_at'] }));

    // Indexes for ai_agent_installations
    await queryRunner.createIndex('ai_agent_installations', new TableIndex({ name: 'IDX_ai_agent_installations_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_installations', new TableIndex({ name: 'IDX_ai_agent_installations_template_status', columnNames: ['template_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_installations', new TableIndex({ name: 'IDX_ai_agent_installations_version_status', columnNames: ['version_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_installations', new TableIndex({ name: 'IDX_ai_agent_installations_installed_by_status', columnNames: ['installed_by', 'status'] }));
    await queryRunner.createIndex('ai_agent_installations', new TableIndex({ name: 'IDX_ai_agent_installations_org_template', columnNames: ['organization_id', 'template_id'], isUnique: true }));

    // Indexes for ai_agent_executions
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_installation_status', columnNames: ['installation_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_version_status', columnNames: ['version_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_triggered_by_status', columnNames: ['triggered_by', 'status'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_status_created', columnNames: ['status', 'created_at'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_correlation_id', columnNames: ['correlation_id'] }));
    await queryRunner.createIndex('ai_agent_executions', new TableIndex({ name: 'IDX_ai_agent_executions_parent_execution_id', columnNames: ['parent_execution_id'] }));

    // Indexes for ai_agent_configurations
    await queryRunner.createIndex('ai_agent_configurations', new TableIndex({ name: 'IDX_ai_agent_configurations_installation_scope_type', columnNames: ['installation_id', 'scope', 'type'] }));
    await queryRunner.createIndex('ai_agent_configurations', new TableIndex({ name: 'IDX_ai_agent_configurations_org_scope_type', columnNames: ['organization_id', 'scope', 'type'] }));
    await queryRunner.createIndex('ai_agent_configurations', new TableIndex({ name: 'IDX_ai_agent_configurations_key_scope_type', columnNames: ['key', 'scope', 'type'] }));
    await queryRunner.createIndex('ai_agent_configurations', new TableIndex({ name: 'IDX_ai_agent_configurations_created_by_scope', columnNames: ['created_by', 'scope'] }));

    // Foreign Keys
    await queryRunner.createForeignKey(
      'ai_agent_templates',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_templates',
      new TableForeignKey({
        columnNames: ['author_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_templates',
      new TableForeignKey({
        columnNames: ['reviewer_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_versions',
      new TableForeignKey({
        columnNames: ['template_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_templates',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_versions',
      new TableForeignKey({
        columnNames: ['published_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_reviews',
      new TableForeignKey({
        columnNames: ['template_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_templates',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_reviews',
      new TableForeignKey({
        columnNames: ['user_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_reviews',
      new TableForeignKey({
        columnNames: ['moderator_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_reviews',
      new TableForeignKey({
        columnNames: ['installation_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_installations',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_installations',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_installations',
      new TableForeignKey({
        columnNames: ['template_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_templates',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_installations',
      new TableForeignKey({
        columnNames: ['version_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_versions',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_installations',
      new TableForeignKey({
        columnNames: ['installed_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_installations',
      new TableForeignKey({
        columnNames: ['updated_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_executions',
      new TableForeignKey({
        columnNames: ['installation_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_installations',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_executions',
      new TableForeignKey({
        columnNames: ['version_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_versions',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_executions',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_executions',
      new TableForeignKey({
        columnNames: ['triggered_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_executions',
      new TableForeignKey({
        columnNames: ['parent_execution_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_executions',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_configurations',
      new TableForeignKey({
        columnNames: ['installation_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_installations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_configurations',
      new TableForeignKey({
        columnNames: ['organization_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'organizations',
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_configurations',
      new TableForeignKey({
        columnNames: ['created_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_configurations',
      new TableForeignKey({
        columnNames: ['updated_by'],
        referencedColumnNames: ['id'],
        referencedTableName: 'users',
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'ai_agent_configurations',
      new TableForeignKey({
        columnNames: ['parent_configuration_id'],
        referencedColumnNames: ['id'],
        referencedTableName: 'ai_agent_configurations',
        onDelete: 'SET NULL',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign keys first
    const tables = [
      'ai_agent_configurations',
      'ai_agent_executions',
      'ai_agent_installations',
      'ai_agent_reviews',
      'ai_agent_versions',
      'ai_agent_templates',
    ];

    for (const table of tables) {
      const tableInfo = await queryRunner.getTable(table);
      if (tableInfo) {
        for (const fk of tableInfo.foreignKeys) {
          await queryRunner.dropForeignKey(table, fk);
        }
      }
    }

    // Drop tables in reverse order
    await queryRunner.dropTable('ai_agent_configurations');
    await queryRunner.dropTable('ai_agent_executions');
    await queryRunner.dropTable('ai_agent_installations');
    await queryRunner.dropTable('ai_agent_reviews');
    await queryRunner.dropTable('ai_agent_versions');
    await queryRunner.dropTable('ai_agent_templates');
  }
}