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

export enum ErpType {
  SAP = 'sap',
  ORACLE = 'oracle',
  MICROSOFT_DYNAMICS = 'microsoft_dynamics',
  NETSUITE = 'netsuite',
  SAGE = 'sage',
  QUICKBOOKS = 'quickbooks',
  XERO = 'xero',
  ODOO = 'odoo',
  CUSTOM = 'custom',
}

export enum ErpIntegrationStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  SYNCING = 'syncing',
  MAINTENANCE = 'maintenance',
}

@Entity('erp_integrations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'erp_type'])
export class ErpIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ErpType })
  erp_type: ErpType;

  @Column({ name: 'erp_version', length: 50, nullable: true })
  erp_version: string;

  @Column({ type: 'enum', enum: ErpIntegrationStatus, default: ErpIntegrationStatus.INACTIVE })
  status: ErpIntegrationStatus;

  @Column({ name: 'base_url', length: 500 })
  base_url: string;

  @Column({ name: 'api_version', length: 20, default: 'v1' })
  api_version: string;

  @Column({ name: 'auth_config', type: 'jsonb' })
  auth_config: {
    type: 'oauth2' | 'basic' | 'api_key' | 'certificate' | 'custom';
    client_id?: string;
    client_secret?: string;
    token_url?: string;
    scope?: string;
    username?: string;
    password?: string;
    api_key?: string;
    certificate_path?: string;
    certificate_password?: string;
    custom_headers?: Record<string, string>;
  };

  @Column({ name: 'connection_config', type: 'jsonb', nullable: true })
  connection_config: {
    timeout?: number;
    retry_attempts?: number;
    retry_delay?: number;
    batch_size?: number;
    rate_limit?: { requests: number; window_ms: number };
    proxy?: { host: string; port: number; username?: string; password?: string };
  };

  @Column({ name: 'sync_config', type: 'jsonb' })
  sync_config: {
    enabled_entities: string[];
    sync_direction: 'bidirectional' | 'erp_to_platform' | 'platform_to_erp';
    schedule: 'real_time' | 'scheduled' | 'manual';
    cron_expression?: string;
    conflict_resolution: 'erp_wins' | 'platform_wins' | 'newest_wins' | 'manual';
    field_mappings: Record<string, any>;
    transformations: Record<string, any>;
  };

  @Column({ name: 'last_sync_at', nullable: true })
  last_sync_at: Date;

  @Column({ name: 'last_successful_sync_at', nullable: true })
  last_successful_sync_at: Date;

  @Column({ name: 'next_scheduled_sync_at', nullable: true })
  next_scheduled_sync_at: Date;

  @Column({ name: 'sync_errors', type: 'jsonb', nullable: true })
  sync_errors: Array<{
    entity: string;
    error: string;
    timestamp: Date;
    record_id?: string;
  }>;

  @Column({ name: 'total_records_synced', default: 0 })
  total_records_synced: number;

  @Column({ name: 'total_sync_errors', default: 0 })
  total_sync_errors: number;

  @Column({ name: 'health_check_enabled', default: true })
  health_check_enabled: boolean;

  @Column({ name: 'health_check_interval', default: 300 }) // seconds
  health_check_interval: number;

  @Column({ name: 'last_health_check_at', nullable: true })
  last_health_check_at: Date;

  @Column({ name: 'health_check_status', length: 20, default: 'unknown' })
  health_check_status: string;

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}