import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany } from 'typeorm';
import { ConnectorInstanceEntity } from './connector-instance.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataMappingEntity } from './data-mapping.entity';
import { IntegrationExecutionEntity } from './integration-execution.entity';

export enum FlowStatus {
  DRAFT = 'draft',
  VALIDATING = 'validating',
  VALID = 'valid',
  INVALID = 'invalid',
  DEPLOYING = 'deploying',
  ACTIVE = 'active',
  PAUSED = 'paused',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  ERROR = 'error',
  ARCHIVED = 'archived',
}

export enum FlowTriggerType {
  WEBHOOK = 'webhook',
  POLLING = 'polling',
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  MANUAL = 'manual',
  STREAMING = 'streaming',
  BATCH = 'batch',
}

@Entity('integration_flows')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'triggerType'])
@Index(['sourceInstanceId', 'status'])
@Index(['targetInstanceId', 'status'])
export class IntegrationFlowEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  sourceInstanceId: string;

  @ManyToOne(() => ConnectorInstanceEntity, instance => instance.sourceFlows, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sourceInstanceId' })
  sourceInstance: ConnectorInstanceEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  targetInstanceId: string;

  @ManyToOne(() => ConnectorInstanceEntity, instance => instance.targetFlows, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'targetInstanceId' })
  targetInstance: ConnectorInstanceEntity;

  @Column({
    type: 'enum',
    enum: FlowTriggerType,
    default: FlowTriggerType.POLLING,
  })
  triggerType: FlowTriggerType;

  @Column({ type: 'jsonb', nullable: true })
  triggerConfig: {
    // For webhook
    webhookPath?: string;
    webhookSecret?: string;
    allowedMethods?: string[];
    // For polling
    pollingIntervalMs?: number;
    pollQuery?: string;
    pollParameters?: Record<string, any>;
    // For scheduled
    cronExpression?: string;
    timezone?: string;
    // For event driven
    eventTypes?: string[];
    eventFilter?: string;
    // For streaming
    streamConfig?: {
      bufferSize: number;
      flushIntervalMs: number;
      checkpointing: boolean;
    };
    // For batch
    batchConfig?: {
      batchSize: number;
      maxParallelism: number;
      partitionKey: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  sourceConfig: {
    entity: string;
    operation: 'query' | 'trigger' | 'stream';
    filter?: string;
    fields?: string[];
    limit?: number;
    orderBy?: Array<{ field: string; direction: 'asc' | 'desc' }>;
    pagination?: {
      type: 'offset' | 'cursor' | 'page';
      pageSize: number;
    };
    incremental?: {
      enabled: boolean;
      timestampField: string;
      initialValue: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  targetConfig: {
    entity: string;
    operation: 'create' | 'update' | 'upsert' | 'delete' | 'bulk';
    conflictResolution?: 'error' | 'update' | 'ignore' | 'custom';
    idField?: string;
    batchSize?: number;
    transactional?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  transformations: Array<{
    id: string;
    name: string;
    type: string;
    config: Record<string, any>;
    order: number;
    enabled: boolean;
    inputSchema: Record<string, any>;
    outputSchema: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  dataMappings: Array<{
    id: string;
    mappingId: string;
    sourceFields: string[];
    targetFields: string[];
    transformation?: string;
    defaultValue?: any;
    required: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  errorHandling: {
    onError: 'stop' | 'continue' | 'retry' | 'dead_letter';
    maxRetries: number;
    retryDelayMs: number;
    backoffMultiplier: number;
    deadLetterQueue: {
      enabled: boolean;
      maxSize: number;
      retentionDays: number;
    };
    notifications: {
      onFailure: boolean;
      onSuccess: boolean;
      recipients: string[];
      channels: Array<'email' | 'slack' | 'webhook' | 'in_app'>;
    };
    circuitBreaker: {
      enabled: boolean;
      failureThreshold: number;
      successThreshold: number;
      timeoutMs: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    enabled: boolean;
    metricsIntervalMs: number;
    alerts: Array<{
      metric: string;
      condition: string;
      threshold: number;
      severity: 'info' | 'warning' | 'critical';
      recipients: string[];
    }>;
    logging: {
      level: 'debug' | 'info' | 'warn' | 'error';
      includePayload: boolean;
      includeHeaders: boolean;
      retentionDays: number;
    };
    tracing: {
      enabled: boolean;
      sampleRate: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  scheduling: {
    enabled: boolean;
    timezone: string;
    businessHoursOnly: boolean;
    businessHours: {
      start: string;
      end: string;
      days: number[];
      timezone: string;
    };
    blackoutPeriods: Array<{
      start: Date;
      end: Date;
      recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
    }>;
  };

  @Column({
    type: 'enum',
    enum: FlowStatus,
    default: FlowStatus.DRAFT,
  })
  @Index()
  status: FlowStatus;

  @Column({ type: 'jsonb', nullable: true })
  validationResult: {
    valid: boolean;
    errors: Array<{
      field: string;
      code: string;
      message: string;
      severity: 'error' | 'warning';
    }>;
    warnings: Array<{
      field: string;
      code: string;
      message: string;
    }>;
    validatedAt: Date;
    schemaVersion: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    totalRecordsProcessed: number;
    totalRecordsCreated: number;
    totalRecordsUpdated: number;
    totalRecordsDeleted: number;
    totalRecordsFailed: number;
    avgExecutionTimeMs: number;
    avgRecordsPerExecution: number;
    lastExecutionAt: Date | null;
    lastSuccessAt: Date | null;
    lastFailureAt: Date | null;
    consecutiveFailures: number;
    throughputPerSecond: number;
    errorRate: number;
    dataFreshnessMs: number;
  };

  @Column({ type: 'timestamp', nullable: true })
  deployedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'text', nullable: true })
  lastError: string;

  @Column({ type: 'jsonb', nullable: true })
  lastErrorDetails: Record<string, any>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => DataMappingEntity, mapping => mapping.flow)
  mappings: DataMappingEntity[];

  @OneToMany(() => IntegrationExecutionEntity, execution => execution.flow)
  executions: IntegrationExecutionEntity[];
}