import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
export const SCORECARD_GRADES = ['A', 'B', 'C', 'D', 'F'] as const;
export type ScorecardGradeValue = (typeof SCORECARD_GRADES)[number];

export const SCORECARD_TRENDS = [
  'improving',
  'stable',
  'declining',
] as const;
export type ScorecardTrendValue = (typeof SCORECARD_TRENDS)[number];

/**
 * One supplier quality scorecard for one period. The metric columns are the
 * measured inputs; `composite_score` and `grade` are derived by the scoring
 * rules in the math util so the same supplier always grades the same way.
 */
@Entity('sq_scorecards')
@Check(
  'CHK_sq_scorecard_grade',
  "grade IN ('A','B','C','D','F')",
)
@Check(
  'CHK_sq_scorecard_trend',
  "trend IN ('improving','stable','declining')",
)
@Check('CHK_sq_scorecard_metrics', 'composite_score >= 0 AND composite_score <= 100')
@Check(
  'CHK_sq_scorecard_quantities',
  'parts_received >= 0 AND parts_defective >= 0 AND parts_defective <= parts_received',
)
@Index('UQ_sq_scorecard_period', ['organization_id', 'supplier_id', 'period_start'], {
  unique: true,
})
@Index('IDX_sq_scorecard_org_period', ['organization_id', 'period_start', 'period_end'])
@Index('IDX_sq_scorecard_org_grade', ['organization_id', 'grade', 'period_start'])
export class SupplierScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ type: 'integer', default: 0 })
  parts_received: number;

  @Column({ type: 'integer', default: 0 })
  parts_defective: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  ppm: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  otif_pct: number;

  @Column({ type: 'integer', default: 0 })
  scar_count: number;

  @Column({ type: 'integer', default: 0 })
  ncr_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_hours: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  sla_compliance_pct: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  agreement_compliance_pct: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  composite_score: number;

  @Column({ type: 'varchar', length: 1, default: 'F' })
  grade: ScorecardGradeValue;

  @Column({ type: 'varchar', length: 12, default: 'stable' })
  trend: ScorecardTrendValue;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
