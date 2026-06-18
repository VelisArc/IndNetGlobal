import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableIndex,
} from 'typeorm';

export class ScaleUpgrades20260617150000 implements MigrationInterface {
  name = 'ScaleUpgrades20260617150000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidType = isPostgres ? 'uuid' : 'varchar';
    const jsonType = isPostgres ? 'jsonb' : 'json';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    // 1. Add columns to iam_users
    const userTable = 'iam_users';
    if (await queryRunner.hasTable(userTable)) {
      if (!(await queryRunner.hasColumn(userTable, 'preferences'))) {
        await queryRunner.addColumn(
          userTable,
          new TableColumn({
            name: 'preferences',
            type: jsonType,
            isNullable: true,
          }),
        );
      }
      if (!(await queryRunner.hasColumn(userTable, 'device_history'))) {
        await queryRunner.addColumn(
          userTable,
          new TableColumn({
            name: 'device_history',
            type: jsonType,
            isNullable: true,
          }),
        );
      }
      if (!(await queryRunner.hasColumn(userTable, 'locations'))) {
        await queryRunner.addColumn(
          userTable,
          new TableColumn({
            name: 'locations',
            type: jsonType,
            isNullable: true,
          }),
        );
      }
    }

    // 2. Add column to inventory_items
    const inventoryItemTable = 'inventory_items';
    if (await queryRunner.hasTable(inventoryItemTable)) {
      if (!(await queryRunner.hasColumn(inventoryItemTable, 'version'))) {
        await queryRunner.addColumn(
          inventoryItemTable,
          new TableColumn({
            name: 'version',
            type: 'integer',
            default: 1,
          }),
        );
      }
    }

    // Helpers for ID column
    const idCol = () =>
      new TableColumn({
        name: 'id',
        type: uuidType,
        isPrimary: true,
        generationStrategy: isPostgres ? 'uuid' : undefined,
        default: isPostgres ? 'uuid_generate_v4()' : undefined,
      });

