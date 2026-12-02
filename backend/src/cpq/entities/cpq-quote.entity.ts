import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CpqQuoteLine } from './cpq-quote-line.entity';
import { CpqQuoteApproval } from './cpq-quote-approval.entity';

/**
 * A CPQ quote: a configured, priced offering presented to a buyer. Quotes move
 * through a strict lifecycle (draft -> submitted -> under_review -> approved /
 * rejected / expired) and can be converted into a sales order. Every price
 * component is persisted so quotes remain auditable and reproducible.
 */
@Entity('cpq_quotes')
@Index(['organization_id', 'quote_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'customer_id'])
export class CpqQuote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 40, nullable: false })
  quote_number: string;

  @Column({ type: 'varchar', length: 80, nullable: false })
  customer_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customer_name: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customer_email: string | null;

  @Column({ type: 'uuid', nullable: true })
  product_configuration_id: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'draft' })
  status: string;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  subtotal: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  adjustment_total: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  tax_total: number;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  grand_total: number;

  @Column({ type: 'varchar', length: 8, nullable: false, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  valid_until: Date | null;

  @Column({ type: 'text', nullable: true })
  terms_conditions: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: 'timestamp without time zone', nullable: true })
  approved_at: Date | null;

  @Column({ type: 'text', nullable: true })
  approval_reason: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CpqQuoteLine, (line) => line.quote)
  lines: CpqQuoteLine[];

  @OneToMany(() => CpqQuoteApproval, (approval) => approval.quote)
  approvals: CpqQuoteApproval[];
}
