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
import { Risk } from './risk.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum IndicatorType {
  KRI = 'kri',           // Key Risk Indicator
  KPI = 'kpi',           // Key Performance Indicator
  KCI = 'kci',           // Key Control Indicator
  EWI = 'ewi',           // Early Warning Indicator
  LAGGING = 'lagging',   // Lagging Indicator
  LEADING = 'leading',   // Leading Indicator
}

export enum IndicatorFrequency {
  REAL_TIME = 'real_time',
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  AD_HOC = 'ad_hoc',
}

export enum IndicatorTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DETERIORATING = 'deteriorating',
  VOLATILE = 'volatile',
}

export enum IndicatorStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  UNDER_REVIEW = 'under_review',
  ARCHIVED = 'archived',
}

@Entity('risk_indicators')
@Index(['riskId', 'status'])
@Index(['organizationId', 'type', 'status'])
@Index(['indicatorNumber'], { unique: true })
@Index(['lastCalculatedAt'])
export class RiskIndicator {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  indicatorNumber: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: IndicatorType })
  type: IndicatorType;

  @Column({ type: 'enum', enum: IndicatorFrequency })
  frequency: IndicatorFrequency;

  @Column({ type: 'enum', enum: IndicatorStatus, default: IndicatorStatus.ACTIVE })
  status: IndicatorStatus;

  @Column({ type: 'jsonb', nullable: true })
  definition: {
    formula: string;
    numerator?: string;
    denominator?: string;
    unit: string;
    precision: number;
    dataSources: Array<{
      system: string;
      table: string;
      field: string;
      transformation?: string;
    }>;
    calculationLogic?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  thresholds: {
    green?: { min?: number; max?: number };
    yellow?: { min?: number; max?: number };
    red?: { min?: number; max?: number };
    critical?: { min?: number; max?: number };
    direction: 'higher_is_better' | 'lower_is_better' | 'target_range';
  };

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  currentValue: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  previousValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  changePercentage: number;

  @Column({ type: 'enum', enum: IndicatorTrend, nullable: true })
  trend: IndicatorTrend;

  @Column({ type: 'timestamp', nullable: true })
  lastCalculatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextCalculationDueAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  history: Array<{
    timestamp: Date;
    value: number;
    status: 'green' | 'yellow' | 'red' | 'critical';
    calculatedById: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  alerts: Array<{
    threshold: 'yellow' | 'red' | 'critical';
    triggeredAt: Date;
    acknowledgedAt?: Date;
    acknowledgedById?: string;
    resolvedAt?: Date;
    notificationSent: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    ownerId?: string;
    dataQualityScore?: number;
    confidenceLevel?: number;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Risk, (risk) => risk.indicators, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'uuid', nullable: true })
  riskId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}