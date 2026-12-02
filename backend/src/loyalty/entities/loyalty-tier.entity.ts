import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOYALTY_TIER_STATUS = [
  'active',
  'archived',
] as const;
export type LoyaltyTierStatus = (typeof LOYALTY_TIER_STATUS)[number];

/**
 * Configurable loyalty tiers (Bronze, Silver, Gold, Platinum...). Each tier
 * defines points-to-currency conversion, spend thresholds and benefit rules
 * that are evaluated when a customer's account tier is reviewed;
 */
@Entity('loyalty_tiers')
@Check(
  "CHK_loyalty_tier_status",
  "status IN ('active','archived')",
)
@Index('UQ_loyalty_tier_org_level', ['organization_id', 'level'], {
  unique: true,
})
@Index('IDX_loyalty_tier_org_status', ['organization_id', 'status'])
export class LoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 20 })
  level: string;

  @Column('text')
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: LoyaltyTierStatus;

  /**
   * Minimum lifetime points required to reach this tier. Tier 1 (base) is 0;
   */
  @Column('int', { default: 0 })
  min_points: number;

  /**
   * Points multiplier applied to earnings while in this tier (e.g. 1.0, 1.25, 1.5);
   */
  @Column('decimal', { precision: 4, scale: 2, default: 1 })
  points_multiplier: number;

  /** Cash value of one point in the organization's currency (minor units). */
  @Column('int', { default: 0 })
  point_value_minor_units: number;

  /** Benefits as JSON (e.g. free_shipping, priority_support, early_access). */
  @Column({ type: 'simple-json', default: '[]' })
  benefits: string[];

  @Column({ type: 'simple-json', default: '{}' })
  rules: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

