import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum ConnectorCategory {
  ERP = 'erp',
  CRM = 'crm',
  WMS = 'wms',
  TMS = 'tms',
  ECOMMERCE = 'ecommerce',
  MARKETPLACE = 'marketplace',
  PAYMENT = 'payment',
  SHIPPING = 'shipping',
  TAX = 'tax',
  ACCOUNTING = 'accounting',
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  ANALYTICS = 'analytics',
  COMMUNICATION = 'communication',
  DOCUMENT = 'document',
  AI_ML = 'ai_ml',
  BLOCKCHAIN = 'blockchain',
  IOT = 'iot',
  CUSTOM = 'custom',
}

export enum ConnectorStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  SUSPENDED = 'suspended',
}

export enum ConnectorType {
  SOURCE = 'source',
  DESTINATION = 'destination',
  BIDIRECTIONAL = 'bidirectional',
  WEBHOOK = 'webhook',
  API = 'api',
  FILE = 'file',
  DATABASE = 'database',
  MESSAGE_QUEUE = 'message_queue',
}

export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'api_key',
  BEARER_TOKEN = 'bearer_token',
  OAUTH2 = 'oauth2',
  BASIC_AUTH = 'basic_auth',
  CERTIFICATE = 'certificate',
  CUSTOM = 'custom',
}

export enum InstallationStatus {
  PENDING = 'pending',
  INSTALLING = 'installing',
  ACTIVE = 'active',
  FAILED = 'failed',
  UNINSTALLING = 'uninstalling',
  UNINSTALLED = 'uninstalled',
  UPDATING = 'updating',
}

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncFrequency {
  REALTIME = 'realtime',
  EVERY_MINUTE = 'every_minute',
  EVERY_5_MINUTES = 'every_5_minutes',
  EVERY_15_MINUTES = 'every_15_minutes',
  EVERY_HOUR = 'every_hour',
  EVERY_6_HOURS = 'every_6_hours',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MANUAL = 'manual',
  CRON = 'cron',
}

@Entity('im_connector')
@Index(['category', 'status'])
@Index(['publisherId', 'status'])
@Index(['slug'], { unique: true })
export class Connector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  longDescription: string;

  @Column({
    type: 'enum',
    enum: ConnectorCategory,
  })
  category: ConnectorCategory;

  @Column({
    type: 'enum',
    enum: ConnectorType,
  })
  connectorType: ConnectorType;

  @Column({
    type: 'enum',
    enum: ConnectorStatus,
    default: ConnectorStatus.DRAFT,
  })
  status: ConnectorStatus;

  @Column({ type: 'uuid' })
  publisherId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'publisher_id' })
  publisher: Organization;

  @Column({ length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  logo: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  screenshots: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  documentation: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  changelog: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supportedOperations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supportedEntities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fieldMappings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformationTemplates: Record<string, any>;

  @Column({
    type: 'enum',
    enum: AuthenticationType,
  })
  authenticationType: AuthenticationType;

  @Column({ type: 'jsonb', nullable: true })
  authConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rateLimits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monitoringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  compatibility: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  installCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  publishedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  verifiedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  verifiedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ConnectorVersion, (v) => v.connector)
  versions: ConnectorVersion[];

  @OneToMany(() => ConnectorInstallation, (i) => i.connector)
  installations: ConnectorInstallation[];

  @OneToMany(() => ConnectorReview, (r) => r.connector)
  reviews: ConnectorReview[];
}

@Entity('im_connector_version')
@Index(['connectorId', 'version'], { unique: true })
export class ConnectorVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, (c) => c.versions)
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'jsonb', nullable: true })
  supportedOperations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  breakingChanges: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  migrationGuide: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  releasedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('im_connector_installation')
@Index(['organizationId', 'connectorId'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['connectorId', 'status'])
export class ConnectorInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, (c) => c.installations)
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ length: 50 })
  version: string;

  @Column({
    type: 'enum',
    enum: InstallationStatus,
    default: InstallationStatus.PENDING,
  })
  status: InstallationStatus;

  @Column({ type: 'jsonb', nullable: true })
  connectionConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  authCredentials: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fieldMappings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  syncConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformationRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notifications: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  installedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  installedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastSyncAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextSyncAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  lastSyncResult: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  consecutiveFailures: number;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => InstallationSyncLog, (l) => l.installation)
  syncLogs: InstallationSyncLog[];

  @OneToMany(() => InstallationMetrics, (m) => m.installation)
  metrics: InstallationMetrics[];
}

@Entity('im_installation_sync_log')
@Index(['installationId', 'startedAt'])
@Index(['installationId', 'status'])
export class InstallationSyncLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  installationId: string;

  @ManyToOne(() => ConnectorInstallation, (i) => i.syncLogs)
  @JoinColumn({ name: 'installation_id' })
  installation: ConnectorInstallation;

  @Column({
    type: 'enum',
    enum: SyncDirection,
  })
  direction: SyncDirection;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'partial'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'int', default: 0 })
  recordsProcessed: number;

  @Column({ type: 'int', default: 0 })
  recordsSuccessful: number;

  @Column({ type: 'int', default: 0 })
  recordsFailed: number;

  @Column({ type: 'jsonb', nullable: true })
  errors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statistics: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;
}

@Entity('im_installation_metrics')
@Index(['installationId', 'date'], { unique: true })
export class InstallationMetrics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  installationId: string;

  @ManyToOne(() => ConnectorInstallation, (i) => i.metrics)
  @JoinColumn({ name: 'installation_id' })
  installation: ConnectorInstallation;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'int', default: 0 })
  syncCount: number;

  @Column({ type: 'int', default: 0 })
  recordsSynced: number;

  @Column({ type: 'int', default: 0 })
  errorsCount: number;

  @Column({ type: 'int', default: 0 })
  avgSyncDurationMs: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: number;

  @Column({ type: 'jsonb', nullable: true })
  entityBreakdown: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('im_connector_review')
@Index(['connectorId', 'organizationId'], { unique: true })
export class ConnectorReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, (c) => c.reviews)
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ type: 'jsonb', nullable: true })
  pros: string[];

  @Column({ type: 'jsonb', nullable: true })
  cons: string[];

  @Column({ type: 'boolean', default: false })
  isVerifiedPurchase: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('im_marketplace_category')
@Index(['slug'], { unique: true })
export class MarketplaceCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100, unique: true })
  slug: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  icon: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @ManyToOne(() => MarketplaceCategory, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: MarketplaceCategory;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('im_connector_template')
@Index(['connectorId', 'templateKey'], { unique: true })
export class ConnectorTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector)
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ length: 100 })
  templateKey: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  defaultConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  fieldMappings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformationRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  syncConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  useCase: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('im_integration_flow')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'name'])
export class IntegrationFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  steps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  triggers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'paused', 'failed', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  schedule: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => IntegrationFlowExecution, (e) => e.flow)
  executions: IntegrationFlowExecution[];
}

@Entity('im_integration_flow_execution')
@Index(['flowId', 'startedAt'])
@Index(['flowId', 'status'])
export class IntegrationFlowExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flowId: string;

  @ManyToOne(() => IntegrationFlow, (f) => f.executions)
  @JoinColumn({ name: 'flow_id' })
  flow: IntegrationFlow;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  stepsExecuted: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errors: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @Column({ type: 'timestamp with time zone' })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;
}