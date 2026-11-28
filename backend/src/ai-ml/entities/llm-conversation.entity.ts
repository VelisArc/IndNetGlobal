import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum LLMProvider {
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  GOOGLE = 'google',
  AZURE_OPENAI = 'azure_openai',
  COHERE = 'cohere',
  MISTRAL = 'mistral',
  LLAMA = 'llama',
  CUSTOM = 'custom',
}

export enum LLMModel {
  GPT_4O = 'gpt-4o',
  GPT_4O_MINI = 'gpt-4o-mini',
  GPT_4_TURBO = 'gpt-4-turbo',
  GPT_3_5_TURBO = 'gpt-3.5-turbo',
  CLAUDE_3_5_SONNET = 'claude-3-5-sonnet',
  CLAUDE_3_OPUS = 'claude-3-opus',
  CLAUDE_3_HAIKU = 'claude-3-haiku',
  GEMINI_1_5_PRO = 'gemini-1.5-pro',
  GEMINI_1_5_FLASH = 'gemini-1.5-flash',
  COMMAND_R_PLUS = 'command-r-plus',
  COMMAND_R = 'command-r',
  MISTRAL_LARGE = 'mistral-large',
  MISTRAL_MEDIUM = 'mistral-medium',
  LLAMA_3_1_405B = 'llama-3.1-405b',
  LLAMA_3_1_70B = 'llama-3.1-70b',
  LLAMA_3_1_8B = 'llama-3.1-8b',
  CUSTOM = 'custom',
}

export enum ConversationStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

export enum MessageRole {
  SYSTEM = 'system',
  USER = 'user',
  ASSISTANT = 'assistant',
  TOOL = 'tool',
  FUNCTION = 'function',
}

@Entity('ai_llm_conversations')
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'status'])
export class LLMConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 500, nullable: true })
  title: string;

  @Column({
    type: 'enum',
    enum: LLMProvider,
    default: LLMProvider.OPENAI,
  })
  provider: LLMProvider;

  @Column({
    type: 'enum',
    enum: LLMModel,
    default: LLMModel.GPT_4O_MINI,
  })
  model: LLMModel;

  @Column({
    type: 'enum',
    enum: ConversationStatus,
    default: ConversationStatus.ACTIVE,
  })
  status: ConversationStatus;

  @Column('simple-json', { nullable: true })
  system_prompt: Record<string, any>;

  @Column('simple-json', { nullable: true })
  tools: any[];

  @Column('simple-json', { nullable: true })
  tool_choice: any;

  @Column({ type: 'float', nullable: true })
  temperature: number;

  @Column({ type: 'int', nullable: true })
  max_tokens: number;

  @Column({ type: 'float', nullable: true })
  top_p: number;

  @Column({ type: 'int', default: 0 })
  total_prompt_tokens: number;

  @Column({ type: 'int', default: 0 })
  total_completion_tokens: number;

  @Column({ type: 'int', default: 0 })
  total_tokens: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  estimated_cost_usd: number;

  @Column({ nullable: true })
  last_message_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => LLMMessage, (message) => message.conversation)
  messages: LLMMessage[];
}

@Entity('ai_llm_messages')
@Index(['conversation_id', 'created_at'])
export class LLMMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversation_id: string;

  @ManyToOne(() => LLMConversation, (c) => c.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation: LLMConversation;

  @Column({
    type: 'enum',
    enum: MessageRole,
  })
  role: MessageRole;

  @Column('text')
  content: string;

  @Column('simple-json', { nullable: true })
  tool_calls: any[];

  @Column('simple-json', { nullable: true })
  tool_call_id: string;

  @Column({ nullable: true })
  name: string;

  @Column({ type: 'int', default: 0 })
  prompt_tokens: number;

  @Column({ type: 'int', default: 0 })
  completion_tokens: number;

  @Column({ type: 'int', default: 0 })
  total_tokens: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0 })
  estimated_cost_usd: number;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  parent_message_id: string;

  @CreateDateColumn()
  created_at: Date;
}

export interface ChatCompletionRequest {
  organization_id: string;
  user_id: string;
  messages: Array<{
    role: MessageRole;
    content: string;
    name?: string;
    tool_calls?: any[];
    tool_call_id?: string;
  }>;
  provider?: LLMProvider;
  model?: LLMModel;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  tools?: any[];
  tool_choice?: any;
  stream?: boolean;
  conversation_id?: string;
  system_prompt?: string;
  response_format?: { type: 'text' | 'json_object' };
}

export interface ChatCompletionResponse {
  id: string;
  conversation_id: string;
  message: LLMMessage;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    estimated_cost_usd: number;
  };
  finish_reason: string;
  /** Convenience alias for integrations that consume plain model text. */
  content?: string;
}
