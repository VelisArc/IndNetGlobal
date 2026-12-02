import { MigrationInterface, QueryRunner, Table, TableIndex, TableCheck } from 'typeorm';

/** Additive, reversible PostgreSQL schema for policies, coverages and claims. */
export class InsuranceManagement20261218010000 implements MigrationInterface {
  name = 'InsuranceManagement20261218010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'insurance_policies',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'policy_number', type: 'varchar', length: '40', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'insurer_name', type: 'varchar', length: '40', isNullable: false },
          { name: 'insured_id', type: 'uuid', isNullable: false },
          { name: 'insured_type', type: 'varchar', length: '40', default: "'asset'" },
          {
            name: 'status', type: 'enum',
            enum: ['draft', 'active', 'suspended', 'expired', 'cancelled'], default: "'draft'",
          },
          { name: 'start_date', type: 'date', isNullable: false },
          { name: 'end_date', type: 'date', isNullable: false },
          { name: 'premium', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'currency', type: 'varchar', length: '8', default: "'INR'" },
          { name: 'earned_premium', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'total_claims', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'created_by', type: 'varchar', length: '64', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('insurance_policies', [
      new TableIndex({ name: 'UQ_insurance_policies_number', columnNames: ['organization_id', 'policy_number'], isUnique: true }),
      new TableIndex({ name: 'IDX_insurance_policies_status', columnNames: ['organization_id', 'status'] }),
      new TableIndex({ name: 'IDX_insurance_policies_insured', columnNames: ['organization_id', 'insured_id'] }),
    ]);

    await queryRunner.createTable(
      new Table({
        name: 'insurance_policy_coverages',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'policy_id', type: 'uuid', isNullable: false },
          { name: 'code', type: 'varchar', length: '40', isNullable: false },
          { name: 'description', type: 'varchar', length: '255', isNullable: true },
          { name: 'sum_insured', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'deductible', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'copay_pct', type: 'decimal', precision: 7, scale: 4, default: 0 },
          { name: 'aggregate_limit', type: 'decimal', precision: 18, scale: 2, isNullable: true },
          { name: 'paid_to_date', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'insurance_policy_coverages',
      new TableIndex({ name: 'UQ_insurance_coverages_code', columnNames: ['organization_id', 'policy_id', 'code'], isUnique: true }),
    );
    await queryRunner.createCheckConstraint(
      'insurance_policy_coverages',
      new TableCheck({ name: 'CHK_insurance_coverages_sum', expression: '"sum_insured" > 0' }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'insurance_claims',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'policy_id', type: 'uuid', isNullable: false },
          { name: 'claim_number', type: 'varchar', length: '40', isNullable: false },
          { name: 'coverage_id', type: 'uuid', isNullable: true },
          { name: 'incident_type', type: 'varchar', length: '20', isNullable: false },
          { name: 'incident_date', type: 'date', isNullable: false },
          { name: 'reported_date', type: 'date', isNullable: false },
          { name: 'reported_loss', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'approved_loss', type: 'decimal', precision: 18, scale: 2, isNullable: true },
          { name: 'reserve_amount', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'paid_amount', type: 'decimal', precision: 18, scale: 2, default: 0 },
          {
            name: 'status', type: 'enum',
            enum: ['intake', 'validating', 'assessing', 'approved', 'rejected', 'settled', 'withdrawn'],
            default: "'intake'",
          },
          { name: 'rejection_reason', type: 'text', isNullable: true },
          { name: 'created_by', type: 'varchar', length: '64', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('insurance_claims', [
      new TableIndex({ name: 'UQ_insurance_claims_number', columnNames: ['organization_id', 'claim_number'], isUnique: true }),
      new TableIndex({ name: 'IDX_insurance_claims_policy', columnNames: ['organization_id', 'policy_id'] }),
      new TableIndex({ name: 'IDX_insurance_claims_status', columnNames: ['organization_id', 'status'] }),
    ]);

    await queryRunner.createTable(
      new Table({
        name: 'insurance_claim_assessments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'claim_id', type: 'uuid', isNullable: false },
          { name: 'assessed_loss', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'deductible', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'copay', type: 'decimal', precision: 18, scale: 2, default: 0 },
          { name: 'recommended_payable', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'within_policy', type: 'boolean', default: false },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'assessor_id', type: 'varchar', length: '64', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'insurance_claim_assessments',
      new TableIndex({ name: 'IDX_insurance_assessments_claim', columnNames: ['organization_id', 'claim_id'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'insurance_claim_settlements',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'claim_id', type: 'uuid', isNullable: false },
          { name: 'settlement_number', type: 'varchar', length: '40', isNullable: false },
          { name: 'amount', type: 'decimal', precision: 18, scale: 2, isNullable: false, default: 0 },
          { name: 'reference', type: 'varchar', length: '40', isNullable: false },
          { name: 'settled_on', type: 'date', isNullable: false },
          { name: 'settled_by', type: 'varchar', length: '64', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'insurance_claim_settlements',
      new TableIndex({ name: 'IDX_insurance_settlements_claim', columnNames: ['organization_id', 'claim_id'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'insurance_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'policy_id', type: 'uuid', isNullable: true },
          { name: 'claim_id', type: 'uuid', isNullable: true },
          { name: 'action', type: 'varchar', length: '80', isNullable: false },
          { name: 'actor_user_id', type: 'varchar', length: '64', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await queryRunner.createIndices('insurance_events', [
      new TableIndex({ name: 'IDX_insurance_events_claim', columnNames: ['organization_id', 'claim_id'] }),
      new TableIndex({ name: 'IDX_insurance_events_policy', columnNames: ['organization_id', 'policy_id'] }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('insurance_events', true);
    await queryRunner.dropTable('insurance_claim_settlements', true);
    await queryRunner.dropTable('insurance_claim_assessments', true);
    await queryRunner.dropTable('insurance_claims', true);
    await queryRunner.dropTable('insurance_policy_coverages', true);
    await queryRunner.dropTable('insurance_policies', true);
  }
}
