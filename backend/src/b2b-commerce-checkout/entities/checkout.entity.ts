import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum CheckoutStatus {
  INITIATED = 'initiated',
  SHIPPING_SELECTED = 'shipping_selected',
  PAYMENT_PENDING = 'payment_pending',
  PAID = 'paid',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum PaymentMethod {
  RAZORPAY = 'razorpay',
  STRIPE = 'stripe',
  BANK_TRANSFER = 'bank_transfer',
  WALLET = 'wallet',
  CREDIT = 'credit',
  INVOICE_LATER = 'invoice_later',
}

@Entity('b2b_checkouts')
@Index(['organization_id', 'status'])
export class Checkout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  cart_id: string;

  @Column({ type: 'enum', enum: CheckoutStatus, default: CheckoutStatus.INITIATED })
  status: CheckoutStatus;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  grand_total: number;

  @Column({ type: 'enum', enum: PaymentMethod, nullable: true })
  payment_method: PaymentMethod | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  payment_status: string | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  shipping_address: Record<string, any> | null;

  @Column({ type: 'timestamptz', nullable: true })
  paid_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expires_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @OneToMany(() => CheckoutLine, (line) => line.checkout, { cascade: true })
  lines: CheckoutLine[];
}

@Entity('b2b_checkout_lines')
@Index(['checkout_id'])
export class CheckoutLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  checkout_id: string;

  @ManyToOne(() => Checkout, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'checkout_id' })
  checkout: Checkout;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  product_id: string | null;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  line_total: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_org_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}