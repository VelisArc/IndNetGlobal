import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ESG_TARGET_TYPES = [
  'emissions_reduction',
  'renewable_energy',
  'waste_reduction',
  'supplier_coverage',
] as const;
export type EsgTargetType = (typeof ESG_TARGET_TYPES)[number];

export const ESG_TARGET_STATUSES = [
  'on_track',
  'at_risk',
  'off_track',
  'achieved',
] as const;
export type EsgTargetStatus = (typeof ESG_TARGET_STATUSES)[number];

/** `2024`, `2024-Q1`, `2024-H2` or `2024-11` — any form compares lexically. */
const PERIOD_RE = /^\d{4}(-(Q[1-4]|H[1-2]|\d{2}))?$/;

export function isValidPeriod(period: unknown): boolean {
  return typeof period === 'string' && PERIOD_RE.test(period.trim());
}

@Entity('esg_targets')
@Check(
  'CHK_esg_target_type',
  "target_type IN ('emissions_reduction','renewable_energy','waste_reduction','supplier_coverage')",
)
@Check(
  'CHK_esg_target_status',
  "status IN ('on_track','at_risk','off_track','achieved')",
)
@Check('CHK_esg_target_baseline', 'baseline_value >= 0')
@Check('CHK_esg_target_value', 'target_value >= 0')
@Check('CHK_esg_target_progress', 'progress_pct >= 0 AND progress_pct <= 100')
@Index('IDX_esg_target_org_period', ['organization_id', 'target_period'])
export class EsgTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'varchar', length: 32, default: 'emissions_reduction' })
  target_type: EsgTargetType;

  @Column('decimal', { precision: 16, scale: 4, default: 0 })
  baseline_value: number;

  @Column({ length: 8 })
  baseline_period: string;

  @Column('decimal', { precision: 16, scale: 4, default: 0 })
  target_value: number;

  @Column({ length: 8 })
  target_period: string;

  @Column({ length: 40 })
  unit: string;

  @Column({ type: 'varchar', length: 16, default: 'on_track' })
  status: EsgTargetStatus;

  @Column('decimal', { precision: 6, scale: 2, default: 0 })
  progress_pct: number;

  @Column({ length: 160, nullable: true })
  owner: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}