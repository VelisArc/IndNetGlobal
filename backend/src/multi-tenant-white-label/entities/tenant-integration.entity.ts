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
import { Tenant } from '../../multi-tenancy/entities/tenant.entity';

export enum IntegrationType {
  ERP = 'erp',
  CRM = 'crm',
  ECOMMERCE = 'ecommerce',
  MARKETING = 'marketing',
  ACCOUNTING = 'accounting',
  HR = 'hr',
  PAYMENT = 'payment',
  SHIPPING = 'shipping',
  TAX = 'tax',
  COMMUNICATION = 'communication',
  DOCUMENT = 'document',
  ANALYTICS = 'analytics',
  AI = 'ai',
  CUSTOM = 'custom',
}

export enum IntegrationStatus {
  PENDING = 'pending',
  CONFIGURING = 'configuring',
  TESTING = 'testing',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  BASIC_AUTH = 'basic_auth',
  BEARER_TOKEN = 'bearer_token',
  CUSTOM = 'custom',
}

@Entity('tenant_integrations')
@Index(['tenant_id', 'integration_key'], { unique: true })
@Index(['tenant_id', 'type'])
@Index(['tenant_id', 'status'])
export class TenantIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  integration_key: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: IntegrationType,
  })
  type: IntegrationType;

  @Column({
    type: 'enum',
    enum: IntegrationStatus,
    default: IntegrationStatus.PENDING,
  })
  status: IntegrationStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  base_url: string;

  @Column({
    type: 'enum',
    enum: AuthenticationType,
    default: AuthenticationType.NONE,
  })
  auth_type: AuthenticationType;

  @Column({ type: 'jsonb', nullable: true })
  auth_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  field_mapping: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  sync_config: {
    enabled: boolean;
    frequency: 'realtime' | 'hourly' | 'daily' | 'weekly' | 'manual';
    direction: 'inbound' | 'outbound' | 'bidirectional';
    entities: Array<{
      entity: string;
      operations: string[];
      schedule?: string;
    }>;
    conflict_resolution: 'source_wins' | 'destination_wins' | 'merge' | 'manual';
  };

  @Column({ type: 'jsonb', nullable: true })
  webhook_config: {
    url: string;
    events: string[];
    secret: string;
    retry_policy: {
      max_attempts: number;
      backoff_minutes: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  rate_limits: {
    requests_per_minute: number;
    requests_per_hour: number;
    requests_per_day: number;
    burst_allowance: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  last_sync_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_sync_at: Date;

  @Column({ type: 'int', default: 0 })
  sync_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'timestamp', nullable: true })
  last_error_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  health_check: {
    enabled: boolean;
    endpoint: string;
    interval_minutes: number;
    timeout_seconds: number;
    expected_status: number;
  };

  @Column({ type: 'uuid', nullable: true })
  @Index()
  tenant_id: string;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
