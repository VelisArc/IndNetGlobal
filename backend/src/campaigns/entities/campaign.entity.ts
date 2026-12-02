import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CAMPAIGN_CHANNELS = [
  'email',
  'sms',
  'whatsapp',
  'webhook',
] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];

export const CAMPAIGN_OBJECTIVES = [
  'awareness',
  'consideration',
  'conversion',
  'retention',
  'reactivation',
  'feedback',
] as const;
export type CampaignObjective = (typeof CAMPAIGN_OBJECTIVES)[number];

export const CAMPAIGN_STATUSES = [
  'draft',
  'scheduled',
  'running',
  'paused',
  'completed',
  'cancelled',
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/**
 * A marketing campaign bound to a segment and a channel, with optional
 * scheduling and budget. State machine:
 * draft → scheduled → running ⇄ paused → completed; any pre-run state → cancelled.
 */
@Entity('campaigns')
@Check(
  'CHK_campaign_channel',
  "channel IN ('email','sms','whatsapp','webhook')",
)
@Check(
  'CHK_campaign_objective',
  "objective IN ('awareness','consideration','conversion','retention','reactivation','feedback')",
)
@Check(
  'CHK_campaign_status',
  "status IN ('draft','scheduled','running','paused','completed','cancelled')",
)
@Check('CHK_campaign_budget', 'budget >= 0')
@Index('UQ_campaign_number', ['organization_id', 'campaign_number'], {
  unique: true,
})
@Index('IDX_campaign_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_campaign_segment', ['organization_id', 'segment_id'])
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  campaign_number: string;

  @Column({ length: 240 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  objective: CampaignObjective;

  @Column({ type: 'varchar', length: 12 })
  channel: CampaignChannel;

  @Column('uuid', { nullable: true })
  segment_id: string | null;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: CampaignStatus;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date | null;

  @Column({ type: Date, nullable: true })
  started_at: Date | null;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  budget: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
