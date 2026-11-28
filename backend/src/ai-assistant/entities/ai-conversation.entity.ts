import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { AiAssistantEntity } from './ai-assistant.entity';
import { AiMessageEntity } from './ai-message.entity';

export enum ConversationStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

export enum ConversationType {
  CHAT = 'chat',
  QUOTE_ANALYSIS = 'quote_analysis',
  SUPPLIER_MATCHING = 'supplier_matching',
  BOM_ANALYSIS = 'bom_analysis',
  WORKFLOW_GENERATION = 'workflow_generation',
  FRAUD_CHECK = 'fraud_check',
  NEGOTIATION = 'negotiation',
  DOCUMENT_PROCESSING = 'document_processing',
  PREDICTIVE_ANALYSIS = 'predictive_analysis',
  GENERAL = 'general',
}

@Entity('ai_conversations')
@Index(['organization_id', 'status'])
@Index(['assistant_id', 'created_at'])
@Index(['user_id', 'created_at'])
export class AiConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  assistant_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({
    type: 'enum',
    enum: ConversationType,
    default: ConversationType.GENERAL,
  })
  type: ConversationType;

  @Column({
    type: 'enum',
    enum: ConversationStatus,
    default: ConversationStatus.ACTIVE,
  })
  status: ConversationStatus;

  @Column({ type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  message_count: number;

  @Column({ type: 'int', default: 0 })
  token_usage: number;

  @Column({ type: 'timestamp', nullable: true })
  last_message_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  archived_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AiAssistantEntity, (assistant) => assistant.conversations)
  @JoinColumn({ name: 'assistant_id' })
  assistant: AiAssistantEntity;

  @OneToMany(() => AiMessageEntity, (msg) => msg.conversation)
  messages: AiMessageEntity[];
}
