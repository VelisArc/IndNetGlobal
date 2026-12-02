import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOYALTY_REDEMPTION_STATUS = [
  'pending',
  'fulfilled',
  'cancelled',
  'failed',
] as const;
export type LoyaltyRedemptionStatus = (typeof LOYALTY_REDEMPTION_STATUS)[number];

/**
 * Customer redemptions of loyalty rewards. Each redemption spends points
 * against a loyalty account and records the fulfillment reference;
 */
@Entity('loyalty_redemptions')
@Check(
  "CHK_loyalty_redemption_status",
  "status IN ('pending','fulfilled','cancelled','failed')",
)
@Index('IDX_loyalty_redemption_account', ['loyalty_account_id', 'created_at'])
@Index('IDX_loyalty_redemption_org_status', ['organization_id', 'status'])
@Index('UQ_loyalty_redemption_reward_txn', ['reward_id', 'transaction_id'], {
  unique: true,
  where: '"transaction_id" IS NOT NULL',
})
export class LoyaltyRedemption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  loyalty_account_id: string;

  @Column({ length: 100 })
  reward_id: string;

  @Column('int')
  points_spent: number;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: LoyaltyRedemptionStatus;

  @Column({ length: 100, nullable: true })
  reference_type: string | null;

  @Column({ length: 100, nullable: true })
  reference_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  fulfillment: Record<string, any>;

  @Column({ length: 500, nullable: true })
  notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  transaction_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

