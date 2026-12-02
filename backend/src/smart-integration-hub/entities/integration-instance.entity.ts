import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConnectorStatus =
  | 'draft'
  | 'configured'
  | 'testing'
  | 'active'
  | 'paused'
  | 'error'
  | 'deprecated';
export type HealthStatus = 'healthy' | 'degraded' | 'down';

@Entity('integration_instances')
@Index(['organization_id', 'connector_id'])
@Index(['status'])
@Index(['health_status'])
export class IntegrationInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  connector_id: string;

  @Column({ length: 200 })
  connector_name: string;

  @Column({ length: 100 })
  connector_type: string;

  @Column({ length: 100 })
  connector_provider: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'enum', enum: ['draft', 'configured', 'testing', 'active', 'paused', 'error', 'deprecated'], default: 'draft' })
  status: ConnectorStatus;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  config: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  credentials: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  field_mappings: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  sync_config: {
    enabled: boolean;
    interval_minutes: number;
    direction: 'inbound' | 'outbound' | 'bidirectional';
  };

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  webhook_config: {
    url: string;
    secret: string;
    events: string[];
  };

  @Column({ nullable: true })
  last_sync_at: Date | null;

  @Column({ nullable: true })
  last_successful_sync_at: Date | null;

  @Column({ default: 0 })
  consecutive_failures: number;

  @Column({ length: 1000, nullable: true })
  last_error: string | null;

  @Column({ type: 'enum', enum: ['healthy', 'degraded', 'down'], default: 'down' })
  health_status: HealthStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
