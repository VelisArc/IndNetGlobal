import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class GenerativeContractIntelligence20261130130000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // GCI Contracts
    await queryRunner.createTable(new Table({
      name: 'gci_contracts',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_number', type: 'varchar', length: '100', isNullable: false },
        { name: 'title', type: 'varchar', length: '500', isNullable: false },
        { name: 'contract_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'draft'" },
        { name: 'counterparty_id', type: 'uuid', isNullable: true },
        { name: 'counterparty_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'counterparty_contact', type: 'jsonb', isNullable: true },
        { name: 'our_entity_id', type: 'uuid', isNullable: true },
        { name: 'our_entity_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'effective_date', type: 'date', isNullable: true },
        { name: 'expiration_date', type: 'date', isNullable: true },
        { name: 'auto_renewal', type: 'boolean', default: false },
        { name: 'renewal_notice_days', type: 'int', default: 30 },
        { name: 'governing_law', type: 'varchar', length: '100', isNullable: true },
        { name: 'jurisdiction', type: 'varchar', length: '100', isNullable: true },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'total_value', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'payment_terms', type: 'varchar', length: '255', isNullable: true },
        { name: 'risk_level', type: 'varchar', length: '50', default: "'low'" },
        { name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 },
        { name: 'ai_analysis', type: 'jsonb', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'tags', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
        { name: 'owned_by', type: 'uuid', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('gci_contracts', new TableIndex({
      name: 'IDX_gci_contracts_org_number',
      columnNames: ['organization_id', 'contract_number'],
      isUnique: true,
    }));

    await queryRunner.createIndex('gci_contracts', new TableIndex({
      name: 'IDX_gci_contracts_org_status_created',
      columnNames: ['organization_id', 'status', 'created_at'],
    }));

    await queryRunner.createIndex('gci_contracts', new TableIndex({
      name: 'IDX_gci_contracts_org_counterparty_status',
      columnNames: ['organization_id', 'counterparty_id', 'status'],
    }));

    await queryRunner.createIndex('gci_contracts', new TableIndex({
      name: 'IDX_gci_contracts_org_type_status',
      columnNames: ['organization_id', 'contract_type', 'status'],
    }));

    await queryRunner.createForeignKey('gci_contracts', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_contracts', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    await queryRunner.createForeignKey('gci_contracts', new TableForeignKey({
      columnNames: ['owned_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // GCI Contract Versions
    await queryRunner.createTable(new Table({
      name: 'gci_contract_versions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'version_number', type: 'int', isNullable: false },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'content_hash', type: 'varchar', length: '64', isNullable: false },
        { name: 'change_summary', type: 'text', isNullable: true },
        { name: 'changed_by', type: 'uuid', isNullable: false },
        { name: 'is_current', type: 'boolean', default: false },
        { name: 'ai_generated', type: 'boolean', default: false },
        { name: 'generation_prompt', type: 'text', isNullable: true },
        { name: 'model_used', type: 'varchar', length: '255', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_contract_versions', new TableIndex({
      name: 'IDX_gci_contract_versions_contract_version',
      columnNames: ['contract_id', 'version_number'],
      isUnique: true,
    }));

    await queryRunner.createForeignKey('gci_contract_versions', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_contract_versions', new TableForeignKey({
      columnNames: ['changed_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI Contract Clauses
    await queryRunner.createTable(new Table({
      name: 'gci_contract_clauses',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'clause_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'title', type: 'varchar', length: '255', isNullable: false },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'order_index', type: 'int', default: 0 },
        { name: 'is_standard', type: 'boolean', default: false },
        { name: 'risk_level', type: 'varchar', length: '50', default: "'low'" },
        { name: 'ai_analysis', type: 'jsonb', isNullable: true },
        { name: 'parent_clause_id', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_contract_clauses', new TableIndex({
      name: 'IDX_gci_contract_clauses_contract_type_order',
      columnNames: ['contract_id', 'clause_type', 'order_index'],
    }));

    await queryRunner.createForeignKey('gci_contract_clauses', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_contract_clauses', new TableForeignKey({
      columnNames: ['parent_clause_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contract_clauses',
      onDelete: 'SET NULL',
    }));

    // GCI Negotiations
    await queryRunner.createTable(new Table({
      name: 'gci_negotiations',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'counterparty_id', type: 'uuid', isNullable: false },
        { name: 'counterparty_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'subject', type: 'varchar', length: '500', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'clause_id', type: 'uuid', isNullable: true },
        { name: 'our_position', type: 'text', isNullable: true },
        { name: 'their_position', type: 'text', isNullable: true },
        { name: 'proposed_text', type: 'text', isNullable: true },
        { name: 'ai_suggested_text', type: 'text', isNullable: true },
        { name: 'ai_negotiation_strategy', type: 'jsonb', isNullable: true },
        { name: 'round_number', type: 'int', default: 1 },
        { name: 'initiated_by', type: 'uuid', isNullable: false },
        { name: 'assigned_to', type: 'uuid', isNullable: true },
        { name: 'due_date', type: 'timestamp', isNullable: true },
        { name: 'resolved_at', type: 'timestamp', isNullable: true },
        { name: 'resolution_summary', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_negotiations', new TableIndex({
      name: 'IDX_gci_negotiations_contract_status',
      columnNames: ['contract_id', 'status'],
    }));

    await queryRunner.createIndex('gci_negotiations', new TableIndex({
      name: 'IDX_gci_negotiations_org_counterparty_status',
      columnNames: ['organization_id', 'counterparty_id', 'status'],
    }));

    await queryRunner.createForeignKey('gci_negotiations', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_negotiations', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_negotiations', new TableForeignKey({
      columnNames: ['clause_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contract_clauses',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('gci_negotiations', new TableForeignKey({
      columnNames: ['initiated_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    await queryRunner.createForeignKey('gci_negotiations', new TableForeignKey({
      columnNames: ['assigned_to'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // GCI Negotiation Messages
    await queryRunner.createTable(new Table({
      name: 'gci_negotiation_messages',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'negotiation_id', type: 'uuid', isNullable: false },
        { name: 'sender_id', type: 'uuid', isNullable: false },
        { name: 'sender_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'message', type: 'text', isNullable: false },
        { name: 'attachments', type: 'jsonb', isNullable: true },
        { name: 'is_ai_generated', type: 'boolean', default: false },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_negotiation_messages', new TableIndex({
      name: 'IDX_gci_negotiation_messages_negotiation_created',
      columnNames: ['negotiation_id', 'created_at'],
    }));

    await queryRunner.createForeignKey('gci_negotiation_messages', new TableForeignKey({
      columnNames: ['negotiation_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_negotiations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_negotiation_messages', new TableForeignKey({
      columnNames: ['sender_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI Approvals
    await queryRunner.createTable(new Table({
      name: 'gci_approvals',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'approver_id', type: 'uuid', isNullable: false },
        { name: 'approver_role', type: 'varchar', length: '100', isNullable: false },
        { name: 'step_number', type: 'int', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'comments', type: 'text', isNullable: true },
        { name: 'approved_at', type: 'timestamp', isNullable: true },
        { name: 'delegated_to', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_approvals', new TableIndex({
      name: 'IDX_gci_approvals_contract_status',
      columnNames: ['contract_id', 'status'],
    }));

    await queryRunner.createIndex('gci_approvals', new TableIndex({
      name: 'IDX_gci_approvals_approver_status',
      columnNames: ['approver_id', 'status'],
    }));

    await queryRunner.createForeignKey('gci_approvals', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_approvals', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_approvals', new TableForeignKey({
      columnNames: ['approver_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    await queryRunner.createForeignKey('gci_approvals', new TableForeignKey({
      columnNames: ['delegated_to'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // GCI Signatures
    await queryRunner.createTable(new Table({
      name: 'gci_signatures',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'signer_id', type: 'uuid', isNullable: false },
        { name: 'signer_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'signer_email', type: 'varchar', length: '255', isNullable: false },
        { name: 'signer_role', type: 'varchar', length: '100', isNullable: false },
        { name: 'signature_type', type: 'varchar', length: '50', default: "'electronic'" },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'signed_at', type: 'timestamp', isNullable: true },
        { name: 'ip_address', type: 'varchar', length: '45', isNullable: true },
        { name: 'user_agent', type: 'text', isNullable: true },
        { name: 'signature_image_url', type: 'varchar', length: '500', isNullable: true },
        { name: 'certificate_data', type: 'jsonb', isNullable: true },
        { name: 'expires_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_signatures', new TableIndex({
      name: 'IDX_gci_signatures_contract_status',
      columnNames: ['contract_id', 'status'],
    }));

    await queryRunner.createIndex('gci_signatures', new TableIndex({
      name: 'IDX_gci_signatures_signer_status',
      columnNames: ['signer_id', 'status'],
    }));

    await queryRunner.createForeignKey('gci_signatures', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_signatures', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_signatures', new TableForeignKey({
      columnNames: ['signer_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI Obligations
    await queryRunner.createTable(new Table({
      name: 'gci_obligations',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'clause_id', type: 'uuid', isNullable: true },
        { name: 'title', type: 'varchar', length: '255', isNullable: false },
        { name: 'description', type: 'text', isNullable: false },
        { name: 'obligation_type', type: 'varchar', length: '100', isNullable: false },
        { name: 'party_responsible', type: 'varchar', length: '50', isNullable: false },
        { name: 'counterparty_id', type: 'uuid', isNullable: true },
        { name: 'frequency', type: 'varchar', length: '50', isNullable: true },
        { name: 'due_date', type: 'date', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'completed_by', type: 'uuid', isNullable: true },
        { name: 'evidence', type: 'jsonb', isNullable: true },
        { name: 'reminder_sent', type: 'boolean', default: false },
        { name: 'reminder_days_before', type: 'int', default: 7 },
        { name: 'escalation_contact', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_obligations', new TableIndex({
      name: 'IDX_gci_obligations_contract_status_due',
      columnNames: ['contract_id', 'status', 'due_date'],
    }));

    await queryRunner.createIndex('gci_obligations', new TableIndex({
      name: 'IDX_gci_obligations_org_status_due',
      columnNames: ['organization_id', 'status', 'due_date'],
    }));

    await queryRunner.createForeignKey('gci_obligations', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_obligations', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_obligations', new TableForeignKey({
      columnNames: ['clause_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contract_clauses',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('gci_obligations', new TableForeignKey({
      columnNames: ['completed_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // GCI Amendments
    await queryRunner.createTable(new Table({
      name: 'gci_amendments',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'amendment_number', type: 'int', isNullable: false },
        { name: 'title', type: 'varchar', length: '255', isNullable: false },
        { name: 'description', type: 'text', isNullable: false },
        { name: 'changes', type: 'jsonb', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'draft'" },
        { name: 'effective_date', type: 'date', isNullable: true },
        { name: 'signed_at', type: 'timestamp', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: false },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('gci_amendments', new TableIndex({
      name: 'IDX_gci_amendments_contract_status',
      columnNames: ['contract_id', 'status'],
    }));

    await queryRunner.createForeignKey('gci_amendments', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_amendments', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_amendments', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI Contract Templates
    await queryRunner.createTable(new Table({
      name: 'gci_contract_templates',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '255', isNullable: false },
        { name: 'version', type: 'int', default: 1 },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'contract_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'variables', type: 'jsonb', isNullable: true },
        { name: 'standard_clauses', type: 'jsonb', isNullable: true },
        { name: 'ai_generation_prompt', type: 'text', isNullable: true },
        { name: 'approval_workflow', type: 'jsonb', isNullable: true },
        { name: 'tags', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_system', type: 'boolean', default: false },
        { name: 'usage_count', type: 'int', default: 0 },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('gci_contract_templates', new TableIndex({
      name: 'IDX_gci_contract_templates_org_name_version',
      columnNames: ['organization_id', 'name', 'version'],
      isUnique: true,
    }));

    await queryRunner.createIndex('gci_contract_templates', new TableIndex({
      name: 'IDX_gci_contract_templates_org_type_active',
      columnNames: ['organization_id', 'contract_type', 'is_active'],
    }));

    await queryRunner.createForeignKey('gci_contract_templates', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_contract_templates', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI Clause Library
    await queryRunner.createTable(new Table({
      name: 'gci_clause_library',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'clause_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'title', type: 'varchar', length: '255', isNullable: false },
        { name: 'content', type: 'text', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'risk_level', type: 'varchar', length: '50', default: "'low'" },
        { name: 'category', type: 'varchar', length: '100', isNullable: true },
        { name: 'tags', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'is_standard', type: 'boolean', default: true },
        { name: 'is_fallback', type: 'boolean', default: false },
        { name: 'jurisdiction', type: 'varchar', length: '100', isNullable: true },
        { name: 'governing_law', type: 'varchar', length: '100', isNullable: true },
        { name: 'usage_count', type: 'int', default: 0 },
        { name: 'ai_analysis', type: 'jsonb', isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('gci_clause_library', new TableIndex({
      name: 'IDX_gci_clause_library_org_type_active',
      columnNames: ['organization_id', 'clause_type', 'is_active'],
    }));

    await queryRunner.createForeignKey('gci_clause_library', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_clause_library', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // GCI AI Analysis Jobs
    await queryRunner.createTable(new Table({
      name: 'gci_ai_analysis_jobs',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'contract_id', type: 'uuid', isNullable: false },
        { name: 'analysis_type', type: 'varchar', length: '100', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'input', type: 'jsonb', isNullable: true },
        { name: 'result', type: 'jsonb', isNullable: true },
        { name: 'error_message', type: 'text', isNullable: true },
        { name: 'model_used', type: 'varchar', length: '255', isNullable: true },
        { name: 'tokens_used', type: 'int', default: 0 },
        { name: 'cost_usd', type: 'decimal', precision: 10, scale: 6, default: 0 },
        { name: 'started_at', type: 'timestamp', isNullable: true },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('gci_ai_analysis_jobs', new TableIndex({
      name: 'IDX_gci_ai_analysis_jobs_org_status_created',
      columnNames: ['organization_id', 'status', 'created_at'],
    }));

    await queryRunner.createForeignKey('gci_ai_analysis_jobs', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_ai_analysis_jobs', new TableForeignKey({
      columnNames: ['contract_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'gci_contracts',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('gci_ai_analysis_jobs', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('gci_ai_analysis_jobs');
    await queryRunner.dropTable('gci_clause_library');
    await queryRunner.dropTable('gci_contract_templates');
    await queryRunner.dropTable('gci_amendments');
    await queryRunner.dropTable('gci_obligations');
    await queryRunner.dropTable('gci_signatures');
    await queryRunner.dropTable('gci_approvals');
    await queryRunner.dropTable('gci_negotiation_messages');
    await queryRunner.dropTable('gci_negotiations');
    await queryRunner.dropTable('gci_contract_clauses');
    await queryRunner.dropTable('gci_contract_versions');
    await queryRunner.dropTable('gci_contracts');
  }
}