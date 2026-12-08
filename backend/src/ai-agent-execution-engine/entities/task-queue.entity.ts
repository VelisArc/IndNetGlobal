import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agent_task_queues')
@Index(['organization_id', 'status'])
@Index(['priority', 'created_at'])
@Index(['queue_name', 'status'])
export class TaskQueue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  queue_name: string;

  @Column({ length: 50, default: 'pending' })
  @Index()
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'delayed';

  @Column({ length: 100 })
  @Index()
  execution_id: string;

  @Column({ nullable: true })
  @Index()
  organization_id: string;

  @Column({ default: 0 })
  priority: number;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, any>;

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  worker_id: string;

  @Column({ nullable: true })
  error: string;

  @Column({ type: 'simple-json', default: '{}' })
  retry_info: {
    attempt: number;
    max_attempts: number;
    backoff_strategy: 'exponential' | 'linear' | 'fixed';
    backoff_base_ms: number;
    next_retry_at: Date;
  };

  @Column({ type: 'simple-json', default: '{}' })
  retry_policy: {
    attempt: number;
    max_attempts: number;
    backoff_multiplier: number;
    initial_delay_ms: number;
    max_delay_ms: number;
    retryable_errors: string[];
    non_retryable_errors: string[];
    next_retry_at: Date | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  dead_letter_info: {
    reason: string;
    final_error: string;
  };

  @Column({ default: false })
  requires_confirmation: boolean;

  @Column({ nullable: true })
  parent_task_id: string;

  @Column({ nullable: true })
  branch_task_id: string;

  @Column({ type: 'simple-json', nullable: true })
  output: Record<string, any>;

  @Column({ default: 60000 })
  timeout_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}