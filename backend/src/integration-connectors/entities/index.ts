import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ConnectorType = {
  ECOMMERCE: 'ecommerce',
  ACCOUNTING: 'accounting',
  ERP: 'erp',
  CRM: 'crm',
  PAYMENT: 'payment',
  LOGISTICS: 'logistics',
  MARKETPLACE: 'marketplace',
  POS: 'pos',
  SUBSCRIPTION: 'subscription',
  CUSTOM: 'custom',
} as const;
export type ConnectorType = (typeof ConnectorType)[keyof typeof ConnectorType];

export const ConnectorStatus = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  ERROR: 'error',
  PENDING_AUTH: 'pending_auth',
} as const;
export type ConnectorStatus = (typeof ConnectorStatus)[keyof typeof ConnectorStatus];

export const SyncDirection = {
  INBOUND: 'inbound',
  OUTBOUND: 'outbound',
  BIDIRECTIONAL: 'bidirectional',
} as const;
export type SyncDirection = (typeof SyncDirection)[keyof typeof SyncDirection];

export const SyncRunStatus = {
  IDLE: 'idle',
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
  PARTIAL: 'partial',
  CANCELLED: 'cancelled',
} as const;
export type SyncRunStatus = (typeof SyncRunStatus)[keyof typeof SyncRunStatus];

export const SyncTrigger = {
  MANUAL: 'manual',
  SCHEDULED: 'scheduled',
  WEBHOOK: 'webhook',
  REALTIME: 'realtime',
} as const;
export type SyncTrigger = (typeof SyncTrigger)[keyof typeof SyncTrigger];

export const EntityType = {
  PRODUCT: 'product',
  CATEGORY: 'category',
  CUSTOMER: 'customer',
  SUPPLIER: 'supplier',
  ORDER: 'order',
  ORDER_ITEM: 'order_item',
  INVOICE: 'invoice',
  PAYMENT: 'payment',
  SHIPMENT: 'shipment',
  INVENTORY: 'inventory',
  LOCATION: 'location',
  PRICE_LIST: 'price_list',
  TAX_RATE: 'tax_rate',
  USER: 'user',
  CONTACT: 'contact',
  LEAD: 'lead',
  OPPORTUNITY: 'opportunity',
  SUBSCRIPTION: 'subscription',
  CUSTOM: 'custom',
} as const;
export type EntityType = (typeof EntityType)[keyof typeof EntityType];

export interface ProviderCredentials {
  [key: string]: string;
}

export interface FieldMapping {
  [entityType: string]: {
    [internalField: string]: string | FieldMappingRule;
  };
}

export interface FieldMappingRule {
  path: string;
  transform?: 'uppercase' | 'lowercase' | 'trim' | 'date_iso' | 'date_unix' | 'number' | 'boolean' | 'json' | 'custom';
  customTransform?: string;
  defaultValue?: any;
  required?: boolean;
}

export interface SyncConfig {
  enabled: boolean;
  direction: SyncDirection;
  schedule?: {
    cron?: string;
    intervalMinutes?: number;
    timezone?: string;
  };
  entities: EntityType[];
  filters?: Record<string, any>;
  batchSize?: number;
  retryConfig?: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelayMs: number;
  };
  conflictResolution?: 'source_wins' | 'destination_wins' | 'merge' | 'manual';
  webhookConfig?: {
    enabled: boolean;
    secret?: string;
    events?: string[];
  };
}

export interface TransformRule {
  entityType: EntityType;
  field: string;
  rule: 'map' | 'calculate' | 'lookup' | 'concat' | 'split' | 'conditional' | 'custom';
  config: Record<string, any>;
}

