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
import { OrderItem } from './order-item.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

@Entity('procurement_purchase_orders')
@Index(['organization_id'])
@Index(['status'])
@Index(['quote_id'])
@Index(['supplier_id'])
@Index(['parent_po_id'])
export class PurchaseOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, unique: true })
  po_number: string;

  @Column({ nullable: true })
  quote_id: string;

  @Column({ default: 'draft', length: 30 })
  status: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  shipping_address: {
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  billing_address: {
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state: string;
    country: string;
    pin_code: string;
  };

  @Column({ length: 100, nullable: true })
  payment_terms: string;

  @Column({ nullable: true, type: Date })
  delivery_date: string;

  @Column({ length: 50, nullable: true })
  incoterms: string;

  @Column({ type: 'simple-json', nullable: true })
  tax_details: any;

  @Column({ length: 100, nullable: true })
  shipping_method: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ length: 300, nullable: true })
  supplier_name: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string;

  @ManyToOne(() => Supplier, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supplier_id' })
  supplier?: Supplier;

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ length: 100, nullable: true })
  department: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ type: Date, nullable: true })
  expected_delivery_date: Date;

  @Column({ type: Date, nullable: true })
  actual_delivery_date: Date;

  @Column({ type: Date, nullable: true })
  acknowledgment_date: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ nullable: true })
  closed_at: Date;

  @Column({ length: 50, nullable: true })
  po_type: string; // standard, blanket, contract, amendment, release

  @Column({ nullable: true })
  parent_po_id: string;

  @Column({ type: Date, nullable: true })
  valid_from: Date;

  @Column({ type: Date, nullable: true })
  valid_until: Date;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  min_release_value: number;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  max_release_value: number;

  @Column({ default: false })
  auto_release: boolean;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  released_amount: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  committed_value: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  consumed_value: number;

  @Column({ type: 'simple-json', nullable: true })
  three_way_match: {
    po_id: string;
    grn_id: string;
    invoice_id: string;
    matched: boolean;
    variances: any[];
    matched_at: Date;
    matched_by: string;
  };

  @OneToMany(() => OrderItem, (item) => item.purchase_order, { cascade: true })
  order_items: OrderItem[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'terms_and_conditions', type: 'jsonb', nullable: true })
  termsAndConditions: any;
}
