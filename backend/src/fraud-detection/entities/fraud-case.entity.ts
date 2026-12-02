import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FRAUD_CASE_STATUS = [
  'open',
  'investigating',
  'resolved',
  'closed',
  'escalated',
] as const;
export type FraudCaseStatus = (typeof FRAUD_CASE_STATUS)[number];

export const FRAUD_CASE_PRIORITY = ['low', 'medium', 'high', 'critical'] as const;
export type FraudCasePriority = (typeof FRAUD_CASE_PRIORITY)[number];

export interface FraudCaseFinding {
  finding_id: string;
  description: string;
  severity: string;
  evidence_refs: string[];
  financial_impact: number;
}

export interface FraudCaseAction {
  action_id: string;
  type: 'block_account' | 'freeze_funds' | 'reject_transaction' | 'notify_party' | 'escalate_to_legal' | 'other';
  description: string;
  performed_by?: string | null;
  performed_at?: string;
  status: 'pending' | 'completed' | 'failed';
}

export interface FraudCaseResolution {
  resolution: 'confirmed_fraud' | 'false_positive' | 'policy_violation' | 'no_action';
  summary: string;
  financial_loss: number;
  recovered_amount: number;
  resolved_by?: string | null;
  resolved_at?: string;
  lessons_learned?: string;
}

@Entity('fraud_cases')
@Check(
  'CHK_fraud_cases_status',
  "status IN ('open','investigating','resolved','closed','escalated')",
)
@Check(
  'CHK_fraud_cases_priority',
  "priority IN ('low','medium','high','critical')",
)
@Index('IDX_fraud_cases_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_fraud_cases_org_priority', ['organization_id', 'priority', 'created_at'])
@Index('IDX_fraud_cases_org_assignee', ['organization_id', 'assigned_to'])
export class FraudCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  case_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: FraudCaseStatus;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  priority: FraudCasePriority;

  @Column({ type: 'simple-json', default: '[]' })
  alert_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  findings: FraudCaseFinding[];

  @Column({ type: 'simple-json', default: '[]' })
  actions: FraudCaseAction[];

  @Column({ type: 'simple-json', default: null, nullable: true })
  resolution: FraudCaseResolution | null;

  @Column({ nullable: true })
  assigned_to: string | null;

  @Column({ nullable: true })
  assigned_at: Date | null;

  @Column({ nullable: true })
  due_date: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ default: 0 })
  total_financial_impact: number;

  @Column({ default: 0 })
  total_recovered: number;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
