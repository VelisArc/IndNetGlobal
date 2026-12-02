import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type PushDevicePlatform = 'ios' | 'android' | 'web';
export type PushSubscriptionStatus = 'active' | 'inactive' | 'unsubscribed';

@Entity('push_svc_devices')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'platform'])
export class PushDevice {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) user_id: string;

  @Column({ type: 'varchar', length: 20 }) platform: PushDevicePlatform;

  @Column({ length: 500 }) device_token: string;

  @Column({ length: 100, nullable: true }) device_name: string | null;

  @Column({ length: 100, nullable: true }) device_model: string | null;

  @Column({ length: 100, nullable: true }) os_version: string | null;

  @Column({ length: 100, nullable: true }) app_version: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' }) status: PushSubscriptionStatus;

  @Column({ type: 'simple-json', default: '{}' }) tags: string[];

  @Column({ nullable: true }) last_seen_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('push_svc_notifications')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class PushNotification {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36, nullable: true }) user_id: string | null;

  @Column({ length: 200 }) title: string;

  @Column({ type: 'text' }) body: string;

  @Column({ type: 'simple-json', default: '{}' }) data: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled';

  @Column({ type: 'int', default: 0 }) target_count: number;

  @Column({ type: 'int', default: 0 }) sent_count: number;

  @Column({ type: 'int', default: 0 }) failed_count: number;

  @Column({ nullable: true }) scheduled_at: Date | null;

  @Column({ nullable: true }) sent_at: Date | null;

  @Column({ type: 'simple-json', nullable: true }) error_summary: Record<string, any> | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('push_delivery_logs')
@Index(['organization_id', 'notification_id'])
@Index(['organization_id', 'created_at'])
export class PushDeliveryLog {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) notification_id: string;

  @Column({ length: 36, nullable: true }) device_id: string | null;

  @Column({ length: 36, nullable: true }) user_id: string | null;

  @Column({ type: 'varchar', length: 20 }) platform: PushDevicePlatform;

  @Column({ type: 'varchar', length: 20 }) status: 'sent' | 'failed' | 'rejected';

  @Column({ length: 200, nullable: true }) provider_message_id: string | null;

  @Column({ type: 'text', nullable: true }) error_message: string | null;

  @CreateDateColumn() created_at: Date;
}
