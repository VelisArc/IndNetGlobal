import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { PurchaseOrder } from './purchase-order.entity';
import { Product } from '../../catalog/entities/product.entity';

@Entity('procurement_order_items')
@Index(['purchase_order_id'])
@Index(['status'])
export class OrderItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  purchase_order_id: string;

  @Index()
  @Column({ nullable: true })
  bom_item_id: string;

  @Index()
  @Column({ name: 'product_id', nullable: true })
  product_id: string;

  @Column({ length: 300 })
  component_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'unit_of_measure', length: 30, nullable: true })
  unit_of_measure: string;

  @Column({ name: 'expected_delivery_date', type: Date, nullable: true })
  expected_delivery_date: Date;

  @Column('int')
  quantity: number;

  @Column('decimal', { precision: 12, scale: 2 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  total_price: number;

  @Column({ nullable: true })
  lead_time_days: number;

  @Column({ nullable: true })
  received_quantity: number;

  @Column({ default: 'pending', length: 30 })
  status: string;

  @ManyToOne(() => PurchaseOrder, (po) => po.order_items)
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @ManyToOne(() => Product, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  product?: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
