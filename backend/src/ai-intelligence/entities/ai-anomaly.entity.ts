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
import { AiModel } from './ai-model.entity';

export enum AiAnomalySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AiAnomalyStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  SUPPRESSED = 'suppressed',
}

export enum AiAnomalyCategory {
  SPEND_SPIKE = 'spend_spike',
  SPEND_DROP = 'spend_drop',
  DELIVERY_DELAY = 'delivery_delay',
  QUALITY_DEGRADATION = 'quality_degradation',
  SUPPLIER_BEHAVIOR = 'supplier_behavior',
  INVENTORY_ANOMALY = 'inventory_anomaly',
  PRICE_ANOMALY = 'price_anomaly',
  FRAUD_INDICATOR = 'fraud_indicator',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  CONTRACT_DEVIATION = 'contract_deviation',
  DEMAND_SHIFT = 'demand_shift',
  LEAD_TIME_VARIANCE = 'lead_time_variance',
  PAYMENT_ANOMALY = 'payment_anomaly',
  USER_BEHAVIOR = 'user_behavior',
  SYSTEM_PERFORMANCE = 'system_performance',
  CUSTOM = 'custom',
}

@Entity('ai_anomalies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'category'])
@Index(['target_type', 'target_id'])
@Index(['model_id', 'created_at'])
@Index(['organization_id', 'created_at'])
export class AiAnomaly {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => AiModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: AiModel;

  @Column({ type: 'simple-enum', enum: AiAnomalyCategory })
  category: AiAnomalyCategory;

  @Column({ type: 'simple-enum', enum: AiAnomalySeverity })
  severity: AiAnomalySeverity;

  @Column({ type: 'simple-enum', enum: AiAnomalyStatus, default: AiAnomalyStatus.OPEN })
  status: AiAnomalyStatus;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  target_type: string;

  @Column({ type: 'uuid', nullable: true })
  target_id: string;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  anomaly_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  expected_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  actual_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  deviation_percentage: number;

  @Column({ type: 'simple-json', nullable: true })
  context_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  contributing_factors: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  recommended_actions: string[];

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}