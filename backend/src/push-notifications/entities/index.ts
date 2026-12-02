import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PushDeviceProvider = 'fcm' | 'apns' | 'webpush';
export type PushDeviceStatus = 'active' | 'inactive';

@Entity('push_devices')
@Index('UQ_push_device_token', ['provider', 'device_token'], { unique: true })
@Index('IDX_push_device_org_user', ['organization_id', 'user_id'])
export class PushDevice {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36, nullable: true }) user_id: string | null;
  @Column({ type: 'varchar', length: 20 }) provider: PushDeviceProvider;
  @Column({ length: 255 }) device_token: string;
  @Column({ length: 100, nullable: true }) device_model: string | null;
  @Column({ length: 100, nullable: true }) os: string | null;
  @Column({ length: 50, nullable: true }) os_version: string | null;
  @Column({ length: 100, nullable: true }) app_version: string | null;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ default: true }) is_active: boolean;
  @Column({ nullable: true }) last_seen_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export type PushCampaignStatus = 'draft' | 'scheduled' | 'sending' | 'completed' | 'cancelled';

@Entity('push_campaigns')
@Index('IDX_push_campaign_org_status', ['organization_id', 'status'])
@Index('IDX_push_campaign_org_created', ['organization_id', 'created_at'])
export class PushCampaign {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 200 }) name: string;
  @Column('text') title: string;
  @Column('text') body: string;
  @Column({ type: 'simple-json', default: '{}' }) data: Record<string, any>;
  @Column({ type: 'simple-json', default: '[]' }) target_user_ids: string[];
  @Column({ type: 'simple-json', default: '[]' }) target_roles: string[];
  @Column({ type: 'varchar', length: 20, default: 'draft' }) status: PushCampaignStatus;
  @Column({ nullable: true }) scheduled_at: Date | null;
  @Column({ type: 'int', default: 0 }) total_recipients: number;
  @Column({ type: 'int', default: 0 }) sent_count: number;
  @Column({ type: 'int', default: 0 }) delivered_count: number;
  @Column({ type: 'int', default: 0 }) failed_count: number;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export type PushNotificationStatus = 'pending' | 'sent' | 'delivered' | 'failed';

@Entity('push_notifications')
@Index('IDX_push_notif_org_status', ['organization_id', 'status'])
@Index('IDX_push_notif_org_created', ['organization_id', 'created_at'])
@Index('IDX_push_notif_campaign', ['campaign_id'])
@Index('IDX_push_notif_user', ['user_id', 'created_at'])
export class PushNotification {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 36, nullable: true }) user_id: string | null;
  @Column({ length: 36, nullable: true }) campaign_id: string | null;
  @Column({ type: 'varchar', length: 20 }) provider: PushDeviceProvider;
  @Column({ length: 255 }) device_token: string;
  @Column('text') title: string;
  @Column('text') body: string;
  @Column({ type: 'simple-json', default: '{}' }) data: Record<string, any>;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: PushNotificationStatus;
  @Column({ nullable: true }) provider_message_id: string | null;
  @Column({ nullable: true }) error_message: string | null;
  @Column({ nullable: true }) sent_at: Date | null;
  @Column({ nullable: true }) delivered_at: Date | null;
  @Column({ type: 'int', default: 0 }) retry_count: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
