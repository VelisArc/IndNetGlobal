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
  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ length: 300 })
  component_name: string;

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

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
