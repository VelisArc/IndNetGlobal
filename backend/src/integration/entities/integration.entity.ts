import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ConnectorEntity } from './connector.entity';
import { WebhookEntity } from './webhook.entity';
import { ApiEndpointEntity } from './api-endpoint.entity';
import { SyncJobEntity } from './sync-job.entity';

export enum IntegrationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ERROR = 'error',
  ARCHIVED = 'archived',
}

export enum IntegrationCategory {
  ERP = 'erp',
  CRM = 'crm',
  ECOMMERCE = 'ecommerce',
  LOGISTICS = 'logistics',
  PAYMENT = 'payment',
  ACCOUNTING = 'accounting',
  WAREHOUSE = 'warehouse',
  EDI = 'edi',
  CUSTOM = 'custom',
}

@Entity('integrations')
@Index(['organization_id', 'status'])
@Index(['category', 'status'])
@Index(['connector_id', 'status'])
export class IntegrationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  connector_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: IntegrationCategory,
    default: IntegrationCategory.CUSTOM,
  })
  category: IntegrationCategory;

  @Column({
    type: 'enum',
    enum: IntegrationStatus,
    default: IntegrationStatus.DRAFT,
  })
  status: IntegrationStatus;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  field_mappings: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  sync_settings: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  error_handling: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  sync_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_sync_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_success_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_error_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ConnectorEntity, (connector) => connector.integration)
  connectors: ConnectorEntity[];

  @OneToMany(() => WebhookEntity, (webhook) => webhook.integration)
  webhooks: WebhookEntity[];

  @OneToMany(() => ApiEndpointEntity, (endpoint) => endpoint.integration)
  api_endpoints: ApiEndpointEntity[];

  @OneToMany(() => SyncJobEntity, (job) => job.integration)
  sync_jobs: SyncJobEntity[];
}
