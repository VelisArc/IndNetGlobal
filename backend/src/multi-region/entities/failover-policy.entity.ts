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

export enum FailoverType {
  AUTOMATIC = 'automatic',
  MANUAL = 'manual',
  SUPERVISED = 'supervised',
  PLANNED = 'planned',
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

export enum FailoverState {
  STANDBY = 'standby',
  TRIGGERED = 'triggered',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
  CANCELLED = 'cancelled',
}

export enum FailoverPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('failover_policies')
@Index(['sourceRegionId', 'targetRegionId'], { unique: true })
@Index(['enabled'])
@Index(['trigger'])
export class FailoverPolicy {
  @PrimaryColumn('uuid')
  id: string;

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

  @Column({ type: 'enum', enum: FailoverType, default: FailoverType.AUTOMATIC })
  type: FailoverType;

  @Column('boolean', { default: true })
  enabled: boolean;

  @Column('int', { default: 1 })
  priority: number;

  @Column({ type: 'enum', enum: FailoverTrigger, default: FailoverTrigger.HEALTH_CHECK_FAILURE })
  trigger: FailoverTrigger;

  @Column('jsonb', { nullable: true })
  triggerConfig: TriggerConfig;

  @Column('jsonb', { nullable: true })
  healthChecks: HealthCheckConfig[];

  @Column('jsonb', { nullable: true })
  failoverSteps: FailoverStep[];

  @Column('jsonb', { nullable: true })
  rollbackSteps: FailoverStep[];

  @Column('jsonb', { nullable: true })
  validation: ValidationConfig;

  @Column('jsonb', { nullable: true })
  notifications: NotificationConfig;

  @Column('jsonb', { nullable: true })
  dependencies: DependencyConfig[];

  @Column('jsonb', { nullable: true })
  exclusions: ExclusionConfig[];

  @Column('jsonb', { nullable: true })
  capacityRequirements: CapacityRequirement[];

  @Column('jsonb', { nullable: true })
  dnsConfig: DNSFailoverConfig;

  @Column('jsonb', { nullable: true })
  trafficShift: TrafficShiftConfig;

  @Column('jsonb', { nullable: true })
  dataSync: DataSyncConfig;

  @Column('jsonb', { nullable: true })
  rollbackConfig: RollbackConfig;

  @Column('jsonb', { nullable: true })
  approval: ApprovalConfig;

  @Column('jsonb', { nullable: true })
  dryRun: DryRunConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('boolean', { default: false })
  lastFailoverAutomatic: boolean;

  @Column('timestamp', { nullable: true })
  lastFailoverAt: Date;

  @Column('int', { default: 0 })
  failoverCount: number;

  @Column('int', { default: 0 })
  successCount: number;

