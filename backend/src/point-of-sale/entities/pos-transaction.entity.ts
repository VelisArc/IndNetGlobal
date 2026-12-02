import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PosTerminal } from './pos-terminal.entity';

export const PosTransactionStatus = {
  DRAFT: 'draft',
  COMPLETED: 'completed',
  VOIDED: 'voided',
  REFUNDED: 'refunded',
} as const;
export type PosTransactionStatus = (typeof PosTransactionStatus)[keyof typeof PosTransactionStatus];

export const PosPaymentMethod = {
  CASH: 'cash',
  CARD: 'card',
  UPI: 'upi',
  WALLET: 'wallet',
  CHEQUE: 'cheque',
  SPLIT: 'split',
} as const;
export type PosPaymentMethod = (typeof PosPaymentMethod)[keyof typeof PosPaymentMethod];

@Entity('pos_transactions')
export class PosTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId!: string;

  @Column({ name: 'transaction_number', unique: true, length: 32 })
  transactionNumber!: string;

  @Column({ name: 'terminal_id', type: 'uuid' })
  @Index()
  terminalId!: string;

  @Column({ name: 'cashier_id', type: 'uuid' })
  cashierId!: string;

  @Column({ name: 'customer_name', length: 200, nullable: true })
  customerName?: string;

  @Column({ name: 'customer_phone', length: 50, nullable: true })
  customerPhone?: string;

  @Column({ type: 'enum', enum: ['draft', 'completed', 'voided', 'refunded'], default: 'draft' })
  status!: PosTransactionStatus;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  subtotal!: number;

  @Column({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2, default: 0 })
  discountAmount!: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total!: number;

  @Column({ name: 'amount_tendered', type: 'numeric', precision: 14, scale: 2, default: 0 })
  amountTendered!: number;

  @Column({ name: 'change_due', type: 'numeric', precision: 14, scale: 2, default: 0 })
  changeDue!: number;

  @Column({ type: 'enum', enum: ['cash', 'card', 'upi', 'wallet', 'cheque', 'split'], default: 'cash' })
  paymentMethod!: PosPaymentMethod;

  @Column({ name: 'transaction_date', type: 'timestamptz' })
  transactionDate!: Date;

  @Column({ name: 'receipt_number', length: 32, nullable: true })
  receiptNumber?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt?: Date;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason?: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => PosTerminal)
  @JoinColumn({ name: 'terminal_id' })
  terminal!: PosTerminal;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'cashier_id' })
  cashier?: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
