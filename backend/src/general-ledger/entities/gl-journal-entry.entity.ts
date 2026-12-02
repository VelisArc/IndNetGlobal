import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type JournalEntryStatus = 'draft' | 'posted' | 'reversed' | 'voided';

export type JournalEntrySource =
  | 'manual'
  | 'ap_invoice'
  | 'ar_invoice'
  | 'payment'
  | 'adjustment'
  | 'closing'
  | 'system';

/** A journal entry header - one balanced debit/credit transaction. */
@Entity('gl_journal_entries')
@Index(['organizationId'])
@Index(['organizationId', 'entry_number'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'entry_date'])
@Index(['organizationId', 'source'])
export class GlJournalEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  entryNumber!: string;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'draft' })
  status!: JournalEntryStatus;

  @Column({ type: 'varchar', name: 'source', length: 40, default: 'manual' })
  source!: JournalEntrySource;

  @Column({ type: Date, name: 'entry_date' })
  entryDate!: Date;

  @Column({ type: Date, name: 'posting_date' })
  postingDate!: Date;

  @Column({ type: 'text', nullable: true })
  reference?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'decimal', name: 'total_debit', precision: 18, scale: 2, default: 0 })
  totalDebit!: number;

  @Column({ type: 'decimal', name: 'total_credit', precision: 18, scale: 2, default: 0 })
  totalCredit!: number;

  @Column({ type: 'int', name: 'line_count', default: 0 })
  lineCount!: number;

  @Column({ type: 'varchar', name: 'source_document', length: 100, nullable: true })
  sourceDocument?: string | null;

  @Column({ name: 'source_document_id', nullable: true })
  sourceDocumentId?: string | null;

  @Column({ name: 'created_by', length: 100 })
  createdBy!: string;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;

  @Column({ name: 'posted_by', length: 100, nullable: true })
  postedBy?: string | null;

  @Column({ type: 'timestamptz', name: 'posted_at', nullable: true })
  postedAt?: Date | null;

  @Column({ name: 'reversed_by', length: 100, nullable: true })
  reversedBy?: string | null;

  @Column({ type: 'timestamptz', name: 'reversed_at', nullable: true })
  reversedAt?: Date | null;

  @Column({ name: 'reversing_entry_id', nullable: true })
  reversingEntryId?: string | null;
}
