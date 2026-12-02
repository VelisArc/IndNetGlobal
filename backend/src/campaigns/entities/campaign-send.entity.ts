import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const SEND_STATUSES = [
  'queued',
  'sent',
  'delivered',
  'bounced',
  'failed',
  'suppressed',
] as const;
export type SendStatus = (typeof SEND_STATUSES)[number];

/**
 * One recipient-level send record. Delivery lifecycle is tracked here; opens,
 * clicks and conversions live in campaign_events and roll up into status.
 */
@Entity('campaign_sends')
@Check(
  'CHK_send_status',
  "status IN ('queued','sent','delivered','bounced','failed','suppressed')",
)
@Index('UQ_campaign_send_number', ['organization_id', 'send_number'], {
  unique: true,
})
@Index('IDX_send_campaign', ['organization_id', 'campaign_id', 'status'])
@Index('IDX_send_recipient', ['organization_id', 'recipient_type', 'recipient_id'])
export class CampaignSend {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  send_number: string;

  @Column('uuid')
  campaign_id: string;

  @Column({ length: 16, default: '' })
  variant_key: string;

  @Column({ length: 24 })
  recipient_type: string;

  @Column('uuid', { nullable: true })
  recipient_id: string | null;

  @Column({ length: 320 })
  recipient_address: string;

  @Column({ type: 'varchar', length: 12, default: 'queued' })
  status: SendStatus;

  @Column({ type: Date, nullable: true })
  sent_at: Date | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
