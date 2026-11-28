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
import { Organization } from '../../iam/entities/organization.entity';
import { CreditNote } from './credit-note.entity';
import { Product } from '../../catalog/entities/product.entity';
import { TaxRate } from './tax-rate.entity';

@Entity('credit_note_lines')
@Index(['credit_note_id', 'line_number'])
@Index(['credit_note_id', 'product_id'])
export class CreditNoteLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'text', nullable: true })
  detailed_description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  line_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_line_total: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  tax_rate_id: string;

  @ManyToOne(() => TaxRate, { nullable: true })
  @JoinColumn({ name: 'tax_rate_id' })
  tax_rate: TaxRate;

  @Column({ type: 'varchar', length: 100, nullable: true })
  account_code: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  original_invoice_line_id: string;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  credit_note_id: string;

  @ManyToOne(() => CreditNote, (cn) => cn.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'credit_note_id' })
  credit_note: CreditNote;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get net_amount(): number {
    return this.line_total - this.discount_amount;
  }

  get base_net_amount(): number {
    return this.base_line_total - this.base_discount_amount;
  }
}
