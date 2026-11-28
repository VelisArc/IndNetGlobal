import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Opportunity } from './opportunity.entity';
import { QuoteLine } from './quote-line.entity';

export enum QuoteStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  SENT = 'sent',
  VIEWED = 'viewed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  WITHDRAWN = 'withdrawn',
}

@Entity('quotes')
@Index(['organization_id', 'quote_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'opportunity_id'])
@Index(['organization_id', 'valid_until'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  quote_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: QuoteStatus,
    default: QuoteStatus.DRAFT,
  })
  status: QuoteStatus;

  @Column({ type: 'date' })
  @Index()
  issue_date: Date;

  @Column({ type: 'date' })
  @Index()
  valid_until: Date;

  @Column({ type: 'date', nullable: true })
  accepted_date: Date;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_total_amount: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  opportunity_id: string;

  @ManyToOne(() => Opportunity, (opp) => opp.quotes, { nullable: true })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: Opportunity;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  account_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contact_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contact_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  sent_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'sent_by_id' })
  sent_by: User;

  @Column({ type: 'timestamp', nullable: true })
  sent_at: Date;

  @Column({ type: 'text', nullable: true })
  terms_and_conditions: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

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

  @OneToMany(() => QuoteLine, (line) => line.quote)
  lines: QuoteLine[];

  // Computed properties
  get is_expired(): boolean {
    return new Date(this.valid_until) < new Date() && this.status !== QuoteStatus.ACCEPTED;
  }

  get is_active(): boolean {
    return [QuoteStatus.SENT, QuoteStatus.VIEWED, QuoteStatus.PENDING_APPROVAL, QuoteStatus.APPROVED].includes(this.status);
  }
}