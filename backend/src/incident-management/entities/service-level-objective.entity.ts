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
import { ErrorBudgetSnapshot } from './error-budget-snapshot.entity';

export enum SLI_TYPE {
  AVAILABILITY = 'availability',
  LATENCY = 'latency',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  CORRECTNESS = 'correctness',
  DURABILITY = 'durability',
  FRESHNESS = 'freshness',
  CUSTOM = 'custom',
}

export enum SLOStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  BREACHED = 'breached',
  DEPRECATED = 'deprecated',
}

@Entity('service_level_objectives')
@Index(['organizationId', 'status'])
@Index(['serviceId', 'status'])
@Index(['key'], { unique: true })
export class ServiceLevelObjective {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 100, unique: true })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  serviceId: string;

  @Column({ length: 255 })
  serviceName: string;

  @Column({ type: 'simple-enum', enum: SLI_TYPE, default: SLI_TYPE.AVAILABILITY })
  sliType: SLI_TYPE;

  @Column({ type: 'simple-enum', enum: SLOStatus, default: SLOStatus.DRAFT })
  status: SLOStatus;

  @Column({ type: 'simple-json', default: '{}' })
  sli: {
    description: string;
    query: string;
    dataSource: string;
    namespace: string;
    goodEvents: string;
    totalEvents: string;
    aggregation: 'ratio' | 'average' | 'percentile' | 'count';
    percentile: number | null;
    unit: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  target: {
    value: number;
    operator: 'gte' | 'lte' | 'gt' | 'lt';
    window: 'rolling' | 'calendar';
    windowDays: number;
    timezone: string;
    calendarType: 'monthly' | 'quarterly' | 'annual' | 'custom';
  };

  @Column({ type: 'simple-json', default: '{}' })
  errorBudget: {
    policy: 'standard' | 'fast' | 'slow' | 'custom';
    totalBudget: number;
    consumed: number;
    remaining: number;
    remainingPercentage: number;
    burnRate: number;
    burnRateThreshold: number;
    alertThresholds: Array<{
      burnRate: number;
      windowMinutes: number;
      severity: 'warning' | 'critical';
      channels: string[];
    }>;
    resetPolicy: 'calendar' | 'rolling' | 'never';
  };

  @Column({ type: 'simple-json', default: '{}' })
  alerting: {
    enabled: boolean;
    channels: string[];
    onBurnRate: boolean;
    onBudgetExhaustion: boolean;
    onBudgetLow: { enabled: boolean; thresholdPercentage: number };
    escalation: Array<{ level: number; threshold: number; recipients: string[] }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  ownership: {
    team: string;
    ownerId: string | null;
    stakeholders: string[];
    escalationPolicy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  dependencies: {
    upstreamServices: string[];
    downstreamServices: string[];
    relatedSLOs: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @OneToMany(() => ErrorBudgetSnapshot, (s) => s.slo)
  snapshots: ErrorBudgetSnapshot[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}