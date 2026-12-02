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
import { AiAgent } from './ai-agent.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum AiAgentWorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('ai_agent_workflows')
@Index('idx_ai_agent_workflows_agent_status', ['agentId', 'status'])
@Index('idx_ai_agent_workflows_org_status', ['organizationId', 'status'])
export class AiAgentWorkflow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'agent_id' })
  agentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255, name: 'name' })
  name: string;

  @Column({ type: 'text', nullable: true, name: 'description' })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentWorkflowStatus,
    default: AiAgentWorkflowStatus.DRAFT,
    name: 'status',
  })
  status: AiAgentWorkflowStatus;

  @Column({ type: 'simple-json', default: '{}', name: 'definition' })
  definition: {
    steps: Array<{
      id: string;
      name: string;
      type: string;
      config: Record<string, unknown>;
      dependsOn: string[];
      onError: 'fail' | 'continue' | 'retry';
    }>;
    edges: Array<{ from: string; to: string; condition?: string }>;
    entryStep: string | null;
  };

  @Column({ type: 'simple-json', default: '{}', name: 'variables' })
  variables: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'triggers' })
  triggers: Record<string, any>;

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'int', default: 0, name: 'execution_count' })
  executionCount: number;

  @Column({ type: 'int', default: 0, name: 'success_count' })
  successCount: number;

  @Column({ type: Date, nullable: true, name: 'last_executed_at' })
  lastExecutedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}