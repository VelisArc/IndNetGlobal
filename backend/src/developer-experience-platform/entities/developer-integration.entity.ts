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

@Entity('developer_integrations')
@Unique(['organization_id', 'integration_key'])
@Index(['organization_id'])
@Index(['integration_key'])
@Index(['status'])
@Index(['category'])
export class DeveloperIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  integration_key: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  @Index()
  category: string;

  @Column({
    type: 'enum',
    enum: ['available', 'connecting', 'connected', 'error', 'expired'],
    default: 'available',
  })
  @Index()
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  connection_details: Record<string, any>;

  @Column({ nullable: true })
  connected_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ length: 500, nullable: true })
  webhook_url: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  last_health_check: Date;

  @Column({
    type: 'enum',
    enum: ['none', 'polling', 'webhook', 'push'],
    default: 'polling',
  })
  sync_method: string;

  @Column({ default: 300 })
  sync_interval_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, boolean>;

  @Column({ type: 'jsonb', nullable: true })
  features: string[];

  @Column({ type: 'jsonb', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}