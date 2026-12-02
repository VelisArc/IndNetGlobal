import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { GeoInquiry } from './geo-inquiry.entity';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum GeoMessageType {
  TEXT = 'text',
  IMAGE = 'image',
  DOCUMENT = 'document',
  LOCATION = 'location',
  VOICE = 'voice',
  SYSTEM = 'system',
  OFFER = 'offer',
  COUNTER_OFFER = 'counter_offer',
  ACCEPTANCE = 'acceptance',
  REJECTION = 'rejection',
  MEETING_REQUEST = 'meeting_request',
  SITE_VISIT_CONFIRMATION = 'site_visit_confirmation',
}

@Entity('geo_inquiry_messages')
@Index(['inquiry_id', 'created_at'])
@Index(['sender_id', 'created_at'])
export class GeoInquiryMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  inquiry_id: string;

  @ManyToOne(() => GeoInquiry, (inquiry) => inquiry.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inquiry_id' })
  inquiry: GeoInquiry;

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

  @Column({ type: 'simple-enum', enum: GeoMessageType, default: GeoMessageType.TEXT })
  message_type: GeoMessageType;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    file_url?: string;
    file_name?: string;
    file_size?: number;
    mime_type?: string;
    duration_seconds?: number;
    latitude?: number;
    longitude?: number;
    address?: string;
    offer_amount?: number;
    offer_terms?: string;
    meeting_proposed_at?: string;
    meeting_duration_minutes?: number;
    meeting_location?: string;
    meeting_type?: 'virtual' | 'physical' | 'site_visit';
  };

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  @Column({ type: Date, nullable: true })
  read_at: Date;

  @Column({ type: 'uuid', nullable: true })
  read_by: string;

  @Column({ type: 'boolean', default: false })
  is_system_message: boolean;

  @Column({ type: 'boolean', default: false })
  is_edited: boolean;

  @Column({ type: Date, nullable: true })
  edited_at: Date;

  @CreateDateColumn()
  created_at: Date;
}