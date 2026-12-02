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
import { AiTemplate } from './ai-template.entity';

export enum AiGenerationStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum AiGenerationType {
  SYNC = 'sync',
  ASYNC = 'async',
  STREAMING = 'streaming',
  BATCH = 'batch',
}

@Entity('ai_generations')
@Index(['organization_id', 'status'])
@Index(['template_id', 'status'])
@Index(['created_by', 'created_at'])
@Index(['status', 'created_at'])
export class AiGeneration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  template_id: string;

  @ManyToOne(() => AiTemplate, (template) => template.generations, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: AiTemplate;

  @Column({ type: 'simple-enum', enum: AiGenerationStatus, default: AiGenerationStatus.PENDING })
  @Index()
  status: AiGenerationStatus;

  @Column({ type: 'simple-enum', enum: AiGenerationType, default: AiGenerationType.SYNC })
  generation_type: AiGenerationType;

  @Column({ type: 'simple-json', nullable: true })
  input_variables: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  rendered_prompt: string;

  @Column({ type: 'text', nullable: true })
  system_prompt_used: string;

  @Column({ type: 'simple-json', nullable: true })
  model_config_used: {
    provider: string;
    model: string;
    temperature?: number;
    max_tokens?: number;
    tokens_used?: {
      prompt: number;
      completion: number;
      total: number;
    };
  };

  @Column({ type: 'text', nullable: true })
  raw_output: string;

  @Column({ type: 'text', nullable: true })
  processed_output: string;

  @Column({ type: 'simple-json', nullable: true })
  structured_output: any;

  @Column({ type: 'simple-json', nullable: true })
  output_files: Array<{
    name: string;
    type: string;
    url: string;
    size_bytes: number;
    mime_type: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    processing_time_ms?: number;
    queue_time_ms?: number;
    retry_count?: number;
    stream_chunks?: number;
    finish_reason?: string;
    model_version?: string;
    request_id?: string;
  };

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'simple-json', nullable: true })
  error_details: any;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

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