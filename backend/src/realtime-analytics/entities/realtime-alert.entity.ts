import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum RealtimeAlertType {
  THRESHOLD = 'threshold',
  ANOMALY = 'anomaly',
  PATTERN_MATCH = 'pattern_match',
  RATE_OF_CHANGE = 'rate_of_change',
  MISSING_DATA = 'missing_data',
  DATA_QUALITY = 'data_quality',
  SLA_BREACH = 'sla_breach',
  CUSTOM = 'custom',
}

export enum RealtimeAlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum RealtimeAlertStatus {
  FIRING = 'firing',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  EXPIRED = 'expired',
}

@Entity('realtime_alerts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'alertType'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'createdAt'])
@Index(['organizationId', 'metricName'])
export class RealtimeAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 30 })
  alertType: RealtimeAlertType;

  @Column({ type: 'varchar', length: 20, default: 'warning' })
  severity: RealtimeAlertSeverity;

  @Column({ type: 'varchar', length: 20, default: 'firing' })
  status: RealtimeAlertStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  metricName: string;

  @Column({ type: 'simple-json', nullable: true })
  labels: Record<string, string>;

  @Column({ type: 'float', nullable: true })
  value: number;

  @Column({ type: 'float', nullable: true })
  threshold: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  condition: string;

  @Column({ type: 'simple-json', nullable: true })
  context: AlertContext;

  @Column({ type: 'simple-json', nullable: true })
  annotations: Record<string, string>;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @Column({ type: Date, nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ type: Date, nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'simple-json', nullable: true })
  runbook: RunbookReference;

  @Column({ type: 'int', default: 0 })
  fireCount: number;

  @Column({ type: 'float', nullable: true })
  avgResolutionTimeMs: number;

  @Column({ type: 'boolean', default: false })
  isFlapping: boolean;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  startsAt: Date;

  @Column({ type: Date, nullable: true })
  endsAt: Date;

  @Column({ type: 'uuid', nullable: true })
  streamId: string;

  @Column({ type: 'uuid', nullable: true })
  patternId: string;
}

export interface AlertContext {
  ruleId?: string;
  /** Anomaly-detection metadata (present on anomaly alerts). */
  algorithm?: string;
  score?: number;
  expectedValue?: number;
  deviation?: number;
  details?: Record<string, any>;
  ruleName?: string;
  query?: string;
  evaluationTime?: Date;
  seriesCount?: number;
  affectedSeries?: AffectedSeries[];
  dashboardUrl?: string;
  runbookUrl?: string;
  autoResolveAfter?: number;
}

export interface AffectedSeries {
  labels: Record<string, string>;
  value: number;
  timestamp: Date;
}

export interface RunbookReference {
  url?: string;
  title?: string;
  steps?: RunbookStep[];
  contacts?: ContactInfo[];
}

export interface RunbookStep {
  step: number;
  action: string;
  description: string;
  expectedResult: string;
  automationUrl?: string;
}

export interface ContactInfo {
  name: string;
  role: string;
  email?: string;
  phone?: string;
  slack?: string;
  availability?: string;
}