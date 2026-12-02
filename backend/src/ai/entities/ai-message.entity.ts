import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiConversation } from './ai-conversation.entity';

export type AiMessageRole = 'user' | 'assistant' | 'system' | 'tool';
export type AiMessageStatus = 'pending' | 'streaming' | 'completed' | 'failed' | 'moderated';

@Entity('ai_messages')
@Index(['conversation_id', 'created_at'])
@Index(['conversation_id', 'role'])
export class AiMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  conversation_id!: string;

  @ManyToOne(() => AiConversation)
  @JoinColumn({ name: 'conversation_id' })
  conversation!: AiConversation;

  @Column({ type: 'varchar', length: 20 })
  role: AiMessageRole = 'user';

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', length: 30, default: 'completed' })
  status: AiMessageStatus = 'completed';

  @Column({ type: 'int', default: 0 })
  prompt_tokens!: number;

  @Column({ type: 'int', default: 0 })
  completion_tokens!: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model?: string;

  @Column({ type: 'simple-json', nullable: true })
  tool_calls?: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_flagged!: boolean;

  @CreateDateColumn()
  created_at!: Date;
}
