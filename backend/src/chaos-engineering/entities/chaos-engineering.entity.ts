import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum ChaosExperimentType {
  NETWORK_LATENCY = 'network_latency',
  NETWORK_PARTITION = 'network_partition',
  NETWORK_LOSS = 'network_loss',
  NETWORK_CORRUPTION = 'network_corruption',
  CPU_STRESS = 'cpu_stress',
  MEMORY_STRESS = 'memory_stress',
  DISK_STRESS = 'disk_stress',
  DISK_FILL = 'disk_fill',
  PROCESS_KILL = 'process_kill',
  CONTAINER_KILL = 'container_kill',
  POD_KILL = 'pod_kill',
  NODE_DRAIN = 'node_drain',
  NODE_REBOOT = 'node_reboot',
  CLOCK_SKEW = 'clock_skew',
  DNS_FAILURE = 'dns_failure',
  DEPENDENCY_FAILURE = 'dependency_failure',
  API_ERROR_INJECTION = 'api_error_injection',
  API_LATENCY_INJECTION = 'api_latency_injection',
  DATABASE_CONNECTION_FAILURE = 'database_connection_failure',
  DATABASE_LATENCY = 'database_latency',
  CACHE_FAILURE = 'cache_failure',
  MESSAGE_QUEUE_FAILURE = 'message_queue_failure',
  CUSTOM = 'custom',
}

export enum ChaosExperimentStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ABORTED = 'aborted',
  ARCHIVED = 'archived',
}

export enum ChaosTargetType {
  SERVICE = 'service',
  POD = 'pod',
  NODE = 'node',
  NAMESPACE = 'namespace',
  DEPLOYMENT = 'deployment',
  STATEFULSET = 'statefulset',
  DAEMONSET = 'daemonset',
  DATABASE = 'database',
  CACHE = 'cache',
  MESSAGE_QUEUE = 'message_queue',
  EXTERNAL_API = 'external_api',
  LOAD_BALANCER = 'load_balancer',
  NETWORK = 'network',
  CUSTOM = 'custom',
}

export enum ChaosSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum GameDayStatus {
  PLANNING = 'planning',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum GameDayPhase {
  PREPARATION = 'preparation',
  EXECUTION = 'execution',
  OBSERVATION = 'observation',
  ANALYSIS = 'analysis',
  RETROSPECTIVE = 'retrospective',
}

@Entity('chaos_experiments')
@Index(['organizationId', 'status'])
@Index(['experimentType', 'status'])
@Index(['targetType', 'targetId'])
@Index(['createdAt'])
export class ChaosExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ChaosExperimentType,
  })
  experimentType: ChaosExperimentType;

  @Column({
    type: 'enum',
    enum: ChaosExperimentStatus,
    default: ChaosExperimentStatus.DRAFT,
  })
  status: ChaosExperimentStatus;

  @Column({
    type: 'enum',
    enum: ChaosTargetType,
  })
  targetType: ChaosTargetType;

  @Column({ type: 'varchar', length: 255 })
  targetId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  targetName: string;

  @Column({ type: 'jsonb', nullable: true })
  targetSelector: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  blastRadius: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ChaosSeverity,
    default: ChaosSeverity.MEDIUM,
  })
  severity: ChaosSeverity;

  @Column({ type: 'boolean', default: false })
  isAutomated: boolean;

  @Column({ type: 'boolean', default: true })
  requiresApproval: boolean;

  @Column({ type: 'boolean', default: false })
  isRecurring: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cronSchedule: string;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  steadyStateHypothesis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rollbackConditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  observations: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'text', nullable: true })
  approvalNotes: string;

  @Column({ type: 'uuid', nullable: true })
  gameDayId: string;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @Column({ type: 'int', default: 0 })
  successCount: number;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ChaosExperimentRun, (run) => run.experiment)
  runs: ChaosExperimentRun[];
}

