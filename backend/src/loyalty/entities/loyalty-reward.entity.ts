import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOYALTY_REWARD_STATUS = [
  'active',
  'archived',
  'out_of_stock',
] as const;
export type LoyaltyRewardStatus = (typeof LOYALTY_REWARD_STATUS)[number];

export const LOYALTY_REWARD_TYPE = [
  'discount',
  'free_shipping',
  'product',
  'voucher',
  'experience',
] as const;
export type LoyaltyRewardType = (typeof LOYALTY_REWARD_TYPE)[number];

/**
 * Redeemable rewards in the loyalty catalog. Customers spend points to claim
 * rewards; each reward carries a cost, stock limit and validity window;
 */
@Entity('loyalty_rewards')
@Check(
  "CHK_loyalty_reward_status",
  "status IN ('active','archived','out_of_stock')",
)
@Check('CHK_loyalty_reward_cost', 'points_cost >= 0')
@Index('IDX_loyalty_reward_org_status', ['organization_id', 'status'])
@Index('IDX_loyalty_reward_org_type', ['organization_id', 'reward_type'])
export class LoyaltyReward {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column('text')
  description: string;

  @Column({ type: 'varchar', length: 50, default: 'discount' })
  reward_type: LoyaltyRewardType;

  @Column('int')
  points_cost: number;

  @Column({ length: 10, nullable: true })
  currency: string | null;

  @Column('decimal', { precision: 14, scale: 2, nullable: true })
  cash_value_minor_units: number | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: LoyaltyRewardStatus;

  @Column('int', { default: 0 })
  stock_limit: number;

  @Column('int', { default: 0 })
  stock_remaining: number;

  @Column({ length: 100, nullable: true })
  sku: string | null;

  @Column({ length: 500, nullable: true })
  image_url: string | null;

  @Column({ length: 1000, nullable: true })
  terms_url: string | null;

  @Column({ type: Date, nullable: true })
  valid_from: string | null;

  @Column({ type: Date, nullable: true })
  valid_until: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  redemption_rules: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

