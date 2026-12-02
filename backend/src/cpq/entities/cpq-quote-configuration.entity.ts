import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { CpqQuoteLine } from './cpq-quote-line.entity';

/**
 * The resolved configuration for a quote line: the chosen option per option
 * group, plus any rule violations that were accepted or auto-fixed at quote
 * time. Immutable once the quote is submitted.
 */
@Entity('cpq_quote_configurations')
@Index(['organization_id', 'line_id'], { unique: true })
export class CpqQuoteConfiguration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  line_id: string;

  @ManyToOne(() => CpqQuoteLine, (l) => l.configuration)
  line: CpqQuoteLine;

  @Column('jsonb', { nullable: false })
  selected_options: Record<string, any>;

  @Column('jsonb', { nullable: true })
  rule_violations: Record<string, any>[] | null;

  @Column({ type: 'boolean', default: false })
  is_valid: boolean;

  @Column('jsonb', { nullable: true })
  price_breakdown: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
