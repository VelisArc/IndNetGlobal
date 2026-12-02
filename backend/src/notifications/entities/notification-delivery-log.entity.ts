import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Append-only delivery trail for every outbound notification channel;
 *
 * One row is written per channel attempt so operators can answer "was the
 * email/SMS/push actually sent, and if not, why?" without provider access;
 * Addresses are stored as-is for operational support; the table is only
 * exposed through the platform console;
 */
@Entity('notification_delivery_logs')
@Index(['channel'])
@Index(['status'])
@Index(['created_at'])
@Index(['recipient_user_id'])
@Index(['recipient_org_id'])
export class NotificationDeliveryLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** in_app | email | sms | push */
  @Column({ length: 20 })
  channel: string;

  /** queued | sent | failed | skipped */
  @Column({ length: 20 })
  status: string;

  @Column({ nullable: true })
  recipient_user_id: string;

  @Column({ nullable: true })
  recipient_org_id: string;

  /** Email address, phone number or device count marker. */
  @Column({ length: 320, nullable: true })
  recipient: string;

  /** Notification template/type key, when one applies. */
  @Column({ length: 100, nullable: true })
  notification_type: string;

  @Column({ length: 300, nullable: true })
  subject: string;

  @Column({ length: 60, nullable: true })
  provider: string;

  @Column({ length: 200, nullable: true })
  provider_message_id: string;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

