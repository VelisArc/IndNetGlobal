import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgentConversation } from './ai-agent-conversation.entity';

export enum AiAgentMessageRole {
  SYSTEM = 'system',
  USER = 'user',
  ASSISTANT = 'assistant',
  TOOL = 'tool',
}

@Entity('ai_agent_messages')
@Index('idx_ai_agent_messages_conversation_created', ['conversationId', 'createdAt'])
@Index('idx_ai_agent_messages_org_created', ['organizationId', 'createdAt'])
export class AiAgentMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId: string;

  @ManyToOne(() => AiAgentConversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation: AiAgentConversation;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentMessageRole,
    default: AiAgentMessageRole.USER,
    name: 'role',
  })
  role: AiAgentMessageRole;

  @Column({ type: 'text', name: 'content' })
  content: string;

  @Column({ type: 'simple-json', nullable: true, name: 'tool_calls' })
  toolCalls: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true, name: 'tool_results' })
  toolResults: Record<string, any>[];

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', nullable: true, name: 'token_count' })
  tokenCount: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'cost_usd' })
  costUsd: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}