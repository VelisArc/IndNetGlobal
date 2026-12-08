import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConnectorType =
  | 'erp'
  | 'ecommerce'
  | 'marketplace'
  | 'logistics'
  | 'payment'
  | 'tax'
  | 'banking'
  | 'crm'
  | 'warehouse'
  | 'edi'
  | 'custom'
  | 'iot'
  | 'pos'
  | 'accounting';
export type ConnectorCategory = 'prebuilt' | 'custom' | 'template';
export type ConnectorStatus =
  | 'draft'
  | 'configured'
  | 'testing'
  | 'active'
  | 'paused'
  | 'error'
  | 'deprecated';

@Entity('integration_connectors')
@Index(['type'])
@Index(['category'])
@Index(['is_official'])
@Index(['is_active'])
export class IntegrationConnector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  organization_id: string | null;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'enum', enum: ['erp', 'ecommerce', 'marketplace', 'logistics', 'payment', 'tax', 'banking', 'crm', 'warehouse', 'edi', 'custom', 'iot', 'pos'] })
  type: ConnectorType;

  @Column({ length: 100 })
  provider: string;

  @Column({ type: 'enum', enum: ['prebuilt', 'custom', 'template'], default: 'prebuilt' })
  category: ConnectorCategory;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 100, nullable: true })
  icon: string | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  config_schema: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  auth_schema: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  default_config: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '[]' })
  supported_operations: Array<{
    name: string;
    method: string;
    endpoint: string;
    description: string;
  }>;

  @Column({ type: 'jsonb', nullable: true, default: '[]' })
  supported_events: Array<{
    name: string;
    description: string;
    payload_schema: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  rate_limits: {
    requests_per_minute: number;
    requests_per_day: number;
  };

  @Column({ length: 500, nullable: true })
  documentation_url: string | null;

  @Column({ length: 20, default: '1.0.0' })
  version: string;

  @Column({ default: false })
  is_official: boolean;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  install_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, nullable: true })
  rating: number | null;

  @Column({ type: 'jsonb', nullable: true, default: '[]' })
  tags: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'config', type: 'jsonb', nullable: true })
  config: any;
}
