import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CORRECTIVE_ACTION_STATUSES = [
  'issued',
  'supplier_response',
  'sqe_review',
  'approved',
  'verification',
  'closed',
  'escalated',
  'overdue',
] as const;
export type CorrectiveActionStatus =
  (typeof CORRECTIVE_ACTION_STATUSES)[number];

export const VERIFICATION_METHODS = [
  'audit',
  'sample_reinspection',
  'data_review',
] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

/**
 * A supplier corrective action request (SCAR) driven through the 8D template.
 * D3 links back to the containment record; the D1-D8 fields stay free text
 * because suppliers submit the narrative, SQE only reviews it.
 */
@Entity('sq_corrective_actions')
@Check(
  'CHK_sq_ca_status',
  "status IN ('issued','supplier_response','sqe_review','approved','verification','closed','escalated','overdue')",
)
@Check(
  'CHK_sq_ca_verification_method',
  "verification_method IS NULL OR verification_method IN ('audit','sample_reinspection','data_review')",
)
@Check(
  'CHK_sq_ca_response_days',
  'response_due_days >= 1 AND response_due_days <= 90',
)
@Check(
  'CHK_sq_ca_effectiveness',
  'effectiveness_score >= 0 AND effectiveness_score <= 100',
)
@Index('UQ_sq_ca_number', ['organization_id', 'scar_number'], { unique: true })
@Index('IDX_sq_ca_org_status', ['organization_id', 'status', 'due_date'])
@Index('IDX_sq_ca_org_supplier', ['organization_id', 'supplier_id', 'created_at'])
@Index('IDX_sq_ca_org_ncr', ['organization_id', 'ncr_id'])
export class CorrectiveAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  scar_number: string;

  @Column('uuid')
  ncr_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'text', default: '' })
  d1_team: string;

  @Column({ type: 'text', default: '' })
  d2_problem_description: string;

  @Column('uuid', { nullable: true })
  d3_containment_id: string | null;

  @Column({ type: 'text', default: '' })
  d4_root_cause: string;

  @Column({ type: 'text', default: '' })
  d5_planned_corrective_action: string;

  @Column({ type: Date, nullable: true })
  d6_implemented_date: string | null;

  @Column({ type: 'text', default: '' })
  d7_prevention: string;

  @Column({ type: 'text', default: '' })
  d8_closure_validation: string;

  @Column({ type: Date })
  issued_date: string;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'integer', default: 10 })
  response_due_days: number;

  @Column({ type: 'varchar', length: 24, default: 'issued' })
  status: CorrectiveActionStatus;

  @Column({ type: 'timestamptz', nullable: true })
  responded_at: Date | null;

  @Column({ type: Date, nullable: true })
  sqe_review_date: string | null;

  @Column({ type: Date, nullable: true })
  approved_date: string | null;

  @Column({ type: 'varchar', length: 24, nullable: true })
  verification_method: VerificationMethod | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  effectiveness_score: number;

  @Column({ type: Date, nullable: true })
  verified_date: string | null;

  @Column({ type: Date, nullable: true })
  closed_date: string | null;

  @Column({ type: Date, nullable: true })
  escalated_date: string | null;

  @Column({ length: 400, default: '' })
  escalation_reason: string;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
