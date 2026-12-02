import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SignalCorrelation } from './signal-correlation.entity';
import { CrossModuleSignal } from './cross-module-signal.entity';

export enum InsightType {
  TREND = 'trend',
  ANOMALY = 'anomaly',
  PATTERN = 'pattern',
  PREDICTION = 'prediction',
  RECOMMENDATION = 'recommendation',
  RISK_ASSESSMENT = 'risk_assessment',
  OPPORTUNITY = 'opportunity',
  CORRELATION = 'correlation',
  CAUSAL_ANALYSIS = 'causal_analysis',
  SCENARIO_SIMULATION = 'scenario_simulation',
  OPTIMIZATION = 'optimization',
  BENCHMARK = 'benchmark',
  ALERT = 'alert',
  SUMMARY = 'summary',
}

export enum InsightCategory {
  OPERATIONAL = 'operational',
  FINANCIAL = 'financial',
  STRATEGIC = 'strategic',
  RISK = 'risk',
  COMPLIANCE = 'compliance',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  INVENTORY = 'inventory',
  PROCUREMENT = 'procurement',
  LOGISTICS = 'logistics',
  PRODUCTION = 'production',
  QUALITY = 'quality',
  ESG = 'esg',
  TECHNOLOGY = 'technology',
  WORKFORCE = 'workforce',
  MARKET = 'market',
}

export enum InsightPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  URGENT = 'urgent',
}

export enum InsightStatus {
  DRAFT = 'draft',
  GENERATED = 'generated',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  ACTIONED = 'actioned',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
  ARCHIVED = 'archived',
}

export enum InsightImpactDimension {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  RISK = 'risk',
  COMPLIANCE = 'compliance',
  SUSTAINABILITY = 'sustainability',
  STRATEGIC = 'strategic',
  CUSTOMER = 'customer',
  EMPLOYEE = 'employee',
}

@Entity('cross_module_insights')
@Index(['organizationId', 'insightType', 'createdAt'])
@Index(['organizationId', 'category', 'status', 'createdAt'])
@Index(['organizationId', 'priority', 'createdAt'])
@Index(['organizationId', 'correlationId'])
@Index(['entityType', 'entityId'])
@Index(['createdAt'])
export class CrossModuleInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'enum', enum: InsightType })
  insightType: InsightType;

  @Column({ type: 'enum', enum: InsightCategory })
  category: InsightCategory;

  @Column({ type: 'enum', enum: InsightPriority })
  priority: InsightPriority;

  @Column({ type: 'enum', enum: InsightStatus, default: InsightStatus.GENERATED })
  status: InsightStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  executiveSummary: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  correlationId: string;

  @ManyToOne(() => SignalCorrelation)
  @JoinColumn({ name: 'correlation_id' })
  correlation: SignalCorrelation;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  primarySignalId: string;

  @ManyToOne(() => CrossModuleSignal)
  @JoinColumn({ name: 'primary_signal_id' })
  primarySignal: CrossModuleSignal;

  @Column({ type: 'jsonb', nullable: true })
  supportingSignalIds: string[];

  @Column({ type: 'jsonb', nullable: true })
  affectedEntities: Array<{
    entityType: string;
    entityId: string;
    impactLevel: 'high' | 'medium' | 'low';
    impactDescription: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  impactAssessment: Record<InsightImpactDimension, {
    score: number; // -100 to 100
    confidence: number; // 0 to 1
    description: string;
    estimatedValue: number;
    currency: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  methodology: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: string[];

  @Column({ type: 'jsonb', nullable: true })
  limitations: string[];

  @Column({ type: 'jsonb', nullable: true })
  recommendedActions: Array<{
    action: string;
    description: string;
    priority: InsightPriority;
    estimatedEffort: 'low' | 'medium' | 'high';
    estimatedImpact: 'low' | 'medium' | 'high';
    ownerRole: string;
    deadline: string;
    dependencies: string[];
    kpis: string[];
  }>;

  @Column({ type: 'jsonb', nullable: true })
  alternativeScenarios: Array<{
    name: string;
    description: string;
    probability: number;
    impact: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  benchmarks: Array<{
    metric: string;
    currentValue: number;
    benchmarkValue: number;
    source: string;
    period: string;
  }>;

  @Column({ type: 'float', nullable: true })
  confidenceScore: number;

  @Column({ type: 'float', nullable: true })
  accuracyScore: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  generatedBy: string; // 'system', 'ai', 'user', 'hybrid'

  @Column({ type: 'uuid', nullable: true })
  generatedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'generated_by_user_id' })
  generatedByUser: User;

  @Column({ type: 'uuid', nullable: true })
  reviewedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_user_id' })
  reviewedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'uuid', nullable: true })
  approvedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_user_id' })
  approvedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approvedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  viewCount: number;

  @Column({ type: 'int', default: 0 })
  actionCount: number;

  @Column({ type: 'jsonb', nullable: true })
  feedback: Array<{
    userId: string;
    rating: number;
    comment: string;
    createdAt: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isAutomated: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  generationRuleId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => InsightAction, action => action.insight)
  actions: InsightAction[];
}

@Entity('insight_actions')
@Index(['organizationId', 'insightId'])
@Index(['organizationId', 'status'])
@Index(['assignedToUserId'])
export class InsightAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  insightId: string;

  @ManyToOne(() => CrossModuleInsight, insight => insight.actions)
  @JoinColumn({ name: 'insight_id' })
  insight: CrossModuleInsight;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: InsightPriority })
  priority: InsightPriority;

  @Column({ type: 'enum', enum: ['pending', 'in_progress', 'completed', 'blocked', 'cancelled', 'deferred'], default: 'pending' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  assignedToUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_user_id' })
  assignedToUser: User;

  @Column({ type: 'uuid', nullable: true })
  createdByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_user_id' })
  createdByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  dueDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  outcomes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}