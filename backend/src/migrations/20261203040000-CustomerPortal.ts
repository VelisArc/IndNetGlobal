import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class CustomerPortal20261203040000 implements MigrationInterface {
  name = 'CustomerPortal20261203040000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'customer_portal_customers',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'email', type: 'varchar', length: '255', isNullable: false },
          { name: 'phone', type: 'varchar', length: '255', isNullable: true },
          { name: 'company', type: 'varchar', length: '255', isNullable: false },
          { name: 'address', type: 'text', isNullable: true },
          { name: 'gstin', type: 'varchar', length: '100', isNullable: true },
          { name: 'pan', type: 'varchar', length: '100', isNullable: true },
          {
            name: 'status',
            type: 'enum',
            enum: ['active', 'pending', 'suspended', 'rejected'],
            default: "'pending'",
          },
          {
            name: 'tier',
            type: 'enum',
            enum: ['standard', 'premium', 'enterprise'],
            default: "'standard'",
          },
          { name: 'credit_limit', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'credit_used', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'total_spent', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'total_orders', type: 'int', default: 0 },
          { name: 'last_login', type: 'timestamp', isNullable: true },
          { name: 'approved_at', type: 'timestamp', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'suspended_at', type: 'timestamp', isNullable: true },
          { name: 'suspended_by', type: 'uuid', isNullable: true },
          { name: 'suspension_reason', type: 'text', isNullable: true },
          { name: 'preferences', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'customer_portal_customers',
      new TableIndex({
        name: 'IDX_customer_portal_customers_org_email',
        columnNames: ['organization_id', 'email'],
        isUnique: true,
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_customers',
      new TableIndex({
        name: 'IDX_customer_portal_customers_org_status',
        columnNames: ['organization_id', 'status'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_customers',
      new TableIndex({
        name: 'IDX_customer_portal_customers_org_tier',
        columnNames: ['organization_id', 'tier'],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'customer_portal_settings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'portal_enabled', type: 'boolean', default: true },
          { name: 'self_registration_enabled', type: 'boolean', default: false },
          { name: 'require_approval', type: 'boolean', default: true },
          { name: 'credit_check_enabled', type: 'boolean', default: true },
          { name: 'default_credit_limit', type: 'decimal', precision: 15, scale: 2, default: 100000 },
          { name: 'payment_terms_days', type: 'int', default: 30 },
          { name: 'show_pricing', type: 'boolean', default: true },
          { name: 'show_inventory', type: 'boolean', default: true },
          { name: 'allow_guest_checkout', type: 'boolean', default: false },
          { name: 'branding', type: 'jsonb', isNullable: true },
          { name: 'notification_templates', type: 'jsonb', isNullable: true },
          { name: 'integrations', type: 'jsonb', isNullable: true },
          { name: 'features', type: 'jsonb', isNullable: true },
          { name: 'seo', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'customer_portal_settings',
      new TableIndex({
        name: 'IDX_customer_portal_settings_org',
        columnNames: ['organization_id'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'customer_portal_access_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          {
            name: 'access_type',
            type: 'enum',
            enum: [
              'login', 'logout', 'view_product', 'view_order', 'place_order',
              'view_invoice', 'download_invoice', 'make_payment', 'update_profile',
              'request_quote', 'view_catalog', 'search', 'failed_login',
              'password_reset', 'session_expired',
            ],
            isNullable: false,
          },
          { name: 'ip_address', type: 'varchar', length: '45', isNullable: false },
          { name: 'user_agent', type: 'text', isNullable: true },
          { name: 'referrer', type: 'varchar', length: '255', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'success', type: 'boolean', default: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'customer_portal_access_logs',
      new TableIndex({
        name: 'IDX_customer_portal_access_logs_org_customer',
        columnNames: ['organization_id', 'customer_id'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_access_logs',
      new TableIndex({
        name: 'IDX_customer_portal_access_logs_org_created',
        columnNames: ['organization_id', 'created_at'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_access_logs',
      new TableIndex({
        name: 'IDX_customer_portal_access_logs_customer_type',
        columnNames: ['customer_id', 'access_type'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_access_logs',
      new TableIndex({
        name: 'IDX_customer_portal_access_logs_ip',
        columnNames: ['ip_address'],
      }),
    );

    await queryRunner.createForeignKey(
      'customer_portal_access_logs',
      new TableForeignKey({
        name: 'FK_customer_portal_access_logs_customer',
        columnNames: ['customer_id'],
        referencedTableName: 'customer_portal_customers',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'customer_portal_notifications',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          {
            name: 'type',
            type: 'enum',
            enum: [
              'order_confirmed', 'order_shipped', 'order_delivered', 'order_cancelled',
              'invoice_generated', 'payment_received', 'payment_failed', 'payment_reminder',
              'credit_limit_warning', 'credit_limit_exceeded', 'account_approved',
              'account_rejected', 'account_suspended', 'welcome', 'promotional',
              'system_maintenance', 'quote_received', 'quote_accepted', 'quote_rejected',
              'return_initiated', 'return_approved', 'return_rejected', 'back_in_stock', 'price_drop',
            ],
            isNullable: false,
          },
          {
            name: 'channel',
            type: 'enum',
            enum: ['email', 'sms', 'whatsapp', 'in_app', 'push'],
            isNullable: false,
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['pending', 'sent', 'delivered', 'failed', 'read'],
            default: "'pending'",
          },
          { name: 'subject', type: 'varchar', length: '255', isNullable: false },
          { name: 'message', type: 'text', isNullable: false },
          { name: 'data', type: 'jsonb', isNullable: true },
          { name: 'related_entity_id', type: 'uuid', isNullable: true },
          { name: 'related_entity_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'sent_at', type: 'timestamp', isNullable: true },
          { name: 'delivered_at', type: 'timestamp', isNullable: true },
          { name: 'read_at', type: 'timestamp', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'retry_count', type: 'int', default: 0 },
          { name: 'next_retry_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'customer_portal_notifications',
      new TableIndex({
        name: 'IDX_customer_portal_notifications_org_customer',
        columnNames: ['organization_id', 'customer_id'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_notifications',
      new TableIndex({
        name: 'IDX_customer_portal_notifications_org_status',
        columnNames: ['organization_id', 'status'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_notifications',
      new TableIndex({
        name: 'IDX_customer_portal_notifications_customer_read',
        columnNames: ['customer_id', 'read_at'],
      }),
    );

    await queryRunner.createIndex(
      'customer_portal_notifications',
      new TableIndex({
        name: 'IDX_customer_portal_notifications_type_created',
        columnNames: ['type', 'created_at'],
      }),
    );

    await queryRunner.createForeignKey(
      'customer_portal_notifications',
      new TableForeignKey({
        name: 'FK_customer_portal_notifications_customer',
        columnNames: ['customer_id'],
        referencedTableName: 'customer_portal_customers',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('customer_portal_notifications', 'FK_customer_portal_notifications_customer');
    await queryRunner.dropTable('customer_portal_notifications');

    await queryRunner.dropForeignKey('customer_portal_access_logs', 'FK_customer_portal_access_logs_customer');
    await queryRunner.dropTable('customer_portal_access_logs');

    await queryRunner.dropTable('customer_portal_settings');
    await queryRunner.dropTable('customer_portal_customers');
  }
}