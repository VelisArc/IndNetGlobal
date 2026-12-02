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
import { AnalyticsDashboard } from './analytics-dashboard.entity';
import { AnalyticsReport } from './analytics-report.entity';
import { AnalyticsMetric } from './analytics-metric.entity';
import { AnalyticsDataSource } from './analytics-datasource.entity';

export enum AnalyticsPlatformType {
  BUSINESS_INTELLIGENCE = 'business_intelligence',
  OPERATIONAL = 'operational',
  PREDICTIVE = 'predictive',
  PRESCRIPTIVE = 'prescriptive',
  REALTIME = 'realtime',
  SELF_SERVICE = 'self_service',
  EMBEDDED = 'embedded',
}

export enum AnalyticsPlatformStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
}

@Entity('analytics_platforms')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class AnalyticsPlatform {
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

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AnalyticsPlatformType,
    default: AnalyticsPlatformType.BUSINESS_INTELLIGENCE,
  })
  type: AnalyticsPlatformType;

  @Column({
    type: 'simple-enum',
    enum: AnalyticsPlatformStatus,
    default: AnalyticsPlatformStatus.DRAFT,
  })
  status: AnalyticsPlatformStatus;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: {
    engine: 'clickhouse' | 'snowflake' | 'bigquery' | 'redshift' | 'postgresql' | 'custom';
    connection: Record<string, unknown>;
    cache: { enabled: boolean; ttlSeconds: number; strategy: 'lru' | 'lfu' | 'fifo' };
    queryTimeoutMs: number;
    maxConcurrentQueries: number;
    resultLimit: number;
    enableQueryFederation: boolean;
    enableDataVirtualization: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  security: {
    rowLevelSecurity: boolean;
    columnLevelSecurity: boolean;
    dataMasking: boolean;
    encryptionAtRest: boolean;
    encryptionInTransit: boolean;
    auditLogging: boolean;
    compliance: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  features: {
    naturalLanguageQuery: boolean;
    autoInsights: boolean;
    anomalyDetection: boolean;
    forecasting: boolean;
    whatIfAnalysis: boolean;
    dataStorytelling: boolean;
    embeddedAnalytics: boolean;
    apiAccess: boolean;
    scheduling: boolean;
    alerting: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  integrations: {
    biTools: Array<{ name: string; config: Record<string, unknown> }>;
    dataSources: string[];
    mlPlatforms: Array<{ name: string; config: Record<string, unknown> }>;
    notificationChannels: Array<{ type: string; config: Record<string, unknown> }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    averageQueryTimeMs: number;
    queriesPerSecond: number;
    cacheHitRate: number;
    dataFreshnessMinutes: number;
    uptime: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    activeUsers: number;
    totalQueries: number;
    totalDashboards: number;
    totalReports: number;
    storageUsedGb: number;
    computeHours: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  licensing: {
    tier: 'community' | 'standard' | 'enterprise' | 'custom';
    maxUsers: number;
    maxQueriesPerMonth: number;
    maxStorageGb: number;
    maxComputeHours: number;
    features: string[];
    expiresAt: string | null;
  };

  @OneToMany(() => AnalyticsDashboard, (dashboard) => dashboard.platform)
  dashboards: AnalyticsDashboard[];

  @OneToMany(() => AnalyticsReport, (report) => report.platform)
  reports: AnalyticsReport[];

  @OneToMany(() => AnalyticsMetric, (metric) => metric.platform)
  metrics: AnalyticsMetric[];

  @OneToMany(() => AnalyticsDataSource, (ds) => ds.platform)
  dataSources: AnalyticsDataSource[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}