import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MESSAGE_CHANNELS = ['whatsapp', 'sms'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

export const MESSAGE_PROVIDERS = [
  'meta_cloud',
  'twilio',
  'gupshup',
  'msg91',
] as const;
export type MessageProvider = (typeof MESSAGE_PROVIDERS)[number];

export const MESSAGE_TEMPLATE_CATEGORIES = [
  'transactional',
  'marketing',
] as const;
export type MessageTemplateCategory =
  (typeof MESSAGE_TEMPLATE_CATEGORIES)[number];

export const MESSAGE_SEND_STATUSES = [
  'queued',
  'sent',
  'delivered',
  'failed',
  'skipped',
] as const;
export type MessageSendStatus = (typeof MESSAGE_SEND_STATUSES)[number];

/**
 * Outbound channel configuration. Credentials are encrypted at rest with the
 * workspace master key and never appear in an API response;
 */
@Entity('message_channel_configs')
@Check(
  'CHK_message_channel_channel',
  "channel IN ('whatsapp','sms')",
)
@Check(
  'CHK_message_channel_provider',
  "provider IN ('meta_cloud','twilio','gupshup','msg91')",
)
@Index('UQ_message_channel', ['organization_id', 'channel'], { unique: true })
export class MessageChannelConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 20 })
  channel: MessageChannel;

  @Column({ type: 'varchar', length: 20 })
  provider: MessageProvider;

  @Column({ length: 300, default: '' })
  sender_id: string;

  /** AES-256-GCM payload: iv, tag, ciphertext — never returned to clients. */
  @Column({ type: 'text', default: '' })
  credentials_encrypted: string;

  @Column({ default: false })
  is_active: boolean;

  @Column({ default: 2000 })
  daily_cap: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true })
  last_test_at: Date | null;

  @Column({ length: 200, default: '' })
  last_test_result: string;

  @Column({ nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Reusable message body with {{placeholders}}. Body and variables are the
 * contract a template is validated against before any send;
 */
@Entity('message_templates')
@Check(
  'CHK_message_template_channel',
  "channel IN ('whatsapp','sms')",
)
@Check(
  'CHK_message_template_category',
  "category IN ('transactional','marketing')",
)
@Index('UQ_message_template', ['organization_id', 'channel', 'name'], {
  unique: true,
})
export class MessageTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  channel: MessageChannel;

  @Column({ type: 'varchar', length: 20, default: 'transactional' })
  category: MessageTemplateCategory;

  @Column({ length: 200, default: '' })
  subject: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'simple-json', default: '[]' })
  variables: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * One outbound message attempt. Skipped rows carry the reason (unconfigured
 * channel, cap reached, template missing) so nothing silently disappears;
 */
@Entity('message_sends')
@Check(
  'CHK_message_send_channel',
  "channel IN ('whatsapp','sms')",
)
@Check(
  'CHK_message_send_status',
  "status IN ('queued','sent','delivered','failed','skipped')",
)
@Index('IDX_message_send_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_message_send_cap', ['organization_id', 'channel', 'created_at'])
export class MessageSend {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 20 })
  channel: MessageChannel;

  @Column({ length: 20, default: '' })
  provider: string;

  @Column({ length: 40 })
  recipient: string;

  @Column({ length: 200, default: '' })
  recipient_name: string;

  @Column({ length: 120, default: '' })
  template_name: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: Record<string, string> | null;

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  status: MessageSendStatus;

  @Column({ length: 300, default: '' })
  provider_message_id: string;

  @Column({ default: 0 })
  attempts: number;

  @Column({ length: 500, default: '' })
  error: string;

  @Column({ default: 0 })
  cost_units: number;

  @Column({ nullable: true })
  sent_at: Date | null;

  @Column({ nullable: true })
  delivered_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