@Entity('chaos_experiment_runs')
@Index(['experimentId', 'status'])
@Index(['organizationId', 'status'])
@Index(['startedAt'])
export class ChaosExperimentRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => ChaosExperiment, (experiment) => experiment.runs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experiment_id' })
  experiment: ChaosExperiment;

  @Column({
    type: 'enum',
    enum: ChaosExperimentStatus,
    default: ChaosExperimentStatus.RUNNING,
  })
  status: ChaosExperimentStatus;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  observations: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  triggeredBy: string;

  @Column({ type: 'boolean', default: false })
  isManualTrigger: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_game_days')
@Index(['organizationId', 'status'])
@Index(['scheduledAt'])
export class ChaosGameDay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: GameDayStatus,
    default: GameDayStatus.PLANNING,
  })
  status: GameDayStatus;

  @Column({
    type: 'enum',
    enum: GameDayPhase,
    default: GameDayPhase.PREPARATION,
  })
  currentPhase: GameDayPhase;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  objectives: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  scenarios: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  participants: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  runbook: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  actionItems: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  retrospective: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  facilitatorId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_game_day_experiments')
@Index(['gameDayId', 'experimentId'])
export class ChaosGameDayExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gameDayId: string;

  @ManyToOne(() => ChaosGameDay, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'game_day_id' })
  gameDay: ChaosGameDay;

  @Column({ type: 'uuid' })
  experimentId: string;

  @ManyToOne(() => ChaosExperiment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'experiment_id' })
  experiment: ChaosExperiment;

  @Column({ type: 'int', default: 0 })
  sequenceOrder: number;

  @Column({ type: 'jsonb', nullable: true })
  customParameters: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({
    type: 'enum',
    enum: ChaosExperimentStatus,
    default: ChaosExperimentStatus.SCHEDULED,
  })
  status: ChaosExperimentStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_environments')
@Index(['organizationId', 'name'])
@Index(['organizationId', 'isActive'])
export class ChaosEnvironment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  type: string;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  targets: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  safetyRules: Record<string, any>[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isProduction: boolean;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_safety_rules')
@Index(['organizationId', 'environmentId'])
@Index(['ruleType'])
export class ChaosSafetyRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  ruleType: string;

  @Column({ type: 'jsonb' })
  condition: Record<string, any>;

  @Column({ type: 'jsonb' })
  action: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isEnabled: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  environmentId: string;

  @ManyToOne(() => ChaosEnvironment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'environment_id' })
  environment: ChaosEnvironment;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_metrics')
@Index(['experimentRunId', 'timestamp'])
@Index(['metricName', 'timestamp'])
export class ChaosMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  experimentRunId: string;

  @Column({ type: 'varchar', length: 100 })
  metricName: string;

  @Column({ type: 'varchar', length: 50 })
  metricType: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  value: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit: string;

  @Column({ type: 'jsonb', nullable: true })
  labels: Record<string, any>;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('chaos_blast_radius_analysis')
@Index(['organizationId', 'targetType'])
@Index(['experimentId'])
export class ChaosBlastRadiusAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  experimentId: string;

  @Column({ type: 'varchar', length: 100 })
  targetType: string;

  @Column({ type: 'varchar', length: 255 })
  targetId: string;

  @Column({ type: 'jsonb' })
  affectedServices: Record<string, any>[];

  @Column({ type: 'jsonb' })
  affectedDependencies: Record<string, any>[];

  @Column({ type: 'jsonb' })
  estimatedImpact: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mitigationStrategies: Record<string, any>[];

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  analyzedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('chaos_reliability_score')
@Index(['organizationId', 'serviceId', 'date'])
@Index(['date'])
export class ChaosReliabilityScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255, nullable: true })
  serviceId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  serviceName: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  availabilityScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  latencyScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  errorRateScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  throughputScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  overallScore: number;

  @Column({ type: 'int', default: 0 })
  experimentsRun: number;

  @Column({ type: 'int', default: 0 })
  experimentsPassed: number;

  @Column({ type: 'int', default: 0 })
  experimentsFailed: number;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}