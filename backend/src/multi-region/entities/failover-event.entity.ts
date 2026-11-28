import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Region } from './region.entity';
import { FailoverPolicy } from './failover-policy.entity';

export enum FailoverEventStatus {
  TRIGGERED = 'triggered',
  STARTED = 'started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLING_BACK = 'rolling_back',
  ROLLED_BACK = 'rolled_back',
  CANCELLED = 'cancelled',
  PAUSED = 'paused',
}

export enum FailoverEventType {
  AUTOMATIC = 'automatic',
  MANUAL = 'manual',
  PLANNED = 'planned',
  EMERGENCY = 'emergency',
  TEST = 'test',
  DRILL = 'drill',
}

export enum FailoverTrigger {
  HEALTH_CHECK_FAILURE = 'health_check_failure',
  LATENCY_THRESHOLD = 'latency_threshold',
  ERROR_RATE_THRESHOLD = 'error_rate_threshold',
  CAPACITY_EXHAUSTED = 'capacity_exhausted',
  NETWORK_PARTITION = 'network_partition',
  DATA_CENTER_OUTAGE = 'data_center_outage',
  MAINTENANCE_WINDOW = 'maintenance_window',
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  CUSTOM = 'custom',
}

@Entity('failover_events')
@Index(['policyId', 'status'])
@Index(['sourceRegionId', 'targetRegionId'])
@Index(['startedAt'])
@Index(['triggeredBy'])
export class FailoverEvent {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  policyId: string;

  @ManyToOne(() => FailoverPolicy)
  @JoinColumn({ name: 'policyId' })
  policy: FailoverPolicy;

  @Column('uuid')
  sourceRegionId: string;

  @ManyToOne(() => Region)
  @JoinColumn({ name: 'sourceRegionId' })
  sourceRegion: Region;

  @Column('uuid')
  targetRegionId: string;

  @ManyToOne(() => Region)
  @JoinColumn({ name: 'targetRegionId' })
  targetRegion: Region;

  @Column({ type: 'enum', enum: FailoverEventType })
  type: FailoverEventType;

  @Column({ type: 'enum', enum: FailoverTrigger })
  trigger: FailoverTrigger;

  @Column({ type: 'enum', enum: FailoverEventStatus, default: 'triggered' })
  status: string;

  @Column('jsonb', { nullable: true })
  triggerDetails: TriggerDetails;

  @Column('jsonb', { nullable: true })
  healthCheckResults: HealthCheckResult[];

  @Column('jsonb', { nullable: true })
  executedSteps: ExecutedStep[];

  @Column('jsonb', { nullable: true })
  validationResults: ValidationResult[];

  @Column('jsonb', { nullable: true })
  metrics: EventMetrics;

  @Column('jsonb', { nullable: true })
  errors: EventError[];

  @Column('jsonb', { nullable: true })
  warnings: EventWarning[];

  @Column('jsonb', { nullable: true })
  rollbackDetails: RollbackDetails;

  @Column('timestamp', { nullable: true })
  startedAt: Date;

  @Column('timestamp', { nullable: true })
  completedAt: Date;

  @Column('bigint', { default: 0 })
  durationMs: string;

  @Column('uuid', { nullable: true })
  triggeredBy: string;

  @Column('uuid', { nullable: true })
  approvedBy: string;

  @Column('timestamp', { nullable: true })
  approvedAt: Date;

  @Column('jsonb', { nullable: true })
  approvalDetails: ApprovalDetails;

  @Column('jsonb', { nullable: true })
  notificationsSent: NotificationSent[];

  @Column('jsonb', { nullable: true })
  affectedServices: AffectedService[];

  @Column('jsonb', { nullable: true })
  affectedUsers: AffectedUser[];

  @Column('jsonb', { nullable: true })
  dataLoss: DataLossAssessment;

  @Column('jsonb', { nullable: true })
  downtime: DowntimeAssessment;

  @Column('jsonb', { nullable: true })
  costImpact: CostImpactAssessment;

  @Column('jsonb', { nullable: true })
  lessonsLearned: LessonLearned[];

