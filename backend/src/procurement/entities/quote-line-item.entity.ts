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
import { Quote } from './quote.entity';

@Entity('procurement_quote_line_items')
@Index(['quote_id'])
export class QuoteLineItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  quote_id: string;

  @Column({ nullable: true })
  bom_item_id: string;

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
  moq: number;

  @Column({ type: 'simple-json', nullable: true })
  specifications: any;

  @Column({ type: 'text', nullable: true })
  quality_requirements: string;

  @Column({ length: 200, nullable: true })
  testing_standards: string;

  @Column({ type: 'text', nullable: true })
  packaging_requirements: string;

  @Column({ nullable: true })
  warranty_period: number;

  @ManyToOne(() => Quote, (q) => q.line_items)
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
