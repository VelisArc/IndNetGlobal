import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ReconciliationType {
  BANK_STATEMENT = 'bank_statement',
  CREDIT_CARD = 'credit_card',
  INTERCOMPANY = 'intercompany',
  GENERAL_LEDGER = 'general_ledger',
  ACCOUNTS_PAYABLE = 'accounts_payable',
  ACCOUNTS_RECEIVABLE = 'accounts_receivable',
  PAYROLL = 'payroll',
  INVENTORY = 'inventory',
}

export enum ReconciliationStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
}

export enum MatchStatus {
  MATCHED = 'matched',
  UNMATCHED = 'unmatched',
  PARTIAL_MATCH = 'partial_match',
  REVIEW_REQUIRED = 'review_required',
}

@Entity('reconciliation_runs')
@Index(['organization_id', 'status'])
@Index(['reconciliation_type'])
@Index(['started_at'])
export class ReconciliationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ReconciliationType })
  reconciliation_type: ReconciliationType;

  @Column({ type: 'enum', enum: ReconciliationStatus, default: ReconciliationStatus.PENDING })
  status: ReconciliationStatus;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'text', nullable: true })
  source_system_a: string;

  @Column({ type: 'text', nullable: true })
  source_system_b: string;

  @Column({ type: 'jsonb', default: {} })
  match_rules: any;

  @Column({ type: 'jsonb', default: {} })
  tolerance_config: any;

  @Column({ type: 'integer', default: 0 })
  total_records_a: number;

  @Column({ type: 'integer', default: 0 })
  total_records_b: number;

  @Column({ type: 'integer', default: 0 })
  matched_records: number;

  @Column({ type: 'integer', default: 0 })
  unmatched_records: number;

  @Column({ type: 'integer', default: 0 })
  partial_matches: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_amount_a: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_amount_b: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  matched_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unmatched_amount: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('reconciliation_matches')
@Index(['organization_id', 'run_id'])
@Index(['match_status'])
export class ReconciliationMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  run_id: string;

  @Column({ type: 'text', nullable: true })
  record_id_a: string;

  @Column({ type: 'text', nullable: true })
  record_id_b: string;

  @Column({ type: 'enum', enum: MatchStatus })
  match_status: MatchStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'jsonb', default: {} })
  record_a: any;

  @Column({ type: 'jsonb', default: {} })
  record_b: any;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount_a: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount_b: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  difference: number;

  @Column({ type: 'text', nullable: true })
  match_reason: string;

  @Column({ type: 'boolean', default: false })
  is_auto_matched: boolean;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reviewed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
