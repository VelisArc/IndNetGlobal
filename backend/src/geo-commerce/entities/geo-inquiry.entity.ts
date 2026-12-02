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
import { GeoListing } from './geo-listing.entity';
import { GeoInquiryMessage } from './geo-inquiry-message.entity';

export enum GeoInquiryStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  SITE_VISIT_SCHEDULED = 'site_visit_scheduled',
  SITE_VISIT_COMPLETED = 'site_visit_completed',
  NEGOTIATING = 'negotiating',
  OFFER_SUBMITTED = 'offer_submitted',
  OFFER_ACCEPTED = 'offer_accepted',
  OFFER_REJECTED = 'offer_rejected',
  DOCUMENTATION = 'documentation',
  CLOSED_WON = 'closed_won',
  CLOSED_LOST = 'closed_lost',
  WITHDRAWN = 'withdrawn',
  EXPIRED = 'expired',
}

export enum GeoInquiryPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum GeoInquirySource {
  DIRECT = 'direct',
  MARKETPLACE = 'marketplace',
  REFERRAL = 'referral',
  ADVERTISEMENT = 'advertisement',
  AGENT = 'agent',
  PORTAL = 'portal',
  SOCIAL_MEDIA = 'social_media',
  EMAIL_CAMPAIGN = 'email_campaign',
  EVENT = 'event',
  COLD_CALL = 'cold_call',
}

@Entity('geo_inquiries')
@Index(['organization_id', 'status'])
@Index(['listing_id', 'status'])
@Index(['buyer_organization_id', 'status'])
@Index(['assigned_to', 'status'])
@Index(['created_at'])
export class GeoInquiry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  listing_id: string;

  @ManyToOne(() => GeoListing, (listing) => listing.inquiries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: GeoListing;

  @Column({ type: 'uuid' })
  @Index()
  buyer_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'buyer_organization_id' })
  buyerOrganization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'simple-enum', enum: GeoInquiryStatus, default: GeoInquiryStatus.NEW })
  @Index()
  status: GeoInquiryStatus;

  @Column({ type: 'simple-enum', enum: GeoInquiryPriority, default: GeoInquiryPriority.MEDIUM })
  priority: GeoInquiryPriority;

  @Column({ type: 'simple-enum', enum: GeoInquirySource, default: GeoInquirySource.DIRECT })
  source: GeoInquirySource;

  @Column({ type: 'varchar', length: 200 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget_min: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget_max: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  offered_price: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  transaction_type: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  lease_term_years: number;

  @Column({ type: 'boolean', default: false })
  requires_financing: boolean;

  @Column({ type: 'boolean', default: false })
  is_cash_buyer: boolean;

  @Column({ type: 'simple-json', nullable: true })
  requirements: {
    min_area_sqft?: number;
    max_area_sqft?: number;
    preferred_locations?: string[];
    must_have_amenities?: string[];
    timeline?: string;
    purpose?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  buyer_profile: {
    company_name?: string;
    industry?: string;
    employee_count?: number;
    annual_revenue?: number;
    current_locations?: string[];
    expansion_plans?: string;
  };

  @Column({ type: Date, nullable: true })
  site_visit_scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  site_visit_completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  site_visit_conducted_by: string;

  @Column({ type: 'text', nullable: true })
  site_visit_feedback: string;

  @Column({ type: 'simple-json', nullable: true })
  negotiation_history: Array<{
    date: string;
    offered_price: number;
    offered_terms: string;
    response: string;
    responded_by: string;
    status: 'pending' | 'accepted' | 'rejected' | 'countered';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    type: string;
    name: string;
    url: string;
    uploaded_by: string;
    uploaded_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  due_diligence: {
    title_search_done: boolean;
    title_search_date?: string;
    title_search_result?: string;
    legal_verification_done: boolean;
    legal_verification_date?: string;
    legal_verification_result?: string;
    technical_inspection_done: boolean;
    technical_inspection_date?: string;
    technical_inspection_result?: string;
    environmental_assessment_done: boolean;
    environmental_assessment_date?: string;
    environmental_assessment_result?: string;
  };

  @Column({ type: Date, nullable: true })
  responded_at: Date;

  @Column({ type: 'uuid', nullable: true })
  responded_by: string;

  @Column({ type: 'text', nullable: true })
  response_message: string;

  @Column({ type: Date, nullable: true })
  closed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string;

  @Column({ type: 'text', nullable: true })
  closure_reason: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  final_deal_value: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  commission_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  commission_amount: number;

  @Column({ type: 'uuid', nullable: true })
  commission_paid_to: string;

  @Column({ type: 'boolean', default: false })
  is_anonymous: boolean;

  @Column({ type: 'boolean', default: true })
  allow_contact_sharing: boolean;

  @Column({ type: 'int', default: 0 })
  message_count: number;

  @Column({ type: Date, nullable: true })
  last_message_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => GeoInquiryMessage, (msg) => msg.inquiry)
  messages: GeoInquiryMessage[];
}