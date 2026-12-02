import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const OBLIGATION_CATEGORIES = [
  'gst',
  'income_tax',
  'tds',
  'roc',
  'labour',
  'environmental',
  'industry_license',
  'insurance',
  'contract',
  'safety',
  'data_protection',
  'internal',
  'other',
] as const;
export type ObligationCategory = (typeof OBLIGATION_CATEGORIES)[number];

export const OBLIGATION_FREQUENCIES = [
  'one_time',
  'monthly',
  'quarterly',
  'half_yearly',
  'yearly',
  'event_based',
] as const;
export type ObligationFrequency =
  (typeof OBLIGATION_FREQUENCIES)[number];

export const OBLIGATION_STATUSES = [
  'upcoming',
  'in_progress',
  'filed',
  'overdue',
  'waived',
] as const;
export type ObligationStatus = (typeof OBLIGATION_STATUSES)[number];

/**
 * Effective status of an obligation as displayed in the register. Filing a
 * statutory obligation is the only way to clear it; an unfiled obligation past
 * its due date is always reported as overdue, never silently closed;
 */
export function effectiveObligationStatus(obligation: {
  status: string;
  due_date: string | null;
  filed_at: Date | null;
}): ObligationStatus {
  if (obligation.status === 'waived') return 'waived';
  if (obligation.status === 'filed' || obligation.filed_at) return 'filed';
  if (obligation.due_date && new Date(obligation.due_date) < new Date()) {
    return 'overdue';
  }
  if (obligation.status === 'in_progress') return 'in_progress';
  return 'upcoming';
}

/** Days between today and the due date; negative when already past due. */
export function daysUntilDue(dueDate: string | Date | null): number | null {
  if (!dueDate) return null;
  const due =
    dueDate instanceof Date ? dueDate : new Date(`${dueDate}T00:00:00.000Z`);
  if (!Number.isFinite(due.getTime())) return null;
  return Math.ceil((due.getTime() - Date.now()) / 86_400_000);
}

@Entity('compliance_obligations')
@Check(
  'CHK_compliance_obligation_category',
  `category IN (${OBLIGATION_CATEGORIES.map((c) => `'${c}'`).join(',')})`,
)
@Check(
  'CHK_compliance_obligation_frequency',
  `frequency IN (${OBLIGATION_FREQUENCIES.map((f) => `'${f}'`).join(',')})`,
)
@Check(
  'CHK_compliance_obligation_status',
  `status IN (${OBLIGATION_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Check('CHK_compliance_obligation_amounts', 'amount >= 0 AND penalty_amount >= 0')
@Index('UQ_compliance_obligation_number', ['organization_id', 'obligation_number'], {
  unique: true,
})
@Index('IDX_compliance_obligations_org_due', [
  'organization_id',
  'due_date',
  'status',
])
export class ComplianceObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  obligation_number: string;

  @Column({ length: 250 })
  title: string;

  @Column({ type: 'varchar', length: 40, default: 'other' })
  category: ObligationCategory | string;

  @Column({ length: 120, default: '' })
  authority: string;

  @Column({ type: 'varchar', length: 40, default: 'yearly' })
  frequency: ObligationFrequency | string;

  @Column({ type: 'varchar', length: 40, default: 'upcoming' })
  status: ObligationStatus | string;

  @Column({ length: 160, default: '' })
  reference_number: string;

  @Column({ type: Date, nullable: true })
  period_start: string | null;

  @Column({ type: Date, nullable: true })
  period_end: string | null;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  penalty_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'simple-json', default: '[]' })
  evidence_document_ids: string[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 7 })
  reminder_days: number;

  @Column({ nullable: true })
  reminded_at: Date | null;

  @Column({ nullable: true })
  filed_at: Date | null;

  @Column('uuid', { nullable: true })
  filed_by: string | null;

  @Column({ length: 200, default: '' })
  filed_by_name: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
