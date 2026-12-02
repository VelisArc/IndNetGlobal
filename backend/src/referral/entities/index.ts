import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ReferralProgramType = 'referral' | 'affiliate';
export type ReferralProgramStatus = 'draft' | 'active' | 'paused' | 'closed';
export type RewardType = 'credit' | 'cash' | 'gift_card' | 'percentage';
export type ReferralStatus =
  | 'pending'
  | 'qualified'
  | 'rewarded'
  | 'rejected'
  | 'expired';

/** A governed referral or affiliate programme with a reward policy. */
@Entity('referral_programs')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class ReferralProgram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 20, default: 'referral' })
  type!: ReferralProgramType;

  @Column({ name: 'reward_type', type: 'varchar', length: 20, default: 'credit' })
  rewardType!: RewardType;

  @Column({ name: 'reward_amount', type: 'decimal', precision: 12, scale: 2, default: 0 })
  rewardAmount!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'min_qualifying_amount', type: 'decimal', precision: 12, scale: 2, default: 0 })
  minQualifyingAmount!: number;

  @Column({ name: 'attribution_days', default: 30 })
  attributionDays!: number;

  @Column({ name: 'block_self_referral', default: true })
  blockSelfReferral!: boolean;

  @Column({ name: 'max_rewards', default: 0 })
  maxRewards!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: ReferralProgramStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A single referral with its attribution window and reward lifecycle. */
@Entity('referrals')
@Index(['organizationId'])
@Index(['organizationId', 'programId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'referrerRef'])
@Index(['organizationId', 'code'], { unique: true })
export class Referral {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'program_id', type: 'uuid' })
  programId!: string;

  @Column({ length: 64 })
  code!: string;

  @Column({ name: 'referrer_ref', length: 100 })
  referrerRef!: string;

  @Column({ name: 'referrer_name', length: 200, nullable: true })
  referrerName?: string | null;

  @Column({ name: 'referred_ref', length: 100, nullable: true })
  referredRef?: string | null;

  @Column({ name: 'referred_name', length: 200, nullable: true })
  referredName?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: ReferralStatus;

  @Column({ name: 'qualifying_order_ref', length: 120, nullable: true })
  qualifyingOrderRef?: string | null;

  @Column({ name: 'qualifying_amount', type: 'decimal', precision: 12, scale: 2, default: 0 })
  qualifyingAmount!: number;

  @Column({ name: 'reward_amount', type: 'decimal', precision: 12, scale: 2, default: 0 })
  rewardAmount!: number;

  @Column({ name: 'rewarded_at', type: Date, nullable: true })
  rewardedAt?: Date | null;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expiresAt?: Date | null;

  @Column({ name: 'rejected_reason', type: 'text', nullable: true })
  rejectedReason?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only event timeline shared by programmes and referrals. */
@Entity('referral_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class ReferralEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
