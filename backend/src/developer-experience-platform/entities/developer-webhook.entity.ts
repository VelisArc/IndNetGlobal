import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
  OneToMany,
} from 'typeorm';

@Entity('developer_webhooks')
@Index(['organization_id'])
@Index(['event'])
@Index(['url'])
@Index(['status'])
export class DeveloperWebhook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  @Index()
  event: string;

  @Column({ length: 500 })
  @Index()
  url: string;

  @Column({
    type: 'enum',
    enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    default: 'POST',
  })
  method: string;

  @Column({ default: true })
  active: boolean;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  auth: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retry_config: {
    max_attempts: number;
    backoff_ms: number;
    exponential_base?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  response_history: Array<{
    timestamp: Date;
    status_code: number;
    response_time_ms: number;
    success: boolean;
    error?: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  last_triggered_by: string;

  @Column({ nullable: true })
  last_triggered_at: Date;

  @Column({ nullable: true })
  last_response_at: Date;

  @Column({ default: 0 })
  total_triggers: number;

  @Column({ default: 0 })
  successful_triggers: number;

  @Column({ default: 0 })
  failed_triggers: number;

  @Column({ default: 5000 })
  timeout_ms: number;

  @Column({ nullable: true })
  expires_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date;
}