import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class GroupBuyingPools20261130120000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'group_buying_pools',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'pool_number', type: 'varchar', length: '40', isNullable: false },
          { name: 'title', type: 'varchar', length: '240', isNullable: false },
          { name: 'description', type: 'text', isNullable: false, default: "''" },
          { name: 'product_id', type: 'varchar', length: '120', isNullable: true },
          { name: 'product_name', type: 'varchar', length: '300', isNullable: false },
          { name: 'product_sku', type: 'varchar', length: '120', isNullable: false, default: "''" },
          { name: 'category', type: 'varchar', length: '120', isNullable: false, default: "''" },
          { name: 'unit', type: 'varchar', length: '30', isNullable: false, default: "'pcs'" },
          { name: 'currency', type: 'varchar', length: '10', isNullable: false, default: "'INR'" },
          { name: 'base_unit_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'tiers', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'target_quantity', type: 'int', isNullable: false },
          { name: 'committed_quantity', type: 'int', isNullable: false, default: 0 },
          { name: 'min_commit_per_org', type: 'int', isNullable: false, default: 1 },
          { name: 'max_participants', type: 'int', isNullable: true },
          { name: 'status', type: 'varchar', length: '24', isNullable: false, default: "'draft'" },
          { name: 'starts_at', type: 'timestamptz', isNullable: true },
          { name: 'ends_at', type: 'timestamptz', isNullable: true },
          { name: 'delivery_location', type: 'varchar', length: '200', isNullable: false, default: "''" },
          { name: 'incoterms', type: 'varchar', length: '40', isNullable: false, default: "'DAP'" },
          { name: 'payment_terms', type: 'varchar', length: '120', isNullable: false, default: "'Net 30'" },
          { name: 'notes', type: 'text', isNullable: false, default: "''" },
          { name: 'created_by', type: 'varchar', length: '120', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'locked_at', type: 'timestamptz', isNullable: true },
          { name: 'fulfilled_at', type: 'timestamptz', isNullable: true },
          { name: 'cancelled_at', type: 'timestamptz', isNullable: true },
          { name: 'cancel_reason', type: 'varchar', length: '300', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('group_buying_pools', new TableIndex({ name: 'UQ_gb_pool_number', columnNames: ['organization_id', 'pool_number'], isUnique: true }));
    await queryRunner.createIndex('group_buying_pools', new TableIndex({ name: 'IDX_gb_pool_org_status', columnNames: ['organization_id', 'status', 'created_at'] }));
    await queryRunner.createIndex('group_buying_pools', new TableIndex({ name: 'IDX_gb_pool_open_ends', columnNames: ['status', 'ends_at'] }));
    await queryRunner.createForeignKey('group_buying_pools', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'group_buying_pool_participants',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'pool_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'participant_org_name', type: 'varchar', length: '200', isNullable: false, default: "''" },
          { name: 'committed_quantity', type: 'int', isNullable: false },
          { name: 'unit_price_at_commit', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'total_amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'status', type: 'varchar', length: '24', isNullable: false, default: "'committed'" },
          { name: 'joined_at', type: 'timestamptz', isNullable: true },
          { name: 'withdrawn_at', type: 'timestamptz', isNullable: true },
          { name: 'created_by', type: 'varchar', length: '120', isNullable: true },
          { name: 'created_at', type: 'timestamptz', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('group_buying_pool_participants', new TableIndex({ name: 'UQ_gb_participant_pool_org', columnNames: ['pool_id', 'organization_id'], isUnique: true }));
    await queryRunner.createIndex('group_buying_pool_participants', new TableIndex({ name: 'IDX_gb_participant_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('group_buying_pool_participants', new TableIndex({ name: 'IDX_gb_participant_pool_status', columnNames: ['pool_id', 'status'] }));
    await queryRunner.createForeignKey('group_buying_pool_participants', new TableForeignKey({
      columnNames: ['pool_id'], referencedTableName: 'group_buying_pools', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('group_buying_pool_participants', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('group_buying_pool_participants', true);
    await queryRunner.dropTable('group_buying_pools', true);
  }
}
