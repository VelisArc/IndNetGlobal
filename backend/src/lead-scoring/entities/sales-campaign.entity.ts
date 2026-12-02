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
import { User } from '../../iam/entities/user.entity';

export enum CampaignStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum CampaignType {
  EMAIL_BLAST = 'email_blast',
  SMS_CAMPAIGN = 'sms_campaign',
  FOLLOW_UP_SEQUENCE = 'follow_up_sequence',
  NEWSLETTER = 'newsletter',
}

@Entity('sales_campaigns')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'campaign_type'])
export class SalesCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  campaign_name: string;

  @Column({ type: 'simple-enum', enum: CampaignType })
  campaign_type: CampaignType;

  @Column({ type: 'simple-enum', enum: CampaignStatus, default: CampaignStatus.DRAFT })
  status: CampaignStatus;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column('simple-json', { nullable: true })
  target_audience: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  template_id: string;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'int', default: 0 })
  total_recipients: number;

  @Column({ type: 'int', default: 0 })
  sent_count: number;

  @Column({ type: 'int', default: 0 })
  delivered_count: number;

  @Column({ type: 'int', default: 0 })
  open_count: number;

  @Column({ type: 'int', default: 0 })
  click_count: number;

  @Column({ type: 'int', default: 0 })
  bounce_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
