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
import { SupplierInvoice } from './supplier-invoice.entity';

@Entity('p2p_payments')
@Index(['organizationId'])
@Index(['invoiceId'])
@Index(['status'])
export class P2PPayment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'invoice_id' })
  invoiceId!: string;

  @ManyToOne(() => SupplierInvoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice!: SupplierInvoice;

  @Column('decimal', { precision: 15, scale: 2 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'processing', 'completed', 'failed', 'reversed'],
    default: 'pending',
  })
  status!: string;

  @Column({ name: 'payment_reference', length: 100, nullable: true })
  paymentReference?: string | null;

  @Column({ name: 'payment_date', type: Date, nullable: true })
  paymentDate?: Date | null;

  @Column({ name: 'payment_method', type: 'simple-json', nullable: true })
  paymentMethod?: {
    type: 'bank_transfer' | 'check' | 'upi' | 'ach' | 'wallet';
    reference?: string;
  } | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
