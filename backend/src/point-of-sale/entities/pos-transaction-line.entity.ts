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
import { PosTransaction } from './pos-transaction.entity';

@Entity('pos_transaction_lines')
export class PosTransactionLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'transaction_id', type: 'uuid' })
  @Index()
  transactionId!: string;

  @Column({ name: 'product_sku', length: 64 })
  productSku!: string;

  @Column({ name: 'product_name', length: 200 })
  productName!: string;

  @Column({ type: 'numeric', precision: 10, scale: 3, default: 0 })
  quantity!: number;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2, default: 0 })
  unitPrice!: number;

  @Column({ name: 'line_total', type: 'numeric', precision: 14, scale: 2, default: 0 })
  lineTotal!: number;

  @Column({ name: 'tax_rate', type: 'numeric', precision: 6, scale: 4, default: 0 })
  taxRate!: number;

  @Column({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2, default: 0 })
  taxAmount!: number;

  @Column({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2, default: 0 })
  discountAmount!: number;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => PosTransaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction!: PosTransaction;
}
