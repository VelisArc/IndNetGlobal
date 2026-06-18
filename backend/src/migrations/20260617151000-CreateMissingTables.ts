import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableIndex,
} from 'typeorm';

export class CreateMissingTables20260617151000 implements MigrationInterface {
  name = 'CreateMissingTables20260617151000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidType = isPostgres ? 'uuid' : 'varchar';
    const jsonType = isPostgres ? 'jsonb' : 'json';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    // Helpers for ID column
    const idCol = () =>
      new TableColumn({
        name: 'id',
        type: uuidType,
        isPrimary: true,
        generationStrategy: isPostgres ? 'uuid' : undefined,
        default: isPostgres ? 'uuid_generate_v4()' : undefined,
      });

    // 1. notifications
    if (!(await queryRunner.hasTable('notifications'))) {
      await queryRunner.createTable(
        new Table({
          name: 'notifications',
          columns: [
            idCol(),
            { name: 'user_id', type: uuidType },
            { name: 'type', type: 'varchar', length: '100' },
            { name: 'title', type: 'varchar', length: '300' },
            { name: 'body', type: 'text' },
            {
              name: 'priority',
              type: 'varchar',
              length: '20',
              default: "'normal'",
            },
            { name: 'is_read', type: 'boolean', default: 'false' },
            { name: 'action_data', type: jsonType, isNullable: true },
            { name: 'read_at', type: timestampType, isNullable: true },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
            { name: 'deleted_at', type: timestampType, isNullable: true },
          ],
        }),
      );
      await queryRunner.createIndex(
        'notifications',
        new TableIndex({
          name: 'idx_notifications_user_read_created',
          columnNames: ['user_id', 'is_read', 'created_at'],
        }),
      );
    }

    // 2. search_synonyms
    if (!(await queryRunner.hasTable('search_synonyms'))) {
      await queryRunner.createTable(
        new Table({
          name: 'search_synonyms',
          columns: [
            idCol(),
            { name: 'term', type: 'varchar', length: '200' },
            { name: 'synonyms', type: jsonType },
            {
              name: 'scope',
              type: 'varchar',
              length: '50',
              default: "'global'",
            },
            {
              name: 'industry',
              type: 'varchar',
              length: '100',
              isNullable: true,
            },
            { name: 'organization_id', type: uuidType, isNullable: true },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'search_synonyms',
        new TableIndex({
          name: 'idx_search_synonyms_term',
          columnNames: ['term'],
        }),
      );
    }

    // 3. search_history
    if (!(await queryRunner.hasTable('search_history'))) {
      await queryRunner.createTable(
        new Table({
          name: 'search_history',
          columns: [
            idCol(),
            { name: 'organization_id', type: uuidType },
            { name: 'user_id', type: uuidType, isNullable: true },
            { name: 'query', type: 'varchar', length: '500' },
            { name: 'result_count', type: 'integer', default: 0 },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'search_history',
        new TableIndex({
          name: 'idx_search_history_org_user',
          columnNames: ['organization_id', 'user_id'],
        }),
      );
      await queryRunner.createIndex(
        'search_history',
        new TableIndex({
          name: 'idx_search_history_query',
          columnNames: ['query'],
        }),
      );
    }

    // 4. shipments
    if (!(await queryRunner.hasTable('shipments'))) {
      await queryRunner.createTable(
        new Table({
          name: 'shipments',
          columns: [
            idCol(),
            { name: 'organization_id', type: uuidType },
            { name: 'po_id', type: uuidType },
            { name: 'tracking_number', type: 'varchar', length: '200' },
            {
              name: 'status',
              type: 'varchar',
              length: '100',
              default: "'in_transit'",
            },
            { name: 'carrier', type: 'varchar', length: '100' },
            {
              name: 'service_level',
              type: 'varchar',
              length: '50',
              default: "'standard'",
            },
            {
              name: 'transport_mode',
              type: 'varchar',
              length: '20',
              default: "'road'",
            },
            {
              name: 'origin_country',
              type: 'varchar',
              length: '10',
              default: "'IN'",
            },
            {
              name: 'destination_country',
              type: 'varchar',
              length: '10',
              default: "'IN'",
            },
            {
              name: 'origin_address',
              type: 'varchar',
              length: '200',
              isNullable: true,
            },
            {
              name: 'destination_address',
              type: 'varchar',
              length: '200',
              isNullable: true,
            },
            {
              name: 'estimated_delivery',
              type: timestampType,
              isNullable: true,
            },
            { name: 'actual_delivery', type: timestampType, isNullable: true },
            { name: 'shipped_at', type: timestampType, isNullable: true },
            {
              name: 'weight_kg',
              type: 'decimal',
              precision: 12,
              scale: 2,
              default: 0,
            },
            {
              name: 'volume_cbm',
              type: 'decimal',
              precision: 12,
              scale: 2,
              default: 0,
            },
            {
              name: 'shipping_cost',
              type: 'decimal',
              precision: 12,
              scale: 2,
              default: 0,
            },
            {
              name: 'currency',
              type: 'varchar',
              length: '10',
              default: "'INR'",
            },
            { name: 'container_details', type: jsonType, isNullable: true },
            { name: 'freight_details', type: jsonType, isNullable: true },
            { name: 'customs', type: jsonType, isNullable: true },
            { name: 'tracking_events', type: jsonType, isNullable: true },
            { name: 'notes', type: 'text', isNullable: true },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
            {
              name: 'updated_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'shipments',
        new TableIndex({
          name: 'idx_shipments_org_id',
          columnNames: ['organization_id'],
        }),
      );
      await queryRunner.createIndex(
        'shipments',
        new TableIndex({
          name: 'idx_shipments_tracking_number',
          columnNames: ['tracking_number'],
        }),
      );
      await queryRunner.createIndex(
        'shipments',
        new TableIndex({
          name: 'idx_shipments_po_id',
          columnNames: ['po_id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'shipments',
      'search_history',
      'search_synonyms',
      'notifications',
    ];
    for (const table of tables) {
      if (await queryRunner.hasTable(table)) {
        await queryRunner.dropTable(table);
      }
    }
  }
}
