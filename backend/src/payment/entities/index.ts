import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

const invoiceBalance = {
  precision: 15,
  scale: 2,
  default: 0,
  transformer: { to: (value: number) => value, from: (value: string | number) => Number(value) },
};

@Entity('payment_payment_terms')
@Index(['organization_id'])
export class PaymentTerm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  type: string; // net_30, net_60, net_90, cash_on_delivery, advance, letter_of_credit, escrow

  @Column('int')
  days: number;

  @Column({ default: true })
  is_default: boolean;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('payment_invoices')
@Index(['organization_id'])
// A purchase order can have multiple invoices (standard, credit note, debit
// note, recurring). Uniqueness belongs to the invoice number, not the PO.
@Index(['po_id'])
@Index(['organization_id', 'invoice_number'], { unique: true })
@Index(['status'])
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  po_id: string;

  @Column({ length: 100 })
  invoice_number: string;

  @Column({ length: 50, default: 'standard' })
  type: string; // standard, credit_note, debit_note, recurring

  @Column({ nullable: true })
  original_invoice_id: string;

  @Column({ length: 300, nullable: true })
  supplier_name: string;

  @Column({ type: 'date' })
  invoice_date: string;

  @Column({ type: 'date', nullable: true })
  due_date: string;

  @Column('decimal', { precision: 15, scale: 2 })
  subtotal: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  shipping_amount: number;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: {
    name: string;
    address: string;
    city: string;
    state: string;
    country: string;
    postal_code: string;
  };

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  discount_amount: number;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ length: 50, default: 'draft' })
  status: string; // draft, issued, sent, partial, paid, overdue, cancelled, completed

  @Column({ nullable: true, type: 'text' })
  notes: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'simple-json', nullable: true })
  line_items: any[];

  @Column({ nullable: true })
  paid_at: Date;

  @Column('decimal', invoiceBalance)
  amount_paid: number;

  @Column('decimal', invoiceBalance)
  amount_remaining: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('payment_transactions')
@Index(['invoice_id'])
@Index(['organization_id'])
@Index('UQ_payment_refund_request', ['reference_transaction_id', 'refund_request_id'], { unique: true })
@Index('UQ_payment_gateway_refund', ['gateway_refund_id'], { unique: true })
export class PaymentTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  invoice_id: string;

  @Column({ nullable: true })
  po_id: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 50 })
  currency: string;

  @Column({ length: 50, default: 'wire_transfer' })
  payment_method: string; // wire_transfer, letter_of_credit, bank_guarantee, net_30, escrow, upi, card, refund, prepayment

  @Column({ length: 50, default: 'payment' })
  transaction_type: string; // payment, refund, prepayment

  @Column({ length: 100 })
  transaction_reference: string;

  @Column({ length: 100, nullable: true })
  reference: string;

  @Column({ nullable: true })
  reference_transaction_id: string;

  @Column({ type: 'uuid', nullable: true })
  refund_request_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  gateway_refund_id: string | null;

  @Column({ length: 50, default: 'pending' })
  status: string; // pending, completed, failed, refunded, partial

  @Column({ nullable: true })
  bank_reference: string;

  @Column({ nullable: true, type: 'text' })
  notes: string;

  @Column({ nullable: true })
  payment_date: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('payment_gateway_orders')
@Index(['order_id'], { unique: true })
@Index(['organization_id'])
export class GatewayOrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  order_id: string;

  @Column({ length: 50 })
  provider: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ length: 50, default: 'created' })
  status: string; // created, paid, captured, failed, refunded

  @Column({ type: 'text', nullable: true })
  payment_url: string;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('payment_exchange_rates')
@Index(['from_currency', 'to_currency'], { unique: true })
export class CurrencyExchangeRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 10 })
  from_currency: string;

  @Column({ length: 10 })
  to_currency: string;

  @Column('decimal', { precision: 10, scale: 6 })
  rate: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export { DunningLog } from './dunning-log.entity';

@Entity('payment_recurring_schedules')
@Index(['organization_id'])
export class RecurringInvoiceSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  template_invoice_id: string;

  @Column({ length: 50 })
  frequency: string; // weekly, monthly, quarterly, yearly

  @Column()
  start_date: string;

  @Column({ nullable: true })
  end_date: string;

  @Column({ type: 'int', nullable: true })
  day_of_month: number;

  @Column({ length: 300, nullable: true })
  supplier_name: string;

  @Column({ nullable: true })
  next_run: string;

  @Column({ nullable: true })
  last_run: string;

  @Column({ type: 'int', default: 0 })
  runs_count: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
