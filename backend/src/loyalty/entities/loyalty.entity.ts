import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum LoyaltyProgramStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum LoyaltyTier {
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  PLATINUM = 'platinum',
  DIAMOND = 'diamond',
}

export enum PointsTransactionType {
  EARN = 'earn',
  REDEEM = 'redeem',
  EXPIRE = 'expire',
  ADJUST = 'adjust',
  BONUS = 'bonus',
  PENALTY = 'penalty',
}

export enum RewardStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  EXPIRED = 'expired',
  REDEEMED = 'redeemed',
}

@Entity('loyalty_programs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'name'], { unique: true })
export class LoyaltyProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'name', type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({
    name: 'status',
    type: 'simple-enum',
    enum: LoyaltyProgramStatus,
    default: LoyaltyProgramStatus.DRAFT,
  })
  status: LoyaltyProgramStatus;

  @Column({ name: 'points_per_currency_unit', type: 'decimal', precision: 6, scale: 2, default: 1 })
  points_per_currency_unit: number;

  @Column({ name: 'currency_unit_value', type: 'decimal', precision: 10, scale: 2, default: 100 })
  currency_unit_value: number;

  @Column({ name: 'points_expiry_months', type: 'int', nullable: true })
  points_expiry_months: number | null;

  @Column({ name: 'tier_config', type: 'simple-json', default: '{}' })
  tier_config: Record<string, any>;

  @Column({ name: 'earning_rules', type: 'simple-json', default: '[]' })
  earning_rules: any[];

  @Column({ name: 'redemption_rules', type: 'simple-json', default: '[]' })
  redemption_rules: any[];

  @Column({ name: 'is_auto_enroll', type: 'boolean', default: false })
  is_auto_enroll: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('loyalty_customer_accounts')
@Index(['organization_id', 'customer_profile_id'], { unique: true })
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'status'])
export class LoyaltyCustomerAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_profile_id', type: 'uuid' })
  customer_profile_id: string;

  @Column({ name: 'program_id', type: 'uuid' })
  program_id: string;

  @Column({
    name: 'tier',
    type: 'simple-enum',
    enum: LoyaltyTier,
    default: LoyaltyTier.BRONZE,
  })
  tier: LoyaltyTier;

  @Column({ name: 'current_points', type: 'int', default: 0 })
  current_points: number;

  @Column({ name: 'lifetime_points_earned', type: 'int', default: 0 })
  lifetime_points_earned: number;

  @Column({ name: 'lifetime_points_redeemed', type: 'int', default: 0 })
  lifetime_points_redeemed: number;

  @Column({ name: 'tier_progress_points', type: 'int', default: 0 })
  tier_progress_points: number;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'active' })
  status: string;

  @Column({ name: 'tier_achieved_at', type: Date, nullable: true })
  tier_achieved_at: Date | null;

  @Column({ name: 'tier_expires_at', type: Date, nullable: true })
  tier_expires_at: Date | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('loyalty_points_transactions')
@Index(['organization_id', 'customer_account_id'])
@Index(['organization_id', 'transaction_type'])
@Index(['organization_id', 'created_at'])
@Index(['organization_id', 'reference_id', 'reference_type'])
export class LoyaltyPointsTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_account_id', type: 'uuid' })
  customer_account_id: string;

  @ManyToOne(() => LoyaltyCustomerAccount)
  @JoinColumn({ name: 'customer_account_id' })
  customer_account: LoyaltyCustomerAccount;

  @Column({
    name: 'transaction_type',
    type: 'simple-enum',
    enum: PointsTransactionType,
  })
  transaction_type: PointsTransactionType;

  @Column({ name: 'points', type: 'int' })
  points: number;

  @Column({ name: 'balance_after', type: 'int' })
  balance_after: number;

  @Column({ name: 'reference_type', type: 'varchar', length: 50, nullable: true })
  reference_type: string | null;

  @Column({ name: 'reference_id', type: 'varchar', length: 100, nullable: true })
  reference_id: string | null;

  @Column({ name: 'description', type: 'varchar', length: 500 })
  description: string;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expires_at: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}

@Entity('loyalty_rewards')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'name'], { unique: true })
export class LoyaltyReward {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'name', type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'points_cost', type: 'int' })
  points_cost: number;

  @Column({
    name: 'status',
    type: 'simple-enum',
    enum: RewardStatus,
    default: RewardStatus.ACTIVE,
  })
  status: RewardStatus;

  @Column({ name: 'reward_type', type: 'varchar', length: 50 })
  reward_type: string;

  @Column({ name: 'config', type: 'simple-json', default: '{}' })
  config: Record<string, any>;

  @Column({ name: 'max_redemptions_per_customer', type: 'int', nullable: true })
  max_redemptions_per_customer: number | null;

  @Column({ name: 'max_redemptions_total', type: 'int', nullable: true })
  max_redemptions_total: number | null;

  @Column({ name: 'current_redemptions', type: 'int', default: 0 })
  current_redemptions: number;

  @Column({ name: 'starts_at', type: Date, nullable: true })
  starts_at: Date | null;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expires_at: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('loyalty_reward_redemptions')
@Index(['organization_id', 'customer_account_id'])
@Index(['organization_id', 'reward_id'])
@Index(['organization_id', 'created_at'])
export class LoyaltyRewardRedemption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_account_id', type: 'uuid' })
  customer_account_id: string;

  @Column({ name: 'reward_id', type: 'uuid' })
  reward_id: string;

  @Column({ name: 'points_spent', type: 'int' })
  points_spent: number;

  @Column({ name: 'status', type: 'varchar', length: 30, default: 'fulfilled' })
  status: string;

  @Column({ name: 'fulfilled_at', type: Date, nullable: true })
  fulfilled_at: Date | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}

