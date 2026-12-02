import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const NOTIFICATION_CHANNELS = [
  'email',
  'sms',
  'in_app',
  'webhook',
  'manual',
] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['pending', 'sent', 'failed'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

@Entity('recall_notification')
@Check(
  'CHK_recall_notification_channel',
  "channel IN ('email','sms','in_app','webhook','manual')",
)
@Check('CHK_recall_notification_status', "status IN ('pending','sent','failed')")
@Index('IDX_recall_notification_org_case', ['organization_id', 'case_id'])
@Index('IDX_recall_notification_org_status', ['organization_id', 'status'])
export class RecallNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  case_id: string;

  @Column({ type: 'varchar', length: 16 })
  channel: NotificationChannel;

  @Column({ length: 300 })
  recipient: string;

  @Column({ length: 300, default: '' })
  subject: string;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: NotificationStatus;

  @Column({ nullable: true })
  sent_at: Date | null;

  @Column({ type: 'text', default: '' })
  error: string;

  @CreateDateColumn()
  created_at: Date;
}
