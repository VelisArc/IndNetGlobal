import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type DeliveryJobStatus = 'pending' | 'processing' | 'sent' | 'skipped' | 'failed';

/** Durable work for a single recipient. Addresses and provider credentials are never stored here. */
@Entity('notification_delivery_jobs')
@Index('UQ_notification_delivery_event_recipient_channel', ['event_id', 'recipient_user_id', 'channel'], { unique: true })
@Index('IDX_notification_delivery_due', ['status', 'available_at'])
@Index('IDX_notification_delivery_lease', ['status', 'lease_until'])
@Index('IDX_notification_delivery_workspace_history', ['recipient_org_id', 'created_at', 'id'])
export class NotificationDeliveryJob {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') event_id: string;
  @Column() recipient_user_id: string;
  @Column() recipient_org_id: string;
  @Column({ length: 64 }) recipient_fingerprint: string;
  @Column({ length: 20, default: 'email' }) channel: 'email' | 'webhook';
  @Column({ length: 20, default: 'pending' }) status: DeliveryJobStatus;
  @Column({ length: 100 }) notification_type: string;
  @Column({ length: 300 }) subject: string;
  @Column('text') body: string;
  @Column({ type: 'integer', default: 0 }) attempts: number;
  @Column({ type: Date }) available_at: Date;
  @Column({ type: 'uuid', nullable: true }) lease_token: string | null;
  @Column({ type: Date, nullable: true }) lease_until: Date | null;
  @Column({ type: Date, nullable: true }) completed_at: Date | null;
  @Column({ length: 100, nullable: true }) last_error: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
