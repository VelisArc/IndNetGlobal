import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { CpqQuote } from './cpq-quote.entity';

/**
 * An append-only event timeline for a CPQ quote. Every state change, price
 * recalculation, option selection and approval decision is recorded here for
 * full auditability.
 */
@Entity('cpq_quote_events')
@Index(['organization_id', 'quote_id'])
@Index(['organization_id', 'event_type'])
export class CpqQuoteEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  quote_id: string;

  @ManyToOne(() => CpqQuote, (q) => q.id)
  quote: CpqQuote;

  @Column({ type: 'varchar', length: 60, nullable: false })
  event_type: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  summary: string;

  @Column('jsonb', { nullable: true })
  detail: Record<string, any> | null;

  @Column({ type: 'uuid', nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
