import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECONCILIATION_STATUS = [
  'pending',
  'matched',
  'unmatched',
  'reviewed',
  'reconciled',
  'disputed',
] as const;
export type ReconciliationStatus = (typeof RECONCILIATION_STATUS)[number];

export const MATCH_TYPE = [
  'exact',
  'fuzzy',
  'partial',
  'manual',
  'auto',
] as const;
export type MatchType = (typeof MATCH_TYPE)[number];

export interface ReconciliationLine {
  line_id: string;
  source: 'bank' | 'erp' | 'manual';
  reference: string;
  amount: number;
  currency: string;
  date: string;
  description: string;
  matched: boolean;
  match_id?: string | null;
}

export interface ReconciliationRule {
  rule_id: string;
  name: string;
  conditions: Record<string, unknown>;
  action: 'match' | 'flag' | 'reject';
  confidence_threshold: number;
  is_active: boolean;
}

@Entity('reconciliation_matches')
@Index('IDX_reconciliation_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_reconciliation_org_date', [
  'organization_id',
  'statement_date',
])
export class ReconciliationMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  statement_reference: string;

  @Column({ type: 'varchar', length: 40 })
  status: ReconciliationStatus;

  @Column({ type: 'varchar', length: 40 })
  match_type: MatchType;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  bank_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  erp_balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  difference: number;

  @Column({ type: 'simple-json', default: '[]' })
  bank_lines: ReconciliationLine[];

  @Column({ type: 'simple-json', default: '[]' })
  erp_lines: ReconciliationLine[];

  @Column({ type: 'simple-json', default: '[]' })
  matched_pairs: any[];

  @Column({ type: 'simple-json', default: '[]' })
  unmatched_bank_lines: any[];

  @Column({ type: 'simple-json', default: '[]' })
  unmatched_erp_lines: any[];

  @Column({ type: 'simple-json', default: '[]' })
  rules_applied: ReconciliationRule[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: Date, nullable: true })
  statement_date: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
