import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class Rebates20261204050000 implements MigrationInterface {
  name = 'Rebates20261204050000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'rebate_agreements',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          {
            name: 'status',
            type: 'enum',
            enum: ['draft', 'active', 'suspended', 'expired', 'terminated'],
            default: "'draft'",
          },
          { name: 'basis', type: 'varchar', length: '30', isNullable: false },
          { name: 'tier_mode', type: 'varchar', length: '30', isNullable: false },
          { name: 'tiers', type: 'jsonb', isNullable: false },
          { name: 'cap', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'start_date', type: 'date', isNullable: false },
          { name: 'end_date', type: 'date', isNullable: false },
          { name: 'settlement_frequency', type: 'varchar', length: '20', default: "'quarterly'" },
          { name: 'total_earned', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'total_paid', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'rebate_agreements',
      new TableIndex({ name: 'IDX_rebate_agreements_org_supplier', columnNames: ['organization_id', 'supplier_id'] }),
    );
    await queryRunner.createIndex(
      'rebate_agreements',
      new TableIndex({ name: 'IDX_rebate_agreements_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'rebate_agreements',
      new TableIndex({ name: 'IDX_rebate_agreements_org_dates', columnNames: ['organization_id', 'start_date', 'end_date'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'rebate_claims',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'agreement_id', type: 'uuid', isNullable: false },
          { name: 'period_key', type: 'varchar', length: '30', isNullable: false },
          { name: 'period_start', type: 'date', isNullable: false },
          { name: 'period_end', type: 'date', isNullable: false },
          { name: 'eligible_spend', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'earned_amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'tier_breakdown', type: 'jsonb', isNullable: true },
          { name: 'capped', type: 'boolean', default: false },
          {
            name: 'status',
            type: 'enum',
            enum: ['draft', 'pending', 'approved', 'rejected', 'paid'],
            default: "'draft'",
          },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'approved_at', type: 'timestamp', isNullable: true },
          { name: 'paid_at', type: 'timestamp', isNullable: true },
          { name: 'rejection_reason', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'rebate_claims',
      new TableIndex({ name: 'IDX_rebate_claims_org_agreement', columnNames: ['organization_id', 'agreement_id'] }),
    );
    await queryRunner.createIndex(
      'rebate_claims',
      new TableIndex({ name: 'IDX_rebate_claims_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'rebate_claims',
      new TableIndex({ name: 'IDX_rebate_claims_org_period', columnNames: ['organization_id', 'period_key'], isUnique: true }),
    );

    await queryRunner.createForeignKey(
      'rebate_claims',
      new TableForeignKey({
        name: 'FK_rebate_claims_agreement',
        columnNames: ['agreement_id'],
        referencedTableName: 'rebate_agreements',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('rebate_claims', 'FK_rebate_claims_agreement');
    await queryRunner.dropTable('rebate_claims');
    await queryRunner.dropTable('rebate_agreements');
  }
}
