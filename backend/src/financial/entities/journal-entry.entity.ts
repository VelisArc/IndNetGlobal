import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { FinancialTransaction } from './financial-transaction.entity';

export enum JournalEntryStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  POSTED = 'posted',
  REVERSED = 'reversed',
  VOIDED = 'voided',
}

export enum JournalEntryType {
  STANDARD = 'standard',
  REVERSING = 'reversing',
  RECURRING = 'recurring',
  ADJUSTING = 'adjusting',
  CLOSING = 'closing',
  OPENING = 'opening',
  INTERCOMPANY = 'intercompany',
}

@Entity('journal_entries')
@Index(['organization_id', 'entry_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'entry_date'])
@Index(['organization_id', 'type'])
@Index(['created_by_id'])
export class JournalEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  entry_number: string;

  @Column({ type: 'date' })
  @Index()
  entry_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  posting_date: Date;

  @Column({
    type: 'enum',
    enum: JournalEntryType,
    default: JournalEntryType.STANDARD,
  })
  type: JournalEntryType;

  @Column({
    type: 'enum',
    enum: JournalEntryStatus,
    default: JournalEntryStatus.DRAFT,
  })
  status: JournalEntryStatus;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  memo: string;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_debit: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_credit: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_debit: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_credit: number;

  @Column({ type: 'boolean', default: false })
  is_balanced: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reversed_entry_id: string;

  @ManyToOne(() => JournalEntry, { nullable: true })
  @JoinColumn({ name: 'reversed_entry_id' })
  reversed_entry: JournalEntry;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  recurring_template_id: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  posted_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'posted_by_id' })
  posted_by: User;

  @Column({ type: 'timestamp', nullable: true })
  posted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reversed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reversed_by_id' })
  reversed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  reversed_at: Date;

  @Column({ type: 'text', nullable: true })
  reversal_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => FinancialTransaction, (txn) => txn.journal_entry)
  transactions: FinancialTransaction[];

  // Computed properties
  get is_posted(): boolean {
    return this.status === JournalEntryStatus.POSTED;
  }

  get is_reversed(): boolean {
    return this.status === JournalEntryStatus.REVERSED;
  }

  get balance_difference(): number {
    return this.total_debit - this.total_credit;
  }

  get base_balance_difference(): number {
    return this.base_total_debit - this.base_total_credit;
  }
}
