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

export enum IntegrationType {
  ERP = 'erp',
  ECOMMERCE = 'ecommerce',
  MARKETPLACE = 'marketplace',
  LOGISTICS = 'logistics',
  PAYMENT = 'payment',
  TAX = 'tax',
  BANKING = 'banking',
  CRM = 'crm',
  WAREHOUSE = 'warehouse',
  EDI = 'edi',
  CUSTOM = 'custom',
}

export enum IntegrationProvider {
  SAP = 'sap',
  ORACLE = 'oracle',
  NETSUITE = 'netsuite',
  MICROSOFT_DYNAMICS = 'microsoft_dynamics',
  SAGE = 'sage',
  QUICKBOOKS = 'quickbooks',
  XERO = 'xero',
  SHOPIFY = 'shopify',
  MAGENTO = 'magento',
  WOOCOMMERCE = 'woocommerce',
  AMAZON = 'amazon',
  FLIPKART = 'flipkart',
  SHIPROCKET = 'shiprocket',
  DELHIVERY = 'delhivery',
  BLUEDART = 'bluedart',
  FEDEX = 'fedex',
  DHL = 'dhl',
  RAZORPAY = 'razorpay',
  STRIPE = 'stripe',
  PAYTM = 'paytm',
  PHONEPE = 'phonepe',
  ICICI = 'icici',
  HDFC = 'hdfc',
  AXIS = 'axis',
  KOTAK = 'kotak',
  YES_BANK = 'yes_bank',
  CLEARTAX = 'cleartax',
  GSTN = 'gstn',
  AVALARA = 'avalara',
  SALESFORCE = 'salesforce',
  HUBSPOT = 'hubspot',
  ZOHO = 'zoho',
  PIPEDRIVE = 'pipedrive',
  CIN7 = 'cin7',
  DEAR = 'dear',
  TRADEGECKO = 'tradegecko',
  CUSTOM = 'custom',
}

export enum IntegrationStatus {
  DRAFT = 'draft',
  PENDING_CONFIG = 'pending_config',
  CONFIGURED = 'configured',
  TESTING = 'testing',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
  CANCELLED = 'cancelled',
}

export enum DataEntityType {
  PRODUCT = 'product',
  CATEGORY = 'category',
  CUSTOMER = 'customer',
  SUPPLIER = 'supplier',
  PURCHASE_ORDER = 'purchase_order',
  SALES_ORDER = 'sales_order',
  INVOICE = 'invoice',
  PAYMENT = 'payment',
  INVENTORY = 'inventory',
  SHIPMENT = 'shipment',
  WAREHOUSE = 'warehouse',
  PRICE_LIST = 'price_list',
  TAX_RATE = 'tax_rate',
  ACCOUNT = 'account',
  CONTACT = 'contact',
  LEAD = 'lead',
  OPPORTUNITY = 'opportunity',
  CUSTOM = 'custom',
}

@Entity('integrations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'provider'])
@Index(['organization_id', 'is_active'])
export class Integration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: IntegrationType })
  type: IntegrationType;

  @Column({ type: 'simple-enum', enum: IntegrationProvider })
  provider: IntegrationProvider;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: IntegrationStatus, default: IntegrationStatus.DRAFT })
  status: IntegrationStatus;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  field_mappings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  transform_rules: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  schedule_config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  webhook_config: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: Date, nullable: true })
  last_sync_at: Date;

  @Column({ type: Date, nullable: true })
  last_successful_sync_at: Date;

  @Column({ type: 'int', default: 0 })
  consecutive_failures: number;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => IntegrationSync, (s) => s.integration)
  syncs: IntegrationSync[];

  @OneToMany(() => IntegrationMapping, (m) => m.integration)
  mappings: IntegrationMapping[];

  @OneToMany(() => IntegrationEventLog, (l) => l.integration)
  logs: IntegrationEventLog[];

  // Inverse relation declarations (decorators live on the child entities).
  connections: any[];
  flows: any[];
  templates: any[];
  webhooks: any[];

}

