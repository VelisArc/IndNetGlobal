import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum InsurancePolicyStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum InsuranceClaimStatus {
  INTAKE = 'intake',
  VALIDATING = 'validating',
  ASSESSING = 'assessing',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SETTLED = 'settled',
  WITHDRAWN = 'withdrawn',
}

@Entity('insurance_policies')
@Index(['organization_id', 'policy_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'insured_id'])
@Index('UQ_insurance_active_freight_booking_policy', ['organization_id', 'insured_id'], {
  unique: true,
  where: `insured_type = 'freight_booking' AND status IN ('draft','active','suspended')`,
})
export class InsurancePolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 40 })
  policy_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  insurer_name: string;

  @Column({ type: 'uuid' })
  insured_id: string;

  @Column({ type: 'varchar', length: 40 })
  insured_type: string;

  @Column({ type: 'simple-enum', enum: InsurancePolicyStatus, default: InsurancePolicyStatus.DRAFT })
  status: InsurancePolicyStatus;

  @Column({ type: Date })
  start_date: Date;

  @Column({ type: Date })
  end_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  premium: number;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  earned_premium: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_claims: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  created_by: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('insurance_policy_coverages')
@Index(['organization_id', 'policy_id'])
@Index(['organization_id', 'policy_id', 'code'], { unique: true })
export class PolicyCoverageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'varchar', length: 40 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  sum_insured: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  deductible: number;

  @Column({ type: 'decimal', precision: 7, scale: 4, default: 0 })
  copay_pct: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  aggregate_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  paid_to_date: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('insurance_claims')
@Index(['organization_id', 'policy_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'claim_number'], { unique: true })
@Index('IDX_insurance_claims_freight_booking', ['organization_id', 'freight_booking_id'])
export class InsuranceClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'varchar', length: 40 })
  claim_number: string;

  @Column({ type: 'uuid', nullable: true })
  coverage_id: string;

  /** The freight booking whose cargo loss is covered by this claim. */
  @Column({ type: 'uuid', nullable: true })
  freight_booking_id: string | null;

  @Column({ type: 'varchar', length: 20 })
  incident_type: string;

  @Column({ type: Date })
  incident_date: Date;

  @Column({ type: Date })
  reported_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  reported_loss: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  approved_loss: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  reserve_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  paid_amount: number;

  @Column({ type: 'simple-enum', enum: InsuranceClaimStatus, default: InsuranceClaimStatus.INTAKE })
  status: InsuranceClaimStatus;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  created_by: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('insurance_claim_assessments')
@Index(['organization_id', 'claim_id'])
export class ClaimAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  claim_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  assessed_loss: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  deductible: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  copay: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  recommended_payable: number;

  @Column({ type: 'boolean', default: false })
  within_policy: boolean;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  assessor_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('insurance_claim_settlements')
@Index(['organization_id', 'claim_id'])
export class ClaimSettlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  claim_id: string;

  @Column({ type: 'varchar', length: 40 })
  settlement_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 40 })
  reference: string;

  @Column({ type: Date })
  settled_on: Date;

  @Column({ type: 'varchar', length: 64, nullable: true })
  settled_by: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('insurance_events')
@Index(['organization_id', 'claim_id'])
@Index(['organization_id', 'policy_id'])
export class InsuranceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  policy_id: string;

  @Column({ type: 'uuid', nullable: true })
  claim_id: string;

  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  actor_user_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
