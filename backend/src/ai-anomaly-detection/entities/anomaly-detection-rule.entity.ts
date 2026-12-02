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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AnomalyDetectionMethod {
  STATISTICAL_ZSCORE = 'statistical_zscore',
  STATISTICAL_IQR = 'statistical_iqr',
  THRESHOLD_FIXED = 'threshold_fixed',
  PERCENTILE_THRESHOLD = 'percentile_threshold',
  TIME_SERIES_FORECAST = 'time_series_forecast',
  BENFORD_LAW = 'benford_law',
  ML_ISOLATION_FOREST = 'ml_isolation_forest',
}

export enum AnomalyEntityType {
  INVOICE = 'invoice',
  PURCHASE_ORDER = 'purchase_order',
  PAYMENT = 'payment',
  EXPENSE = 'expense',
  TRANSACTION = 'transaction',
  CONTRACT = 'contract',
  SUPPLIER = 'supplier',
  INVENTORY = 'inventory',
}

export enum RuleSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

@Entity('anomaly_detection_rules')
@Index(['organization_id', 'entity_type', 'status'])
@Index(['organization_id', 'detection_method'])
export class AnomalyDetectionRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 150 })
  rule_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: AnomalyEntityType })
  entity_type: AnomalyEntityType;

  @Column({ type: 'simple-enum', enum: AnomalyDetectionMethod })
  detection_method: AnomalyDetectionMethod;

  @Column('simple-json', { nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'simple-enum', enum: RuleSeverity, default: RuleSeverity.MEDIUM })
  severity: RuleSeverity;

  @Column({ type: 'simple-enum', enum: RuleStatus, default: RuleStatus.ACTIVE })
  status: RuleStatus;

  @Column({ type: 'int', default: 0 })
  evaluation_count: number;

  @Column({ type: 'int', default: 0 })
  anomaly_count: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  false_positive_rate: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
