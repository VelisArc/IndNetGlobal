import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AiChainStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum AiChainExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
}

@Entity('ai_prompt_chains')
@Index(['organization_id', 'status'])
@Index(['is_system', 'status'])
export class AiPromptChain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: AiChainStatus, default: AiChainStatus.DRAFT })
  @Index()
  status: AiChainStatus;

  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @Column({ type: 'boolean', default: false })
  allow_parallel: boolean;

  @Column({ type: 'simple-json', nullable: true })
  global_variables: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  chain_config: {
    stop_on_error: boolean;
    retry_failed_steps: boolean;
    max_retries: number;
    timeout_seconds: number;
    pass_context: boolean;
  };

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_execution_time_ms: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AiPromptStep, (step) => step.chain)
  steps: AiPromptStep[];
}

@Entity('ai_prompt_steps')
@Index(['chain_id', 'step_order'])
export class AiPromptStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  chain_id: string;

  @ManyToOne(() => AiPromptChain, (chain) => chain.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'chain_id' })
  chain: AiPromptChain;

  @Column({ type: 'int' })
  @Index()
  step_order: number;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text' })
  prompt_template: string;

  @Column({ type: 'simple-json', nullable: true })
  system_prompt: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: Array<{
    name: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'select' | 'multiselect' | 'textarea' | 'json';
    required: boolean;
    default?: any;
    options?: string[];
    source: 'input' | 'previous_step' | 'global' | 'computed';
    source_step?: number;
    source_field?: string;
    transform?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  model_config: {
    provider: string;
    model: string;
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  output_mapping: Array<{
    source_field: string;
    target_variable: string;
    transform?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  validation: {
    required_fields?: string[];
    schema?: any;
    custom_rules?: Array<{ rule: string; error: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  condition: {
    field: string;
    operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'gt' | 'lt' | 'gte' | 'lte' | 'exists' | 'not_exists';
    value: any;
    logic?: 'and' | 'or';
  };

  @Column({ type: 'boolean', default: false })
  is_optional: boolean;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  fallback: {
    enabled: boolean;
    static_output?: any;
    alternative_step?: number;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('ai_chain_executions')
@Index(['organization_id', 'status'])
@Index(['chain_id', 'status'])
@Index(['created_by', 'created_at'])
export class AiChainExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  chain_id: string;

  @ManyToOne(() => AiPromptChain, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'chain_id' })
  chain: AiPromptChain;

  @Column({ type: 'simple-enum', enum: AiChainExecutionStatus, default: AiChainExecutionStatus.PENDING })
  @Index()
  status: AiChainExecutionStatus;

  @Column({ type: 'simple-json', nullable: true })
  input_variables: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  step_results: Array<{
    step_id: string;
    step_order: number;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    input_variables: Record<string, any>;
    output_variables: Record<string, any>;
    raw_output?: string;
    processed_output?: string;
    error?: string;
    processing_time_ms: number;
    tokens_used?: { prompt: number; completion: number; total: number };
    started_at?: Date;
    completed_at?: Date;
    retry_count: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  final_output: any;

  @Column({ type: 'simple-json', nullable: true })
  output_files: Array<{
    name: string;
    type: string;
    url: string;
    size_bytes: number;
    mime_type: string;
    step_id: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    total_processing_time_ms?: number;
    total_tokens_used?: { prompt: number; completion: number; total: number };
    steps_completed?: number;
    steps_failed?: number;
    steps_skipped?: number;
  };

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}