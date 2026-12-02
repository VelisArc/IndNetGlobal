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
import { AiAgentInstallation } from './ai-agent-installation.entity';
import { AiAgentVersion } from './ai-agent-version.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ExecutionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
  RETRYING = 'retrying',
}

export enum ExecutionTrigger {
  MANUAL = 'manual',
  SCHEDULE = 'schedule',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  API = 'api',
  CHAIN = 'chain',
  AUTOMATION = 'automation',
}

@Entity('ai_agent_executions')
@Index(['installationId', 'status'])
@Index(['versionId', 'status'])
@Index(['organizationId', 'status'])
@Index(['triggeredBy', 'status'])
@Index(['status', 'createdAt'])
@Index(['correlationId'])
@Index(['parentExecutionId'])
export class AiAgentExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: ExecutionStatus,
    default: ExecutionStatus.PENDING,
  })
  status: ExecutionStatus;

  @Column({
    type: 'simple-enum',
    enum: ExecutionTrigger,
    default: ExecutionTrigger.MANUAL,
  })
  trigger: ExecutionTrigger;

  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  context: {
    conversationId?: string;
    sessionId?: string;
    traceId?: string;
    spanId?: string;
    parentExecutionId?: string;
    rootExecutionId?: string;
    chainId?: string;
    stepIndex?: number;
    totalSteps?: number;
    variables: Record<string, any>;
    secrets: string[];
    environmentVariables: Record<string, string>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ nullable: true })
  installationId: string;

  @ManyToOne(() => AiAgentInstallation, (installation) => installation.executions, {
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'installation_id' })
  installation: AiAgentInstallation;

  @Column({ nullable: true })
  versionId: string;

  @ManyToOne(() => AiAgentVersion)
  @JoinColumn({ name: 'version_id' })
  version: AiAgentVersion;

  @Column({ nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  triggeredBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by' })
  triggerUser: User;

  @Column({ nullable: true })
  correlationId: string;

  @Column({ nullable: true })
  parentExecutionId: string;

  @ManyToOne(() => AiAgentExecution)
  @JoinColumn({ name: 'parent_execution_id' })
  parentExecution: AiAgentExecution;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    startTime: Date;
    endTime?: Date;
    duration: number;
    cpuTime: number;
    memoryPeak: number;
    memoryAverage: number;
    networkIn: number;
    networkOut: number;
    diskRead: number;
    diskWrite: number;
    gpuTime?: number;
    gpuMemoryPeak?: number;
    tokensUsed?: {
      prompt: number;
      completion: number;
      total: number;
    };
    apiCalls: number;
    cacheHits: number;
    cacheMisses: number;
    cost: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  steps: Array<{
    id: string;
    name: string;
    type: 'llm' | 'tool' | 'function' | 'api' | 'database' | 'custom';
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
    startTime: Date;
    endTime?: Date;
    duration: number;
    input: Record<string, any>;
    output?: Record<string, any>;
    error?: {
      code: string;
      message: string;
      stack?: string;
      recoverable: boolean;
    };
    retryCount: number;
    tokensUsed?: {
      prompt: number;
      completion: number;
      total: number;
    };
    cost: number;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  events: Array<{
    id: string;
    type: string;
    timestamp: Date;
    payload: Record<string, any>;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  logs: Array<{
    level: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
    timestamp: Date;
    message: string;
    context: Record<string, any>;
    traceId?: string;
    spanId?: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  error: {
    code: string;
    message: string;
    stack?: string;
    recoverable: boolean;
    retryCount: number;
    lastRetryAt?: Date;
    details: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  retryPolicy: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelay: number;
    maxDelay: number;
    retryableErrors: string[];
    nonRetryableErrors: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  checkpoint: {
    enabled: boolean;
    interval: number;
    lastCheckpointAt?: Date;
    checkpointData?: Record<string, any>;
    resumeFromCheckpoint?: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  streaming: {
    enabled: boolean;
    chunks: Array<{
      index: number;
      timestamp: Date;
      data: Record<string, any>;
      isFinal: boolean;
    }>;
    totalChunks: number;
    bytesTransferred: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  artifacts: Array<{
    id: string;
    name: string;
    type: 'file' | 'image' | 'document' | 'code' | 'data' | 'model' | 'log';
    mimeType: string;
    size: number;
    url: string;
    checksum: string;
    metadata: Record<string, any>;
    createdAt: Date;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  feedback: {
    rating?: number;
    helpful?: boolean;
    comment?: string;
    tags: string[];
    submittedBy?: string;
    submittedAt?: Date;
  };

  @Column({ type: 'simple-json', default: '{}' })
  billing: {
    computeCost: number;
    tokenCost: number;
    storageCost: number;
    networkCost: number;
    totalCost: number;
    currency: string;
    billed: boolean;
    billedAt?: Date;
    invoiceId?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}