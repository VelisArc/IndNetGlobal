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

export enum AgentModality {
  TEXT = 'text',
  IMAGE = 'image',
  AUDIO = 'audio',
  VIDEO = 'video',
  DOCUMENT = 'document',
  CODE = 'code',
  MIXED = 'mixed',
}

export enum AgentSessionStatus {
  ACTIVE = 'active',
  IDLE = 'idle',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
  ERROR = 'error',
}

export enum MessageType {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
  TOOL = 'tool',
}

export enum AgentCapability {
  TEXT_GENERATION = 'text_generation',
  IMAGE_GENERATION = 'image_generation',
  IMAGE_ANALYSIS = 'image_analysis',
  AUDIO_TRANSCRIPTION = 'audio_transcription',
  VIDEO_ANALYSIS = 'video_analysis',
  DOCUMENT_PARSING = 'document_parsing',
  CODE_EXECUTION = 'code_execution',
  WEB_SEARCH = 'web_search',
  FILE_OPERATION = 'file_operation',
}

@Entity('ai_agent_sessions')
@Index(['organization_id', 'status'])
@Index(['agent_modality'])
@Index(['created_at'])
export class AiAgentSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar' })
  session_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AgentModality })
  agent_modality: AgentModality;

  @Column({ type: 'enum', enum: AgentSessionStatus, default: AgentSessionStatus.ACTIVE })
  status: AgentSessionStatus;

  @Column({ type: 'jsonb', default: [] })
  supported_modalities: AgentModality[];

  @Column({ type: 'jsonb', default: [] })
  capabilities: AgentCapability[];

  @Column({ type: 'jsonb', default: {} })
  model_config: any;

  @Column({ type: 'jsonb', default: [] })
  system_prompts: any[];

  @Column({ type: 'jsonb', default: [] })
  tools: any[];

  @Column({ type: 'integer', default: 0 })
  total_messages: number;

  @Column({ type: 'integer', default: 0 })
  total_tool_calls: number;

  @Column({ type: 'integer', default: 0 })
  token_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  cost_cents: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_message_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}

@Entity('agent_messages')
@Index(['organization_id', 'session_id'])
@Index(['message_type'])
@Index(['created_at'])
export class AgentMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  session_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'enum', enum: MessageType })
  message_type: MessageType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', default: [] })
  attachments: any[];

  @Column({ type: 'jsonb', default: {} })
  modality_data: any;

  @Column({ type: 'jsonb', default: {} })
  tool_calls: any;

  @Column({ type: 'jsonb', default: {} })
  tool_results: any;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'integer', default: 0 })
  token_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  cost_cents: number;

  @CreateDateColumn()
  created_at: Date;
}
