import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_RISK_RATINGS = [
  'acceptable',
  'action_required',
  'unacceptable',
  'intolerable',
] as const;
export type IhRiskRating = (typeof IH_RISK_RATINGS)[number];

export const IH_CONTROL_HIERARCHY = [
  'elimination',
  'substitution',
  'engineering',
  'administrative',
  'ppe',
] as const;
export type IhControlHierarchy = (typeof IH_CONTROL_HIERARCHY)[number];

export const IH_ASSESSMENT_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'closed',
] as const;
export type IhAssessmentStatus = (typeof IH_ASSESSMENT_STATUSES)[number];

/**
 * Area / role exposure assessment rolling up the worst sample result for an
 * agent group, its risk rating and the control-hierarchy decision taken.
 */
@Entity('ih_assessments')
@Check(
  'CHK_ih_assessment_rating',
  "risk_rating IN ('acceptable','action_required','unacceptable','intolerable')",
)
@Check(
  'CHK_ih_assessment_hierarchy',
  "control_hierarchy IN ('elimination','substitution','engineering','administrative','ppe')",
)
@Check(
  'CHK_ih_assessment_status',
  "status IN ('draft','in_review','approved','closed')",
)
@Check(
  'CHK_ih_assessment_values',
  'worker_count >= 0 AND exposure_index >= 0 AND highest_result >= 0',
)
@Index('UQ_ih_assessment_number', ['organization_id', 'assessment_number'], {
  unique: true,
})
@Index('IDX_ih_assessment_org_status', ['organization_id', 'status', 'review_due_date'])
@Index('IDX_ih_assessment_org_rating', ['organization_id', 'risk_rating'])
@Index('IDX_ih_assessment_org_area', ['organization_id', 'area'])
@Index('IDX_ih_assessment_org_agent', ['organization_id', 'agent_id'])
export class IhExposureAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  assessment_number: string;

  @Column({ length: 120, default: '' })
  area: string;

  @Column({ length: 120, default: '' })
  department: string;

  /** Agent group / SEG the assessment covers. */
  @Column({ length: 200, default: '' })
  agent_group: string;

  @Column('uuid', { nullable: true })
  agent_id: string | null;

  @Column({ length: 40, default: '' })
  agent_code: string;

  @Column({ type: 'integer', default: 0 })
  worker_count: number;

  /** Worst-case sample backing the assessment. */
  @Column('uuid', { nullable: true })
  highest_sample_id: string | null;

  @Column({ length: 40, default: '' })
  highest_sample_number: string;

  @Column({ type: 'decimal', precision: 16, scale: 4, default: 0 })
  highest_result: number;

  @Column({ type: 'varchar', length: 12, default: '' })
  result_unit: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  exposure_index: number;

  @Column({ type: 'varchar', length: 20, default: 'acceptable' })
  risk_rating: IhRiskRating;

  /** Highest practicable level of the control hierarchy applied. */
  @Column({ type: 'varchar', length: 20, default: 'ppe' })
  control_hierarchy: IhControlHierarchy;

  @Column({ type: 'text', default: '' })
  recommended_controls: string;

  @Column({ type: Date, nullable: true })
  review_due_date: string | null;

  @Column('uuid', { nullable: true })
  assessed_by: string | null;

  @Column({ length: 200, default: '' })
  assessed_by_name: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: IhAssessmentStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
