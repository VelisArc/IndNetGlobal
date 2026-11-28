import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Quote } from './quote.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum QuoteLineType {
  PRODUCT = 'product',
  SERVICE = 'service',
  SUBSCRIPTION = 'subscription',
  BUNDLE = 'bundle',
  DISCOUNT = 'discount',
  FEE = 'fee',
  SHIPPING = 'shipping',
  TAX = 'tax',
}

@Entity('cpq_quote_lines')
@Index(['quote_id', 'line_number'])
@Index(['quote_id', 'product_id'])
export class QuoteLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quote_id' })
  quote_id: string;

  @ManyToOne(() => Quote, (quote) => quote.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @Column({ name: 'line_number' })
  line_number: number;

  @Column({ type: 'enum', enum: QuoteLineType, default: QuoteLineType.PRODUCT })
  type: QuoteLineType;

  @Column({ name: 'product_id', nullable: true })
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'product_sku', length: 100, nullable: true })
  product_sku: string;

  @Column({ name: 'product_name', length: 500 })
  product_name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'quantity', type: 'decimal', precision: 10, scale: 3, default: 1 })
  quantity: number;

  @Column({ name: 'unit_of_measure', length: 20, default: 'EA' })
  unit_of_measure: string;

  @Column({ name: 'list_price', type: 'decimal', precision: 15, scale: 2, default: 0 })
  list_price: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 15, scale: 2, default: 0 })
  unit_price: number;

  @Column({ name: 'discount_type', length: 20, default: 'percentage' })
  discount_type: string;

  @Column({ name: 'discount_value', type: 'decimal', precision: 10, scale: 2, default: 0 })
  discount_value: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  discount_amount: number;

  @Column({ name: 'net_unit_price', type: 'decimal', precision: 15, scale: 2, default: 0 })
  net_unit_price: number;

  @Column({ name: 'line_subtotal', type: 'decimal', precision: 15, scale: 2, default: 0 })
  line_subtotal: number;

  @Column({ name: 'tax_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  tax_rate: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ name: 'line_total', type: 'decimal', precision: 15, scale: 2, default: 0 })
  line_total: number;

  @Column({ name: 'cost_price', type: 'decimal', precision: 15, scale: 2, nullable: true })
  cost_price: number;

  @Column({ name: 'margin_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  margin_amount: number;

  @Column({ name: 'margin_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  margin_percentage: number;

  @Column({ name: 'configuration_id', nullable: true })
  configuration_id: string;

  @Column({ name: 'configuration_data', type: 'jsonb', nullable: true })
  configuration_data: Record<string, any>;

  @Column({ name: 'parent_line_id', nullable: true })
  parent_line_id: string;

  @Column({ name: 'is_optional', default: false })
  is_optional: boolean;

  @Column({ name: 'is_recurring', default: false })
  is_recurring: boolean;

  @Column({ name: 'recurrence_interval', length: 20, nullable: true })
  recurrence_interval: string;

  @Column({ name: 'recurrence_count', nullable: true })
  recurrence_count: number;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  start_date: Date;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  end_date: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}