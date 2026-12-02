import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECON_SESSION_STATUS = [
  'open',
  'matching',
  'completed',
  'closed',
] as const;
export type ReconSessionStatus = (typeof RECON_SESSION_STATUS)[number];

@Entity('reconciliation_sessions')
@Check(
  "CHK_recon_session_status",
  "status IN ('open','matching','completed','closed')",
)
@Index('IDX_recon_session_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_recon_session_bank_stmt', ['bank_statement_id'])
export class ReconciliationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  bank_statement_id: string;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: ReconSessionStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  statement_opening_balance: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  statement_closing_balance: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  matched_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  unmatched_amount: number;

  @Column({ type: 'integer', default: 0 })
  total_transactions: number;

  @Column({ type: 'integer', default: 0 })
  matched_transactions: number;

  @Column({ type: 'simple-json', default: '{}' })
  summary: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  started_by: string;

  @Column({ nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
