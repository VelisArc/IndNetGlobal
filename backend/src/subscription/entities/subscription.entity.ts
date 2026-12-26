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
import { Organization } from '../../iam/entities/organization.entity';

@Entity('subscriptions')
@Index(['organization_id'])
@Index(['status'])
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 50, default: 'free' })
  plan: string; // free, premium, enterprise

  @Column({ length: 50, default: 'active' })
  status: string; // active, expired, cancelled, pending

  @Column({ type: 'date', nullable: true })
  start_date: string;

  @Column({ type: 'date', nullable: true })
  end_date: string;

  @Column({ type: 'simple-json', nullable: true })
  features: string[]; // list of enabled features

  @Column({ type: 'simple-json', nullable: true })
  limits: {
    max_products: number;
    max_inquiries: number;
    max_team_members: number;
    max_storage_mb: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  usage: {
    products: number;
    inquiries: number;
    team_members: number;
    storage_mb: number;
    last_reset: Date;
  };

  @Column({ type: 'simple-json', nullable: true })
  billing: {
    plan_id: string;
    amount: number;
    currency: string;
    interval: 'monthly' | 'yearly';
    next_billing_date: string;
    purchased_at?: string;
    current_period_start?: string;
    current_period_end?: string;
    paid_until?: string;
    trial_end?: string;
    cancel_at_period_end?: boolean;
    cancelled_at?: string;
    /** Set by a platform admin override; survives entitlement normalisation. */
    manual_override?: boolean;
    override_by?: string;
    override_at?: string;
    override_notes?: string;
    pending_payment?: {
      provider: 'razorpay' | 'payu' | 'manual' | (string & {});
      order_id: string;
      amount: number;
      amount_subunits: number;
      currency: string;
      plan_id: string;
      interval: 'monthly' | 'yearly';
      receipt?: string;
      status: 'created' | 'verified' | 'failed';
      payment_id?: string;
      created_at: string;
      verified_at?: string;
      expires_at?: string;
    };
    last_payment?: {
      provider: 'razorpay' | 'payu' | 'manual' | (string & {});
      order_id: string;
      payment_id: string;
      amount: number;
      amount_subunits: number;
      currency: string;
      status: string;
      paid_at: string;
    };
    dunning_attempts?: number;
    last_dunning_retry?: string;
  };

  @Column({ nullable: true, length: 200 })
  notes: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inquiries')
@Index(['buyer_org_id'])
@Index(['supplier_org_id'])
@Index(['status'])
@Index('UQ_inquiry_buyer_request', ['buyer_org_id', 'client_request_id'], { unique: true })
export class Inquiry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  buyer_org_id: string;

  /**
   * Null while a sourcing request is open to the verified supplier pool.
   * The first supplier to claim it becomes the assigned supplier.
   */
  @Column({ nullable: true })
  supplier_org_id: string;

  @Column()
  buyer_user_id: string;

  @Column('uuid', { nullable: true })
  client_request_id: string;

  @Column({ length: 64, nullable: true, select: false })
  request_hash: string;

  @Column({ length: 300 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ length: 100, nullable: true })
  product_name: string;

  @Column({ nullable: true })
  quantity: number;

  @Column({ length: 50, nullable: true })
  unit: string;

  @Column({ length: 50, default: 'pending' })
  status: string; // pending, viewed, responded, closed

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'buyer_org_id' })
  buyer_organization: Organization;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inquiry_replies')
@Index(['inquiry_id'])
export class InquiryReply {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  inquiry_id: string;

  @Column()
  sender_user_id: string;

  @Column()
  sender_org_id: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'simple-json', nullable: true })
  attachments: string[];

  @ManyToOne(() => Inquiry, (inq) => inq.id)
  @JoinColumn({ name: 'inquiry_id' })
  inquiry: Inquiry;

  @CreateDateColumn()
  created_at: Date;
}
