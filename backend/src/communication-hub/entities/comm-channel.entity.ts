import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COMM_CHANNEL_TYPES = [
  'email',
  'whatsapp',
  'sms',
  'web_chat',
  'voice',
  'portal',
  'social',
] as const;
export type CommChannelType = (typeof COMM_CHANNEL_TYPES)[number];

export const COMM_CHANNEL_STATUSES = ['active', 'paused', 'archived'] as const;
export type CommChannelStatus = (typeof COMM_CHANNEL_STATUSES)[number];

/** An inbound/outbound communication lane with its own first-response target. */
@Entity('comm_channels')
@Check(
  'CHK_comm_channel_type',
  "channel_type IN ('email','whatsapp','sms','web_chat','voice','portal','social')",
)
@Check(
  'CHK_comm_channel_status',
  "status IN ('active','paused','archived')",
)
@Check('CHK_comm_channel_sla', 'first_response_minutes > 0')
@Check('CHK_comm_channel_window', 'window_end_hour > window_start_hour')
@Index('UQ_comm_channel_code', ['organization_id', 'channel_code'], { unique: true })
@Index('IDX_comm_channel_org_status', ['organization_id', 'status', 'created_at'])
export class CommChannel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  channel_code: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'email' })
  channel_type: CommChannelType;

  /** Human-facing address: inbox address, phone number, social handle. */
  @Column({ length: 300, default: '' })
  address: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: CommChannelStatus;

  /** Minutes allowed until the first human reply on a new conversation. */
  @Column({ type: 'integer', default: 60 })
  first_response_minutes: number;

  /** Business-hours window (hours, 0-23) the SLA is measured against. */
  @Column({ type: 'integer', default: 9 })
  window_start_hour: number;

  @Column({ type: 'integer', default: 17 })
  window_end_hour: number;

  /** Days of the week the window applies to, as ISO day numbers 1..7. */
  @Column({ type: 'integer', default: 31 })
  window_days_mask: number;

  @Column({ type: 'boolean', default: true })
  auto_assign: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}