import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { AiAgent } from './ai-agent.entity';
import { AiAgentMessage } from './ai-agent-message.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AiAgentConversationStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DELETED = 'deleted',
}

@Entity('ai_agent_conversations')
@Index('idx_ai_agent_conversations_org_status', ['organizationId', 'status'])
@Index('idx_ai_agent_conversations_user_status', ['userId', 'status'])
@Index('idx_ai_agent_conversations_agent_status', ['agentId', 'status'])
export class AiAgentConversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true, name: 'agent_id' })
  agentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 255, nullable: true, name: 'title' })
  title: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentConversationStatus,
    default: AiAgentConversationStatus.ACTIVE,
    name: 'status',
  })
  status: AiAgentConversationStatus;

  @Column({ type: 'simple-json', default: '{}', name: 'context' })
  context: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'message_count' })
  messageCount: number;

  @Column({ type: 'int', default: 0, name: 'total_tokens' })
  totalTokens: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'total_cost_usd' })
  totalCostUsd: number;

  @Column({ type: Date, nullable: true, name: 'last_message_at' })
  lastMessageAt: Date;

  @OneToMany(() => AiAgentMessage, (message) => message.conversation)
  messages: AiAgentMessage[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}