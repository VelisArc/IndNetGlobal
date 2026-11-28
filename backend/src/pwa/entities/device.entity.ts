import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

@Entity('pwa_devices')
@Index(['organization_id', 'user_id'])
@Index(['push_subscription_endpoint'], { unique: true, where: '"push_subscription_endpoint" IS NOT NULL' })
export class DeviceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ length: 100 })
  device_name: string;

  @Column({ length: 50 })
  platform: string; // 'ios', 'android', 'web', 'desktop'

  @Column({ length: 100, nullable: true })
  platform_version: string;

  @Column({ length: 100, nullable: true })
  app_version: string;

  @Column({ length: 500, nullable: true })
  user_agent: string;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    push_notifications?: boolean;
    background_sync?: boolean;
    periodic_sync?: boolean;
    indexed_db?: boolean;
    service_worker?: boolean;
    camera?: boolean;
    microphone?: boolean;
    geolocation?: boolean;
    bluetooth?: boolean;
    nfc?: boolean;
  };

  @Column({ type: 'text', nullable: true })
  push_subscription_endpoint: string;

  @Column({ type: 'jsonb', nullable: true })
  push_subscription_keys: {
    p256dh: string;
    auth: string;
  };

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  is_primary: boolean;

  @Column({ nullable: true })
  last_sync_at: Date;

  @Column({ nullable: true })
  last_seen_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  sync_state: {
    last_sync_version?: number;
    pending_changes?: number;
    failed_operations?: number;
    sync_errors?: Array<{ operation: string; error: string; timestamp: Date }>;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}