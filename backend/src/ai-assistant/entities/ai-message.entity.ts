import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AiConversationEntity } from './ai-conversation.entity';

export enum MessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
  SYSTEM = 'system',
  TOOL = 'tool',
}

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  FILE = 'file',
  STRUCTURED = 'structured',
  TOOL_CALL = 'tool_call',
  TOOL_RESULT = 'tool_result',
}

@Entity('ai_messages')
@Index(['conversation_id', 'created_at'])
@Index(['role', 'created_at'])
export class AiMessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  conversation_id: string;

  @Column({
    type: 'enum',
    enum: MessageRole,
  })
  role: MessageRole;

  @Column({
    type: 'enum',
    enum: MessageType,
    default: MessageType.TEXT,
  })
  type: MessageType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  structured_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tool_calls: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  tool_results: Record<string, any>[];

  @Column({ type: 'int', default: 0 })
  token_count: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_error: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => AiConversationEntity, (conv) => conv.messages)
  @JoinColumn({ name: 'conversation_id' })
  conversation: AiConversationEntity;
}
