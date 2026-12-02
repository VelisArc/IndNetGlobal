import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { CpqQuote } from './cpq-quote.entity';
import { CpqQuoteConfiguration } from './cpq-quote-configuration.entity';

/**
 * A line item on a CPQ quote. References a configured product and records the
 * selected options, quantity, unit price and all adjustments so the line is
 * fully self-contained and auditable.
 */
@Entity('cpq_quote_lines')
@Index(['organization_id', 'quote_id'])
export class CpqQuoteLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  quote_id: string;

  @ManyToOne(() => CpqQuote, (q) => q.lines)
  quote: CpqQuote;

  @Column({ type: 'int', nullable: false, default: 0 })
  sort_order: number;

  @Column({ type: 'varchar', length: 200, nullable: false })
  product_code: string;

  @Column({ type: 'varchar', length: 400, nullable: false })
  product_name: string;

  @Column({ type: 'int', nullable: false, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'EA' })
  unit: string;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  base_price: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  unit_price: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  adjustment_total: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  line_total: number;

  @Column('jsonb', { nullable: true })
  selected_options: Record<string, any> | null;

  @Column('jsonb', { nullable: true })
  applied_rules: Record<string, any> | null;

  @Column('jsonb', { nullable: true })
  attributes: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CpqQuoteConfiguration, (c) => c.line)
  configuration: CpqQuoteConfiguration[];
}