@Entity('integration_provider_connectors')
@Index('IDX_provider_connector_org_type', ['organization_id', 'connector_type'])
@Index('IDX_provider_connector_org_status', ['organization_id', 'status'])
@Index('IDX_provider_connector_org_provider', ['organization_id', 'provider'])
export class IntegrationConnector {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) organization_id: string;
  @Column({ length: 100 }) name: string;
  @Column({ type: 'varchar', length: 40 }) connector_type: ConnectorType;
  @Column({ length: 80 }) provider: string;
  @Column({ type: 'varchar', length: 20, default: 'draft' }) status: ConnectorStatus;
  @Column({ type: 'simple-json', default: '{}' }) config: Record<string, any>;
  @Column({ type: 'simple-json', default: '{}' }) encrypted_credentials: ProviderCredentials;
  @Column({ type: 'simple-json', default: '{}' }) field_mapping: FieldMapping;
  @Column({ type: 'simple-json', default: '{}' }) sync_config: SyncConfig;
  @Column({ type: 'simple-json', default: '[]' }) transform_rules: TransformRule[];
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ nullable: true }) last_synced_at: Date | null;
  @Column({ nullable: true }) last_successful_sync_at: Date | null;
  @Column({ nullable: true }) last_error: string | null;
  @Column({ default: 0 }) consecutive_failures: number;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @Column({ type: 'uuid', nullable: true }) updated_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export interface SyncRunSummary {
  totalRecords: number;
  created: number;
  updated: number;
  deleted: number;
  skipped: number;
  errors: number;
  durationMs: number;
  entities: Partial<Record<EntityType, { processed: number; succeeded: number; failed: number }>>;
}

@Entity('integration_provider_sync_runs')
@Index('IDX_provider_sync_run_connector', ['connector_id'])
@Index('IDX_provider_sync_run_connector_status', ['connector_id', 'status'])
@Index('IDX_provider_sync_run_started', ['started_at'])
@Index('IDX_provider_sync_run_trigger', ['trigger'])
export class SyncRun {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) connector_id: string;
  @Column({ type: 'uuid' }) organization_id: string;
  @Column({ type: 'varchar', length: 20, default: 'idle' }) status: SyncRunStatus;
  @Column({ type: 'varchar', length: 20, default: 'manual' }) trigger: SyncTrigger;
  @Column({ type: 'simple-json', default: '[]' }) entities: EntityType[];
  @Column({ type: 'int', default: 0 }) records_processed: number;
  @Column({ type: 'int', default: 0 }) records_succeeded: number;
  @Column({ type: 'int', default: 0 }) records_failed: number;
  @Column({ type: 'int', default: 0 }) records_created: number;
  @Column({ type: 'int', default: 0 }) records_updated: number;
  @Column({ type: 'int', default: 0 }) records_deleted: number;
  @Column({ type: 'int', default: 0 }) records_skipped: number;
  @Column({ nullable: true }) error_message: string | null;
  @Column({ type: 'simple-json', default: '{}' }) summary: SyncRunSummary;
  @Column({ type: 'simple-json', default: '[]' }) error_details: Array<{ entity: EntityType; recordId: string; error: string }>;
  @Column({ nullable: true }) started_at: Date | null;
  @Column({ nullable: true }) completed_at: Date | null;
  @Column({ type: 'uuid', nullable: true }) triggered_by: string | null;
  @CreateDateColumn() created_at: Date;
}

export interface TemplateField {
  name: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'json' | 'select' | 'password';
  required: boolean;
  description?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: any;
  validation?: Record<string, any>;
}

@Entity('integration_provider_templates')
@Index('IDX_provider_template_type', ['connector_type'])
@Index('IDX_provider_template_provider', ['provider'])
@Index('IDX_provider_template_featured', ['is_featured'])
export class IntegrationTemplate {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 100 }) name: string;
  @Column({ type: 'varchar', length: 40 }) connector_type: ConnectorType;
  @Column({ length: 80 }) provider: string;
  @Column('text') description: string;
  @Column({ type: 'simple-json', default: '{}' }) default_config: Record<string, any>;
  @Column({ type: 'simple-json', default: '[]' }) required_fields: TemplateField[];
  @Column({ type: 'simple-json', default: '[]' }) optional_fields: TemplateField[];
  @Column({ type: 'simple-json', default: '{}' }) default_field_mapping: FieldMapping;
  @Column({ type: 'simple-json', default: '[]' }) default_transform_rules: TransformRule[];
  @Column({ type: 'simple-json', default: '{}' }) default_sync_config: Partial<SyncConfig>;
  @Column({ type: 'simple-json', default: '[]' }) supported_entities: EntityType[];
  @Column({ type: 'simple-json', default: '{}' }) provider_metadata: Record<string, any>;
  @Column({ default: false }) is_featured: boolean;
  @Column({ default: true }) is_active: boolean;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export interface WebhookEvent {
  eventType: string;
  entityType: EntityType;
  entityId: string;
  action: 'create' | 'update' | 'delete';
  timestamp: Date;
  payload: Record<string, any>;
}

