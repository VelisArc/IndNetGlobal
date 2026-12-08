import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MobilePlatform {
  IOS = 'ios',
  ANDROID = 'android',
  WEB = 'web',
  HARMONY = 'harmony',
}

export enum PushNotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  OPENED = 'opened',
  DISMISSED = 'dismissed',
}

export enum DeviceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BLOCKED = 'blocked',
  UNREGISTERED = 'unregistered',
}

export enum AppVersionStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  LIVE = 'live',
  DEPRECATED = 'deprecated',
}

export enum FeatureFlagVariant {
  CONTROL = 'control',
  TREATMENT = 'treatment',
}

@Entity('mobile_devices')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'platform'])
@Index(['push_token', 'platform'])
@Index(['status', 'last_active_at'])
export class MobileDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'simple-enum', enum: MobilePlatform })
  platform: MobilePlatform;

  @Column({ length: 500 })
  push_token: string;

  @Column({ length: 200, nullable: true })
  device_id: string;

  @Column({ length: 200, nullable: true })
  device_model: string;

  @Column({ length: 100, nullable: true })
  os_version: string;

  @Column({ length: 100, nullable: true })
  app_version: string;

  @Column({ length: 100, nullable: true })
  build_number: string;

  @Column({ type: 'simple-enum', enum: DeviceStatus, default: DeviceStatus.ACTIVE })
  status: DeviceStatus;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true })
  last_active_at: Date;

  @Column({ type: Date, nullable: true })
  registered_at: Date;

  @Column({ type: Date, nullable: true })
  unregistered_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => PushNotification, (n) => n.device)
  notifications: PushNotification[];
}

@Entity('push_campaigns')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['status', 'scheduled_at'])
export class PushCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: ['broadcast', 'segmented', 'triggered', 'transactional', 'ab_test'],
  })
  type: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ['draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled'], default: 'draft' })
  status: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  targeting: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  ab_test_config: Record<string, any>;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => PushNotification, (n) => n.campaign)
  notifications: PushNotification[];
}

@Entity('push_notifications')
@Index(['organization_id', 'status'])
@Index(['device_id', 'status'])
@Index(['campaign_id', 'status'])
@Index(['created_at'])
export class PushNotification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  device_id: string;

  @ManyToOne(() => MobileDevice, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: MobileDevice;

  @Column({ type: 'uuid', nullable: true })
  campaign_id: string;

  @ManyToOne(() => PushCampaign, { nullable: true })
  @JoinColumn({ name: 'campaign_id' })
  campaign: PushCampaign;

  @Column({ type: 'simple-enum', enum: PushNotificationStatus, default: PushNotificationStatus.PENDING })
  status: PushNotificationStatus;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'simple-json', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  options: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  apns_config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  fcm_config: Record<string, any>;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  opened_at: Date;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('app_versions')
@Index(['organization_id', 'platform', 'status'])
@Index(['organization_id', 'platform', 'version_code'])
export class AppVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: MobilePlatform })
  platform: MobilePlatform;

  @Column({ length: 50 })
  version_name: string;

  @Column({ type: 'int' })
  version_code: number;

  @Column({ type: 'simple-enum', enum: AppVersionStatus, default: AppVersionStatus.DRAFT })
  status: AppVersionStatus;

  @Column({ type: 'text', nullable: true })
  release_notes: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'boolean', default: false })
  is_mandatory: boolean;

  @Column({ type: 'boolean', default: false })
  is_beta: boolean;

  @Column({ type: 'simple-json', nullable: true })
  minimum_supported_version: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  rollout_percentage: number;

  @Column({ type: 'simple-json', nullable: true })
  rollout_countries: string[];

  @Column({ type: 'text', nullable: true })
  download_url: string;

  @Column({ type: 'text', nullable: true })
  package_name: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  signature_hash: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  released_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'released_by' })
  releaser: User;

  @Column({ type: Date, nullable: true })
  released_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mobile_feature_flags')
@Index(['organization_id', 'key'])
@Index(['organization_id', 'is_active'])
export class MobileFeatureFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json' })
  variants: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  targeting: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  rollout_percentage: number;

  @Column({ type: 'simple-json', nullable: true })
  default_variant: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mobile_analytics_events')
@Index(['organization_id', 'event_name', 'created_at'])
@Index(['organization_id', 'user_id', 'created_at'])
@Index(['organization_id', 'session_id', 'created_at'])
export class MobileAnalyticsEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  device_id: string;

  @ManyToOne(() => MobileDevice, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: MobileDevice;

  @Column({ length: 100 })
  session_id: string;

  @Column({ length: 200 })
  event_name: string;

  @Column({ type: 'simple-json', nullable: true })
  event_properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  user_properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  device_properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  app_properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mobile_sessions')
@Index(['organization_id', 'user_id', 'started_at'])
@Index(['organization_id', 'device_id', 'started_at'])
@Index(['session_id'])
export class MobileSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  device_id: string;

  @ManyToOne(() => MobileDevice, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: MobileDevice;

  @Column({ length: 100 })
  session_id: string;

  @Column({ type: Date })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  ended_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  screens_visited: string[];

  @Column({ type: 'simple-json', nullable: true })
  events_count: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mobile_crash_reports')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'app_version', 'created_at'])
@Index(['device_id', 'created_at'])
export class MobileCrashReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', nullable: true })
  device_id: string;

  @ManyToOne(() => MobileDevice, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: MobileDevice;

  @Column({ length: 100 })
  app_version: string;

  @Column({ length: 100 })
  os_version: string;

  @Column({ length: 200 })
  device_model: string;

  @Column({ type: 'text' })
  crash_type: string;

  @Column({ type: 'text' })
  crash_message: string;

  @Column({ type: 'text' })
  stack_trace: string;

  @Column({ type: 'simple-json', nullable: true })
  threads: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  binary_images: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  system_info: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['new', 'investigating', 'fixed', 'wont_fix', 'duplicate'], default: 'new' })
  status: string;

  @Column({ type: 'int', default: 1 })
  occurrences: number;

  @Column({ type: Date, nullable: true })
  first_occurred_at: Date;

  @Column({ type: Date, nullable: true })
  last_occurred_at: Date;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('mobile_ab_tests')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'key'])
export class MobileAbTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ['draft', 'running', 'paused', 'completed', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'simple-json' })
  variants: Array<{
    key: string;
    name: string;
    weight: number;
    config: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  targeting: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  goals: Array<{
    event_name: string;
    metric_type: 'conversion' | 'revenue' | 'engagement' | 'retention';
    target_variant?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  results: Record<string, any>;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  ended_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}