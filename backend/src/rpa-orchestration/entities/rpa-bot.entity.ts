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

export enum BotType {
  ATTENDED = 'attended',
  UNATTENDED = 'unattended',
  HYBRID = 'hybrid',
}

export enum BotStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  RUNNING = 'running',
  ERROR = 'error',
  MAINTENANCE = 'maintenance',
  RETIRED = 'retired',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum BotTrigger {
  SCHEDULE = 'schedule',
  EVENT = 'event',
  MANUAL = 'manual',
  API = 'api',
}

@Entity('rpa_bots')
@Index(['organization_id', 'status'])
@Index(['bot_type'])
@Index(['trigger'])
@Index(['created_at'])
export class RpaBot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  bot_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BotType })
  bot_type: BotType;

  @Column({ type: 'enum', enum: BotStatus, default: BotStatus.DRAFT })
  status: BotStatus;

  @Column({ type: 'enum', enum: BotTrigger, default: BotTrigger.MANUAL })
  trigger: BotTrigger;

  @Column({ type: 'jsonb', default: {} })
  automation_config: any;

  @Column({ type: 'jsonb', default: {} })
  trigger_config: any;

  @Column({ type: 'jsonb', default: [] })
  steps: any[];

  @Column({ type: 'jsonb', default: {} })
  error_handling_config: any;

  @Column({ type: 'jsonb', default: {} })
  notifications_config: any;

  @Column({ type: 'jsonb', default: [] })
  required_applications: string[];

  @Column({ type: 'jsonb', default: [] })
  credentials: any[];

  @Column({ type: 'integer', default: 0 })
  max_retries: number;

  @Column({ type: 'integer', default: 300 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  total_executions: number;

  @Column({ type: 'integer', default: 0 })
  successful_executions: number;

  @Column({ type: 'integer', default: 0 })
  failed_executions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  success_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_execution_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  last_execution_time_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_executed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_scheduled_run: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('rpa_executions')
@Index(['organization_id', 'bot_id'])
@Index(['execution_status'])
@Index(['started_at'])
export class RpaExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  bot_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  execution_status: ExecutionStatus;

  @Column({ type: 'jsonb', default: {} })
  input_data: any;

  @Column({ type: 'jsonb', default: {} })
  output_data: {
    result?: string;
    steps_completed?: number;
    error?: string;
  };

  @Column({ type: 'jsonb', default: [] })
  step_results: Array<{
    step_id: string;
    step_name: string;
    status: string;
    duration_ms: number;
    output: { result?: string; error?: string };
    error: string | null;
  }>;

  @Column({ type: 'integer', default: 0 })
  total_steps: number;

  @Column({ type: 'integer', default: 0 })
  completed_steps: number;

  @Column({ type: 'integer', default: 0 })
  failed_steps: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'text', nullable: true })
  screenshot_url: string;

  @Column({ type: 'jsonb', default: {} })
  logs: any;

  @CreateDateColumn()
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
