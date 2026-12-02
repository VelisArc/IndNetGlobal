import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ETHICS_CODE_STATUSES = ['draft', 'published', 'superseded', 'retired'] as const;
export type EthicsCodeStatus = (typeof ETHICS_CODE_STATUSES)[number];

export const ETHICS_ASSESSMENT_TYPES = [
  'onboarding',
  'annual',
  'audit',
  'complaint',
  'remediation',
] as const;
export type EthicsAssessmentType = (typeof ETHICS_ASSESSMENT_TYPES)[number];

export const ETHICS_ASSESSMENT_STATUSES = ['draft', 'in_review', 'final', 'rejected'] as const;
export type EthicsAssessmentStatus = (typeof ETHICS_ASSESSMENT_STATUSES)[number];

export const ETHICS_FINDING_CATEGORIES = [
  'labor',
  'health_safety',
  'environment',
  'anti_corruption',
  'human_rights',
  'data_privacy',
  'traceability',
  'other',
] as const;
export type EthicsFindingCategory = (typeof ETHICS_FINDING_CATEGORIES)[number];

export const ETHICS_FINDING_SEVERITIES = [
  'observation',
  'minor',
  'major',
  'critical',
] as const;
export type EthicsFindingSeverity = (typeof ETHICS_FINDING_SEVERITIES)[number];

export const ETHICS_FINDING_STATUSES = [
  'open',
  'root_cause',
  'corrective_action',
  'verified',
  'closed',
  'waived',
] as const;
export type EthicsFindingStatus = (typeof ETHICS_FINDING_STATUSES)[number];

export const ETHICS_RISK_BANDS = [
  'low',
  'moderate',
  'elevated',
  'high',
  'critical',
] as const;
export type EthicsRiskBand = (typeof ETHICS_RISK_BANDS)[number];

export const ETHICS_AUDIT_TYPES = ['desk', 'onsite', 'third_party'] as const;
export type EthicsAuditType = (typeof ETHICS_AUDIT_TYPES)[number];

export const ETHICS_AUDIT_STATUSES = [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type EthicsAuditStatus = (typeof ETHICS_AUDIT_STATUSES)[number];

export interface EthicsClause {
  id: string;
  title: string;
  requirement: string;
  category: EthicsFindingCategory;
  mandatory: boolean;
}

export interface EthicsScoreDimension {
  category: EthicsFindingCategory | 'overall';
  score: number;
  weight: number;
}

/** Immutable, versioned supplier code of conduct. Only drafts may be edited. */
@Entity('ethics_codes')
@Index('UQ_ethics_codes_org_version', ['organization_id', 'version'], { unique: true })
@Index('IDX_ethics_codes_org_status', ['organization_id', 'status'])
@Check('CHK_ethics_codes_status', "status IN ('draft','published','superseded','retired')")
export class EthicsCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column({ length: 20 })
  version: string;

  @Column({ length: 200 })
  title: string;

  @Column('text', { nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: EthicsCodeStatus;

  @Column('simple-json', { default: '[]' })
  clauses: EthicsClause[];

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column('uuid', { nullable: true })
  published_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** A supplier's signed acknowledgement of a specific code version. */
@Entity('ethics_acknowledgements')
@Index('UQ_ethics_ack_supplier_code', ['organization_id', 'supplier_id', 'code_id'], {
  unique: true,
})
@Index('IDX_ethics_ack_org_supplier', ['organization_id', 'supplier_id'])
export class EthicsAcknowledgement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column('uuid')
  code_id: string;

  @Column({ length: 120 })
  signatory_name: string;

  @Column({ length: 200, nullable: true })
  signatory_role: string | null;

  @Column('text', { nullable: true })
  evidence_url: string | null;

  @Column('uuid')
  acknowledged_by: string;

  @CreateDateColumn()
  acknowledged_at: Date;
}

/** A scored assessment of a supplier's ethical performance. */
@Entity('ethics_assessments')
@Index('IDX_ethics_assess_org_supplier', ['organization_id', 'supplier_id', 'created_at'])
@Index('IDX_ethics_assess_org_status', ['organization_id', 'status'])
@Check('CHK_ethics_assess_score', 'score >= 0 AND score <= 100')
export class EthicsAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 24, default: 'onboarding' })
  assessment_type: EthicsAssessmentType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: EthicsAssessmentStatus;

  /** Weighted dimension scores supplied by the assessor. */
  @Column('simple-json', { default: '[]' })
  dimensions: EthicsScoreDimension[];

  @Column('numeric', { precision: 5, scale: 2, default: 0 })
  score: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  risk_band: EthicsRiskBand;

  @Column('text', { nullable: true })
  summary: string | null;

  @Column('uuid')
  assessed_by: string;

  @Column({ type: Date, nullable: true })
  finalized_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** A non-conformance raised against a supplier, with a bounded remediation lifecycle. */
@Entity('ethics_findings')
@Index('IDX_ethics_findings_org_supplier', ['organization_id', 'supplier_id', 'status'])
@Index('IDX_ethics_findings_assessment', ['assessment_id'])
@Check(
  'CHK_ethics_findings_severity',
  "severity IN ('observation','minor','major','critical')",
)
export class EthicsFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column('uuid', { nullable: true })
  assessment_id: string | null;

  @Column('uuid', { nullable: true })
  audit_id: string | null;

  @Column({ type: 'varchar', length: 24 })
  category: EthicsFindingCategory;

  @Column({ type: 'varchar', length: 16 })
  severity: EthicsFindingSeverity;

  @Column({ length: 500 })
  description: string;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: EthicsFindingStatus;

  @Column('text', { nullable: true })
  root_cause: string | null;

  @Column('text', { nullable: true })
  corrective_action: string | null;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column({ type: Date, nullable: true })
  closed_at: string | null;

  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  @Column('uuid')
  raised_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** A scheduled ethics audit that can produce findings. */
@Entity('ethics_audits')
@Index('IDX_ethics_audits_org_supplier', ['organization_id', 'supplier_id', 'scheduled_at'])
@Check('CHK_ethics_audits_status', "status IN ('planned','in_progress','completed','cancelled')")
export class EthicsAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ type: 'varchar', length: 24 })
  audit_type: EthicsAuditType;

  @Column({ type: 'varchar', length: 24, default: 'planned' })
  status: EthicsAuditStatus;

  @Column({ type: Date })
  scheduled_at: Date;

  @Column({ length: 200, nullable: true })
  auditor_name: string | null;

  @Column('text', { nullable: true })
  scope: string | null;

  @Column('text', { nullable: true })
  conclusion: string | null;

  @Column('uuid')
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
