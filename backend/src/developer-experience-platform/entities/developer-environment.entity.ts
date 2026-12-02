import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('developer_environments')
@Unique(['organization_id', 'name'])
@Index(['organization_id'])
@Index(['status'])
@Index(['url'])
export class DeveloperEnvironment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  name: string;

  @Column({ length: 20 })
  @Index()
  status: string;

  @Column({ length: 500 })
  @Index()
  url: string;

  @Column({ type: 'jsonb', nullable: true })
  api_keys: Array<{
    key_id: string;
    key_name: string;
    scopes: string[];
    expires_at?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  webhooks: Array<{
    url: string;
    events: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  integrations: Array<{
    integration_key: string;
    config: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  custom_headers: Record<string, string>;

  @Column({ default: 30000 })
  timeout_ms: number;

  @Column({ type: 'jsonb', nullable: true })
  rate_limits: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  features: string[];

  @Column({ type: 'jsonb', nullable: true })
  permissions: Record<string, string[]>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  updated_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}