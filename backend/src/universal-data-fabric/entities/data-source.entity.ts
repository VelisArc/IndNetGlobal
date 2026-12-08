import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DataSourceType {
  DATABASE = 'database',
  DATA_WAREHOUSE = 'data_warehouse',
  DATA_LAKE = 'data_lake',
  API = 'api',
  FILE = 'file',
  STREAM = 'stream',
  SAAS = 'saas',
  ERP = 'erp',
  CRM = 'crm',
  CUSTOM = 'custom',
}

export enum ConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  ERROR = 'error',
  SYNCING = 'syncing',
  AUTHENTICATING = 'authenticating',
}

export enum DataSourceStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  DEPRECATED = 'deprecated',
}

export enum AuthType {
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  BASIC_AUTH = 'basic_auth',
  BEARER_TOKEN = 'bearer_token',
  CERTIFICATE = 'certificate',
  NONE = 'none',
}

@Entity('data_sources')
@Index(['organization_id', 'status'])
@Index(['source_type'])
@Index(['connection_status'])
@Index(['created_at'])
export class DataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  source_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataSourceType })
  source_type: DataSourceType;

  @Column({ type: 'enum', enum: DataSourceStatus, default: DataSourceStatus.DRAFT })
  status: DataSourceStatus;

  @Column({ type: 'enum', enum: ConnectionStatus, default: ConnectionStatus.DISCONNECTED })
  connection_status: ConnectionStatus;

  @Column({ type: 'jsonb', default: {} })
  connection_config: any;

  @Column({ type: 'enum', enum: AuthType, default: AuthType.NONE })
  auth_type: AuthType;

  @Column({ type: 'jsonb', default: {} })
  auth_config: any;

  @Column({ type: 'jsonb', default: {} })
  schema_info: any;

  @Column({ type: 'jsonb', default: [] })
  tables: any[];

  @Column({ type: 'jsonb', default: [] })
  views: any[];

  @Column({ type: 'jsonb', default: {} })
  sync_config: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  steward_team: string;

  @Column({ type: 'text', nullable: true })
  endpoint_url: string;

  @Column({ type: 'integer', default: 0 })
  total_records: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  size_mb: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_connected_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_synced_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_sync_due: Date;

  @Column({ type: 'integer', default: 0 })
  sync_frequency_minutes: number;

  @Column({ type: 'integer', default: 0 })
  total_syncs: number;

  @Column({ type: 'integer', default: 0 })
  failed_syncs: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('data_source_syncs')
@Index(['organization_id', 'source_id'])
@Index(['status'])
@Index(['started_at'])
export class DataSourceSync {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  source_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: {} })
  sync_config: any;

  @Column({ type: 'integer', default: 0 })
  records_processed: number;

  @Column({ type: 'integer', default: 0 })
  records_inserted: number;

  @Column({ type: 'integer', default: 0 })
  records_updated: number;

  @Column({ type: 'integer', default: 0 })
  records_deleted: number;

  @Column({ type: 'integer', default: 0 })
  records_failed: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
