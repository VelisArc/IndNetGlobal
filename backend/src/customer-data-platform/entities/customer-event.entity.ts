import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CustomerProfile } from './customer-profile.entity';

export enum CustomerEventType {
  PAGE_VIEW = 'page_view',
  CLICK = 'click',
  PURCHASE = 'purchase',
  CART_ADD = 'cart_add',
  CART_REMOVE = 'cart_remove',
  SEARCH = 'search',
  SUPPORT_TICKET = 'support_ticket',
  EMAIL_OPEN = 'email_open',
  EMAIL_CLICK = 'email_click',
  PHONE_CALL = 'phone_call',
  MEETING = 'meeting',
  QUOTE_REQUEST = 'quote_request',
  QUOTE_SUBMITTED = 'quote_submitted',
  PO_CREATED = 'po_created',
  INVOICE_PAID = 'invoice_paid',
  INVOICE_OVERDUE = 'invoice_overdue',
  CUSTOM = 'custom',
}

@Entity('cdp_customer_events')
@Index(['organization_id', 'customer_profile_id'])
@Index(['organization_id', 'event_type'])
@Index(['organization_id', 'created_at'])
export class CustomerEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_profile_id', type: 'uuid' })
  customer_profile_id: string;

  @ManyToOne(() => CustomerProfile)
  @JoinColumn({ name: 'customer_profile_id' })
  customer_profile: CustomerProfile;

  @Column({
    name: 'event_type',
    type: 'simple-enum',
    enum: CustomerEventType,
  })
  event_type: CustomerEventType;

  @Column({ name: 'event_name', type: 'varchar', length: 200 })
  event_name: string;

  @Column({ name: 'event_data', type: 'simple-json', default: '{}' })
  event_data: Record<string, any>;

  @Column({ name: 'source', type: 'varchar', length: 50, nullable: true })
  source: string | null;

  @Column({ name: 'source_id', type: 'varchar', length: 100, nullable: true })
  source_id: string | null;

  @Column({ name: 'value', type: 'decimal', precision: 12, scale: 2, nullable: true })
  value: number | null;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'INR' })
  currency: string;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ip_address: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  user_agent: string | null;

  @Column({ name: 'session_id', type: 'varchar', length: 100, nullable: true })
  session_id: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
