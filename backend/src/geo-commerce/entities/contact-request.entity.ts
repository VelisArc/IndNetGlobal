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
import { LandListingEntity } from './land-listing.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContactRequestType {
  INQUIRY = 'inquiry',
  SITE_VISIT = 'site_visit',
  OFFER = 'offer',
  NEGOTIATION = 'negotiation',
  DOCUMENT_REQUEST = 'document_request',
  OTHER = 'other',
}

export enum ContactRequestStatus {
  PENDING = 'pending',
  CONTACTED = 'contacted',
  NEGOTIATING = 'negotiating',
  OFFER_MADE = 'offer_made',
  OFFER_ACCEPTED = 'offer_accepted',
  OFFER_REJECTED = 'offer_rejected',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum ContactPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

@Entity('geo_contact_requests')
@Index(['land_listing_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['buyer_id', 'status'])
@Index(['status', 'created_at'])
export class ContactRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  land_listing_id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  buyer_id: string;

  @Column({ type: 'uuid', nullable: true })
  seller_id: string;

  @Column({
    type: 'enum',
    enum: ContactRequestType,
    default: ContactRequestType.INQUIRY,
  })
  request_type: ContactRequestType;

  @Column({ type: 'varchar', length: 200 })
  subject: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', default: {} })
  requirements: Record<string, any>;

  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  offered_price: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  offered_currency: string;

  @Column({ type: 'jsonb', default: {} })
  offer_terms: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ContactRequestStatus,
    default: ContactRequestStatus.PENDING,
  })
  status: ContactRequestStatus;

  @Column({
    type: 'enum',
    enum: ContactPriority,
    default: ContactPriority.MEDIUM,
  })
  priority: ContactPriority;

  @Column({ type: 'jsonb', default: [] })
  documents: string[];

  @Column({ type: 'jsonb', default: {} })
  negotiation_history: Record<string, any>[];

  @Column({ type: 'uuid', nullable: true })
  assigned_agent_id: string;

  @Column({ type: 'timestamp', nullable: true })
  contacted_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  responded_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  closed_at: Date;

  @Column({ type: 'text', nullable: true })
  closure_reason: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => LandListingEntity)
  @JoinColumn({ name: 'land_listing_id' })
  land_listing: LandListingEntity;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'buyer_id' })
  buyer: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'seller_id' })
  seller: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_agent_id' })
  assigned_agent: User;
}
