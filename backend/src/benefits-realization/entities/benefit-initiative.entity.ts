import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BENEFIT_CATEGORY = [
  'cost_reduction',
  'revenue_growth',
  'risk_avoidance',
  'efficiency',
  'working_capital',
  'strategic',
] as const;
export type BenefitCategory = (typeof BENEFIT_CATEGORY)[number];

export const BENEFIT_STATUS = [
  'planned',
  'active',
  'on_hold',
  'realized',
  'at_risk',
  'cancelled',
  'archived',
] as const;
export type BenefitStatus = (typeof BENEFIT_STATUS)[number];

export const BENEFIT_CADENCE = ['one_time', 'monthly', 'quarterly', 'annually'] as const;
export type BenefitCadence = (typeof BENEFIT_CADENCE)[number];

@Entity('benefit_initiatives')
@Index('IDX_benefit_initiative_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_benefit_initiative_org_owner', ['organization_id', 'owner_user_id'])
export class BenefitInitiative {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 32, default: 'cost_reduction' })
  category: BenefitCategory;

  @Column({ length: 20, default: 'planned' })
  status: BenefitStatus;

  /** Owning individual for delivery of the benefit. */
  @Column({ length: 120, nullable: true })
  owner_user_id: string;

  /** Executive accountable for the business case. */
  @Column({ length: 120, nullable: true })
  sponsor_user_id: string;

  @Column({ length: 120, nullable: true })
  portfolio: string;

  @Column({ type: 'simple-json', default: '[]' })
  value_categories: string[];

  @Column({ type: Date, nullable: true })
  start_date: Date;

  @Column({ type: Date, nullable: true })
  target_date: Date;

  /** Measured starting point before the initiative ran. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  baseline_value: number;

  /** The number the business case promises. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  target_value: number;

  /** Latest cumulative measurement, maintained by the service. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  current_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  realized_value: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  realization_percentage: number;

  /** Percentage of target that must be met for the initiative to count. */
  @Column({ type: 'decimal', precision: 8, scale: 2, default: 100 })
  realization_target_percentage: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ length: 60, default: 'usd' })
  measurement_unit: string;

  @Column({ length: 20, default: 'quarterly' })
  measurement_cadence: BenefitCadence;

  @Column({ length: 200, nullable: true })
  investment_case_ref: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ length: 120, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}