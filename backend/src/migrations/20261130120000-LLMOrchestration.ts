import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class LLMOrchestration20261130120000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // LLM Models
    await queryRunner.createTable(new Table({
      name: 'llm_models',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'provider', type: 'varchar', length: '50', isNullable: false },
        { name: 'model_id', type: 'varchar', length: '255', isNullable: false },
        { name: 'display_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'model_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'purposes', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'max_tokens', type: 'int', default: 4096 },
        { name: 'max_output_tokens', type: 'int', default: 2048 },
        { name: 'temperature', type: 'decimal', precision: 3, scale: 2, default: 0.7 },
        { name: 'top_p', type: 'decimal', precision: 3, scale: 2, default: 1.0 },
        { name: 'frequency_penalty', type: 'decimal', precision: 3, scale: 2, default: 0 },
        { name: 'presence_penalty', type: 'decimal', precision: 3, scale: 2, default: 0 },
        { name: 'supports_functions', type: 'boolean', default: false },
        { name: 'supports_vision', type: 'boolean', default: false },
        { name: 'supports_streaming', type: 'boolean', default: true },
        { name: 'context_window', type: 'int', default: 4096 },
        { name: 'cost_per_1k_input_tokens', type: 'decimal', precision: 10, scale: 6, default: 0 },
        { name: 'cost_per_1k_output_tokens', type: 'decimal', precision: 10, scale: 6, default: 0 },
        { name: 'rate_limit_rpm', type: 'int', default: 60 },
        { name: 'rate_limit_tpm', type: 'int', default: 40000 },
        { name: 'api_endpoint', type: 'varchar', length: '500', isNullable: true },
        { name: 'api_key_encrypted', type: 'text', isNullable: true },
        { name: 'deployment_name', type: 'varchar', length: '255', isNullable: true },
        { name: 'api_version', type: 'varchar', length: '50', isNullable: true },
        { name: 'custom_headers', type: 'jsonb', isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_default', type: 'boolean', default: false },
        { name: 'priority', type: 'int', default: 100 },
        { name: 'capabilities', type: 'jsonb', isNullable: true },
        { name: 'benchmark_scores', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('llm_models', new TableIndex({
      name: 'IDX_llm_models_org_provider_model',
      columnNames: ['organization_id', 'provider', 'model_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('llm_models', new TableIndex({
      name: 'IDX_llm_models_org_purpose_active',
      columnNames: ['organization_id', 'purposes', 'is_active'],
    }));

    await queryRunner.createForeignKey('llm_models', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('llm_models', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // Prompt Templates
    await queryRunner.createTable(new Table({
      name: 'prompt_templates',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '255', isNullable: false },
        { name: 'version', type: 'int', default: 1 },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'type', type: 'varchar', length: '50', isNullable: false },
        { name: 'template', type: 'text', isNullable: false },
        { name: 'variables', type: 'jsonb', isNullable: true },
        { name: 'system_prompt', type: 'text', isNullable: true },
        { name: 'few_shot_examples', type: 'jsonb', isNullable: true },
        { name: 'model_preferences', type: 'jsonb', isNullable: true },
        { name: 'output_schema', type: 'jsonb', isNullable: true },
        { name: 'tags', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_system', type: 'boolean', default: false },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('prompt_templates', new TableIndex({
      name: 'IDX_prompt_templates_org_name_version',
      columnNames: ['organization_id', 'name', 'version'],
      isUnique: true,
    }));

    await queryRunner.createIndex('prompt_templates', new TableIndex({
      name: 'IDX_prompt_templates_org_type_active',
      columnNames: ['organization_id', 'type', 'is_active'],
    }));

    await queryRunner.createForeignKey('prompt_templates', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('prompt_templates', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // LLM Chains
    await queryRunner.createTable(new Table({
      name: 'llm_chains',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '255', isNullable: false },
        { name: 'version', type: 'int', default: 1 },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'steps', type: 'jsonb', isNullable: false },
        { name: 'input_schema', type: 'jsonb', isNullable: true },
        { name: 'output_schema', type: 'jsonb', isNullable: true },
        { name: 'global_config', type: 'jsonb', isNullable: true },
        { name: 'tags', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_published', type: 'boolean', default: false },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('llm_chains', new TableIndex({
      name: 'IDX_llm_chains_org_name_version',
      columnNames: ['organization_id', 'name', 'version'],
      isUnique: true,
    }));

    await queryRunner.createIndex('llm_chains', new TableIndex({
      name: 'IDX_llm_chains_org_active',
      columnNames: ['organization_id', 'is_active'],
    }));

    await queryRunner.createForeignKey('llm_chains', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('llm_chains', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // LLM Executions
    await queryRunner.createTable(new Table({
      name: 'llm_executions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'chain_id', type: 'uuid', isNullable: true },
        { name: 'user_id', type: 'uuid', isNullable: false },
        { name: 'correlation_id', type: 'varchar', length: '255', isNullable: true },
        { name: 'input', type: 'jsonb', isNullable: false },
        { name: 'output', type: 'jsonb', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'current_step_id', type: 'varchar', length: '255', isNullable: true },
        { name: 'step_outputs', type: 'jsonb', isNullable: true },
        { name: 'step_durations_ms', type: 'jsonb', isNullable: true },
        { name: 'total_tokens_used', type: 'int', default: 0 },
        { name: 'prompt_tokens_used', type: 'int', default: 0 },
        { name: 'completion_tokens_used', type: 'int', default: 0 },
        { name: 'estimated_cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 },
        { name: 'model_used', type: 'varchar', length: '255', isNullable: true },
        { name: 'error_message', type: 'text', isNullable: true },
        { name: 'error_details', type: 'jsonb', isNullable: true },
        { name: 'trace_id', type: 'varchar', length: '255', isNullable: true },
        { name: 'trace_data', type: 'jsonb', isNullable: true },
        { name: 'started_at', type: 'timestamp', isNullable: true },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('llm_executions', new TableIndex({
      name: 'IDX_llm_executions_org_status_created',
      columnNames: ['organization_id', 'status', 'created_at'],
    }));

    await queryRunner.createIndex('llm_executions', new TableIndex({
      name: 'IDX_llm_executions_org_chain_created',
      columnNames: ['organization_id', 'chain_id', 'created_at'],
    }));

    await queryRunner.createIndex('llm_executions', new TableIndex({
      name: 'IDX_llm_executions_org_user_created',
      columnNames: ['organization_id', 'user_id', 'created_at'],
    }));

    await queryRunner.createIndex('llm_executions', new TableIndex({
      name: 'IDX_llm_executions_correlation_id',
      columnNames: ['correlation_id'],
    }));

    await queryRunner.createForeignKey('llm_executions', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('llm_executions', new TableForeignKey({
      columnNames: ['chain_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'llm_chains',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('llm_executions', new TableForeignKey({
      columnNames: ['user_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // LLM Usage Analytics
    await queryRunner.createTable(new Table({
      name: 'llm_usage_analytics',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'model_id', type: 'uuid', isNullable: false },
        { name: 'purpose', type: 'varchar', length: '100', isNullable: false },
        { name: 'date', type: 'date', isNullable: false },
        { name: 'total_requests', type: 'int', default: 0 },
        { name: 'successful_requests', type: 'int', default: 0 },
        { name: 'failed_requests', type: 'int', default: 0 },
        { name: 'total_prompt_tokens', type: 'bigint', default: '0' },
        { name: 'total_completion_tokens', type: 'bigint', default: '0' },
        { name: 'total_cost_usd', type: 'decimal', precision: 12, scale: 6, default: 0 },
        { name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 2, default: 0 },
        { name: 'p50_latency_ms', type: 'int', default: 0 },
        { name: 'p95_latency_ms', type: 'int', default: 0 },
        { name: 'p99_latency_ms', type: 'int', default: 0 },
        { name: 'unique_users', type: 'int', default: 0 },
        { name: 'unique_chains', type: 'int', default: 0 },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('llm_usage_analytics', new TableIndex({
      name: 'IDX_llm_usage_analytics_org_model_date',
      columnNames: ['organization_id', 'model_id', 'date'],
    }));

    await queryRunner.createIndex('llm_usage_analytics', new TableIndex({
      name: 'IDX_llm_usage_analytics_org_purpose_date',
      columnNames: ['organization_id', 'purpose', 'date'],
    }));

    await queryRunner.createForeignKey('llm_usage_analytics', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('llm_usage_analytics', new TableForeignKey({
      columnNames: ['model_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'llm_models',
      onDelete: 'CASCADE',
    }));

    // RAG Knowledge Bases
    await queryRunner.createTable(new Table({
      name: 'rag_knowledge_bases',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '255', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'embedding_model_id', type: 'uuid', isNullable: false },
        { name: 'vector_dimension', type: 'int', default: 1536 },
        { name: 'chunk_size', type: 'int', default: 1000 },
        { name: 'chunk_overlap', type: 'int', default: 200 },
        { name: 'similarity_threshold', type: 'decimal', precision: 3, scale: 2, default: 0.7 },
        { name: 'max_results', type: 'int', default: 10 },
        { name: 'rerank_model_id', type: 'uuid', isNullable: true },
        { name: 'metadata_schema', type: 'jsonb', isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('rag_knowledge_bases', new TableIndex({
      name: 'IDX_rag_knowledge_bases_org_name',
      columnNames: ['organization_id', 'name'],
      isUnique: true,
    }));

    await queryRunner.createIndex('rag_knowledge_bases', new TableIndex({
      name: 'IDX_rag_knowledge_bases_org_active',
      columnNames: ['organization_id', 'is_active'],
    }));

    await queryRunner.createForeignKey('rag_knowledge_bases', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('rag_knowledge_bases', new TableForeignKey({
      columnNames: ['embedding_model_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'llm_models',
      onDelete: 'RESTRICT',
    }));

    await queryRunner.createForeignKey('rag_knowledge_bases', new TableForeignKey({
      columnNames: ['rerank_model_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'llm_models',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('rag_knowledge_bases', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // RAG Documents
    await queryRunner.createTable(new Table({
      name: 'rag_documents',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'knowledge_base_id', type: 'uuid', isNullable: false },
        { name: 'title', type: 'varchar', length: '500', isNullable: false },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'source_type', type: 'varchar', length: '100', isNullable: false },
        { name: 'source_id', type: 'varchar', length: '255', isNullable: true },
        { name: 'source_url', type: 'varchar', length: '1000', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'chunk_count', type: 'int', default: 0 },
        { name: 'token_count', type: 'int', default: 0 },
        { name: 'error_message', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'processed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('rag_documents', new TableIndex({
      name: 'IDX_rag_documents_kb_status',
      columnNames: ['knowledge_base_id', 'status'],
    }));

    await queryRunner.createIndex('rag_documents', new TableIndex({
      name: 'IDX_rag_documents_kb_source',
      columnNames: ['knowledge_base_id', 'source_type', 'source_id'],
    }));

    await queryRunner.createForeignKey('rag_documents', new TableForeignKey({
      columnNames: ['knowledge_base_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'rag_knowledge_bases',
      onDelete: 'CASCADE',
    }));

    // LLM Model Benchmarks
    await queryRunner.createTable(new Table({
      name: 'llm_model_benchmarks',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'model_id', type: 'uuid', isNullable: false },
        { name: 'benchmark_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'benchmark_version', type: 'varchar', length: '50', isNullable: true },
        { name: 'category', type: 'varchar', length: '100', isNullable: false },
        { name: 'score', type: 'decimal', precision: 5, scale: 2, isNullable: false },
        { name: 'max_score', type: 'decimal', precision: 5, scale: 2, default: 100 },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('llm_model_benchmarks', new TableIndex({
      name: 'IDX_llm_model_benchmarks_org_model_benchmark',
      columnNames: ['organization_id', 'model_id', 'benchmark_name'],
    }));

    await queryRunner.createForeignKey('llm_model_benchmarks', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('llm_model_benchmarks', new TableForeignKey({
      columnNames: ['model_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'llm_models',
      onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('llm_model_benchmarks');
    await queryRunner.dropTable('rag_documents');
    await queryRunner.dropTable('rag_knowledge_bases');
    await queryRunner.dropTable('llm_usage_analytics');
    await queryRunner.dropTable('llm_executions');
    await queryRunner.dropTable('llm_chains');
    await queryRunner.dropTable('prompt_templates');
    await queryRunner.dropTable('llm_models');
  }
}