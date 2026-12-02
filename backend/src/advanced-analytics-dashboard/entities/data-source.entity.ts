import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';

@Entity('analytics_data_sources')
@Index(['organization_id'])
@Index(['type'])
@Index(['name'])
export class DataSource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  @Index()
  type: string;

  @Column({ type: 'jsonb', default: {} })
  connection_config: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  query_templates: Array<{
    name: string;
    query: string;
    parameters?: string[];
    category?: string;
  }>;

  @Column({ length: 50, default: 'service_account' })
  auth_method: 'service_account' | 'oauth' | 'api_key' | 'jwt';

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'jsonb', default: { max_concurrent: 5, requests_per_minute: 60 } })
  rate_limit: {
    max_concurrent: number;
    requests_per_minute: number;
  };

  @Column({ type: 'jsonb', default: { max_attempts: 3, backoff_ms: 1000 } })
  retry_config: {
    max_attempts: number;
    backoff_ms: number;
  };

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ nullable: true })
  last_connected_at: Date;

  @Column({ nullable: true })
  connection_status: 'connected' | 'disconnected' | 'error' | 'testing';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}