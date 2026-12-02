import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { CpqQuote } from './cpq-quote.entity';

/**
 * An approval step on a CPQ quote. Quotes above a threshold require one or more
 * approvers to sign off before they can be sent to a customer or converted to
 * an order. Self-approval is blocked.
 */
@Entity('cpq_quote_approvals')
@Index(['organization_id', 'quote_id'])
@Index(['organization_id', 'status'])
export class CpqQuoteApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  quote_id: string;

  @ManyToOne(() => CpqQuote, (q) => q.approvals)
  quote: CpqQuote;

  @Column({ type: 'int', nullable: false, default: 0 })
  step: number;

  @Column({ type: 'varchar', length: 120, nullable: false })
  approver_role: string;

  @Column({ type: 'uuid', nullable: true })
  approver_user_id: string | null;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'pending' })
  status: string;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @Column({ type: 'timestamp without time zone', nullable: true })
  decided_at: Date | null;

  @Column({ type: 'timestamp without time zone', nullable: true })
  requested_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
