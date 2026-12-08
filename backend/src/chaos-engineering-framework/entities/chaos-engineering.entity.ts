import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum ExperimentType {
  NETWORK_LATENCY = 'network_latency',
  NETWORK_PARTITION = 'network_partition',
  NETWORK_PACKET_LOSS = 'network_packet_loss',
  NETWORK_BANDWIDTH = 'network_bandwidth',
  CPU_STRESS = 'cpu_stress',
  MEMORY_STRESS = 'memory_stress',
  DISK_STRESS = 'disk_stress',
  DISK_FILL = 'disk_fill',
  PROCESS_KILL = 'process_kill',
  PROCESS_CRASH = 'process_crash',
  DEPENDENCY_FAILURE = 'dependency_failure',
  DEPENDENCY_LATENCY = 'dependency_latency',
  DEPENDENCY_TIMEOUT = 'dependency_timeout',
  CLOCK_SKEW = 'clock_skew',
  DNS_FAILURE = 'dns_failure',
  CERTIFICATE_EXPIRY = 'certificate_expiry',
  CONFIGURATION_CHANGE = 'configuration_change',
  DATABASE_CONNECTION_FAILURE = 'database_connection_failure',
  DATABASE_SLOW_QUERY = 'database_slow_query',
  CACHE_FAILURE = 'cache_failure',
  MESSAGE_QUEUE_FAILURE = 'message_queue_failure',
  CUSTOM = 'custom',
}

export enum ExperimentStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ABORTED = 'aborted',
  ANALYZING = 'analyzing',
}

export enum BlastRadiusType {
  SINGLE_INSTANCE = 'single_instance',
  PERCENTAGE = 'percentage',
  REGION = 'region',
  SERVICE = 'service',
  CLUSTER = 'cluster',
  ALL = 'all',
}

export enum SafetyStatus {
  SAFE = 'safe',
  WARNING = 'warning',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown',
}

export enum SteadyStateStatus {
  MET = 'met',
  VIOLATED = 'violated',
  UNKNOWN = 'unknown',
}

