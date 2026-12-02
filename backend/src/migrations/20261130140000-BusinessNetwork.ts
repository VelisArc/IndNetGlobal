import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class BusinessNetwork20261130140000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // BN Network Nodes
    await queryRunner.createTable(new Table({
      name: 'bn_network_nodes',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false, isUnique: true },
        { name: 'node_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'display_name', type: 'varchar', length: '255', isNullable: false },
        { name: 'legal_name', type: 'varchar', length: '255', isNullable: true },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'website', type: 'varchar', length: '500', isNullable: true },
        { name: 'logo_url', type: 'varchar', length: '500', isNullable: true },
        { name: 'industry', type: 'varchar', length: '100', isNullable: true },
        { name: 'sub_industry', type: 'varchar', length: '100', isNullable: true },
        { name: 'region', type: 'varchar', length: '100', isNullable: true },
        { name: 'country', type: 'varchar', length: '2', isNullable: true },
        { name: 'city', type: 'varchar', length: '100', isNullable: true },
        { name: 'address', type: 'text', isNullable: true },
        { name: 'coordinates', type: 'jsonb', isNullable: true },
        { name: 'employee_count', type: 'int', isNullable: true },
        { name: 'annual_revenue_usd', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'certifications', type: 'jsonb', isNullable: true },
        { name: 'capabilities', type: 'jsonb', isNullable: true },
        { name: 'products_services', type: 'jsonb', isNullable: true },
        { name: 'preferred_payment_terms', type: 'varchar', length: '100', isNullable: true },
        { name: 'preferred_currencies', type: 'varchar', isArray: true, default: 'ARRAY[\'USD\']::varchar[]' },
        { name: 'shipping_regions', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'minimum_order_value', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'maximum_order_value', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'lead_time_days', type: 'int', isNullable: true },
        { name: 'quality_standards', type: 'jsonb', isNullable: true },
        { name: 'esg_rating', type: 'varchar', length: '50', isNullable: true },
        { name: 'financial_health_score', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'reputation_score', type: 'decimal', precision: 5, scale: 2, default: 0 },
        { name: 'verification_level', type: 'varchar', length: '50', default: "'basic'" },
        { name: 'verified_at', type: 'timestamp', isNullable: true },
        { name: 'verified_by', type: 'uuid', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending_verification'" },
        { name: 'is_public', type: 'boolean', default: true },
        { name: 'accepts_invitations', type: 'boolean', default: true },
        { name: 'network_preferences', type: 'jsonb', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_network_nodes', new TableIndex({
      name: 'IDX_bn_network_nodes_type_status',
      columnNames: ['node_type', 'status'],
    }));

    await queryRunner.createIndex('bn_network_nodes', new TableIndex({
      name: 'IDX_bn_network_nodes_industry_region_status',
      columnNames: ['industry', 'region', 'status'],
    }));

    await queryRunner.createForeignKey('bn_network_nodes', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_network_nodes', new TableForeignKey({
      columnNames: ['verified_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_network_nodes', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Connections
    await queryRunner.createTable(new Table({
      name: 'bn_connections',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'source_node_id', type: 'uuid', isNullable: false },
        { name: 'target_node_id', type: 'uuid', isNullable: false },
        { name: 'connection_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'initiated_by', type: 'uuid', isNullable: false },
        { name: 'terms', type: 'jsonb', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'started_at', type: 'timestamp', isNullable: true },
        { name: 'expires_at', type: 'timestamp', isNullable: true },
        { name: 'terminated_at', type: 'timestamp', isNullable: true },
        { name: 'termination_reason', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('bn_connections', new TableIndex({
      name: 'IDX_bn_connections_source_target',
      columnNames: ['source_node_id', 'target_node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_connections', new TableIndex({
      name: 'IDX_bn_connections_source_status',
      columnNames: ['source_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_connections', new TableIndex({
      name: 'IDX_bn_connections_target_status',
      columnNames: ['target_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_connections', new TableIndex({
      name: 'IDX_bn_connections_type_status',
      columnNames: ['connection_type', 'status'],
    }));

    await queryRunner.createForeignKey('bn_connections', new TableForeignKey({
      columnNames: ['source_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_connections', new TableForeignKey({
      columnNames: ['target_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_connections', new TableForeignKey({
      columnNames: ['initiated_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Group Buying
    await queryRunner.createTable(new Table({
      name: 'bn_group_buying',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organizer_node_id', type: 'uuid', isNullable: false },
        { name: 'title', type: 'varchar', length: '500', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'category', type: 'varchar', length: '100', isNullable: false },
        { name: 'sub_category', type: 'varchar', length: '100', isNullable: true },
        { name: 'product_specification', type: 'jsonb', isNullable: false },
        { name: 'target_quantity', type: 'decimal', precision: 18, scale: 4, isNullable: false },
        { name: 'quantity_unit', type: 'varchar', length: '50', isNullable: false },
        { name: 'estimated_unit_price', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'delivery_location', type: 'jsonb', isNullable: false },
        { name: 'delivery_date', type: 'date', isNullable: true },
        { name: 'payment_terms', type: 'varchar', length: '100', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'forming'" },
        { name: 'minimum_participants', type: 'int', default: 2 },
        { name: 'maximum_participants', type: 'int', isNullable: true },
        { name: 'deadline', type: 'timestamp', isNullable: false },
        { name: 'committed_quantity', type: 'decimal', precision: 18, scale: 4, default: 0 },
        { name: 'final_unit_price', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'supplier_node_id', type: 'uuid', isNullable: true },
        { name: 'awarded_at', type: 'timestamp', isNullable: true },
        { name: 'contract_id', type: 'uuid', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_group_buying', new TableIndex({
      name: 'IDX_bn_group_buying_organizer_status',
      columnNames: ['organizer_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_group_buying', new TableIndex({
      name: 'IDX_bn_group_buying_status_deadline',
      columnNames: ['status', 'deadline'],
    }));

    await queryRunner.createIndex('bn_group_buying', new TableIndex({
      name: 'IDX_bn_group_buying_category_region_status',
      columnNames: ['category', 'region', 'status'],
    }));

    await queryRunner.createForeignKey('bn_group_buying', new TableForeignKey({
      columnNames: ['organizer_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_group_buying', new TableForeignKey({
      columnNames: ['supplier_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_group_buying', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Group Buying Participants
    await queryRunner.createTable(new Table({
      name: 'bn_group_buying_participants',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'group_buy_id', type: 'uuid', isNullable: false },
        { name: 'node_id', type: 'uuid', isNullable: false },
        { name: 'role', type: 'varchar', length: '50', default: "'participant'" },
        { name: 'committed_quantity', type: 'decimal', precision: 18, scale: 4, default: 0 },
        { name: 'max_price_per_unit', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'delivery_location', type: 'jsonb', isNullable: true },
        { name: 'special_requirements', type: 'text', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'committed'" },
        { name: 'joined_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'confirmed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('bn_group_buying_participants', new TableIndex({
      name: 'IDX_bn_group_buying_participants_gb_node',
      columnNames: ['group_buy_id', 'node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_group_buying_participants', new TableIndex({
      name: 'IDX_bn_group_buying_participants_gb_role',
      columnNames: ['group_buy_id', 'role'],
    }));

    await queryRunner.createForeignKey('bn_group_buying_participants', new TableForeignKey({
      columnNames: ['group_buy_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_group_buying',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_group_buying_participants', new TableForeignKey({
      columnNames: ['node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    // BN Group Buying Bids
    await queryRunner.createTable(new Table({
      name: 'bn_group_buying_bids',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'group_buy_id', type: 'uuid', isNullable: false },
        { name: 'supplier_node_id', type: 'uuid', isNullable: false },
        { name: 'unit_price', type: 'decimal', precision: 18, scale: 4, isNullable: false },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'available_quantity', type: 'decimal', precision: 18, scale: 4, isNullable: false },
        { name: 'delivery_lead_time_days', type: 'int', isNullable: false },
        { name: 'payment_terms', type: 'varchar', length: '100', isNullable: true },
        { name: 'warranty_terms', type: 'text', isNullable: true },
        { name: 'certifications_provided', type: 'jsonb', isNullable: true },
        { name: 'technical_compliance', type: 'jsonb', isNullable: true },
        { name: 'esg_commitments', type: 'text', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'submitted'" },
        { name: 'evaluation_score', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'evaluation_notes', type: 'text', isNullable: true },
        { name: 'submitted_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'evaluated_at', type: 'timestamp', isNullable: true },
        { name: 'evaluated_by', type: 'uuid', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('bn_group_buying_bids', new TableIndex({
      name: 'IDX_bn_group_buying_bids_gb_supplier',
      columnNames: ['group_buy_id', 'supplier_node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_group_buying_bids', new TableIndex({
      name: 'IDX_bn_group_buying_bids_gb_status',
      columnNames: ['group_buy_id', 'status'],
    }));

    await queryRunner.createForeignKey('bn_group_buying_bids', new TableForeignKey({
      columnNames: ['group_buy_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_group_buying',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_group_buying_bids', new TableForeignKey({
      columnNames: ['supplier_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_group_buying_bids', new TableForeignKey({
      columnNames: ['evaluated_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    // BN Invitations
    await queryRunner.createTable(new Table({
      name: 'bn_invitations',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'from_node_id', type: 'uuid', isNullable: false },
        { name: 'to_node_id', type: 'uuid', isNullable: false },
        { name: 'invitation_type', type: 'varchar', length: '100', isNullable: false },
        { name: 'subject', type: 'varchar', length: '500', isNullable: false },
        { name: 'message', type: 'text', isNullable: true },
        { name: 'connection_type', type: 'varchar', length: '50', isNullable: true },
        { name: 'group_buy_id', type: 'uuid', isNullable: true },
        { name: 'proposed_terms', type: 'jsonb', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'responded_at', type: 'timestamp', isNullable: true },
        { name: 'response_message', type: 'text', isNullable: true },
        { name: 'expires_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_invitations', new TableIndex({
      name: 'IDX_bn_invitations_from_status',
      columnNames: ['from_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_invitations', new TableIndex({
      name: 'IDX_bn_invitations_to_status',
      columnNames: ['to_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_invitations', new TableIndex({
      name: 'IDX_bn_invitations_type_status',
      columnNames: ['invitation_type', 'status'],
    }));

    await queryRunner.createForeignKey('bn_invitations', new TableForeignKey({
      columnNames: ['from_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_invitations', new TableForeignKey({
      columnNames: ['to_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_invitations', new TableForeignKey({
      columnNames: ['group_buy_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_group_buying',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_invitations', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Discovery Requests
    await queryRunner.createTable(new Table({
      name: 'bn_discovery_requests',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'requester_node_id', type: 'uuid', isNullable: false },
        { name: 'intent', type: 'varchar', length: '50', isNullable: false },
        { name: 'title', type: 'varchar', length: '500', isNullable: false },
        { name: 'description', type: 'text', isNullable: false },
        { name: 'category', type: 'varchar', length: '100', isNullable: false },
        { name: 'sub_category', type: 'varchar', length: '100', isNullable: true },
        { name: 'specifications', type: 'jsonb', isNullable: true },
        { name: 'quantity', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'quantity_unit', type: 'varchar', length: '50', isNullable: true },
        { name: 'budget_min', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'budget_max', type: 'decimal', precision: 18, scale: 2, isNullable: true },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'preferred_region', type: 'varchar', length: '100', isNullable: true },
        { name: 'preferred_countries', type: 'varchar', isArray: true, default: 'ARRAY[]::varchar[]' },
        { name: 'required_certifications', type: 'jsonb', isNullable: true },
        { name: 'timeline', type: 'varchar', length: '100', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'open'" },
        { name: 'is_anonymous', type: 'boolean', default: false },
        { name: 'match_criteria', type: 'jsonb', isNullable: true },
        { name: 'matches_count', type: 'int', default: 0 },
        { name: 'responses_count', type: 'int', default: 0 },
        { name: 'closed_at', type: 'timestamp', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_discovery_requests', new TableIndex({
      name: 'IDX_bn_discovery_requests_requester_status',
      columnNames: ['requester_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_discovery_requests', new TableIndex({
      name: 'IDX_bn_discovery_requests_intent_status',
      columnNames: ['intent', 'status'],
    }));

    await queryRunner.createIndex('bn_discovery_requests', new TableIndex({
      name: 'IDX_bn_discovery_requests_category_region_status',
      columnNames: ['category', 'region', 'status'],
    }));

    await queryRunner.createForeignKey('bn_discovery_requests', new TableForeignKey({
      columnNames: ['requester_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_discovery_requests', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Discovery Responses
    await queryRunner.createTable(new Table({
      name: 'bn_discovery_responses',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'discovery_request_id', type: 'uuid', isNullable: false },
        { name: 'responder_node_id', type: 'uuid', isNullable: false },
        { name: 'response_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'message', type: 'text', isNullable: true },
        { name: 'proposed_terms', type: 'jsonb', isNullable: true },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'match_score', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_discovery_responses', new TableIndex({
      name: 'IDX_bn_discovery_responses_req_responder',
      columnNames: ['discovery_request_id', 'responder_node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_discovery_responses', new TableIndex({
      name: 'IDX_bn_discovery_responses_req_status',
      columnNames: ['discovery_request_id', 'status'],
    }));

    await queryRunner.createForeignKey('bn_discovery_responses', new TableForeignKey({
      columnNames: ['discovery_request_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_discovery_requests',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_discovery_responses', new TableForeignKey({
      columnNames: ['responder_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_discovery_responses', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Transactions
    await queryRunner.createTable(new Table({
      name: 'bn_transactions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'buyer_node_id', type: 'uuid', isNullable: false },
        { name: 'supplier_node_id', type: 'uuid', isNullable: false },
        { name: 'connection_id', type: 'uuid', isNullable: true },
        { name: 'group_buy_id', type: 'uuid', isNullable: true },
        { name: 'transaction_type', type: 'varchar', length: '50', isNullable: false },
        { name: 'reference_number', type: 'varchar', length: '100', isNullable: false },
        { name: 'external_reference', type: 'varchar', length: '100', isNullable: true },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'quantity', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'unit', type: 'varchar', length: '50', isNullable: true },
        { name: 'unit_price', type: 'decimal', precision: 18, scale: 4, isNullable: true },
        { name: 'total_amount', type: 'decimal', precision: 18, scale: 2, isNullable: false },
        { name: 'currency', type: 'varchar', length: '3', default: "'USD'" },
        { name: 'status', type: 'varchar', length: '50', default: "'pending'" },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'transaction_date', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('bn_transactions', new TableIndex({
      name: 'IDX_bn_transactions_buyer_created',
      columnNames: ['buyer_node_id', 'created_at'],
    }));

    await queryRunner.createIndex('bn_transactions', new TableIndex({
      name: 'IDX_bn_transactions_supplier_created',
      columnNames: ['supplier_node_id', 'created_at'],
    }));

    await queryRunner.createIndex('bn_transactions', new TableIndex({
      name: 'IDX_bn_transactions_connection_created',
      columnNames: ['connection_id', 'created_at'],
    }));

    await queryRunner.createIndex('bn_transactions', new TableIndex({
      name: 'IDX_bn_transactions_type_status',
      columnNames: ['transaction_type', 'status'],
    }));

    await queryRunner.createForeignKey('bn_transactions', new TableForeignKey({
      columnNames: ['buyer_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_transactions', new TableForeignKey({
      columnNames: ['supplier_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_transactions', new TableForeignKey({
      columnNames: ['connection_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_connections',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_transactions', new TableForeignKey({
      columnNames: ['group_buy_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_group_buying',
      onDelete: 'SET NULL',
    }));

    // BN Reviews
    await queryRunner.createTable(new Table({
      name: 'bn_reviews',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'reviewer_node_id', type: 'uuid', isNullable: false },
        { name: 'reviewee_node_id', type: 'uuid', isNullable: false },
        { name: 'connection_id', type: 'uuid', isNullable: true },
        { name: 'transaction_id', type: 'uuid', isNullable: true },
        { name: 'rating', type: 'decimal', precision: 3, scale: 1, isNullable: false },
        { name: 'title', type: 'varchar', length: '255', isNullable: true },
        { name: 'comment', type: 'text', isNullable: true },
        { name: 'categories', type: 'jsonb', isNullable: true },
        { name: 'is_verified', type: 'boolean', default: false },
        { name: 'verified_by', type: 'uuid', isNullable: true },
        { name: 'is_public', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_reviews', new TableIndex({
      name: 'IDX_bn_reviews_reviewer_reviewee',
      columnNames: ['reviewer_node_id', 'reviewee_node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_reviews', new TableIndex({
      name: 'IDX_bn_reviews_reviewee_rating',
      columnNames: ['reviewee_node_id', 'rating'],
    }));

    await queryRunner.createIndex('bn_reviews', new TableIndex({
      name: 'IDX_bn_reviews_connection_created',
      columnNames: ['connection_id', 'created_at'],
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['reviewer_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['reviewee_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['connection_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_connections',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['transaction_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_transactions',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['verified_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createForeignKey('bn_reviews', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Consortiums
    await queryRunner.createTable(new Table({
      name: 'bn_consortiums',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organizer_node_id', type: 'uuid', isNullable: false },
        { name: 'name', type: 'varchar', length: '255', isNullable: false },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'purpose', type: 'text', isNullable: false },
        { name: 'industry', type: 'varchar', length: '100', isNullable: true },
        { name: 'governance_model', type: 'jsonb', isNullable: false },
        { name: 'membership_rules', type: 'jsonb', isNullable: false },
        { name: 'status', type: 'varchar', length: '50', default: "'forming'" },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'created_by', type: 'uuid', isNullable: false },
      ],
    }), true);

    await queryRunner.createIndex('bn_consortiums', new TableIndex({
      name: 'IDX_bn_consortiums_organizer_status',
      columnNames: ['organizer_node_id', 'status'],
    }));

    await queryRunner.createIndex('bn_consortiums', new TableIndex({
      name: 'IDX_bn_consortiums_status_industry',
      columnNames: ['status', 'industry'],
    }));

    await queryRunner.createForeignKey('bn_consortiums', new TableForeignKey({
      columnNames: ['organizer_node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_consortiums', new TableForeignKey({
      columnNames: ['created_by'],
      referencedColumnNames: ['id'],
      referencedTableName: 'users',
      onDelete: 'RESTRICT',
    }));

    // BN Consortium Members
    await queryRunner.createTable(new Table({
      name: 'bn_consortium_members',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'consortium_id', type: 'uuid', isNullable: false },
        { name: 'node_id', type: 'uuid', isNullable: false },
        { name: 'role', type: 'varchar', length: '100', isNullable: false },
        { name: 'voting_weight', type: 'decimal', precision: 5, scale: 2, default: 1 },
        { name: 'joined_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'status', type: 'varchar', length: '50', default: "'active'" },
      ],
    }), true);

    await queryRunner.createIndex('bn_consortium_members', new TableIndex({
      name: 'IDX_bn_consortium_members_consortium_node',
      columnNames: ['consortium_id', 'node_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('bn_consortium_members', new TableIndex({
      name: 'IDX_bn_consortium_members_consortium_role',
      columnNames: ['consortium_id', 'role'],
    }));

    await queryRunner.createForeignKey('bn_consortium_members', new TableForeignKey({
      columnNames: ['consortium_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_consortiums',
      onDelete: 'CASCADE',
    }));

    await queryRunner.createForeignKey('bn_consortium_members', new TableForeignKey({
      columnNames: ['node_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'bn_network_nodes',
      onDelete: 'CASCADE',
    }));

    // BN Network Analytics
    await queryRunner.createTable(new Table({
      name: 'bn_network_analytics',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'uuid', isNullable: false },
        { name: 'date', type: 'date', isNullable: false },
        { name: 'total_connections', type: 'int', default: 0 },
        { name: 'active_connections', type: 'int', default: 0 },
        { name: 'new_connections', type: 'int', default: 0 },
        { name: 'group_buys_participated', type: 'int', default: 0 },
        { name: 'group_buys_organized', type: 'int', default: 0 },
        { name: 'total_procurement_volume', type: 'decimal', precision: 18, scale: 2, default: 0 },
        { name: 'total_sales_volume', type: 'decimal', precision: 18, scale: 2, default: 0 },
        { name: 'avg_reputation_score', type: 'decimal', precision: 5, scale: 2, default: 0 },
        { name: 'network_reach', type: 'int', default: 0 },
        { name: 'discovery_requests_sent', type: 'int', default: 0 },
        { name: 'discovery_matches_received', type: 'int', default: 0 },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('bn_network_analytics', new TableIndex({
      name: 'IDX_bn_network_analytics_org_date',
      columnNames: ['organization_id', 'date'],
    }));

    await queryRunner.createForeignKey('bn_network_analytics', new TableForeignKey({
      columnNames: ['organization_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'organizations',
      onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('bn_network_analytics');
    await queryRunner.dropTable('bn_consortium_members');
    await queryRunner.dropTable('bn_consortiums');
    await queryRunner.dropTable('bn_reviews');
    await queryRunner.dropTable('bn_transactions');
    await queryRunner.dropTable('bn_discovery_responses');
    await queryRunner.dropTable('bn_discovery_requests');
    await queryRunner.dropTable('bn_invitations');
    await queryRunner.dropTable('bn_group_buying_bids');
    await queryRunner.dropTable('bn_group_buying_participants');
    await queryRunner.dropTable('bn_group_buying');
    await queryRunner.dropTable('bn_connections');
    await queryRunner.dropTable('bn_network_nodes');
  }
}