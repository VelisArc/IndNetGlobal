import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CARBON_TARGET_TYPE = [
  'absolute_reduction',
  'intensity_reduction',
  'renewable_energy',
  'net_zero',
  'science_based',
  'custom',
] as const;
export type CarbonTargetType = (typeof CARBON_TARGET_TYPE)[number];

export const CARBON_TARGET_STATUS = [
  'draft',
  'active',
  'achieved',
  'missed',
  'expired',
  'revised',
] as const;
export type CarbonTargetStatus = (typeof CARBON_TARGET_STATUS)[number];

export interface CarbonTargetMilestone {
  milestone_id: string;
  target_date: string;
  target_value: number;
  actual_value?: number | null;
  achieved: boolean;
  achieved_at?: string | null;
}

export interface CarbonTargetProgress {
  current_value: number;
  baseline_value: number;
  reduction_achieved: number;
  reduction_percent: number;
  on_track: boolean;
  projected_achievement_date?: string | null;
}

@Entity('carbon_targets')
@Check(
  'CHK_carbon_targets_type',
  "type IN ('absolute_reduction','intensity_reduction','renewable_energy','net_zero','science_based','custom')",
)
@Check(
  'CHK_carbon_targets_status',
  "status IN ('draft','active','achieved','missed','expired','revised')",
)
@Index('UQ_carbon_targets_org_name', ['organization_id', 'name'], { unique: true })
@Index('IDX_carbon_targets_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_carbon_targets_org_type', ['organization_id', 'type', 'status'])
export class CarbonTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: CarbonTargetType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CarbonTargetStatus;

  @Column({ length: 20, nullable: true })
  scope: string | null;

  @Column({ length: 20, nullable: true })
  category: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  baseline: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  target: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  milestones: CarbonTargetMilestone[];

  @Column({ type: 'simple-json', default: '{}' })
  progress: CarbonTargetProgress;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  target_date: string | null;

  @Column({ nullable: true })
  achieved_at: Date | null;

  @Column({ default: 0 })
  milestone_count: number;

  @Column({ default: 0 })
  achieved_milestone_count: number;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
