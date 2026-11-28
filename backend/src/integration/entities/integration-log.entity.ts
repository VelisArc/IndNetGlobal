import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum IntegrationLogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum IntegrationLogCategory {
  SYNC = 'sync',
  TRANSFORMATION = 'transformation',
  AUTHENTICATION = 'authentication',
  RATE_LIMIT = 'rate_limit',
  ERROR = 'error',
  PERFORMANCE = 'performance',
  AUDIT = 'audit',
  WEBHOOK = 'webhook',
}

@Entity('integration_logs')
@Index(['integration_id', 'created_at'])
@Index(['level', 'created_at'])
@Index(['category', 'created_at'])
@Index(['sync_job_id', 'created_at'])
export class IntegrationLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  integration_id: string;

  @Column({ type: 'uuid', nullable: true })
  sync_job_id: string;

  @Column({ type: 'uuid', nullable: true })
  webhook_id: string;

  @Column({
    type: 'enum',
    enum: IntegrationLogLevel,
    default: IntegrationLogLevel.INFO,
  })
  level: IntegrationLogLevel;

  @Column({
    type: 'enum',
    enum: IntegrationLogCategory,
    default: IntegrationLogCategory.SYNC,
  })
  category: IntegrationLogCategory;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  before_state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  after_state: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @CreateDateColumn()
  created_at: Date;
}
