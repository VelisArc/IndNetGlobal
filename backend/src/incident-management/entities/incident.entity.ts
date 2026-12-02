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
import { IncidentTimelineEvent } from './incident-timeline-event.entity';
import { IncidentActionItem } from './incident-action-item.entity';
import { IncidentCommunication } from './incident-communication.entity';

export enum IncidentSeverity {
  SEV1_CRITICAL = 'sev1_critical',
  SEV2_MAJOR = 'sev2_major',
  SEV3_MINOR = 'sev3_minor',
  SEV4_LOW = 'sev4_low',
}

export enum IncidentStatus {
  DETECTED = 'detected',
  TRIAGED = 'triaged',
  INVESTIGATING = 'investigating',
  IDENTIFIED = 'identified',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  RESOLVED = 'resolved',
  POST_MORTEM = 'post_mortem',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum IncidentSource {
  MONITORING_ALERT = 'monitoring_alert',
  USER_REPORT = 'user_report',
  AUTOMATED_DETECTION = 'automated_detection',
  SUPPORT_TICKET = 'support_ticket',
  DEPLOYMENT = 'deployment',
  EXTERNAL = 'external',
  MANUAL = 'manual',
}

@Entity('incidents')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['incidentNumber'], { unique: true })
@Index(['serviceId', 'status'])
@Index(['createdAt'])
export class Incident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  incidentNumber: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: IncidentSeverity, default: IncidentSeverity.SEV3_MINOR })
  severity: IncidentSeverity;

  @Column({ type: 'simple-enum', enum: IncidentStatus, default: IncidentStatus.DETECTED })
  status: IncidentStatus;

  @Column({ type: 'simple-enum', enum: IncidentSource, default: IncidentSource.MANUAL })
  source: IncidentSource;

  @Column({ length: 100, nullable: true })
  serviceId: string;

  @Column({ length: 255, nullable: true })
  serviceName: string;

  @Column({ type: 'uuid', nullable: true })
  commanderId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'commander_id' })
  commander: User;

  @Column({ type: 'uuid', nullable: true })
  reporterId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;

  @Column({ type: 'uuid', nullable: true })
  resolverId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolver_id' })
  resolver: User;

  @Column({ type: 'simple-json', default: '{}' })
  responders: Array<{
    userId: string;
    role: 'commander' | 'responder' | 'observer' | 'scribe';
    team: string;
    joinedAt: string;
    leftAt: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  impact: {
    affectedSystems: string[];
    affectedUsers: number;
    affectedOrganizations: number;
    businessImpact: 'none' | 'minor' | 'moderate' | 'major' | 'severe';
    revenueImpact: number | null;
    currency: string | null;
    customerFacing: boolean;
    dataLoss: boolean;
    securityBreach: boolean;
    complianceImpact: string[];
    geographicScope: string[];
    description: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  detection: {
    detectedAt: string;
    detectedBy: string;
    detectionMethod: string;
    alertId: string | null;
    alertName: string | null;
    signalSource: string | null;
    initialSignal: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    timeToDetectMinutes: number | null;
    timeToAcknowledgeMinutes: number | null;
    timeToMitigateMinutes: number | null;
    timeToResolveMinutes: number | null;
    totalDowntimeMinutes: number;
    errorBudgetBurned: number;
    affectedRequests: number;
    peakErrorRate: number;
    peakLatencyMs: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  timeline: Array<{
    timestamp: string;
    event: string;
    actor: string;
    details: Record<string, unknown>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  rootCause: {
    identified: boolean;
    category: string | null;
    description: string | null;
    contributingFactors: string[];
    contributingIncidents: string[];
    fiveWhys: string[];
    identifiedAt: string | null;
    identifiedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  resolution: {
    summary: string | null;
    mitigation: string | null;
    permanentFix: string | null;
    deployId: string | null;
    rollbackPerformed: boolean;
    verifiedAt: string | null;
    verifiedBy: string | null;
    monitoringPlan: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  postMortem: {
    required: boolean;
    status: 'not_started' | 'in_progress' | 'review' | 'published';
    documentUrl: string | null;
    publishedAt: string | null;
    lessonsLearned: string[];
    actionItemsCount: number;
    blameless: boolean;
    reviewer: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  communication: {
    statusPagePublished: boolean;
    statusPageUrl: string | null;
    internalNotified: boolean;
    customersNotified: boolean;
    notificationChannels: string[];
    lastUpdateAt: string | null;
    updateFrequencyMinutes: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  related: {
    relatedIncidents: string[];
    parentIncidentId: string | null;
    childIncidents: string[];
    relatedChanges: string[];
    relatedAlerts: string[];
    relatedTickets: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  acknowledgedAt: Date;

  @Column({ type: Date, nullable: true })
  mitigatedAt: Date;

  @Column({ type: Date, nullable: true })
  resolvedAt: Date;

  @Column({ type: Date, nullable: true })
  closedAt: Date;

  @OneToMany(() => IncidentTimelineEvent, (e) => e.incident)
  timelineEvents: IncidentTimelineEvent[];

  @OneToMany(() => IncidentActionItem, (a) => a.incident)
  actionItems: IncidentActionItem[];

  @OneToMany(() => IncidentCommunication, (c) => c.incident)
  communications: IncidentCommunication[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}