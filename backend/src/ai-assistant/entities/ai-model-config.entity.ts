import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum LlmProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE = 'google',
  AZURE = 'azure',
  AWS = 'aws',
  HUGGINGFACE = 'huggingface',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

export enum ModelType {
  CHAT = 'chat',
  COMPLETION = 'completion',
  EMBEDDING = 'embedding',
  IMAGE = 'image',
  AUDIO = 'audio',
  MULTIMODAL = 'multimodal',
}

export enum ModelStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  TESTING = 'testing',
}

@Entity('ai_model_configs')
@Index(['organization_id', 'provider', 'model_id'])
@Index(['provider', 'model_id', 'status'])
export class AiModelConfigEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: LlmProvider,
  })
  provider: LlmProvider;

  @Column({ type: 'varchar', length: 100 })
  model_id: string;

  @Column({ type: 'varchar', length: 200 })
  display_name: string;

  @Column({
    type: 'enum',
    enum: ModelType,
    default: ModelType.CHAT,
  })
  model_type: ModelType;

  @Column({
    type: 'enum',
    enum: ModelStatus,
    default: ModelStatus.ACTIVE,
  })
  status: ModelStatus;

  @Column({ type: 'jsonb', default: {} })
  api_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  pricing: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  limits: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  is_fallback: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
