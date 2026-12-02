import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One band of a graduated commission ladder.
 *
 * `lower_bound` is inclusive and expressed in attainment **percent** so a tier
 * at 0-100% pays `rate_percent` on everything, while the next tier only applies
 * to attainment above 100%. `accelerator_percent` is an optional uplift applied
 * on top of the rate for that band.
 */
@Entity('commission_tiers')
@Check('CHK_commission_tier_rate', 'rate_percent >= 0 AND rate_percent <= 100')
@Check('CHK_commission_tier_accelerator', 'accelerator_percent >= 0 AND accelerator_percent <= 500')
@Check('CHK_commission_tier_bounds', 'lower_bound >= 0 AND (upper_bound IS NULL OR upper_bound > lower_bound)')
@Index('UQ_commission_tier_plan_bound', ['plan_id', 'lower_bound'], { unique: true })
@Index('IDX_commission_tier_plan', ['plan_id'])
export class CommissionTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 64 })
  plan_id: string;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  lower_bound: number;

  /** `null` means uncapped (the top tier). */
  @Column({ type: 'decimal', precision: 8, scale: 2, nullable: true })
  upper_bound: number | null;

  @Column({ length: 120, default: '' })
  label: string;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  rate_percent: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  accelerator_percent: number;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}