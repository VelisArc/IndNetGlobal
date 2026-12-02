import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { RebateBasis, RebateTier, TierMode } from '../rebates-math.util';

export enum RebateAgreementStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
}

export enum RebateClaimStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAID = 'paid',
}

@Entity('rebate_agreements')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'start_date', 'end_date'])
export class RebateAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: RebateAgreementStatus,
    default: RebateAgreementStatus.DRAFT,
  })
  status: RebateAgreementStatus;

  @Column({ type: 'varchar', length: 30 })
  basis: RebateBasis;

  @Column({ type: 'varchar', length: 30 })
  tier_mode: TierMode;

  @Column({ type: 'simple-json' })
  tiers: RebateTier[];

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  cap: number;

  @Column({ type: Date })
  start_date: Date;

  @Column({ type: Date })
  end_date: Date;

  @Column({ type: 'varchar', length: 20, default: 'quarterly' })
  settlement_frequency: 'monthly' | 'quarterly' | 'annually';

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_earned: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_paid: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('rebate_claims')
@Index(['organization_id', 'agreement_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'period_key'], { unique: true })
export class RebateClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  agreement_id: string;

  @Column({ type: 'varchar', length: 30 })
  period_key: string;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  eligible_spend: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  earned_amount: number;

  @Column({ type: 'simple-json', nullable: true })
  tier_breakdown: any[];

  @Column({ type: 'boolean', default: false })
  capped: boolean;

  @Column({
    type: 'simple-enum',
    enum: RebateClaimStatus,
    default: RebateClaimStatus.DRAFT,
  })
  status: RebateClaimStatus;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: Date, nullable: true })
  paid_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
