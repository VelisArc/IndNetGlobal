import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { StreamEntity } from './stream.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AlertSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  PENDING = 'pending',
  FIRING = 'firing',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  EXPIRED = 'expired',
}

@Entity('realtime_stream_alerts')
@Index(['streamId', 'status'])
@Index(['streamId', 'severity'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['firedAt'])
export class StreamAlertEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  streamId: string;

  @ManyToOne(() => StreamEntity, stream => stream.alerts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'streamId' })
  stream: StreamEntity;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.MEDIUM,
  })
  @Index()
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.PENDING,
  })
  @Index()
  status: AlertStatus;

  @Column({ type: 'jsonb', nullable: true })
  condition: {
    type: 'threshold' | 'rate_of_change' | 'anomaly' | 'pattern' | 'absence' | 'custom';
    metric: string;
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'not_between';
    threshold: number | [number, number];
    window?: {
      type: 'tumbling' | 'sliding' | 'session';
      duration: string;
    };
    groupBy?: string[];
    filter?: string;
    evaluationIntervalMs: number;
    consecutiveTriggers: number;
    resetCondition?: string;
    patternId?: string;
    matchId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  notification: {
    channels: Array<'email' | 'slack' | 'webhook' | 'pagerduty' | 'sms' | 'push' | 'in_app'>;
    recipients: string[];
    template: string;
    includeContext: boolean;
    includeRunbook: boolean;
    runbookUrl: string;
    deduplicationKey: string;
    deduplicationIntervalMs: number;
    escalationPolicy: {
      enabled: boolean;
      levels: Array<{
        delayMs: number;
        channels: string[];
        recipients: string[];
      }>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  context: {
    streamName: string;
    streamType: string;
    metricValue: number;
    thresholdValue: number;
    dimensionValues: Record<string, any>;
    relatedEvents: string[];
    affectedEntities: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  runbook: {
    title: string;
    steps: Array<{
      order: number;
      action: string;
      description: string;
      automated: boolean;
      script: string;
      expectedOutcome: string;
    }>;
    links: Array<{
      name: string;
      url: string;
    }>;
  };

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  firedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  acknowledgedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledgedById' })
  acknowledgedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  resolvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolvedById' })
  resolvedBy: User;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  fireCount: number;

  @Column({ type: 'int', default: 0 })
  acknowledgementCount: number;

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    avgTimeToAcknowledgeMs: number;
    avgTimeToResolveMs: number;
    mttrMs: number;
    falsePositiveRate: number;
    noiseScore: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  suppression: {
    enabled: boolean;
    rules: Array<{
      id: string;
      condition: string;
      durationMs: number;
      createdBy: string;
      createdAt: Date;
    }>;
    activeSuppressions: string[];
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}