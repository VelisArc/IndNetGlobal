import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Blueprint } from './blueprint.entity';
import { Quote } from './quote.entity';

@Entity('procurement_quote_requests')
@Index(['organization_id'])
@Index(['blueprint_id'])
@Index(['status'])
export class QuoteRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  blueprint_id: string;

  @ManyToOne(() => Blueprint, (bp) => bp.quote_requests)
  @JoinColumn({ name: 'blueprint_id' })
  blueprint: Blueprint;

  @OneToMany(() => Quote, (quote) => quote.quote_request, { cascade: true })
  quotes: Quote[];

  @Column({ length: 300, nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ default: 'draft', length: 30 })
  status: string;

  @Column({ length: 50, default: 'normal' })
  priority: string;

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ nullable: true, type: 'date' })
  expected_delivery: string;

  @Column({ length: 100, nullable: true })
  shipping_terms: string;

  @Column({ length: 100, nullable: true })
  payment_terms: string;

  @Column({ length: 50, default: 'standard' })
  confidentiality_level: string;

  @Column({ nullable: true })
  response_deadline: Date;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  target_price: number;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  budget_estimate: number;

  @Column({ nullable: true, type: 'date' })
  deadline: string;

  @Column({ type: 'simple-json', nullable: true })
  invited_supplier_ids: string[];
  // TODO: Migrate from simple-json to jsonb with GIN index for better query performance

  @Column({ nullable: true })
  sent_at: Date;

  @Column({ length: 50, default: 'pdf' })
  response_format: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
