import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class ApiGatewayAdvanced20261130120000 implements MigrationInterface {
  name = 'ApiGatewayAdvanced20261130120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create api_gateways table
    await queryRunner.createTable(
      new Table({
        name: 'api_gateways',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', default: "'rest'", isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'active'", isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'security', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'rate_limiting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'cors', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'ssl', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'load_balancing', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'circuit_breaker', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'retry_policy', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'timeout', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'transformation', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'monitoring', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'logging', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'tags', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'request_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'error_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'last_request_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_gateways',
      new TableIndex({ name: 'IDX_api_gateways_org_name', columnNames: ['organization_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_gateways',
      new TableIndex({ name: 'IDX_api_gateways_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'api_gateways',
      new TableIndex({ name: 'IDX_api_gateways_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'api_gateways',
      new TableIndex({ name: 'IDX_api_gateways_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create api_routes table
    await queryRunner.createTable(
      new Table({
        name: 'api_routes',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'gateway_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'path', type: 'varchar', length: '500', isNullable: false },
          { name: 'methods', type: 'text', isArray: true, isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'upstream', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'matching', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'plugins', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'request_validation', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'response_validation', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'transformation', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'rate_limiting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'authentication', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'authorization', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'cors', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'timeout', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'retry_policy', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'circuit_breaker', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'load_balancing', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'priority', type: 'int', default: 0, isNullable: false },
          { name: 'is_active', type: 'boolean', default: true, isNullable: false },
          { name: 'request_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'error_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'last_request_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_routes',
      new TableIndex({ name: 'IDX_api_routes_gateway_path', columnNames: ['gateway_id', 'path'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_routes',
      new TableIndex({ name: 'IDX_api_routes_org_path', columnNames: ['organization_id', 'path'] }),
    );
    await queryRunner.createIndex(
      'api_routes',
      new TableIndex({ name: 'IDX_api_routes_gateway_active', columnNames: ['gateway_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'api_routes',
      new TableIndex({ name: 'IDX_api_routes_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'api_routes',
      new TableForeignKey({
        name: 'FK_api_routes_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create api_policies table
    await queryRunner.createTable(
      new Table({
        name: 'api_policies',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'gateway_id', type: 'uuid', isNullable: true },
          { name: 'route_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '100', isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'conditions', type: 'jsonb', default: '{}', isNullable: false },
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
      'api_policies',
      new TableIndex({ name: 'IDX_api_policies_gateway_name', columnNames: ['gateway_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_policies',
      new TableIndex({ name: 'IDX_api_policies_route_name', columnNames: ['route_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_policies',
      new TableIndex({ name: 'IDX_api_policies_org_active', columnNames: ['organization_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'api_policies',
      new TableIndex({ name: 'IDX_api_policies_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'api_policies',
      new TableForeignKey({
        name: 'FK_api_policies_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'api_policies',
      new TableForeignKey({
        name: 'FK_api_policies_route',
        columnNames: ['route_id'],
        referencedTableName: 'api_routes',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create api_consumers table
    await queryRunner.createTable(
      new Table({
        name: 'api_consumers',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'gateway_id', type: 'uuid', isNullable: true },
          { name: 'username', type: 'varchar', length: '255', isNullable: false },
          { name: 'email', type: 'varchar', length: '255', isNullable: true },
          { name: 'full_name', type: 'varchar', length: '255', isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'custom_id', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'tags', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'is_active', type: 'boolean', default: true, isNullable: false },
          { name: 'last_seen_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_consumers',
      new TableIndex({ name: 'IDX_api_consumers_org_username', columnNames: ['organization_id', 'username'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_consumers',
      new TableIndex({ name: 'IDX_api_consumers_org_email', columnNames: ['organization_id', 'email'], isUnique: true, where: 'email IS NOT NULL' }),
    );
    await queryRunner.createIndex(
      'api_consumers',
      new TableIndex({ name: 'IDX_api_consumers_gateway_active', columnNames: ['gateway_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'api_consumers',
      new TableIndex({ name: 'IDX_api_consumers_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'api_consumers',
      new TableForeignKey({
        name: 'FK_api_consumers_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create api_subscriptions table
    await queryRunner.createTable(
      new Table({
        name: 'api_subscriptions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'consumer_id', type: 'uuid', isNullable: false },
          { name: 'route_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'plan', type: 'varchar', length: '100', isNullable: false },
          { name: 'configuration', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'pending'", isNullable: false },
          { name: 'started_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'cancelled_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_subscriptions',
      new TableIndex({ name: 'IDX_api_subscriptions_consumer_route', columnNames: ['consumer_id', 'route_id'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_subscriptions',
      new TableIndex({ name: 'IDX_api_subscriptions_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'api_subscriptions',
      new TableIndex({ name: 'IDX_api_subscriptions_consumer_active', columnNames: ['consumer_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'api_subscriptions',
      new TableIndex({ name: 'IDX_api_subscriptions_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'api_subscriptions',
      new TableForeignKey({
        name: 'FK_api_subscriptions_consumer',
        columnNames: ['consumer_id'],
        referencedTableName: 'api_consumers',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'api_subscriptions',
      new TableForeignKey({
        name: 'FK_api_subscriptions_route',
        columnNames: ['route_id'],
        referencedTableName: 'api_routes',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create api_keys table
    await queryRunner.createTable(
      new Table({
        name: 'api_keys',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'consumer_id', type: 'uuid', isNullable: false },
          { name: 'gateway_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          { name: 'key_prefix', type: 'varchar', length: '50', isNullable: false },
          { name: 'key_hash', type: 'varchar', length: '255', isNullable: false },
          { name: 'scopes', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'rate_limiting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'ip_whitelist', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'ip_blacklist', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'is_active', type: 'boolean', default: true, isNullable: false },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'last_used_at', type: 'timestamptz', isNullable: true },
          { name: 'usage_count', type: 'bigint', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_consumer_hash', columnNames: ['consumer_id', 'key_hash'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_prefix', columnNames: ['key_prefix'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_gateway_active', columnNames: ['gateway_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_consumer_active', columnNames: ['consumer_id', 'is_active'] }),
    );
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_deleted_at', columnNames: ['deleted_at'] }),
    );
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({ name: 'IDX_api_keys_expires_at', columnNames: ['expires_at'] }),
    );

    await queryRunner.createForeignKey(
      'api_keys',
      new TableForeignKey({
        name: 'FK_api_keys_consumer',
        columnNames: ['consumer_id'],
        referencedTableName: 'api_consumers',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'api_keys',
      new TableForeignKey({
        name: 'FK_api_keys_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create api_analytics table
    await queryRunner.createTable(
      new Table({
        name: 'api_analytics',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'gateway_id', type: 'uuid', isNullable: false },
          { name: 'route_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'total_requests', type: 'bigint', default: 0, isNullable: false },
          { name: 'successful_requests', type: 'bigint', default: 0, isNullable: false },
          { name: 'failed_requests', type: 'bigint', default: 0, isNullable: false },
          { name: 'rate_limited_requests', type: 'bigint', default: 0, isNullable: false },
          { name: 'unauthorized_requests', type: 'bigint', default: 0, isNullable: false },
          { name: 'avg_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'p50_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'p95_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'p99_latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'total_bandwidth_in', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'total_bandwidth_out', type: 'decimal', precision: 20, scale: 2, default: 0, isNullable: false },
          { name: 'status_codes', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'methods', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'endpoints', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'consumers', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'errors', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_analytics',
      new TableIndex({ name: 'IDX_api_analytics_gateway_date', columnNames: ['gateway_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'api_analytics',
      new TableIndex({ name: 'IDX_api_analytics_route_date', columnNames: ['route_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'api_analytics',
      new TableIndex({ name: 'IDX_api_analytics_org_date', columnNames: ['organization_id', 'date'] }),
    );
    await queryRunner.createIndex(
      'api_analytics',
      new TableIndex({ name: 'IDX_api_analytics_gateway_route_date', columnNames: ['gateway_id', 'route_id', 'date'] }),
    );

    await queryRunner.createForeignKey(
      'api_analytics',
      new TableForeignKey({
        name: 'FK_api_analytics_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'api_analytics',
      new TableForeignKey({
        name: 'FK_api_analytics_route',
        columnNames: ['route_id'],
        referencedTableName: 'api_routes',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create api_logs table
    await queryRunner.createTable(
      new Table({
        name: 'api_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'gateway_id', type: 'uuid', isNullable: false },
          { name: 'route_id', type: 'uuid', isNullable: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'consumer_id', type: 'uuid', isNullable: true },
          { name: 'api_key_id', type: 'uuid', isNullable: true },
          { name: 'timestamp', type: 'timestamptz', isNullable: false },
          { name: 'method', type: 'varchar', length: '10', isNullable: false },
          { name: 'path', type: 'varchar', length: '500', isNullable: false },
          { name: 'status_code', type: 'int', isNullable: false },
          { name: 'latency_ms', type: 'decimal', precision: 10, scale: 4, default: 0, isNullable: false },
          { name: 'request_size', type: 'bigint', default: 0, isNullable: false },
          { name: 'response_size', type: 'bigint', default: 0, isNullable: false },
          { name: 'client_ip', type: 'varchar', length: '45', isNullable: true },
          { name: 'user_agent', type: 'text', isNullable: true },
          { name: 'request_headers', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'response_headers', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'request_body', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'response_body', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'matched_route', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'applied_policies', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'error', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_gateway_timestamp', columnNames: ['gateway_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_route_timestamp', columnNames: ['route_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_org_timestamp', columnNames: ['organization_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_consumer_timestamp', columnNames: ['consumer_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_api_key_timestamp', columnNames: ['api_key_id', 'timestamp'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_status_code', columnNames: ['status_code'] }),
    );
    await queryRunner.createIndex(
      'api_logs',
      new TableIndex({ name: 'IDX_api_logs_timestamp', columnNames: ['timestamp'] }),
    );

    await queryRunner.createForeignKey(
      'api_logs',
      new TableForeignKey({
        name: 'FK_api_logs_gateway',
        columnNames: ['gateway_id'],
        referencedTableName: 'api_gateways',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'api_logs',
      new TableForeignKey({
        name: 'FK_api_logs_route',
        columnNames: ['route_id'],
        referencedTableName: 'api_routes',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'api_logs',
      new TableForeignKey({
        name: 'FK_api_logs_consumer',
        columnNames: ['consumer_id'],
        referencedTableName: 'api_consumers',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'api_logs',
      new TableForeignKey({
        name: 'FK_api_logs_api_key',
        columnNames: ['api_key_id'],
        referencedTableName: 'api_keys',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create partition for api_logs by month (if using PostgreSQL partitioning)
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION create_api_logs_partition() RETURNS TRIGGER AS $$
      DECLARE
        partition_name TEXT;
        start_date TIMESTAMP;
        end_date TIMESTAMP;
      BEGIN
        partition_name := 'api_logs_' || to_char(NEW.timestamp, 'YYYY_MM');
        start_date := date_trunc('month', NEW.timestamp);
        end_date := start_date + INTERVAL '1 month';

        IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = partition_name) THEN
          EXECUTE format('CREATE TABLE %I (PARTITION OF api_logs FOR VALUES FROM (%L) TO (%L))', partition_name, start_date, end_date);
        END IF;

        EXECUTE format('INSERT INTO %I VALUES ($1.*)', partition_name) USING NEW;
        RETURN NULL;
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS api_logs_partition_trigger ON api_logs;
      CREATE TRIGGER api_logs_partition_trigger
      BEFORE INSERT ON api_logs
      FOR EACH ROW EXECUTE FUNCTION create_api_logs_partition();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS api_logs_partition_trigger ON api_logs;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS create_api_logs_partition();`);

    await queryRunner.dropTable('api_logs');
    await queryRunner.dropTable('api_analytics');
    await queryRunner.dropTable('api_keys');
    await queryRunner.dropTable('api_subscriptions');
    await queryRunner.dropTable('api_consumers');
    await queryRunner.dropTable('api_policies');
    await queryRunner.dropTable('api_routes');
    await queryRunner.dropTable('api_gateways');
  }
}