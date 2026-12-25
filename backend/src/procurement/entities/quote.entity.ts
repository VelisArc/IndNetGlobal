import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { QuoteLineItem } from './quote-line-item.entity';
import { QuoteRequest } from './quote-request.entity';

@Entity('procurement_quotes')
@Index(['quote_request_id'])
@Index(['supplier_profile_id'])
@Index(['organization_id'])
@Index(['status'])
@Index('UQ_procurement_quote_awarded_request', ['quote_request_id'], {
  unique: true,
  where: '"status" = \'accepted\' AND "quote_request_id" IS NOT NULL',
})
@Index('UQ_procurement_quote_awarded_inquiry', ['inquiry_id'], {
  unique: true,
  where: '"status" = \'accepted\' AND "inquiry_id" IS NOT NULL',
})
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  quote_request_id: string;

  @Index()
  @Column({ nullable: true })
  inquiry_id: string;

  @Column()
  supplier_profile_id: string;

  @Column({ nullable: true, length: 100 })
  supplier_reference: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ default: 'submitted', length: 30 })
  status: string;

  @Column({ nullable: true })
  valid_until: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  terms_conditions: string;

  @Column({ type: 'simple-json', nullable: true })
  delivery_schedule: any[];

  @Column({ type: 'text', nullable: true })
  warranty_terms: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  shipping_cost: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  tax_amount: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  discounts: number;

  @OneToMany(() => QuoteLineItem, (item) => item.quote, { cascade: true })
  line_items: QuoteLineItem[];

  @ManyToOne(() => QuoteRequest, (request) => request.quotes, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'quote_request_id' })
  quote_request: QuoteRequest;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
