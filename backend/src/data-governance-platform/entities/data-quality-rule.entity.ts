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
import { DataAsset } from './data-asset.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataQualityResult } from './data-quality-result.entity';

export enum QualityDimension {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  TIMELINESS = 'timeliness',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
  INTEGRITY = 'integrity',
  CUSTOM = 'custom',
}

export enum RuleType {
  NOT_NULL = 'not_null',
  UNIQUE = 'unique',
  RANGE = 'range',
  FORMAT = 'format',
  REFERENCE = 'reference',
  FRESHNESS = 'freshness',
  VOLUME = 'volume',
  SCHEMA = 'schema',
  CUSTOM_SQL = 'custom_sql',
  ANOMALY = 'anomaly',
}

export enum RuleSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

@Entity('data_quality_rules')
@Index(['assetId', 'status'])
@Index(['organizationId', 'dimension'])
export class DataQualityRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  assetId: string;

  @ManyToOne(() => DataAsset, (a) => a.qualityRules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'asset_id' })
  asset: DataAsset;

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

  @Column({ type: 'simple-enum', enum: QualityDimension, default: QualityDimension.COMPLETENESS })
  dimension: QualityDimension;

  @Column({ type: 'simple-enum', enum: RuleType, default: RuleType.NOT_NULL })
  type: RuleType;

  @Column({ type: 'simple-enum', enum: RuleSeverity, default: RuleSeverity.WARNING })
  severity: RuleSeverity;

  @Column({ type: 'boolean', default: true })
  status: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  definition: {
    column: string | null;
    columns: string[];
    condition: string;
    expectedValue: unknown;
    threshold: number;
    operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'in' | 'not_in' | 'regex';
    values: unknown[];
    customSql: string | null;
    parameters: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schedule: {
    enabled: boolean;
    frequency: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';
    cronExpression: string | null;
    timezone: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  alerting: {
    enabled: boolean;
    channels: string[];
    onFailure: boolean;
    onThreshold: boolean;
    cooldownMinutes: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  statistics: {
    totalRuns: number;
    passedRuns: number;
    failedRuns: number;
    averageScore: number;
    lastRunAt: string | null;
    lastResult: 'pass' | 'fail' | 'warning' | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @OneToMany(() => DataQualityResult, (r) => r.rule)
  results: DataQualityResult[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}