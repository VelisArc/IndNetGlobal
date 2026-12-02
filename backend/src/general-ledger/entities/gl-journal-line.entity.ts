import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type LineSide = 'debit' | 'credit';

/** One journal entry line - a debit or credit to a single GL account. */
@Entity('gl_journal_lines')
@Index(['organizationId'])
@Index(['journalEntryId'])
@Index(['organizationId', 'accountId'])
export class GlJournalLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'journal_entry_id' })
  journalEntryId!: string;

  @Column({ name: 'account_id' })
  accountId!: string;

  @Column({ type: 'int', name: 'line_no' })
  lineNo!: number;

  @Column({ type: 'varchar', name: 'side', length: 10 })
  side!: LineSide;

  @Column({ type: 'decimal', name: 'amount', precision: 18, scale: 2 })
  amount!: number;

  @Column({ type: 'text', nullable: true })
  memo?: string | null;

  @Column({ name: 'tracking_category', length: 80, nullable: true })
  trackingCategory?: string | null;

  @Column({ name: 'tracking_value', length: 80, nullable: true })
  trackingValue?: string | null;

  @Column({ type: Date, name: 'transaction_date' })
  transactionDate!: Date;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;
}
