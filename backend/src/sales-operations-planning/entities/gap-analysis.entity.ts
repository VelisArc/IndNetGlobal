import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const GAP_SEVERITIES = ['balanced', 'watch', 'at_risk', 'critical'] as const;
export type GapSeverity = (typeof GAP_SEVERITIES)[number];

@Entity('sop_gap_analysis')
@Check('CHK_sop_gap_severity', "severity IN ('balanced','watch','at_risk','critical')")
@Check('CHK_sop_gap_fill_rate', 'fill_rate >= 0 AND fill_rate <= 1')
@Index('UQ_sop_gap_cycle_sku', ['organization_id', 'cycle_id', 'sku'], { unique: true })
@Index('IDX_sop_gap_org_severity', ['organization_id', 'severity'])
export class GapAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ type: 'float', default: 0 })
  demand_quantity: number;

  @Column({ type: 'float', default: 0 })
  supply_quantity: number;

  /** supply - demand; negative values are shortages. */
  @Column({ type: 'float', default: 0 })
  gap_quantity: number;

  @Column({ type: 'float', default: 0 })
  coverage_days: number;

  @Column({ type: 'float', default: 1 })
  fill_rate: number;

  @Column({ type: 'varchar', length: 16, default: 'balanced' })
  severity: GapSeverity;

  @Column({ type: 'text', default: '' })
  recommendation: string;

  @Column({ nullable: true })
  computed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
