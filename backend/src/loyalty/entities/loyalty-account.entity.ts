import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOYALTY_ACCOUNT_STATUS = [
  'active',
  'suspended',
  'closed',
] as const;
export type LoyaltyAccountStatus = (typeof LOYALTY_ACCOUNT_STATUS)[number];

/**
 * Per-customer loyalty account. Tracks lifetime points earned, current
 * spendable balance, tier and tier expiry so the marketplace can reward
 * repeat purchasing and surface tier-aware benefits across checkout;
 */
@Entity('loyalty_accounts')
@Check(
  'CHK_loyalty_account_status',
  "status IN ('active','suspended','closed')",
)
@Index('UQ_loyalty_account_org_customer', ['organization_id', 'customer_id'], {
  unique: true,
})
@Index('IDX_loyalty_account_org_tier', ['organization_id', 'current_tier_id'])
export class LoyaltyAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** External customer reference (order email, customer id, wallet id). */
  @Column({ length: 200 })
  customer_id: string;

  @Column({ length: 200, nullable: true })
  customer_email: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  customer_profile: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: LoyaltyAccountStatus;

  @Column('int', { default: 0 })
  lifetime_points_earned: number;

  @Column('int', { default: 0 })
  lifetime_points_spent: number;

  @Column('int', { default: 0 })
  current_balance: number;

  @Column('int', { default: 0 })
  pending_balance: number;

  @Column({ type: Date, nullable: true })
  tier_expires_at: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  tier_qualification: Record<string, any>;

  @Column({ length: 100, nullable: true })
  current_tier_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  preferences: Record<string, any>;

  @Column({ length: 50, nullable: true })
  source: string | null;

  @Column({ type: 'int', default: 0 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

