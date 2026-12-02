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
import { GeoInquiry } from './geo-inquiry.entity';

export enum GeoTransactionStatus {
  DRAFT = 'draft',
  OFFER_SUBMITTED = 'offer_submitted',
  OFFER_ACCEPTED = 'offer_accepted',
  EARNEST_MONEY_DEPOSITED = 'earnest_money_deposited',
  DUE_DILIGENCE = 'due_diligence',
  DOCUMENTATION = 'documentation',
  REGISTRATION_PENDING = 'registration_pending',
  REGISTERED = 'registered',
  POSSESSION_HANDED_OVER = 'possession_handed_over',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DISPUTED = 'disputed',
}

export enum GeoTransactionStage {
  PRE_NEGOTIATION = 'pre_negotiation',
  NEGOTIATION = 'negotiation',
  AGREEMENT = 'agreement',
  DUE_DILIGENCE = 'due_diligence',
  FINANCING = 'financing',
  DOCUMENTATION = 'documentation',
  REGISTRATION = 'registration',
  POSSESSION = 'possession',
  POST_CLOSING = 'post_closing',
}

@Entity('geo_transactions')
@Index(['organization_id', 'status'])
@Index(['listing_id', 'status'])
@Index(['buyer_organization_id', 'status'])
@Index(['seller_organization_id', 'status'])
@Index(['stage', 'status'])
@Index(['created_at'])
export class GeoTransaction {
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

  @ManyToOne(() => GeoListing, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: GeoListing;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inquiry_id: string;

  @ManyToOne(() => GeoInquiry, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'inquiry_id' })
  inquiry: GeoInquiry;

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

  @Column({ type: 'simple-enum', enum: GeoTransactionStatus, default: GeoTransactionStatus.DRAFT })
  @Index()
  status: GeoTransactionStatus;

  @Column({ type: 'simple-enum', enum: GeoTransactionStage, default: GeoTransactionStage.PRE_NEGOTIATION })
  @Index()
  stage: GeoTransactionStage;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  agreed_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  earnest_money: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  earnest_money_paid: number;

  @Column({ type: Date, nullable: true })
  earnest_money_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  stamp_duty: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  registration_fee: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  brokerage_fee: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  brokerage_paid_to_buyer_broker: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  brokerage_paid_to_seller_broker: number;

  @Column({ type: 'uuid', nullable: true })
  buyer_broker_id: string;

  @Column({ type: 'uuid', nullable: true })
  seller_broker_id: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  buyer_broker_commission_percent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  seller_broker_commission_percent: number;

  @Column({ type: 'simple-json', nullable: true })
  payment_schedule: Array<{
    milestone: string;
    amount: number;
    due_date: string;
    status: 'pending' | 'paid' | 'overdue' | 'waived';
    paid_date?: string;
    payment_mode?: string;
    transaction_ref?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  financing: {
    is_financed: boolean;
    lender_name?: string;
    loan_amount?: number;
    interest_rate?: number;
    tenure_years?: number;
    emi_amount?: number;
    sanction_letter_url?: string;
    disbursement_status?: 'pending' | 'partial' | 'full';
  };

  @Column({ type: 'simple-json', nullable: true })
  due_diligence_checklist: Array<{
    item: string;
    description?: string;
    responsible_party: 'buyer' | 'seller' | 'both' | 'legal' | 'technical';
    status: 'pending' | 'in_progress' | 'completed' | 'waived' | 'failed';
    completed_date?: string;
    documents?: Array<{ name: string; url: string }>;
    remarks?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    type: string;
    name: string;
    description?: string;
    url: string;
    uploaded_by: string;
    uploaded_at: string;
    verified: boolean;
    verified_by?: string;
    verified_at?: string;
    is_mandatory: boolean;
    version: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  agreement: {
    agreement_type: 'sale_deed' | 'lease_deed' | 'leave_license' | 'mou' | 'term_sheet';
    agreement_date?: string;
    registration_date?: string;
    registration_number?: string;
    sub_registrar_office?: string;
    document_url?: string;
    possession_date?: string;
    possession_given: boolean;
    possession_given_date?: string;
    possession_taken_by?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  mutations: {
    applied: boolean;
    application_date?: string;
    mutation_number?: string;
    completion_date?: string;
    khata_transfer_done: boolean;
    khata_number?: string;
    property_tax_updated: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  utilities_transfer: {
    electricity: { applied: boolean; consumer_number?: string; transfer_date?: string };
    water: { applied: boolean; consumer_number?: string; transfer_date?: string };
    gas: { applied: boolean; consumer_number?: string; transfer_date?: string };
    internet: { applied: boolean; consumer_number?: string; transfer_date?: string };
    maintenance: { applied: boolean; society_name?: string; transfer_date?: string };
  };

  @Column({ type: 'text', nullable: true })
  special_conditions: string;

  @Column({ type: 'text', nullable: true })
  dispute_details: string;

  @Column({ type: Date, nullable: true })
  disputed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  dispute_raised_by: string;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  completed_by: string;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ type: Date, nullable: true })
  cancelled_at: Date;

  @Column({ type: 'uuid', nullable: true })
  cancelled_by: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}