@Entity('integration_provider_webhooks')
@Index('IDX_provider_webhook_connector', ['connector_id'])
@Index('IDX_provider_webhook_event', ['event_type'])
@Index('IDX_provider_webhook_status', ['status'])
export class IntegrationWebhook {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) connector_id: string;
  @Column({ type: 'uuid' }) organization_id: string;
  @Column({ length: 100 }) event_type: string;
  @Column({ length: 50 }) entity_type: string;
  @Column({ length: 200 }) target_url: string;
  @Column({ type: 'simple-json', default: '{}' }) headers: Record<string, string>;
  @Column({ type: 'simple-json', default: '{}' }) secret: { hmac: string } | null;
  @Column({ type: 'simple-json', default: '{}' }) filter: Record<string, any>;
  @Column({ type: 'varchar', length: 20, default: 'active' }) status: 'active' | 'paused' | 'failed';
  @Column({ default: 0 }) consecutive_failures: number;
  @Column({ nullable: true }) last_triggered_at: Date | null;
  @Column({ nullable: true }) last_error: string | null;
  @Column({ type: 'uuid', nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export interface MappingRecord {
  connectorId: string;
  entityType: EntityType;
  externalId: string;
  internalId: string;
  fieldValues: Record<string, any>;
  lastSyncedAt: Date;
  syncStatus: 'synced' | 'pending' | 'conflict' | 'error';
  version: number;
  checksum: string;
}

@Entity('integration_provider_mappings')
@Index('IDX_provider_mapping_connector', ['connector_id'])
@Index('IDX_provider_mapping_entity', ['entity_type'])
@Index('IDX_provider_mapping_external', ['external_id'])
@Index('IDX_provider_mapping_internal', ['internal_id'])
@Index('IDX_provider_mapping_composite', ['connector_id', 'entity_type', 'external_id'], { unique: true })
export class IntegrationMapping {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) connector_id: string;
  @Column({ type: 'uuid' }) organization_id: string;
  @Column({ length: 50 }) entity_type: string;
  @Column({ length: 255 }) external_id: string;
  @Column({ type: 'uuid' }) internal_id: string;
  @Column({ type: 'simple-json', default: '{}' }) field_values: Record<string, any>;
  @Column({ nullable: true }) last_synced_at: Date | null;
  @Column({ type: 'varchar', length: 20, default: 'synced' }) sync_status: 'synced' | 'pending' | 'conflict' | 'error';
  @Column({ default: 1 }) version: number;
  @Column({ length: 64 }) checksum: string;
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

export interface SyncLogEntry {
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  entityType?: EntityType;
  entityId?: string;
  details?: Record<string, any>;
  syncRunId?: string;
}

@Entity('integration_provider_sync_logs')
@Index('IDX_provider_sync_log_connector', ['connector_id'])
@Index('IDX_provider_sync_log_run', ['sync_run_id'])
@Index('IDX_provider_sync_log_level', ['level'])
@Index('IDX_provider_sync_log_created', ['created_at'])
export class IntegrationSyncLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid' }) connector_id: string;
  @Column({ type: 'uuid' }) organization_id: string;
  @Column({ type: 'uuid', nullable: true }) sync_run_id: string | null;
  @Column({ type: 'varchar', length: 10 }) level: 'info' | 'warn' | 'error' | 'debug';
  @Column('text') message: string;
  @Column({ length: 50, nullable: true }) entity_type: string | null;
  @Column({ length: 255, nullable: true }) entity_id: string | null;
  @Column({ type: 'simple-json', default: '{}' }) details: Record<string, any>;
  @CreateDateColumn() created_at: Date;
}

export interface RateLimitConfig {
  requestsPerSecond: number;
  requestsPerMinute: number;
  requestsPerHour: number;
  burstAllowance: number;
}

export interface ProviderCapabilities {
  supportedEntities: EntityType[];
  supportedOperations: {
    read: boolean;
    write: boolean;
    delete: boolean;
    webhook: boolean;
    bulk: boolean;
  };
  rateLimits: RateLimitConfig;
  authType: 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom';
  paginationType: 'cursor' | 'offset' | 'page' | 'none';
  maxBatchSize: number;
}