@Entity('cef_experiments')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['type'])
@Index(['owner'])
export class ChaosExperimentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ExperimentType,
  })
  type: ExperimentType;

  @Column({
    type: 'enum',
    enum: ExperimentStatus,
    default: ExperimentStatus.DRAFT,
  })
  status: ExperimentStatus;

  @Column({ type: 'jsonb', nullable: true })
  hypothesis: {
    statement: string;
    steadyStateMetrics: Array<{
      name: string;
      query: string;
      threshold: number;
      operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
      description: string;
    }>;
    expectedBehavior: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  blastRadius: {
    type: BlastRadiusType;
    target: string; // service name, instance ID, region, etc;
    percentage?: number;
    instances?: string[];
    labels?: Record<string, string>;
    namespaces?: string[];
    clusters?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>; // Experiment-specific parameters

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    type: 'once' | 'recurring' | 'continuous';
    cronExpression?: string;
    startAt?: Date;
    endAt?: Date;
    timezone?: string;
    maxDurationMinutes?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  safety: {
    autoAbort: boolean;
    abortConditions: Array<{
      metric: string;
      threshold: number;
      operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
      durationSeconds: number;
    }>;
    maxImpactPercentage?: number;
    requireApproval: boolean;
    approvedBy?: string;
    approvedAt?: Date;
    rollbackPlan?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  steadyState: {
    durationMinutes: number;
    metrics: Array<{
      name: string;
      query: string;
      expectedValue: number;
      tolerance: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner: string;
    team?: string;
    tags?: string[];
    environment?: string;
    tier?: 'tier_0' | 'tier_1' | 'tier_2' | 'tier_3';
    businessImpact?: 'low' | 'medium' | 'high' | 'critical';
    complianceLabels?: string[];
    documentationUrl?: string;
    runbookUrl?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    steadyStateBefore: SteadyStateStatus;
    steadyStateAfter: SteadyStateStatus;
    steadyStateViolations: Array<{
      metric: string;
      expectedValue: number;
      actualValue: number;
      deviation: number;
      timestamp: Date;
    }>;
    hypothesisConfirmed: boolean;
    confidenceScore: number;
    observations: string[];
    metricsSnapshot: Record<string, any>;
    startedAt: Date;
    endedAt: Date;
    durationSeconds: number;
  };

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  endedAt: Date;

  @Column({ nullable: true })
  abortedAt: Date;

  @Column({ name: 'abortReason', nullable: true })
  abortReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => ExperimentRunEntity, (run) => run.experiment)
  runs: ExperimentRunEntity[];

  @OneToMany(() => ExperimentActionEntity, (action) => action.experiment)
  actions: ExperimentActionEntity[];
}

@Entity('cef_experiment_runs')
@Index(['experimentId', 'status'])
@Index(['experimentId', 'startedAt'])
export class ExperimentRunEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'experimentId' })
  experimentId: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'running', 'completed', 'failed', 'aborted', 'safety_aborted'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  triggeredBy: {
    type: 'manual' | 'scheduled' | 'api' | 'webhook' | 'ci_cd';
    userId?: string;
    pipelineId?: string;
    buildId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  blastRadiusSnapshot: {
    type: BlastRadiusType;
    target: string;
    affectedInstances: string[];
    affectedServices: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  parametersUsed: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  steadyStateBefore: {
    met: boolean;
    metrics: Record<string, { expected: number; actual: number; passed: boolean }>;
    checkedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  steadyStateAfter: {
    met: boolean;
    metrics: Record<string, { expected: number; actual: number; passed: boolean }>;
    checkedAt: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    hypothesisConfirmed: boolean;
    confidenceScore: number;
    observations: string[];
    metricsSnapshot: Record<string, any>;
    events: Array<{
      timestamp: Date;
      type: string;
      message: string;
      severity: 'info' | 'warning' | 'error' | 'critical';
      source: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  safetyEvents: Array<{
    timestamp: Date;
    condition: string;
    triggered: boolean;
    action: 'none' | 'warning' | 'abort';
    details: string;
  }>;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  endedAt: Date;

  @Column({ name: 'durationSeconds', nullable: true })
  durationSeconds: number;

  @Column({ nullable: true })
  abortedAt: Date;

  @Column({ name: 'abortReason', nullable: true })
  abortReason: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => ChaosExperimentEntity, (exp) => exp.runs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experimentId' })
  experiment: ChaosExperimentEntity;

  @OneToMany(() => ExperimentActionEntity, (action) => action.run)
  actions: ExperimentActionEntity[];
}

@Entity('cef_experiment_actions')
@Index(['experimentId', 'runId'])
@Index(['experimentId', 'status'])
export class ExperimentActionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'experimentId' })
  experimentId: string;

  @Column({ name: 'runId', nullable: true })
  runId: string;

  @Column({ length: 100 })
  actionType: string; // inject, verify, rollback, notify

  @Column({ length: 255 })
  target: string;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['pending', 'executing', 'completed', 'failed', 'skipped'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  result: {
    success: boolean;
    output?: string;
    error?: string;
    durationMs?: number;
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => ChaosExperimentEntity, (exp) => exp.actions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experimentId' })
  experiment: ChaosExperimentEntity;

  @ManyToOne(() => ExperimentRunEntity, (run) => run.actions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'runId' })
  run: ExperimentRunEntity;
}

@Entity('cef_game_days')
@Index(['name'], { unique: true })
@Index(['status'])
@Index(['scheduledAt'])
export class GameDayEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['planned', 'scheduled', 'in_progress', 'completed', 'cancelled'],
    default: 'planned',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  objectives: Array<{
    id: string;
    description: string;
    successCriteria: string;
    experimentIds: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  participants: Array<{
    userId: string;
    userName: string;
    role: 'facilitator' | 'observer' | 'engineer' | 'stakeholder';
    responsibilities: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    startAt: Date;
    endAt: Date;
    timezone: string;
    sessions: Array<{
      name: string;
      startTime: string;
      endTime: string;
      experimentIds: string[];
      facilitatorId: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    objectivesMet: number;
    objectivesTotal: number;
    experimentsRun: number;
    experimentsPassed: number;
    experimentsFailed: number;
    keyFindings: string[];
    actionItems: Array<{
      description: string;
      assignee: string;
      dueDate: Date;
      priority: 'low' | 'medium' | 'high' | 'critical';
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner: string;
    team?: string;
    tags?: string[];
    environment?: string;
    documentationUrl?: string;
  };

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => GameDayExperimentEntity, (gde) => gde.gameDay)
  experiments: GameDayExperimentEntity[];
}

@Entity('cef_game_day_experiments')
@Index(['gameDayId', 'experimentId'], { unique: true })
export class GameDayExperimentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'gameDayId' })
  gameDayId: string;

  @Column({ name: 'experimentId' })
  experimentId: string;

  @Column({ nullable: true })
  order: number;

  @Column({
    type: 'enum',
    enum: ['pending', 'scheduled', 'running', 'completed', 'skipped', 'failed'],
    default: 'pending',
  })
  status: string;

  @Column({ nullable: true })
  runId: string;

  @Column({ type: 'jsonb', nullable: true })
  results: {
    passed: boolean;
    observations: string[];
    actionItems: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @ManyToOne(() => GameDayEntity, (gd) => gd.experiments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gameDayId' })
  gameDay: GameDayEntity;

  @ManyToOne(() => ChaosExperimentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experimentId' })
  experiment: ChaosExperimentEntity;
}

@Entity('cef_chaos_targets')
@Index(['name'], { unique: true })
@Index(['type'])
@Index(['environment'])
export class ChaosTargetEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['kubernetes', 'vm', 'bare_metal', 'serverless', 'database', 'cache', 'message_queue', 'api_gateway', 'load_balancer', 'custom'],
  })
  type: string;

  @Column({ length: 100 })
  environment: string;

  @Column({ length: 100 })
  region: string;

  @Column({ length: 100, nullable: true })
  cluster: string;

  @Column({ length: 100, nullable: true })
  namespace: string;

  @Column({ type: 'jsonb', nullable: true })
  connection: {
    type: 'kubectl' | 'ssh' | 'aws' | 'gcp' | 'azure' | 'api' | 'custom';
    config: Record<string, any>;
    credentialsRef?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    networkLatency: boolean;
    networkPartition: boolean;
    packetLoss: boolean;
    bandwidthLimit: boolean;
    cpuStress: boolean;
    memoryStress: boolean;
    diskStress: boolean;
    diskFill: boolean;
    processKill: boolean;
    clockSkew: boolean;
    dnsFailure: boolean;
    customCommands: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    criticality?: 'low' | 'medium' | 'high' | 'critical';
    complianceLabels?: string[];
  };

  @Column({ nullable: true })
  lastHealthCheck: Date;

  @Column({ type: 'jsonb', nullable: true })
  healthStatus: {
    healthy: boolean;
    reachable: boolean;
    agentVersion?: string;
    lastError?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}

@Entity('cef_safety_policies')
@Index(['name'], { unique: true })
@Index(['environment'])
export class SafetyPolicyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  environment: string;

  @Column({ type: 'jsonb' })
  rules: Array<{
    id: string;
    name: string;
    condition: string; // PromQL or similar
    threshold: number;
    operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
    severity: 'warning' | 'critical';
    action: 'alert' | 'pause_experiment' | 'abort_experiment' | 'notify';
    durationSeconds: number;
    notificationChannels: string[];
  }>;

  @Column({ default: true })
  enabled: boolean;

  @Column({ default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}