@Entity('integration_syncs')
@Index(['integration_id', 'status'])
@Index(['integration_id', 'entity_type'])
@Index(['integration_id', 'started_at'])
@Index(['organization_id', 'status'])
export class IntegrationSync {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @ManyToOne(() => Integration)
  @JoinColumn({ name: 'integration_id' })
  integration: Integration;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: DataEntityType })
  entity_type: DataEntityType;

  @Column({ type: 'simple-enum', enum: SyncDirection })
  direction: SyncDirection;

  @Column({ type: 'simple-enum', enum: SyncStatus, default: SyncStatus.PENDING })
  status: SyncStatus;

  @Column({ type: 'int', default: 0 })
  total_records: number;

  @Column({ type: 'int', default: 0 })
  processed_records: number;

  @Column({ type: 'int', default: 0 })
  successful_records: number;

  @Column({ type: 'int', default: 0 })
  failed_records: number;

  @Column({ type: 'int', default: 0 })
  skipped_records: number;

  @Column({ type: 'simple-json', nullable: true })
  filter_criteria: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  sync_options: Record<string, any>;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number;

  @Column({ type: 'text', nullable: true })
  error_summary: string;

  @Column({ type: 'simple-json', nullable: true })
  error_details: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  triggered_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by' })
  triggerer: User;

  @Column({ type: 'boolean', default: false })
  is_manual: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('integration_mappings')
@Index(['integration_id', 'entity_type'])
@Index(['integration_id', 'external_id'])
@Index(['integration_id', 'internal_id'])
export class IntegrationMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @ManyToOne(() => Integration)
  @JoinColumn({ name: 'integration_id' })
  integration: Integration;

  @Column({ type: 'simple-enum', enum: DataEntityType })
  entity_type: DataEntityType;

  @Column({ length: 500 })
  external_id: string;

  @Column({ length: 500, nullable: true })
  external_reference: string;

  @Column({ type: 'uuid', nullable: true })
  internal_id: string;

  @Column({ type: 'simple-json', nullable: true })
  field_values: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  sync_metadata: Record<string, any>;

  @Column({ type: Date, nullable: true })
  last_synced_at: Date;

  @Column({ type: 'simple-enum', enum: ['synced', 'pending', 'conflict', 'deleted'], default: 'pending' })
  sync_status: string;

  @Column({ type: 'simple-json', nullable: true })
  conflict_data: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('integration_logs')
@Index(['integration_id', 'level'])
@Index(['integration_id', 'created_at'])
@Index(['organization_id', 'level'])
export class IntegrationEventLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @ManyToOne(() => Integration)
  @JoinColumn({ name: 'integration_id' })
  integration: Integration;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: ['debug', 'info', 'warn', 'error', 'critical'] })
  level: string;

  @Column({ length: 500 })
  message: string;

  @Column({ type: 'text', nullable: true })
  details: string;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  sync_id: string;

  @ManyToOne(() => IntegrationSync, { nullable: true })
  @JoinColumn({ name: 'sync_id' })
  sync: IntegrationSync;

  @Column({ type: 'varchar', length: 100, nullable: true })
  entity_type: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  entity_id: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('integration_templates')
@Index(['type', 'provider'])
@Index(['is_public', 'is_active'])
export class IntegrationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'simple-enum', enum: IntegrationType })
  type: IntegrationType;

  @Column({ type: 'simple-enum', enum: IntegrationProvider })
  provider: IntegrationProvider;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json' })
  default_config: Record<string, any>;

  @Column({ type: 'simple-json' })
  required_credentials: Record<string, any>;

  @Column({ type: 'simple-json' })
  default_field_mappings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  default_transform_rules: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  supported_entities: DataEntityType[];

  @Column({ type: 'simple-json', nullable: true })
  supported_operations: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_public: boolean;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('integration_webhooks')
@Index(['integration_id', 'event_type'])
@Index(['organization_id', 'status'])
export class IntegrationWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @ManyToOne(() => Integration)
  @JoinColumn({ name: 'integration_id' })
  integration: Integration;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  event_type: string;

  @Column({ type: 'text' })
  target_url: string;

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'simple-json', nullable: true })
  secret: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  filter: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['active', 'inactive', 'failed'], default: 'active' })
  status: string;

  @Column({ type: 'int', default: 0 })
  consecutive_failures: number;

  @Column({ type: Date, nullable: true })
  last_triggered_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
/** Backward-compatible alias: the hub aggregate is the Integration entity. */
export { Integration as IntegrationHub };
