import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  Index,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { QuoteLine } from './quote-line.entity';
import { CpqApproval } from './cpq-approval.entity';

export enum QuoteStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SENT = 'sent',
  ACCEPTED = 'accepted',
  EXPIRED = 'expired',
  CONVERTED = 'converted',
  ARCHIVED = 'archived',
}

export enum QuoteType {
  STANDARD = 'standard',
  RECURRING = 'recurring',
  PROJECT = 'project',
  SERVICE = 'service',
  SUBSCRIPTION = 'subscription',
}

@Entity('cpq_quotes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'quote_number'], { unique: true })
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'valid_until'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'quote_number', length: 50 })
  quote_number: string;

  @Column({ name: 'revision_number', default: 1 })
  revision_number: number;

  @Column({ name: 'parent_quote_id', nullable: true })
  parent_quote_id: string;

  @Column({ type: 'enum', enum: QuoteType, default: QuoteType.STANDARD })
  type: QuoteType;

  @Column({ type: 'enum', enum: QuoteStatus, default: QuoteStatus.DRAFT })
  status: QuoteStatus;

  @Column({ name: 'customer_id' })
  customer_id: string;

  @Column({ name: 'customer_name', length: 255 })
  customer_name: string;

  @Column({ name: 'customer_email', length: 255, nullable: true })
  customer_email: string;

  @Column({ name: 'customer_phone', length: 50, nullable: true })
  customer_phone: string;

  @Column({ name: 'billing_address', type: 'jsonb', nullable: true })
  billing_address: Record<string, any>;

  @Column({ name: 'shipping_address', type: 'jsonb', nullable: true })
  shipping_address: Record<string, any>;

  @Column({ name: 'contact_person_id', nullable: true })
  contact_person_id: string;

  @Column({ name: 'valid_from', type: 'date' })
  valid_from: Date;

  @Column({ name: 'valid_until', type: 'date' })
  valid_until: Date;

  @Column({ name: 'currency', length: 3, default: 'INR' })
  currency: string;

  @Column({ name: 'exchange_rate', type: 'decimal', precision: 10, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ name: 'subtotal', type: 'decimal', precision: 15, scale: 2, default: 0 })
  subtotal: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  discount_amount: number;

  @Column({ name: 'tax_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ name: 'shipping_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  shipping_amount: number;

  @Column({ name: 'total_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ name: 'margin_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  margin_amount: number;

  @Column({ name: 'margin_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  margin_percentage: number;

  @Column({ name: 'terms_and_conditions', type: 'text', nullable: true })
  terms_and_conditions: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @Column({ name: 'internal_notes', type: 'text', nullable: true })
  internal_notes: string;

  @Column({ name: 'template_id', nullable: true })
  template_id: string;

  @Column({ name: 'opportunity_id', nullable: true })
  opportunity_id: string;

  @Column({ name: 'sales_rep_id', nullable: true })
  sales_rep_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'sales_rep_id' })
  sales_rep: User;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'sent_at', nullable: true })
  sent_at: Date;

  @Column({ name: 'accepted_at', nullable: true })
  accepted_at: Date;

  @Column({ name: 'rejected_at', nullable: true })
  rejected_at: Date;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ name: 'converted_to_order_id', nullable: true })
  converted_to_order_id: string;

  @Column({ name: 'conversion_date', nullable: true })
  conversion_date: Date;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'simple-array', nullable: true })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @OneToMany(() => QuoteLine, (line) => line.quote, { cascade: true })
  lines: QuoteLine[];

  @OneToMany(() => CpqApproval, (approval) => approval.quote)
  approvals: CpqApproval[];
}