    // 3. auth_sso_providers
    if (!(await queryRunner.hasTable('auth_sso_providers'))) {
      await queryRunner.createTable(
        new Table({
          name: 'auth_sso_providers',
          columns: [
            idCol(),
            { name: 'organization_id', type: uuidType },
            { name: 'type', type: 'varchar' },
            { name: 'name', type: 'varchar' },
            { name: 'enabled', type: 'boolean', default: true },
            { name: 'config', type: jsonType, isNullable: true },
            { name: 'domain_whitelist', type: jsonType, isNullable: true },
            { name: 'default_role', type: 'varchar', default: "'user'" },
            { name: 'auto_provision', type: 'boolean', default: true },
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
        'auth_sso_providers',
        new TableIndex({
          name: 'idx_auth_sso_providers_org_id',
          columnNames: ['organization_id'],
        }),
      );
    }

    // 4. auth_user_devices
    if (!(await queryRunner.hasTable('auth_user_devices'))) {
      await queryRunner.createTable(
        new Table({
          name: 'auth_user_devices',
          columns: [
            idCol(),
            { name: 'user_id', type: uuidType },
            { name: 'device_name', type: 'varchar' },
            { name: 'device_type', type: 'varchar' },
            { name: 'os', type: 'varchar' },
            { name: 'browser', type: 'varchar' },
            { name: 'ip_address', type: 'varchar' },
            { name: 'last_used_at', type: timestampType },
            { name: 'is_trusted', type: 'boolean', default: false },
            { name: 'fingerprint', type: 'varchar' },
            { name: 'location', type: jsonType, isNullable: true },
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
        'auth_user_devices',
        new TableIndex({
          name: 'idx_auth_user_devices_user_id',
          columnNames: ['user_id'],
        }),
      );
      await queryRunner.createIndex(
        'auth_user_devices',
        new TableIndex({
          name: 'idx_auth_user_devices_fingerprint',
          columnNames: ['fingerprint'],
        }),
      );
    }

    // 5. auth_backup_codes
    if (!(await queryRunner.hasTable('auth_backup_codes'))) {
      await queryRunner.createTable(
        new Table({
          name: 'auth_backup_codes',
          columns: [
            idCol(),
            { name: 'user_id', type: uuidType },
            { name: 'code', type: 'varchar' },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'auth_backup_codes',
        new TableIndex({
          name: 'idx_auth_backup_codes_user_id',
          columnNames: ['user_id'],
        }),
      );
    }

    // 6. auth_suspicious_activities
    if (!(await queryRunner.hasTable('auth_suspicious_activities'))) {
      await queryRunner.createTable(
        new Table({
          name: 'auth_suspicious_activities',
          columns: [
            idCol(),
            { name: 'type', type: 'varchar' },
            { name: 'severity', type: 'varchar' },
            { name: 'user_id', type: uuidType },
            { name: 'detected_at', type: timestampType },
            { name: 'details', type: jsonType, isNullable: true },
          ],
        }),
      );
      await queryRunner.createIndex(
        'auth_suspicious_activities',
        new TableIndex({
          name: 'idx_auth_susp_act_user_id',
          columnNames: ['user_id'],
        }),
      );
    }

    // 7. auth_recent_login_attempts
    if (!(await queryRunner.hasTable('auth_recent_login_attempts'))) {
      await queryRunner.createTable(
        new Table({
          name: 'auth_recent_login_attempts',
          columns: [
            idCol(),
            { name: 'user_id', type: uuidType },
            { name: 'success', type: 'boolean' },
            { name: 'timestamp', type: timestampType },
            { name: 'ip', type: 'varchar' },
          ],
        }),
      );
      await queryRunner.createIndex(
        'auth_recent_login_attempts',
        new TableIndex({
          name: 'idx_auth_rec_login_user_id',
          columnNames: ['user_id'],
        }),
      );
    }

    // 8. inventory_lots
    if (!(await queryRunner.hasTable('inventory_lots'))) {
      await queryRunner.createTable(
        new Table({
          name: 'inventory_lots',
          columns: [
            idCol(),
            { name: 'item_id', type: uuidType },
            { name: 'lot_number', type: 'varchar' },
            { name: 'batch_number', type: 'varchar', isNullable: true },
            {
              name: 'quantity',
              type: 'decimal',
              precision: 12,
              scale: 4,
              default: 0,
            },
            {
              name: 'manufacturing_date',
              type: timestampType,
              isNullable: true,
            },
            { name: 'expiry_date', type: timestampType, isNullable: true },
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
        'inventory_lots',
        new TableIndex({
          name: 'idx_inventory_lots_item_id',
          columnNames: ['item_id'],
        }),
      );
      await queryRunner.createIndex(
        'inventory_lots',
        new TableIndex({
          name: 'idx_inventory_lots_lot_num',
          columnNames: ['lot_number'],
        }),
      );
    }

    // 9. document_ocr
    if (!(await queryRunner.hasTable('document_ocr'))) {
      await queryRunner.createTable(
        new Table({
          name: 'document_ocr',
          columns: [
            idCol(),
            { name: 'document_id', type: uuidType },
            { name: 'text', type: 'text' },
            { name: 'confidence', type: 'decimal', precision: 5, scale: 4 },
            { name: 'page_count', type: 'integer' },
            {
              name: 'extracted_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'document_ocr',
        new TableIndex({
          name: 'idx_document_ocr_doc_id',
          columnNames: ['document_id'],
        }),
      );
    }

    // 10. document_watermarks
    if (!(await queryRunner.hasTable('document_watermarks'))) {
      await queryRunner.createTable(
        new Table({
          name: 'document_watermarks',
          columns: [
            idCol(),
            { name: 'document_id', type: uuidType },
            { name: 'text', type: 'varchar' },
            {
              name: 'opacity',
              type: 'decimal',
              precision: 3,
              scale: 2,
              default: 0.5,
            },
            { name: 'position', type: 'varchar', default: "'bottom-right'" },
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
        'document_watermarks',
        new TableIndex({
          name: 'idx_doc_watermarks_doc_id_unique',
          columnNames: ['document_id'],
          isUnique: true,
        }),
      );
    }

    // 11. document_signature_requests
    if (!(await queryRunner.hasTable('document_signature_requests'))) {
      await queryRunner.createTable(
        new Table({
          name: 'document_signature_requests',
          columns: [
            idCol(),
            { name: 'document_id', type: uuidType },
            { name: 'signer_email', type: 'varchar' },
            { name: 'signer_name', type: 'varchar' },
            { name: 'token', type: 'varchar' },
            { name: 'status', type: 'varchar', default: "'pending'" },
            { name: 'expires_at', type: timestampType, isNullable: true },
            { name: 'signing_url', type: 'text', isNullable: true },
            { name: 'signature_hash', type: 'varchar', isNullable: true },
            { name: 'ip_address', type: 'varchar', isNullable: true },
            { name: 'user_agent', type: 'varchar', isNullable: true },
            { name: 'signed_at', type: timestampType, isNullable: true },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );
      await queryRunner.createIndex(
        'document_signature_requests',
        new TableIndex({
          name: 'idx_doc_sig_req_doc_id',
          columnNames: ['document_id'],
        }),
      );
      await queryRunner.createIndex(
        'document_signature_requests',
        new TableIndex({
          name: 'idx_doc_sig_req_token_unique',
          columnNames: ['token'],
          isUnique: true,
        }),
      );
    }

    // 12. payment_gateway_orders
    if (!(await queryRunner.hasTable('payment_gateway_orders'))) {
      await queryRunner.createTable(
        new Table({
          name: 'payment_gateway_orders',
          columns: [
            idCol(),
            { name: 'order_id', type: 'varchar' },
            { name: 'provider', type: 'varchar' },
            { name: 'amount', type: 'decimal', precision: 15, scale: 2 },
            { name: 'currency', type: 'varchar' },
            { name: 'status', type: 'varchar', default: "'created'" },
            { name: 'payment_url', type: 'text', isNullable: true },
            { name: 'expires_at', type: timestampType, isNullable: true },
            { name: 'metadata', type: jsonType, isNullable: true },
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
        'payment_gateway_orders',
        new TableIndex({
          name: 'idx_pay_gate_orders_order_id_unique',
          columnNames: ['order_id'],
          isUnique: true,
        }),
      );
    }

    // 13. payment_exchange_rates
    if (!(await queryRunner.hasTable('payment_exchange_rates'))) {
      await queryRunner.createTable(
        new Table({
          name: 'payment_exchange_rates',
          columns: [
            idCol(),
            { name: 'from_currency', type: 'varchar' },
            { name: 'to_currency', type: 'varchar' },
            { name: 'rate', type: 'decimal', precision: 10, scale: 6 },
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
        'payment_exchange_rates',
        new TableIndex({
          name: 'idx_pay_exch_rates_from_to_unique',
          columnNames: ['from_currency', 'to_currency'],
          isUnique: true,
        }),
      );
    }

    // 14. payment_recurring_schedules
    if (!(await queryRunner.hasTable('payment_recurring_schedules'))) {
      await queryRunner.createTable(
        new Table({
          name: 'payment_recurring_schedules',
          columns: [
            idCol(),
            { name: 'organization_id', type: uuidType },
            { name: 'template_invoice_id', type: uuidType },
            { name: 'frequency', type: 'varchar' },
            { name: 'start_date', type: 'varchar' },
            { name: 'end_date', type: 'varchar', isNullable: true },
            { name: 'day_of_month', type: 'integer', isNullable: true },
            { name: 'supplier_name', type: 'varchar', isNullable: true },
            { name: 'next_run', type: 'varchar', isNullable: true },
            { name: 'last_run', type: 'varchar', isNullable: true },
            { name: 'runs_count', type: 'integer', default: 0 },
            { name: 'is_active', type: 'boolean', default: true },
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
        'payment_recurring_schedules',
        new TableIndex({
          name: 'idx_pay_recur_sched_org_id',
          columnNames: ['organization_id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop new tables
    const tables = [
      'payment_recurring_schedules',
      'payment_exchange_rates',
      'payment_gateway_orders',
      'document_signature_requests',
      'document_watermarks',
      'document_ocr',
      'inventory_lots',
      'auth_recent_login_attempts',
      'auth_suspicious_activities',
      'auth_backup_codes',
      'auth_user_devices',
      'auth_sso_providers',
    ];

    for (const table of tables) {
      if (await queryRunner.hasTable(table)) {
        await queryRunner.dropTable(table);
      }
    }

    // Drop version column from inventory_items
    const inventoryItemTable = 'inventory_items';
    if (await queryRunner.hasTable(inventoryItemTable)) {
      if (await queryRunner.hasColumn(inventoryItemTable, 'version')) {
        await queryRunner.dropColumn(inventoryItemTable, 'version');
      }
    }

    // Drop columns from iam_users
    const userTable = 'iam_users';
    if (await queryRunner.hasTable(userTable)) {
      for (const col of ['preferences', 'device_history', 'locations']) {
        if (await queryRunner.hasColumn(userTable, col)) {
          await queryRunner.dropColumn(userTable, col);
        }
      }
    }
  }
}
