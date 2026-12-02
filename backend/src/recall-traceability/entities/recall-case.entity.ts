import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECALL_REASONS = [
  'contamination',
  'labeling',
  'defect',
  'safety',
  'regulatory',
  'other',
] as const;
export type RecallReason = (typeof RECALL_REASONS)[number];

export const RECALL_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type RecallSeverity = (typeof RECALL_SEVERITIES)[number];

export const RECALL_STATUSES = [
  'draft',
  'investigating',
  'active',
  'contained',
  'completed',
  'cancelled',
] as const;
export type RecallStatus = (typeof RECALL_STATUSES)[number];

export const RECALL_DISPOSITIONS = [
  'destroy',
  'rework',
  'return',
  'supplier_credit',
  'rerelease',
] as const;
export type RecallDisposition = (typeof RECALL_DISPOSITIONS)[number];

@Entity('recall_case')
@Check(
  'CHK_recall_case_reason',
  "reason IN ('contamination','labeling','defect','safety','regulatory','other')",
)
@Check('CHK_recall_case_severity', "severity IN ('low','medium','high','critical')")
@Check(
  'CHK_recall_case_status',
  "status IN ('draft','investigating','active','contained','completed','cancelled')",
)
@Check(
  'CHK_recall_case_disposition',
  "disposition IS NULL OR disposition IN ('destroy','rework','return','supplier_credit','rerelease')",
)
@Index('UQ_recall_case_number', ['organization_id', 'case_number'], {
  unique: true,
})
@Index('IDX_recall_case_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_recall_case_org_severity', ['organization_id', 'severity'])
export class RecallCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  case_number: string;

  @Column({ length: 240 })
  title: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ length: 300 })
  product_name: string;

  @Column({ type: 'varchar', length: 24, default: 'other' })
  reason: RecallReason;

  @Column({ type: 'varchar', length: 12, default: 'medium' })
  severity: RecallSeverity;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RecallStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  affected_quantity: number;

  @Column({ type: Date, nullable: true })
  discovered_date: string | null;

  @Column('uuid', { nullable: true })
  initiated_by: string | null;

  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  @Column({ type: 'text', default: '' })
  containment_summary: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'varchar', length: 24, nullable: true })
  disposition: RecallDisposition | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
