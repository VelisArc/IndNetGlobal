import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiAgent } from './ai-agent.entity';

export enum CollaborationType {
  SEQUENTIAL = 'sequential',
  PARALLEL = 'parallel',
  HIERARCHICAL = 'hierarchical',
  MESH = 'mesh',
  PIPELINE = 'pipeline',
  COMPETITIVE = 'competitive',
  CONSENSUS = 'consensus',
}

export enum CollaborationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum AgentRole {
  ORCHESTRATOR = 'orchestrator',
  SPECIALIST = 'specialist',
  REVIEWER = 'reviewer',
  AGGREGATOR = 'aggregator',
  VALIDATOR = 'validator',
  COORDINATOR = 'coordinator',
  EXECUTOR = 'executor',
}

export enum MessageType {
  TASK = 'task',
  RESPONSE = 'response',
  FEEDBACK = 'feedback',
  CLARIFICATION = 'clarification',
  HANDOFF = 'handoff',
  BROADCAST = 'broadcast',
  VOTE = 'vote',
  RESULT = 'result',
}

@Entity('ai_agent_collaborations')
@Index('IDX_ai_agent_collaborations_org_status', ['organizationId', 'status'])
@Index('IDX_ai_agent_collaborations_org_type', ['organizationId', 'type'])
export class AiAgentCollaboration {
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

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: CollaborationType,
    default: CollaborationType.SEQUENTIAL,
  })
  type: CollaborationType;

  @Column({
    type: 'simple-enum',
    enum: CollaborationStatus,
    default: CollaborationStatus.DRAFT,
  })
  status: CollaborationStatus;

  @Column({ type: 'simple-json', default: '[]' })
  participants: Array<{
    agentId: string;
    role: AgentRole;
    order?: number;
    weight?: number;
    config?: Record<string, any>;
    dependencies?: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  orchestration: {
    maxIterations: number;
    timeoutMs: number;
    consensusThreshold: number;
    votingStrategy: 'majority' | 'unanimous' | 'weighted' | 'custom';
    conflictResolution: 'first' | 'last' | 'best_score' | 'human' | 'custom';
    handoffRules: Array<{
      fromAgent: string;
      toAgent: string;
      condition: string;
      payloadTransform?: Record<string, any>;
    }>;
    aggregationStrategy: 'concat' | 'merge' | 'vote' | 'best' | 'custom';
    customAggregationFn?: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  communication: {
    protocol: 'direct' | 'broadcast' | 'pubsub' | 'queue';
    messageFormat: 'json' | 'text' | 'structured';
    encryptionEnabled: boolean;
    compressionEnabled: boolean;
    retryPolicy: {
      maxRetries: number;
      backoffMs: number;
      backoffMultiplier: number;
    };
    deadLetterQueue: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    traceEnabled: boolean;
    metricsCollection: boolean;
    alerting: {
      onFailure: boolean;
      onTimeout: boolean;
      onConsensusFailure: boolean;
      webhookUrls: string[];
    };
    logging: {
      level: 'debug' | 'info' | 'warn' | 'error';
      retentionDays: number;
    };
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
      participantsSnapshot: Array<{
        agentId: string;
        role: AgentRole;
        config: Record<string, any>;
      }>;
    }>;
    rollbackVersion: string | null;
  };

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'execution_count' })
  executionCount: number;

  @Column({ type: 'int', default: 0, name: 'success_count' })
  successCount: number;

  @Column({ type: 'int', default: 0, name: 'failure_count' })
  failureCount: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'total_cost_usd' })
  totalCostUsd: number;

  @Column({ type: 'int', default: 0, name: 'average_execution_time_ms' })
  averageExecutionTimeMs: number;

  @Column({ type: Date, nullable: true, name: 'last_executed_at' })
  lastExecutedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => AiAgentCollaborationExecution, (execution) => execution.collaboration)
  executions: AiAgentCollaborationExecution[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_collaboration_executions')
@Index('IDX_ai_agent_collab_exec_collab_id', ['collaborationId'])
@Index('IDX_ai_agent_collab_exec_org_status', ['organizationId', 'status'])
@Index('IDX_ai_agent_collab_exec_created', ['createdAt'])
export class AiAgentCollaborationExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'collaboration_id', type: 'uuid' })
  collaborationId: string;

  @ManyToOne(() => AiAgentCollaboration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'collaboration_id' })
  collaboration: AiAgentCollaboration;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'triggered_by_id', type: 'uuid', nullable: true })
  triggeredById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({
    type: 'simple-enum',
    enum: CollaborationStatus,
    default: CollaborationStatus.ACTIVE,
  })
  status: CollaborationStatus;

  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  output: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  executionTrace: Array<{
    step: number;
    agentId: string;
    agentRole: AgentRole;
    messageType: MessageType;
    input: Record<string, any>;
    output: Record<string, any>;
    timestamp: string;
    durationMs: number;
    costUsd: number;
    tokenUsage: Record<string, number>;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'waiting';
    error?: string;
    metadata?: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  agentStates: Record<string, {
    status: 'idle' | 'running' | 'waiting' | 'completed' | 'failed';
    currentTask?: string;
    lastOutput?: Record<string, any>;
    messageQueue: Array<{
      fromAgent: string;
      type: MessageType;
      payload: Record<string, any>;
      timestamp: string;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  consensus: {
    required: boolean;
    achieved: boolean;
    votes: Array<{
      agentId: string;
      vote: 'approve' | 'reject' | 'abstain';
      reasoning: string;
      weight: number;
      timestamp: string;
    }>;
    finalDecision: 'approved' | 'rejected' | 'pending' | 'escalated';
    decisionTimestamp: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  conflictResolution: {
    conflicts: Array<{
      id: string;
      agents: string[];
      issue: string;
      proposedSolutions: Array<{
        agentId: string;
        solution: Record<string, any>;
        confidence: number;
      }>;
      resolution: 'auto' | 'human' | 'escalated';
      resolvedAt: string | null;
      resolvedBy: string | null;
    }>;
    escalatedToHuman: boolean;
    humanResolverId: string | null;
  };

  @Column({ type: 'int', default: 0, name: 'total_steps' })
  totalSteps: number;

  @Column({ type: 'int', default: 0, name: 'completed_steps' })
  completedSteps: number;

  @Column({ type: 'int', default: 0, name: 'failed_steps' })
  failedSteps: number;

  @Column({ type: 'int', default: 0, name: 'execution_time_ms' })
  executionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'total_cost_usd' })
  totalCostUsd: number;

  @Column({ type: 'simple-json', default: '{}', name: 'token_usage' })
  tokenUsage: Record<string, number>;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true, name: 'error_details' })
  errorDetails?: { message?: string; code?: string } | null;

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_agent_collaboration_messages')
@Index('IDX_ai_agent_collab_msg_exec_id', ['executionId'])
@Index('IDX_ai_agent_collab_msg_from_to', ['fromAgentId', 'toAgentId'])
@Index('IDX_ai_agent_collab_msg_type', ['messageType'])
export class AiAgentCollaborationMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'execution_id', type: 'uuid' })
  executionId: string;

  @ManyToOne(() => AiAgentCollaborationExecution, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'execution_id' })
  execution: AiAgentCollaborationExecution;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'from_agent_id', type: 'uuid' })
  fromAgentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_agent_id' })
  fromAgent: AiAgent;

  @Column({ name: 'to_agent_id', type: 'uuid', nullable: true })
  toAgentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_agent_id' })
  toAgent: AiAgent;

  @Column({
    type: 'simple-enum',
    enum: MessageType,
    default: MessageType.TASK,
  })
  messageType: MessageType;

  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'priority' })
  priority: number;

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlationId: string;

  @Column({ name: 'reply_to_id', type: 'uuid', nullable: true })
  replyToId: string;

  @Column({ name: 'delivered_at', type: 'timestamp', nullable: true })
  deliveredAt: Date;

  @Column({ name: 'read_at', type: 'timestamp', nullable: true })
  readAt: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('ai_agent_collaboration_templates')
@Index('IDX_ai_agent_collab_templates_org', ['organizationId'])
@Index('IDX_ai_agent_collab_templates_type', ['type'])
@Index('IDX_ai_agent_collab_templates_public', ['isPublic'])
export class AiAgentCollaborationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: CollaborationType,
  })
  type: CollaborationType;

  @Column({ type: 'simple-json', default: '[]' })
  participantTemplate: Array<{
    role: AgentRole;
    agentType: string;
    requiredCapabilities: string[];
    configTemplate: Record<string, any>;
    order?: number;
    weight?: number;
    dependencies?: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  orchestrationTemplate: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  communicationTemplate: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  monitoringTemplate: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  useCases: Array<{
    name: string;
    description: string;
    exampleInput: Record<string, any>;
    expectedOutput: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false, name: 'is_public' })
  isPublic: boolean;

  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({ type: 'int', default: 1, name: 'version' })
  version: number;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}