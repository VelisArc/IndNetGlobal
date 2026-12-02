import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const CAMPAIGN_EVENT_TYPES = [
  'delivered',
  'bounced',
  'failed',
  'opened',
  'clicked',
  'converted',
  'unsubscribed',
  'complained',
] as const;
export type CampaignEventType = (typeof CAMPAIGN_EVENT_TYPES)[number];

/** An engagement event on a send (open/click/conversion/...). */
@Entity('campaign_events')
@Check(
  'CHK_campaign_event_type',
  "event_type IN ('delivered','bounced','failed','opened','clicked','converted','unsubscribed','complained')",
)
@Check('CHK_campaign_event_revenue', 'revenue >= 0')
@Index('IDX_campaign_event_send', ['organization_id', 'send_id', 'event_type'])
@Index('IDX_campaign_event_campaign_type', ['organization_id', 'campaign_id', 'event_type'])
export class CampaignEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  campaign_id: string;

  @Column('uuid')
  send_id: string;

  @Column({ type: 'varchar', length: 16 })
  event_type: CampaignEventType;

  @Column({ type: Date, nullable: true })
  occurred_at: Date | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  revenue: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;
}