  @Column('jsonb', { nullable: true })
  actionItems: ActionItem[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TriggerDetails {
  triggerType: string;
  threshold: number;
  actualValue: number;
  window: string;
  healthCheckId?: string;
  customCondition?: string;
  triggeredBy: string;
  source: 'monitoring' | 'manual' | 'scheduled' | 'webhook' | 'api';
}

export interface HealthCheckResult {
  checkId: string;
  checkName: string;
  type: string;
  endpoint: string;
  healthy: boolean;
  latencyMs: number;
  statusCode?: number;
  responseTime: number;
  error?: string;
  timestamp: Date;
  details: Record<string, any>;
}

export interface ExecutedStep {
  stepId: string;
  stepName: string;
  type: string;
  order: number;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'rolled_back';
  startedAt: Date;
  completedAt?: Date;
  durationMs: number;
  attempts: number;
  output?: any;
  error?: string;
  rolledBack: boolean;
  rollbackAt?: Date;
  rollbackError?: string;
}

export interface ValidationResult {
  checkId: string;
  checkName: string;
  type: string;
  passed: boolean;
  value: any;
  expected: any;
  threshold?: number;
  operator?: string;
  durationMs: number;
  error?: string;
  timestamp: Date;
  critical: boolean;
}

export interface EventMetrics {
  totalDurationMs: number;
  dnsUpdateDurationMs: number;
  trafficShiftDurationMs: number;
  dataSyncDurationMs: number;
  validationDurationMs: number;
  totalDataSyncedBytes: number;
  recordsSynced: number;
  recordsFailed: number;
  peakLatencyMs: number;
  averageLatencyMs: number;
  errorRate: number;
  throughputMbps: number;
  cpuUtilization: number;
  memoryUtilization: number;
  networkUtilization: number;
}

export interface EventError {
  code: string;
  message: string;
  stepId?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  recoverable: boolean;
  retryAttempted: boolean;
  retryCount: number;
  timestamp: Date;
  context: Record<string, any>;
}

export interface EventWarning {
  code: string;
  message: string;
  stepId?: string;
  severity: 'low' | 'medium' | 'high';
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;}

export interface RollbackDetails {
  rollbackTriggered: boolean;
  rollbackReason: string;
  rollbackTriggeredBy: string;
  rollbackTriggeredAt: Date;
  rollbackCompletedAt?: Date;
  rollbackDurationMs?: number;
  rollbackSteps: RolledBackStep[];
  rollbackSuccess: boolean;
  rollbackErrors?: string[];
  dataLoss?: DataLossAssessment;
  downtime?: DowntimeAssessment;
  partialRollback?: boolean;
  manualInterventionRequired?: boolean;
}

export interface RolledBackStep {
  stepId: string;
  stepName: string;
  rolledBackAt: Date;
  durationMs?: number;
  success: boolean;
  error?: string;
}

export interface ApprovalDetails {
  required: boolean;
  approvers: string[];
  approvedBy: string[];
  rejectedBy: string[];
  approvalThreshold: number;
  approvalDeadline?: Date;
  autoApprove: boolean;
  escalationLevel: number;
}

export interface NotificationSent {
  channel: string;
  recipient: string;
  subject: string;
  sentAt: Date;
  delivered: boolean;
  deliveryError?: string;
  messageId?: string;
}

export interface AffectedService {
  serviceId: string;
  serviceName: string;
  impact: 'none' | 'degraded' | 'partial_outage' | 'full_outage';
  estimatedUsersAffected: number;
  estimatedRevenueImpact: number;
  recoveryTimeEstimate: string;
  dependencies: string[];
}

export interface AffectedUser {
  userId: string;
  userType: 'customer' | 'partner' | 'employee' | 'api_consumer';
  impactLevel: 'none' | 'minimal' | 'moderate' | 'severe';
  region: string;
  lastActiveAt: Date;
}

export interface DataLossAssessment {
  estimatedRecordsLost: number;
  estimatedDataSizeBytes: number;
  affectedTables: string[];
  recoveryPossible: boolean;
  estimatedRecoveryTime: string;
  backupAvailable: boolean;
  lastBackupAt: Date;
  backupLocation: string;
  pointInTimeRecovery: boolean;
  rpoAchieved: boolean;
  rpoTargetSeconds: number;
  rpoActualSeconds: number;
}

export interface DowntimeAssessment {
  totalDowntimeMs: number;
  plannedDowntimeMs: number;
  unplannedDowntimeMs: number;
  availabilityPercentage: number;
  slaTargetPercentage: number;
  slaBreach: boolean;
  affectedRegions: string[];
  peakConcurrentUsersAffected: number;
}

export interface CostImpactAssessment {
  estimatedRevenueLoss: number;
  estimatedOperationalCost: number;
  estimatedRecoveryCost: number;
  currency: string;
  breakdown: CostBreakdown[];
}

export interface CostBreakdown {
  category: 'revenue_loss' | 'operational' | 'recovery' | 'penalty' | 'other';
  amount: number;
  description: string;
}

export interface LessonLearned {
  id: string;
  category: 'technical' | 'process' | 'communication' | 'monitoring' | 'capacity' | 'security' | 'other';
  title: string;
  description: string;
  impact: 'low' | 'medium' | 'high' | 'critical';
  recommendation: string;
  owner: string;
  dueDate?: Date;
  status: 'open' | 'in_progress' | 'implemented' | 'deferred';
}

export interface ActionItem {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  assignee: string;
  dueDate: Date;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  relatedEventId: string;
  tags: string[];
}