  @Column('int', { default: 0 })
  failureCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TriggerConfig {
  healthCheckFailureThreshold: number;
  healthCheckFailureWindow: string;
  latencyThresholdMs: number;
  latencyWindow: string;
  errorRateThreshold: number;
  errorRateWindow: string;
  capacityThreshold: number;
  capacityWindow: string;
  customConditions: CustomCondition[];
  cooldownPeriod: string;
  maxFailoversPerWindow: number;
}

export interface ApprovalConfig {
  required: boolean;
  approverRoles?: string[];
  requiredApprovals?: number;
  timeoutMinutes?: number;
}

export interface DryRunConfig {
  enabled: boolean;
  lastRunAt?: string;
  lastResult?: 'passed' | 'failed';
  checks?: string[];
}

export interface CustomCondition {
  name: string;
  expression: string;
  severity: 'warning' | 'critical';
  enabled: boolean;
}

export interface HealthCheckConfig {
  name: string;
  type: 'http' | 'tcp' | 'grpc' | 'dns' | 'database' | 'cache' | 'custom';
  endpoint: string;
  interval: string;
  timeout: string;
  healthyThreshold: number;
  unhealthyThreshold: number;
  expectedResponse?: string;
  headers: Record<string, string>;
  method: string;
  followRedirects: boolean;
  insecureSkipVerify: boolean;
  expectedStatusCodes: number[];
}

export interface FailoverStep {
  id: string;
  name: string;
  type: 'dns_update' | 'traffic_shift' | 'service_start' | 'service_stop' | 'data_sync' | 'dns_failover' | 'load_balancer_update' | 'capacity_scale' | 'notification' | 'validation' | 'custom_script';
  order: number;
  timeout: string;
  retryPolicy: RetryPolicy;
  rollbackOnFailure: boolean;
  parameters: Record<string, any>;
  condition?: string;
  runInParallel: boolean;
  dependsOn: string[];
}

export interface RetryPolicy {
  maxAttempts: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

export interface ValidationConfig {
  preFailoverChecks: ValidationCheck[];
  postFailoverChecks: ValidationCheck[];
  continuousValidation: boolean;
  validationInterval: string;
  failureAction: 'pause' | 'rollback' | 'alert' | 'continue';
}

export interface ValidationCheck {
  id: string;
  name: string;
  type: 'health' | 'connectivity' | 'data_integrity' | 'performance' | 'capacity' | 'custom';
  command: string;
  expectedResult?: string;
  timeout: string;
  critical: boolean;
  runInParallel: boolean;
}

export interface NotificationConfig {
  channels: NotificationChannel[];
  onTrigger: boolean;
  onStart: boolean;
  onComplete: boolean;
  onFailure: boolean;
  onRollback: boolean;
  templates: NotificationTemplate[];
}

export interface NotificationChannel {
  type: 'email' | 'slack' | 'teams' | 'webhook' | 'pagerduty' | 'opsgenie' | 'sms' | 'voice';
  config: Record<string, any>;
  severityFilter: ('info' | 'warning' | 'critical')[];
}

export interface NotificationTemplate {
  event: 'triggered' | 'started' | 'completed' | 'failed' | 'rolled_back' | 'cancelled';
  subject: string;
  body: string;
  variables: Record<string, string>;
}

export interface DependencyConfig {
  serviceId: string;
  serviceName: string;
  type: 'hard' | 'soft';
  failoverWith: boolean;
  validateHealth: boolean;
}

export interface ExclusionConfig {
  entityType: string;
  entityIds: string[];
  reason: string;
  permanent: boolean;
}

export interface CapacityRequirement {
  resourceType: 'cpu' | 'memory' | 'storage' | 'network' | 'gpu' | 'custom';
  minimum: number;
  unit: string;
  bufferPercentage: number;
  sourceRegion: boolean;
  targetRegion: boolean;
}

export interface DNSFailoverConfig {
  enabled: boolean;
  provider: 'route53' | 'cloudflare' | 'google' | 'azure' | 'ns1' | 'custom';
  hostedZoneId: string;
  recordSets: DNSRecordSet[];
  healthCheckId: string;
  ttl: number;
  evaluateTargetHealth: boolean;
  failoverType: 'active-passive' | 'active-active' | 'weighted' | 'latency' | 'geolocation';
}

export interface DNSRecordSet {
  name: string;
  type: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'SRV';
  records: DNSRecord[];
  ttl: number;
  region: string;
  weight?: number;
  setIdentifier: string;
  healthCheckId?: string;
  failover?: 'PRIMARY' | 'SECONDARY';
}

export interface DNSRecord {
  value: string;
  weight?: number;
  region: string;
}

export interface TrafficShiftConfig {
  strategy: 'immediate' | 'gradual' | 'canary' | 'blue_green' | 'weighted';
  steps: TrafficShiftStep[];
  rollbackOnError: boolean;
  errorThreshold: number;
  validationChecks: ValidationCheck[];
}

export interface TrafficShiftStep {
  percentage: number;
  duration: string;
  metrics: TrafficMetric[];
  autoAdvance: boolean;
}

export interface TrafficMetric {
  name: string;
  threshold: number;
  operator: 'greater_than' | 'less_than' | 'equals';
  action: 'pause' | 'rollback' | 'continue';
}

export interface DataSyncConfig {
  mode: 'full' | 'incremental' | 'cdc' | 'snapshot';
  tables: string[];
  excludeTables: string[];
  transformations: DataTransform[];
  validation: DataValidationConfig;
  conflictResolution: 'source_wins' | 'target_wins' | 'timestamp' | 'custom';
  batchSize: number;
  parallelism: number;
  compression: boolean;
  encryption: boolean;
}

export interface DataTransform {
  table: string;
  operation: 'copy' | 'filter' | 'transform' | 'mask' | 'enrich';
  rule: string;
  targetTable?: string;
}

export interface DataValidationConfig {
  enabled: boolean;
  checks: ('row_count' | 'checksum' | 'schema' | 'null_check' | 'range' | 'custom')[];
  sampleRate: number;
  failureAction: 'pause' | 'rollback' | 'alert';
}

export interface RollbackConfig {
  enabled: boolean;
  automatic: boolean;
  triggers: RollbackTrigger[];
  steps: FailoverStep[];
  timeout: string;
  maxRollbacks: number;
  cooldownPeriod: string;
  notificationChannels: string[];
}

export interface RollbackTrigger {
  metric: string;
  condition: 'greater_than' | 'less_than' | 'equals' | 'not_equals';
  threshold: number;
  duration: string;
  consecutiveFailures: number;
}
