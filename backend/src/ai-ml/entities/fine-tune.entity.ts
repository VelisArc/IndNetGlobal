import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum FineTuneStatus {
  PENDING = 'pending',
  VALIDATING = 'validating',
  QUEUED = 'queued',
  RUNNING = 'running',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum FineTuneProvider {
  OPENAI = 'openai',
  AZURE_OPENAI = 'azure_openai',
  COHERE = 'cohere',
  TOGETHER = 'together',
  REPLICATE = 'replicate',
  HUGGINGFACE = 'huggingface',
  CUSTOM = 'custom',
}

export enum BaseModel {
  GPT_3_5_TURBO = 'gpt-3.5-turbo',
  GPT_4O_MINI = 'gpt-4o-mini',
  GPT_4O = 'gpt-4o',
  BABBAGE_002 = 'babbage-002',
  DAVINCI_002 = 'davinci-002',
  COMMAND_R = 'command-r',
  LLAMA_3_1_8B = 'llama-3.1-8b',
  LLAMA_3_1_70B = 'llama-3.1-70b',
  MISTRAL_7B = 'mistral-7b',
  MIXTRAL_8X7B = 'mixtral-8x7b',
  CUSTOM = 'custom',
}

@Entity('ai_fine_tunes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_by'])
export class FineTune {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: FineTuneProvider,
  })
  provider: FineTuneProvider;

  @Column({
    type: 'enum',
    enum: BaseModel,
  })
  base_model: BaseModel;

  @Column({ length: 200, nullable: true })
  custom_base_model: string;

  @Column({ length: 200, nullable: true })
  provider_job_id: string;

  @Column('simple-json')
  training_data: {
    file_id: string;
    provider_file_id?: string;
    format: 'jsonl' | 'csv' | 'parquet';
    num_examples: number;
    num_tokens: number;
  };

  @Column('simple-json', { nullable: true })
  validation_data: {
    file_id: string;
    provider_file_id?: string;
    num_examples: number;
  };

  @Column('simple-json')
  hyperparameters: {
    n_epochs?: number;
    batch_size?: number;
    learning_rate_multiplier?: number;
    prompt_loss_weight?: number;
    compute_classification_metrics?: boolean;
    classification_n_classes?: number;
    classification_positive_class?: string;
    classification_betas?: number[];
    wandb_project?: string;
    wandb_entity?: string;
  };

  @Column({ length: 200, nullable: true })
  suffix: string;

  @Column({
    type: 'enum',
    enum: FineTuneStatus,
    default: FineTuneStatus.PENDING,
  })
  status: FineTuneStatus;

  @Column({ length: 200, nullable: true })
  fine_tuned_model: string;

  @Column({ length: 500, nullable: true })
  fine_tuned_model_id: string;

  @Column({ type: 'int', default: 0 })
  trained_tokens: number;

  @Column({ type: 'int', nullable: true })
  training_steps: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  final_loss: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  validation_loss: number;

  @Column('simple-json', { nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  estimated_cost_usd: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  actual_cost_usd: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface FineTuneRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  provider: FineTuneProvider;
  base_model: BaseModel;
  custom_base_model?: string;
  training_data: {
    file_id: string;
    provider_file_id?: string;
    format: 'jsonl' | 'csv' | 'parquet';
  };
  validation_data?: {
    file_id: string;
    provider_file_id?: string;
    num_examples?: number;
  };
  hyperparameters?: FineTune['hyperparameters'];
  suffix?: string;
}

export interface FineTuneEvent {
  id: string;
  fine_tune_id: string;
  event_type: string;
  message: string;
  data?: Record<string, any>;
  created_at: Date;
}

export interface FineTuneJobStatus {
  fine_tune: {
    status?: string;
    trained_tokens?: number;
    results?: {
      final_loss?: number;
      validation_loss?: number;
      metrics?: Record<string, any>;
    };
    fine_tuned_model?: string;
    fine_tuned_model_id?: string;
    error_message?: string;
  };
  progress: number;
  current_step?: number;
  total_steps?: number;
  estimated_time_remaining?: number;
  recent_events: FineTuneEvent[];
}
