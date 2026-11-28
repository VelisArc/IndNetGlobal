import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AiConversationEntity } from './ai-conversation.entity';
import { AiInsightEntity } from './ai-insight.entity';
import { AiWorkflowEntity } from './ai-workflow.entity';

export enum AiAssistantStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  ERROR = 'error',
}

export enum AiAssistantTier {
  FREE = 'free',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
}

@Entity('ai_assistants')
@Index(['organization_id', 'status'])
export class AiAssistantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AiAssistantStatus,
    default: AiAssistantStatus.ACTIVE,
  })
  status: AiAssistantStatus;

  @Column({
    type: 'enum',
    enum: AiAssistantTier,
    default: AiAssistantTier.FREE,
  })
  tier: AiAssistantTier;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  usage_limits: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  usage_current: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  llm_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  prompt_templates: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  last_active_at: Date;

  @Column({ type: 'int', default: 0 })
  total_conversations: number;

  @Column({ type: 'int', default: 0 })
  total_insights_generated: number;

  @Column({ type: 'int', default: 0 })
  total_workflows_created: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AiConversationEntity, (conv) => conv.assistant)
  conversations: AiConversationEntity[];

  @OneToMany(() => AiInsightEntity, (insight) => insight.assistant)
  insights: AiInsightEntity[];

  @OneToMany(() => AiWorkflowEntity, (workflow) => workflow.assistant)
  workflows: AiWorkflowEntity[];
}
