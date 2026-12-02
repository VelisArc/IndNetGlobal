import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiMessage } from './ai-message.entity';

export type AiToolCallStatus = 'pending' | 'completed' | 'failed' | 'skipped';

@Entity('ai_tool_calls')
@Index(['message_id', 'status'])
@Index(['tool_name', 'created_at'])
export class AiToolCall {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  message_id!: string;

  @ManyToOne(() => AiMessage)
  @JoinColumn({ name: 'message_id' })
  message!: AiMessage;

  @Column({ type: 'varchar', length: 100 })
  tool_name!: string;

  @Column({ type: 'simple-json' })
  arguments!: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  result?: Record<string, any>;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  status: AiToolCallStatus = 'pending';

  @Column({ type: 'text', nullable: true })
  error_message?: string;

  @Column({ type: 'int', default: 0 })
  duration_ms!: number;

  @CreateDateColumn()
  created_at!: Date;
}
