import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class AiProcurementNegotation20261130121000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ==================== NEGOTIATION SESSIONS ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_sessions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'supplier_id', type: 'uuid', isNullable: false },
        { name: 'session_number', type: 'varchar', length: '100', isNullable: false },
        { name: 'type', type: 'varchar', length: '50', default: "'price'" },
        { name: 'status', type: 'varchar', length: '50', default: "'draft'" },
        { name: 'mode', type: 'varchar', length: '50', default: "'assisted'" },
        { name: 'initiator', type: 'varchar', length: '50', default: "'buyer'" },
        { name: 'strategy_id', type: 'uuid', isNullable: true },
        { name: 'template_id', type: 'uuid', isNullable: true },
        { name: 'purchase_order_id', type: 'uuid', isNullable: true },
        { name: 'contract_id', type: 'uuid', isNullable: true },
        { name: 'requisition_id', type: 'uuid', isNullable: true },
        { name: 'context', type: 'jsonb', isNullable: true },
        { name: 'objectives', type: 'jsonb', isNullable: true },
        { name: 'current_state', type: 'jsonb', isNullable: true },
        { name: 'ai_configuration', type: 'jsonb', isNullable: true },
        { name: 'supplier_communication', type: 'jsonb', isNullable: true },
        { name: 'started_at', type: 'timestamptz', isNullable: true },
        { name: 'completed_at', type: 'timestamptz', isNullable: true },
        { name: 'expires_at', type: 'timestamptz', isNullable: true },
        { name: 'paused_at', type: 'timestamptz', isNullable: true },
        { name: 'paused_by', type: 'uuid', isNullable: true },
        { name: 'pause_reason', type: 'text', isNullable: true },
        { name: 'total_rounds', type: 'int', default: 0 },
        { name: 'messages_exchanged', type: 'int', default: 0 },
        { name: 'estimated_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'actual_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'savings_percentage', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'final_value', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'assigned_to', type: 'uuid', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_sessions', new TableIndex({
      name: 'IDX_nego_session_org_status',
      columnNames: ['organization_id', 'status'],
    }));
    await queryRunner.createIndex('negotiation_sessions', new TableIndex({
      name: 'IDX_nego_session_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));
    await queryRunner.createIndex('negotiation_sessions', new TableIndex({
      name: 'IDX_nego_session_org_type',
      columnNames: ['organization_id', 'type'],
    }));
    await queryRunner.createIndex('negotiation_sessions', new TableIndex({
      name: 'IDX_nego_session_org_created',
      columnNames: ['organization_id', 'created_at'],
    }));
    await queryRunner.createIndex('negotiation_sessions', new TableIndex({
      name: 'IDX_nego_session_number',
      columnNames: ['session_number', 'organization_id'],
      isUnique: true,
    }));

    await queryRunner.createForeignKey('negotiation_sessions', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== NEGOTIATION MESSAGES ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_messages',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'session_id', type: 'uuid', isNullable: false },
        { name: 'round_number', type: 'int', default: 0 },
        { name: 'type', type: 'varchar', length: '50', isNullable: false },
        { name: 'sender', type: 'varchar', length: '50', isNullable: false },
        { name: 'channel', type: 'varchar', length: '50', default: "'portal'" },
        { name: 'sender_user_id', type: 'uuid', isNullable: true },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'structured_data', type: 'jsonb', isNullable: true },
        { name: 'ai_analysis', type: 'jsonb', isNullable: true },
        { name: 'attachments', type: 'jsonb', isNullable: true },
        { name: 'is_read', type: 'boolean', default: false },
        { name: 'read_at', type: 'timestamptz', isNullable: true },
        { name: 'read_by', type: 'uuid', isNullable: true },
        { name: 'is_ai_generated', type: 'boolean', default: false },
        { name: 'ai_generation_metadata', type: 'jsonb', isNullable: true },
        { name: 'requires_response', type: 'boolean', default: false },
        { name: 'response_deadline', type: 'timestamptz', isNullable: true },
        { name: 'response_time_minutes', type: 'int', default: 0 },
        { name: 'reply_to_message_id', type: 'text', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_messages', new TableIndex({
      name: 'IDX_nego_message_org_session',
      columnNames: ['organization_id', 'session_id'],
    }));
    await queryRunner.createIndex('negotiation_messages', new TableIndex({
      name: 'IDX_nego_message_session_round',
      columnNames: ['session_id', 'round_number'],
    }));
    await queryRunner.createIndex('negotiation_messages', new TableIndex({
      name: 'IDX_nego_message_org_sender',
      columnNames: ['organization_id', 'sender'],
    }));

    await queryRunner.createForeignKey('negotiation_messages', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('negotiation_messages', new TableForeignKey({
      columnNames: ['session_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'negotiation_sessions',
      onDelete: 'CASCADE',
    }));

    // ==================== NEGOTIATION STRATEGIES ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_strategies',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '200', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'type', type: 'varchar', length: '50', default: "'principled'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_default', type: 'boolean', default: false },
        { name: 'configuration', type: 'jsonb', isNullable: true },
        { name: 'tactics', type: 'jsonb', isNullable: true },
        { name: 'guardrails', type: 'jsonb', isNullable: true },
        { name: 'ai_prompts', type: 'jsonb', isNullable: true },
        { name: 'applicable_contexts', type: 'jsonb', isNullable: true },
        { name: 'success_rate', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'usage_count', type: 'int', default: 0 },
        { name: 'average_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'average_rounds', type: 'int', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'parent_strategy_id', type: 'uuid', isNullable: true },
        { name: 'version', type: 'int', default: 1 },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_strategies', new TableIndex({
      name: 'IDX_nego_strategy_org_type',
      columnNames: ['organization_id', 'type'],
    }));
    await queryRunner.createIndex('negotiation_strategies', new TableIndex({
      name: 'IDX_nego_strategy_org_active',
      columnNames: ['organization_id', 'is_active'],
    }));
    await queryRunner.createIndex('negotiation_strategies', new TableIndex({
      name: 'IDX_nego_strategy_org_default',
      columnNames: ['organization_id', 'is_default'],
    }));

    await queryRunner.createForeignKey('negotiation_strategies', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== SUPPLIER NEGOTIATION PROFILES ====================
    await queryRunner.createTable(new Table({
      name: 'supplier_negotiation_profiles',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'supplier_id', type: 'uuid', isNullable: false },
        { name: 'supplier_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'negotiation_style', type: 'varchar', length: '50', default: "'unknown'" },
        { name: 'style_confidence', type: 'decimal', precision: 5, scale: 2, default: 50 },
        { name: 'responsiveness', type: 'varchar', length: '50', default: "'moderate'" },
        { name: 'average_response_time_hours', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'communication_preferences', type: 'jsonb', isNullable: true },
        { name: 'behavioral_patterns', type: 'jsonb', isNullable: true },
        { name: 'historical_performance', type: 'jsonb', isNullable: true },
        { name: 'financial_profile', type: 'jsonb', isNullable: true },
        { name: 'contractual_preferences', type: 'jsonb', isNullable: true },
        { name: 'risk_factors', type: 'jsonb', isNullable: true },
        { name: 'competitive_intelligence', type: 'jsonb', isNullable: true },
        { name: 'ai_insights', type: 'jsonb', isNullable: true },
        { name: 'negotiation_outcomes_summary', type: 'jsonb', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'updated_by', type: 'uuid', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('supplier_negotiation_profiles', new TableIndex({
      name: 'IDX_nego_profile_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
      isUnique: true,
    }));
    await queryRunner.createIndex('supplier_negotiation_profiles', new TableIndex({
      name: 'IDX_nego_profile_org_style',
      columnNames: ['organization_id', 'negotiation_style'],
    }));

    await queryRunner.createForeignKey('supplier_negotiation_profiles', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== NEGOTIATION TEMPLATES ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_templates',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '200', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'category', type: 'varchar', length: '50', default: "'custom'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_system_template', type: 'boolean', default: false },
        { name: 'strategy_id', type: 'uuid', isNullable: true },
        { name: 'default_context', type: 'jsonb', isNullable: true },
        { name: 'default_objectives', type: 'jsonb', isNullable: true },
        { name: 'ai_configuration', type: 'jsonb', isNullable: true },
        { name: 'negotiation_flow', type: 'jsonb', isNullable: true },
        { name: 'issue_templates', type: 'jsonb', isNullable: true },
        { name: 'communication_templates', type: 'jsonb', isNullable: true },
        { name: 'approval_workflow', type: 'jsonb', isNullable: true },
        { name: 'success_criteria', type: 'jsonb', isNullable: true },
        { name: 'usage_count', type: 'int', default: 0 },
        { name: 'success_rate', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'average_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'version', type: 'int', default: 1 },
        { name: 'parent_template_id', type: 'uuid', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_templates', new TableIndex({
      name: 'IDX_nego_template_org_category',
      columnNames: ['organization_id', 'category'],
    }));

    await queryRunner.createForeignKey('negotiation_templates', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== NEGOTIATION OUTCOMES ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_outcomes',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'session_id', type: 'uuid', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', isNullable: false },
        { name: 'agreement_type', type: 'varchar', length: '50', isNullable: true },
        { name: 'final_terms', type: 'jsonb', isNullable: true },
        { name: 'agreed_concessions', type: 'jsonb', isNullable: true },
        { name: 'unresolved_issues', type: 'jsonb', isNullable: true },
        { name: 'estimated_annual_value', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'estimated_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'savings_percentage', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'total_cost_of_ownership', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'toc_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
        { name: 'total_rounds', type: 'int', isNullable: true },
        { name: 'total_duration_minutes', type: 'int', isNullable: true },
        { name: 'agreement_date', type: 'timestamptz', isNullable: true },
        { name: 'effective_date', type: 'timestamptz', isNullable: true },
        { name: 'expiry_date', type: 'timestamptz', isNullable: true },
        { name: 'performance_metrics', type: 'jsonb', isNullable: true },
        { name: 'lessons_learned', type: 'jsonb', isNullable: true },
        { name: 'compliance_check', type: 'jsonb', isNullable: true },
        { name: 'post_agreement_actions', type: 'jsonb', isNullable: true },
        { name: 'reviewed_by', type: 'uuid', isNullable: true },
        { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
        { name: 'review_notes', type: 'text', isNullable: true },
        { name: 'approved_by', type: 'uuid', isNullable: true },
        { name: 'approved_at', type: 'timestamptz', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_outcomes', new TableIndex({
      name: 'IDX_nego_outcome_org_session',
      columnNames: ['organization_id', 'session_id'],
      isUnique: true,
    }));
    await queryRunner.createIndex('negotiation_outcomes', new TableIndex({
      name: 'IDX_nego_outcome_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createForeignKey('negotiation_outcomes', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== PRICE BENCHMARKS ====================
    await queryRunner.createTable(new Table({
      name: 'price_benchmarks',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'category', type: 'varchar', length: '100', isNullable: false },
        { name: 'subcategory', type: 'varchar', length: '100', isNullable: true },
        { name: 'product_id', type: 'uuid', isNullable: true },
        { name: 'product_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'supplier_id', type: 'uuid', isNullable: true },
        { name: 'supplier_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'specification_hash', type: 'varchar', length: '50', isNullable: false },
        { name: 'specifications', type: 'jsonb', isNullable: true },
        { name: 'benchmark_price', type: 'decimal', precision: 15, scale: 4, isNullable: false },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'price_uom', type: 'varchar', length: '50', isNullable: false },
        { name: 'min_price', type: 'decimal', precision: 15, scale: 4, isNullable: true },
        { name: 'max_price', type: 'decimal', precision: 15, scale: 4, isNullable: true },
        { name: 'median_price', type: 'decimal', precision: 15, scale: 4, isNullable: true },
        { name: 'std_deviation', type: 'decimal', precision: 15, scale: 4, isNullable: true },
        { name: 'sample_size', type: 'int', isNullable: true },
        { name: 'confidence_level', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'source', type: 'varchar', length: '50', isNullable: false },
        { name: 'source_reference', type: 'varchar', length: '200', isNullable: true },
        { name: 'source_metadata', type: 'jsonb', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'draft'" },
        { name: 'effective_date', type: 'timestamptz', isNullable: false },
        { name: 'expiry_date', type: 'timestamptz', isNullable: true },
        { name: 'volume_tiers', type: 'jsonb', isNullable: true },
        { name: 'regional_variations', type: 'jsonb', isNullable: true },
        { name: 'quality_adjustments', type: 'jsonb', isNullable: true },
        { name: 'market_context', type: 'jsonb', isNullable: true },
        { name: 'negotiation_guidance', type: 'jsonb', isNullable: true },
        { name: 'validated_by', type: 'uuid', isNullable: true },
        { name: 'validated_at', type: 'timestamptz', isNullable: true },
        { name: 'approved_by', type: 'uuid', isNullable: true },
        { name: 'approved_at', type: 'timestamptz', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_category',
      columnNames: ['organization_id', 'category', 'subcategory'],
    }));
    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_product',
      columnNames: ['organization_id', 'product_id'],
    }));
    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));
    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_status',
      columnNames: ['organization_id', 'status'],
    }));
    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_effective',
      columnNames: ['organization_id', 'effective_date'],
    }));
    await queryRunner.createIndex('price_benchmarks', new TableIndex({
      name: 'IDX_nego_benchmark_org_source',
      columnNames: ['organization_id', 'source'],
    }));

    await queryRunner.createForeignKey('price_benchmarks', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    // ==================== NEGOTIATION RULES ====================
    await queryRunner.createTable(new Table({
      name: 'negotiation_rules',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '200', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'type', type: 'varchar', length: '50', isNullable: false },
        { name: 'scope', type: 'varchar', length: '50', default: "'organization'" },
        { name: 'scope_value', type: 'uuid', isNullable: true },
        { name: 'priority', type: 'int', default: 100 },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'severity', type: 'varchar', length: '50', default: "'warning'" },
        { name: 'trigger', type: 'varchar', length: '50', default: "'always'" },
        { name: 'condition', type: 'jsonb', isNullable: true },
        { name: 'action', type: 'jsonb', isNullable: true },
        { name: 'context', type: 'jsonb', isNullable: true },
        { name: 'exceptions', type: 'jsonb', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'updated_by', type: 'uuid', isNullable: true },
        { name: 'trigger_count', type: 'int', default: 0 },
        { name: 'block_count', type: 'int', default: 0 },
        { name: 'escalation_count', type: 'int', default: 0 },
        { name: 'last_triggered_at', type: 'timestamptz', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamptz', default: 'now()' },
        { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('negotiation_rules', new TableIndex({
      name: 'IDX_nego_rule_org_scope',
      columnNames: ['organization_id', 'scope', 'scope_value'],
    }));
    await queryRunner.createIndex('negotiation_rules', new TableIndex({
      name: 'IDX_nego_rule_org_type',
      columnNames: ['organization_id', 'type'],
    }));
    await queryRunner.createIndex('negotiation_rules', new TableIndex({
      name: 'IDX_nego_rule_org_active',
      columnNames: ['organization_id', 'is_active'],
    }));
    await queryRunner.createIndex('negotiation_rules', new TableIndex({
      name: 'IDX_nego_rule_org_priority',
      columnNames: ['organization_id', 'priority'],
    }));

    await queryRunner.createForeignKey('negotiation_rules', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('negotiation_rules');
    await queryRunner.dropTable('price_benchmarks');
    await queryRunner.dropTable('negotiation_outcomes');
    await queryRunner.dropTable('negotiation_templates');
    await queryRunner.dropTable('supplier_negotiation_profiles');
    await queryRunner.dropTable('negotiation_strategies');
    await queryRunner.dropTable('negotiation_messages');
    await queryRunner.dropTable('negotiation_sessions');
  }
}