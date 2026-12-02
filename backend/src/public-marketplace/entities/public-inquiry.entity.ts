import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PublicProduct } from './public-product.entity';

export enum PublicInquiryStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  QUOTED = 'quoted',
  NEGOTIATING = 'negotiating',
  CONVERTED = 'converted',
  CLOSED_WON = 'closed_won',
  CLOSED_LOST = 'closed_lost',
  SPAM = 'spam',
}

export enum PublicInquiryType {
  PRODUCT = 'product',
  BULK = 'bulk',
  CUSTOM = 'custom',
  PRICING = 'pricing',
  AVAILABILITY = 'availability',
  TECHNICAL = 'technical',
  PARTNERSHIP = 'partnership',
  OTHER = 'other',
}

@Entity('public_inquiries')
@Index(['organization_id', 'status'])
@Index(['product_id', 'status'])
@Index(['buyer_organization_id', 'status'])
@Index(['seller_organization_id', 'status'])
@Index(['status', 'created_at'])
export class PublicInquiry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => PublicProduct, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  product: PublicProduct;

  @Column({ type: 'uuid' })
  @Index()
  buyer_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'buyer_organization_id' })
  buyerOrganization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  seller_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'seller_organization_id' })
  sellerOrganization: Organization;

  @Column({ type: 'simple-enum', enum: PublicInquiryType, default: PublicInquiryType.PRODUCT })
  inquiry_type: PublicInquiryType;

  @Column({ type: 'simple-enum', enum: PublicInquiryStatus, default: PublicInquiryStatus.NEW })
  @Index()
  status: PublicInquiryStatus;

  @Column({ type: 'varchar', length: 200 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: 'int', nullable: true })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget_min: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget_max: number;

  @Column({ type: 'simple-json', nullable: true })
  requirements: {
    specifications?: Record<string, any>;
    delivery_location?: string;
    delivery_date?: string;
    payment_terms?: string;
    certifications_required?: string[];
    custom_requirements?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  buyer_info: {
    company_name?: string;
    contact_person?: string;
    contact_email?: string;
    contact_phone?: string;
    company_size?: string;
    industry?: string;
    country?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  seller_response: {
    responded: boolean;
    responded_at?: string;
    responded_by?: string;
    response_message?: string;
    quoted_price?: number;
    quoted_quantity?: number;
    lead_time_days?: number;
    terms?: string;
    attachments?: Array<{ name: string; url: string }>;
  };

  @Column({ type: 'int', default: 0 })
  message_count: number;

  @Column({ type: Date, nullable: true })
  last_message_at: Date;

  @Column({ type: Date, nullable: true })
  responded_at: Date;

  @Column({ type: 'uuid', nullable: true })
  responded_by: string;

  @Column({ type: Date, nullable: true })
  closed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string;

  @Column({ type: 'text', nullable: true })
  closure_reason: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => PublicInquiryMessage, (msg) => msg.inquiry)
  messages: PublicInquiryMessage[];
}

@Entity('public_inquiry_messages')
@Index(['inquiry_id', 'created_at'])
@Index(['sender_id', 'created_at'])
export class PublicInquiryMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  inquiry_id: string;

  @ManyToOne(() => PublicInquiry, (inquiry) => inquiry.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inquiry_id' })
  inquiry: PublicInquiry;

  @Column({ type: 'uuid' })
  @Index()
  sender_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender: User;

  @Column({ type: 'uuid' })
  sender_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_organization_id' })
  senderOrganization: Organization;

  @Column({ type: 'simple-enum', enum: ['text', 'image', 'document', 'quote', 'offer', 'system'], default: 'text' })
  message_type: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    file_url?: string;
    file_name?: string;
    file_size?: number;
    mime_type?: string;
    quote_amount?: number;
    quote_terms?: string;
    offer_amount?: number;
    offer_terms?: string;
  };

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  @Column({ type: Date, nullable: true })
  read_at: Date;

  @Column({ type: 'boolean', default: false })
  is_system_message: boolean;

  @CreateDateColumn()
  created_at: Date;
}