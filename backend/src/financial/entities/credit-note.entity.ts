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
import { Invoice } from './invoice.entity';
import { CreditNoteLine } from './credit-note-line.entity';
import { FinancialTransaction } from './financial-transaction.entity';

export enum CreditNoteStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  ISSUED = 'issued',
  APPLIED = 'applied',
  PARTIALLY_APPLIED = 'partially_applied',
  VOIDED = 'voided',
  EXPIRED = 'expired',
}

export enum CreditNoteReason {
  RETURN = 'return',
  DAMAGED_GOODS = 'damaged_goods',
  WRONG_ITEM = 'wrong_item',
  PRICE_DISCREPANCY = 'price_discrepancy',
  QUANTITY_DISCREPANCY = 'quantity_discrepancy',
  SERVICE_ISSUE = 'service_issue',
  DISCOUNT = 'discount',
  GOODWILL = 'goodwill',
  TAX_ADJUSTMENT = 'tax_adjustment',
  OTHER = 'other',
}

@Entity('credit_notes')
@Index(['organization_id', 'credit_note_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'issue_date'])
@Index(['organization_id', 'customer_id'])
@Index(['invoice_id'])
export class CreditNote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  credit_note_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  reference_number: string;

  @Column({
    type: 'enum',
    enum: CreditNoteStatus,
    default: CreditNoteStatus.DRAFT,
  })
  status: CreditNoteStatus;

  @Column({
    type: 'enum',
    enum: CreditNoteReason,
  })
  reason: CreditNoteReason;

  @Column({ type: 'date' })
  @Index()
  issue_date: Date;

  @Column({ type: 'date', nullable: true })
  expiry_date: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount_applied: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount_applied: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount_remaining: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount_remaining: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invoice_id: string;

  @ManyToOne(() => Invoice, (invoice) => invoice.credit_notes, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  issued_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'issued_by_id' })
  issued_by: User;

  @Column({ type: 'timestamp', nullable: true })
  issued_at: Date;

  @Column({ type: 'uuid', nullable: true })
  voided_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'voided_by_id' })
  voided_by: User;

  @Column({ type: 'timestamp', nullable: true })
  voided_at: Date;

  @Column({ type: 'text', nullable: true })
  void_reason: string;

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

  @OneToMany(() => CreditNoteLine, (line) => line.credit_note)
  lines: CreditNoteLine[];

  @OneToMany(() => FinancialTransaction, (txn) => txn.credit_note)
  transactions: FinancialTransaction[];

  // Computed properties
  get is_fully_applied(): boolean {
    return this.amount_remaining <= 0;
  }

  get is_expired(): boolean {
    return this.expiry_date && new Date(this.expiry_date) < new Date();
  }
}
