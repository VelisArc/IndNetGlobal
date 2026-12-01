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
import { ProcessModel } from './process-model.entity';
import { ProcessInstance } from './process-instance.entity';

export enum AlertType {
  CONFORMANCE = 'conformance',
  PERFORMANCE = 'performance',
  COMPLIANCE = 'compliance',
  RESOURCE = 'resource',
  COST = 'cost',
  BOTTLENECK = 'bottleneck',
  REWORK = 'rework',
  DEVIATION = 'deviation',
  SLA_BREACH = 'sla_breach',
  ANOMALY = 'anomaly',
  CUSTOM = 'custom',
}

export enum AlertSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  SUPPRESSED = 'suppressed',
}

@Entity('process_alerts')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'alertType'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'createdAt'])
@Index(['instanceId'])
export class ProcessAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid' })
  processModelId: string;

  @ManyToOne(() => ProcessModel)
  @JoinColumn({ name: 'process_model_id' })
  processModel: ProcessModel;

  @Column({ type: 'uuid', nullable: true })
  instanceId: string;

  @ManyToOne(() => ProcessInstance)
  @JoinColumn({ name: 'instance_id' })
  instance: ProcessInstance;

  @Column({ type: 'varchar', length: 30 })
  alertType: AlertType;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: AlertSeverity;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: AlertStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  details: AlertDetails;

  @Column({ type: 'simple-json', nullable: true })
  affectedElements: AffectedElement[];

  @Column({ type: 'float', nullable: true })
  metricValue: number;

  @Column({ type: 'float', nullable: true })
  thresholdValue: number;

  @Column({ type: 'float', nullable: true })
  deviation: number;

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
  rootCauseAnalysis: RootCauseAnalysis;

  @Column({ type: 'simple-json', nullable: true })
  recommendedActions: RecommendedAction[];

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export interface AlertDetails {
  ruleId?: string;
  ruleName?: string;
  condition?: string;
  actualValue?: number;
  expectedValue?: number;
  unit?: string;
  timeWindow?: string;
  context?: Record<string, any>;
}

export interface AffectedElement {
  type: 'instance' | 'activity' | 'resource' | 'variant' | 'model';
  id: string;
  name: string;
  impact: number;
}

export interface RootCauseAnalysis {
  method: '5_whys' | 'fishbone' | 'pareto' | 'fault_tree' | 'custom';
  causes: RootCause[];
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: Date;
}

export interface RootCause {
  cause: string;
  category: 'process' | 'people' | 'technology' | 'data' | 'environment' | 'policy';
  likelihood: number;
  impact: number;
  evidence: string[];
  contributingFactors: string[];
}

export interface RecommendedAction {
  action: string;
  type: 'immediate' | 'short_term' | 'long_term' | 'preventive' | 'corrective';
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedEffort: string;
  estimatedImpact: number;
  owner?: string;
  dueDate?: Date;
  dependencies?: string[];
  kpis: string[];
}