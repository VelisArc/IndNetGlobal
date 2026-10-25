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

@Entity('procurement_shipments')
@Index(['purchase_order_id'])
@Index(['status'])
export class Shipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'purchase_order_id' })
  purchaseOrder: PurchaseOrder;

  @Index()
  @Column()
  organization_id: string;

  @Column({ length: 100 })
  carrier: string;

  @Column({ length: 100, nullable: true })
  tracking_number: string;

  @Column({ length: 50 })
  shipping_method: string;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: {
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
  };

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  estimated_weight: number;

  @Column({ nullable: true, length: 20 })
  weight_unit: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  shipping_cost: number;

  @Column({ nullable: true, length: 50 })
  currency: string;

  @Column({ length: 50, default: 'created' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  customs_info: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  carrier_data: Record<string, any>;

  @Column({ nullable: true, type: 'date' })
  expected_delivery_date: string;

  @Column({ nullable: true })
  delivered_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
