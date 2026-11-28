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
import { Invoice } from './invoice.entity';
import { BankAccount } from './bank-account.entity';

export enum PaymentType {
  RECEIVED = 'received',
  PAID = 'paid',
  REFUND = 'refund',
  TRANSFER = 'transfer',
  ADJUSTMENT = 'adjustment',
}

export enum PaymentMethod {
  CASH = 'cash',
  CHECK = 'check',
  BANK_TRANSFER = 'bank_transfer',
  WIRE_TRANSFER = 'wire_transfer',
  ACH = 'ach',
  CREDIT_CARD = 'credit_card',
  DEBIT_CARD = 'debit_card',
  DIGITAL_WALLET = 'digital_wallet',
  UPI = 'upi',
  CRYPTOCURRENCY = 'cryptocurrency',
  OTHER = 'other',
}

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  DISPUTED = 'disputed',
  ON_HOLD = 'on_hold',
}

@Entity('payments')
@Index(['organization_id', 'payment_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'payment_date'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'vendor_id'])
@Index(['invoice_id'])
@Index(['bank_account_id'])
@Index(['reference_number'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  payment_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  reference_number: string;

  @Column({
    type: 'enum',
    enum: PaymentType,
  })
  type: PaymentType;

  @Column({
    type: 'enum',
    enum: PaymentMethod,
  })
  method: PaymentMethod;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Column({ type: 'date' })
  @Index()
  payment_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  processed_at: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  fee_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_fee_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  net_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_net_amount: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  memo: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  vendor_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  vendor_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  invoice_id: string;

  @ManyToOne(() => Invoice, (invoice) => invoice.payments, { nullable: true })
  @JoinColumn({ name: 'invoice_id' })
  invoice: Invoice;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  bank_account_id: string;

  @ManyToOne(() => BankAccount, { nullable: true })
  @JoinColumn({ name: 'bank_account_id' })
  bank_account: BankAccount;

  @Column({ type: 'varchar', length: 100, nullable: true })
  check_number: string;

  @Column({ type: 'date', nullable: true })
  check_date: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  transaction_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  authorization_code: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  gateway_reference: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gateway_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_payment_id: string;

  @ManyToOne(() => Payment, (p) => p.refunds, { nullable: true })
  @JoinColumn({ name: 'parent_payment_id' })
  parent_payment: Payment;

  @OneToMany(() => Payment, (p) => p.parent_payment)
  refunds: Payment[];

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  processed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'processed_by_id' })
  processed_by: User;

  @Column({ type: 'uuid', nullable: true })
  cancelled_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'cancelled_by_id' })
  cancelled_by: User;

  @Column({ type: 'timestamp', nullable: true })
  cancelled_at: Date;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gateway_response: Record<string, any>;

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

  @OneToMany(() => FinancialTransaction, (txn) => txn.payment)
  transactions: FinancialTransaction[];

  // Computed properties
  get is_received(): boolean {
    return this.type === PaymentType.RECEIVED;
  }

  get is_paid(): boolean {
    return this.type === PaymentType.PAID;
  }

  get is_refund(): boolean {
    return this.type === PaymentType.REFUND;
  }

  get is_completed(): boolean {
    return this.status === PaymentStatus.COMPLETED;
  }

  get is_refunded(): boolean {
    return this.status === PaymentStatus.REFUNDED;
  }
}
