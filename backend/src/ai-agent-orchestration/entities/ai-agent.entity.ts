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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgentExecution } from './ai-agent-execution.entity';
import { AiAgentTool } from './ai-agent-tool.entity';
import { AiAgentMemory } from './ai-agent-memory.entity';

export enum AiAgentType {
  CHAT = 'chat',
  TASK = 'task',
  WORKFLOW = 'workflow',
  ANALYSIS = 'analysis',
  CODE = 'code',
  RESEARCH = 'research',
  AUTOMATION = 'automation',
  SPECIALIST = 'specialist',
}

export enum AiAgentStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum AiAgentCapability {
  WEB_SEARCH = 'web_search',
  CODE_EXECUTION = 'code_execution',
  DATA_ANALYSIS = 'data_analysis',
  DOCUMENT_PROCESSING = 'document_processing',
  API_INTEGRATION = 'api_integration',
  DATABASE_QUERY = 'database_query',
  FILE_OPERATIONS = 'file_operations',
  IMAGE_GENERATION = 'image_generation',
  AUDIO_PROCESSING = 'audio_processing',
  VIDEO_PROCESSING = 'video_processing',
  EMAIL_AUTOMATION = 'email_automation',
  SCHEDULING = 'scheduling',
  NOTIFICATION = 'notification',
  WORKFLOW_TRIGGER = 'workflow_trigger',
  CUSTOM_FUNCTION = 'custom_function',
}

@Entity('ai_agents')
@Index('IDX_ai_agents_organization_id_status', ['organizationId', 'status'])
@Index('IDX_ai_agents_organization_id_type', ['organizationId', 'type'])
export class AiAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AiAgentType,
    default: AiAgentType.CHAT,
  })
  type: AiAgentType;

  @Column({
    type: 'simple-enum',
    enum: AiAgentStatus,
    default: AiAgentStatus.DRAFT,
  })
  status: AiAgentStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    model: string;
    temperature: number;
    maxTokens: number;
    topP: number;
    frequencyPenalty: number;
    presencePenalty: number;
    systemPrompt: string;
    responseFormat?: 'text' | 'json' | 'structured';
    structuredOutputSchema?: Record<string, unknown>;
  };

  @Column({ name: 'capabilities', type: 'simple-json', default: '[]' })
  capabilities: AiAgentCapability[];

  @Column({ type: 'simple-json', default: '{}' })
  tools: {
    builtin: string[];
    custom: Array<{
      name: string;
      description: string;
      parameters: Record<string, unknown>;
      endpoint?: string;
      auth?: Record<string, unknown>;
    }>;
    mcpServers: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  memory: {
    type: 'buffer' | 'summary' | 'vector' | 'hybrid';
    maxTokens: number;
    retentionDays: number;
    vectorStore?: string;
    summaryPrompt?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  guardrails: {
    contentFilter: boolean;
    piiDetection: boolean;
    toxicityThreshold: number;
    allowedTopics: string[];
    blockedTopics: string[];
    rateLimit: { requests: number; windowMs: number };
    costLimit: { daily: number; monthly: number; currency: string };
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    dataSources: Array<{ type: string; config: Record<string, unknown> }>;
    webhooks: Array<{ url: string; events: string[]; secret: string }>;
    scheduledTriggers: Array<{ cron: string; timezone: string; payload: Record<string, unknown> }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  analytics: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageLatencyMs: number;
    totalTokensUsed: number;
    totalCost: number;
    lastExecutedAt: string | null;
    executionTrend: Array<{ date: string; count: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
    }>;
    rollbackVersion: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  collaboration: {
    isPublic: boolean;
    sharedWith: Array<{ userId: string; permission: 'view' | 'edit' | 'admin' }>;
    sharedWithTeams: Array<{ teamId: string; permission: 'view' | 'edit' | 'admin' }>;
    templateId: string | null;
    forkedFrom: string | null;
  };

  // Flat columns used by the orchestration service (kept alongside the
  // structured jsonb columns above so both representations can coexist).
  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'simple-json', default: '{}', name: 'system_prompt' })
  systemPrompt: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'model_config' })
  modelConfig: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'memory_config' })
  memoryConfig: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'execution_count' })
  executionCount: number;

  @Column({ type: 'int', default: 0, name: 'success_count' })
  successCount: number;

  @Column({ type: 'int', default: 0, name: 'error_count' })
  errorCount: number;

  @Column({ type: 'int', default: 0, name: 'average_execution_time_ms' })
  averageExecutionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'total_cost_usd' })
  totalCostUsd: number;

  @Column({ type: Date, nullable: true, name: 'last_executed_at' })
  lastExecutedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AiAgentExecution, (execution) => execution.agent)
  executions: AiAgentExecution[];

  @OneToMany(() => AiAgentTool, (tool) => tool.agent)
  agentTools: AiAgentTool[];

  @OneToMany(() => AiAgentMemory, (memory) => memory.agent)
  memories: AiAgentMemory[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}