import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Commercial/legal agreement types the lifecycle engine manages. */
export const AGREEMENT_TYPES = [
  'supply',
  'non_disclosure',
  'service',
  'distribution',
  'manufacturing',
  'framework',
  'lease',
  'other',
] as const;
export type AgreementType = (typeof AGREEMENT_TYPES)[number];

/**
 * Agreement lifecycle;
 *
 * `in_review` is the approval stage, `active` means the agreement is binding
 * and `expired` is reached automatically when the end date passes;
 */
export const AGREEMENT_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'active',
  'expired',
  'terminated',
] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];

/** Allowed lifecycle transitions. Terminal states have no outgoing edge. */
export const AGREEMENT_TRANSITIONS: Record<AgreementStatus, AgreementStatus[]> = {
  draft: ['in_review', 'terminated'],
  in_review: ['approved', 'draft', 'terminated'],
  approved: ['active', 'terminated'],
  active: ['expired', 'terminated'],
  expired: [],
  terminated: [],
};

/** Counterparty role inside an agreement. */
export const AGREEMENT_PARTIES = ['supplier', 'customer', 'partner', 'internal'] as const;
export type AgreementParty = (typeof AGREEMENT_PARTIES)[number];

/**
 * A reusable agreement template;
 *
 * Templates carry the clause library and the default commercial terms so a
 * new agreement can be raised in one step instead of being typed from
 * scratch;
 */
@Entity('clm_templates')
@Check(
  'CHK_clm_template_type',
  `agreement_type IN (${AGREEMENT_TYPES.map((t) => `'${t}'`).join(',')})`,
)
@Index('UQ_clm_template_name', ['organization_id', 'name'], { unique: true })
export class ClmTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'supply' })
  agreement_type: AgreementType;

  @Column({ type: 'text', default: '' })
  description: string;

  /**
   * Clause library: each entry is `{ key, title, body, required }`;
   * `required` clauses are copied into every agreement raised from the
   * template and block activation until they are answered;
   */
  @Column({ type: 'simple-json', default: '[]' })
  clauses: Array<{ key: string; title: string; body: string; required: boolean }>;

  @Column({ type: 'int', default: 30 })
  default_term_days: number;

  @Column({ type: 'int', default: 30 })
  default_notice_days: number;

  @Column({ type: 'int', default: 0 })
  default_payment_terms_days: number;

  @Column({ default: false })
  default_auto_renew: boolean;

  @Column({ length: 100, default: '' })
  default_governing_law: string;

  @Column({ default: true })
  is_active: boolean;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column('uuid', { nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A contract instance raised from a template;
 */
@Entity('clm_agreements')
@Check(
  'CHK_clm_agreement_status',
  `status IN (${AGREEMENT_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Check(
  'CHK_clm_agreement_type',
  `agreement_type IN (${AGREEMENT_TYPES.map((t) => `'${t}'`).join(',')})`,
)
@Check(
  'CHK_clm_agreement_party',
  `counterparty_role IN (${AGREEMENT_PARTIES.map((p) => `'${p}'`).join(',')})`,
)
@Index('UQ_clm_agreement_number', ['organization_id', 'agreement_number'], {
  unique: true,
})
@Index('IDX_clm_agreement_org_status', [
  'organization_id',
  'status',
  'end_date',
])
export class ClmAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  agreement_number: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'varchar', length: 20, default: 'supply' })
  agreement_type: AgreementType;

  @Column({ type: 'varchar', length: 20, default: 'supplier' })
  counterparty_role: AgreementParty;

  /** Counterparty organisation id (supplier/customer) when known. */
  @Column('uuid', { nullable: true })
  counterparty_id: string | null;

  @Column({ length: 300, default: '' })
  counterparty_name: string;

  @Column({ length: 300, default: '' })
  counterparty_email: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: AgreementStatus;

  @Column('uuid', { nullable: true })
  template_id: string | null;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  end_date: string | null;

  /** Days before expiry that a renewal reminder is raised. */
  @Column({ type: 'int', default: 30 })
  notice_period_days: number;

  @Column({ default: false })
  auto_renew: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  contract_value: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'int', default: 0 })
  payment_terms_days: number;

  @Column({ length: 100, default: '' })
  governing_law: string;

  @Column({ type: 'text', default: '' })
  description: string;

  /** Clause answers captured for the agreement. */
  @Column({ type: 'simple-json', default: '{}' })
  clauses: Record<string, string>;

  @Column({ length: 500, default: '' })
  document_url: string;

  @Column({ length: 300, default: '' })
  document_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  /** Reason recorded when the agreement is terminated. */
  @Column({ length: 500, default: '' })
  termination_reason: string;

  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column('uuid', { nullable: true })
  updated_by: string | null;

  @Column({ nullable: true })
  activated_at: Date | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export const OBLIGATION_STATUSES = [
  'pending',
  'in_progress',
  'met',
  'overdue',
  'waived',
] as const;
export type ObligationStatus = (typeof OBLIGATION_STATUSES)[number];

/**
 * An obligation either side owes under an agreement;
 */
@Entity('clm_obligations')
@Check(
  'CHK_clm_obligation_status',
  `status IN (${OBLIGATION_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Index('IDX_clm_obligation_org_due', [
  'organization_id',
  'status',
  'due_date',
])
@Index('IDX_clm_obligation_agreement', ['agreement_id'])
export class ClmObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  /** Which side owns the obligation. */
  @Column({ type: 'varchar', length: 20, default: 'internal' })
  party: AgreementParty;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  /** `once`, `monthly`, `quarterly`, `yearly`. */
  @Column({ length: 20, default: 'once' })
  recurrence: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ObligationStatus;

  /** Evidence reference (document id, email thread, delivery note...). */
  @Column({ length: 300, default: '' })
  evidence_reference: string;

  @Column({ type: 'text', default: '' })
  completion_notes: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  penalty_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ nullable: true })
  completed_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * An amendment applied to an agreement;
 */
@Entity('clm_amendments')
@Check(
  'CHK_clm_amendment_number',
  'amendment_number > 0',
)
@Index('IDX_clm_amendment_agreement', ['agreement_id', 'amendment_number'])
export class ClmAmendment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ type: 'int', default: 1 })
  amendment_number: number;

  @Column({ length: 500 })
  summary: string;

  /** Field-level before/after map of the amended values. */
  @Column({ type: 'simple-json', default: '{}' })
  changes: Record<string, { previous: unknown; applied: unknown }>;

  @Column({ type: Date, nullable: true })
  effective_date: string | null;

  @Column({ length: 500, default: '' })
  document_url: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;
}

export const APPROVAL_STEP_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'skipped',
] as const;
export type ApprovalStepStatus = (typeof APPROVAL_STEP_STATUSES)[number];

/**
 * One step of an agreement approval chain;
 */
@Entity('clm_approval_steps')
@Check(
  'CHK_clm_approval_status',
  `status IN (${APPROVAL_STEP_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Index('IDX_clm_approval_agreement', ['agreement_id', 'step_order'])
export class ClmApprovalStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ type: 'int', default: 1 })
  step_order: number;

  @Column({ length: 200 })
  label: string;

  /** Role allowed to decide this step. */
  @Column({ length: 40, default: 'org_admin' })
  approver_role: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ApprovalStepStatus;

  @Column('uuid', { nullable: true })
  decided_by: string | null;

  @Column({ length: 200, default: '' })
  decided_by_name: string;

  @Column({ nullable: true })
  decided_at: Date | null;

  @Column({ type: 'text', default: '' })
  comment: string;

  @CreateDateColumn()
  created_at: Date;
}

