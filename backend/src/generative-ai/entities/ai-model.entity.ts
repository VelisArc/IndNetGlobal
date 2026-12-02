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

export enum AiModelProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE = 'google',
  AZURE = 'azure',
  AWS = 'aws',
  HUGGINGFACE = 'huggingface',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

export enum AiModelType {
  CHAT = 'chat',
  COMPLETION = 'completion',
  EMBEDDING = 'embedding',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  MULTIMODAL = 'multimodal',
}

export enum AiModelStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  TESTING = 'testing',
}

@Entity('gen_ai_models')
@Index(['organization_id', 'status'])
@Index(['provider', 'model_id'])
@Index(['model_type', 'status'])
export class AiModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: AiModelProvider })
  @Index()
  provider: AiModelProvider;

  @Column({ type: 'varchar', length: 100 })
  model_id: string;

  @Column({ type: 'varchar', length: 200 })
  display_name: string;

  @Column({ type: 'simple-enum', enum: AiModelType })
  @Index()
  model_type: AiModelType;

  @Column({ type: 'simple-enum', enum: AiModelStatus, default: AiModelStatus.ACTIVE })
  @Index()
  status: AiModelStatus;

  @Column({ type: 'boolean', default: false })
  is_system: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: {
    max_context_tokens?: number;
    max_output_tokens?: number;
    supports_streaming?: boolean;
    supports_function_calling?: boolean;
    supports_vision?: boolean;
    supports_audio?: boolean;
    supports_json_mode?: boolean;
    supported_languages?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  pricing: {
    input_per_1k_tokens?: number;
    output_per_1k_tokens?: number;
    image_per_unit?: number;
    audio_per_second?: number;
    currency?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  default_parameters: {
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
    frequency_penalty?: number;
    presence_penalty?: number;
    stop_sequences?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  endpoint_config: {
    base_url?: string;
    api_version?: string;
    deployment_name?: string;
    custom_headers?: Record<string, string>;
    auth_type?: 'bearer' | 'api_key' | 'oauth' | 'custom';
  };

  @Column({ type: 'simple-json', nullable: true })
  rate_limits: {
    requests_per_minute?: number;
    tokens_per_minute?: number;
    requests_per_day?: number;
    concurrent_requests?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance: {
    avg_latency_ms?: number;
    p95_latency_ms?: number;
    avg_throughput_tps?: number;
    error_rate?: number;
    availability?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  total_cost: number;

  @Column({ type: Date, nullable: true })
  last_used_at: Date;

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
}

@Entity('ai_model_credentials')
@Index(['organization_id', 'provider'])
export class AiModelCredentials {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: AiModelProvider })
  provider: AiModelProvider;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text' })
  encrypted_credentials: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    account_id?: string;
    project_id?: string;
    region?: string;
    endpoint?: string;
    expires_at?: string;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: Date, nullable: true })
  last_validated_at: Date;

  @Column({ type: 'text', nullable: true })
  validation_error: string;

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