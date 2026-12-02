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
import { DecisionContext } from './decision-context.entity';
import { DecisionModel } from './decision-model.entity';

export enum DecisionOutcomeStatus {
  GENERATED = 'generated',
  REVIEWING = 'reviewing',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  IMPLEMENTED = 'implemented',
  PARTIALLY_IMPLEMENTED = 'partially_implemented',
  FAILED = 'failed',
  SUPERSEDED = 'superseded',
}

export enum DecisionConfidence {
  VERY_LOW = 'very_low',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
}

export interface DecisionOption {
  id: string;
  name: string;
  description: string;
  score: number;
  confidence: DecisionConfidence;
  reasoning: string;
  pros: string[];
  cons: string[];
  estimatedImpact: {
    financial?: { value: number; currency: string; confidence: number };
    operational?: { metric: string; value: number; confidence: number };
    risk?: { score: number; factors: string[] };
    sustainability?: { co2e: number; confidence: number };
    timeline?: { days: number; confidence: number };
  };
  requirements: {
    budget?: { amount: number; currency: string };
    resources?: Array<{ type: string; quantity: number }>;
    approvals?: string[];
    dependencies?: string[];
    timeline?: { startDate: Date; endDate: Date };
  };
  risks: Array<{
    id: string;
    description: string;
    likelihood: number;
    impact: number;
    mitigation: string;
    residualRisk: number;
  }>;
  assumptions: string[];
  metadata: Record<string, any>;
}

export interface DecisionRecommendation {
  recommendedOptionId: string;
  rationale: string;
  keyDrivers: Array<{ factor: string; weight: number; impact: number }>;
  sensitivityAnalysis: Array<{
    variable: string;
    baseValue: number;
    scenarios: Array<{ name: string; value: number; outcomeChange: number }>;
  }>;
  confidence: DecisionConfidence;
  conditions: Array<{ condition: string; status: 'met' | 'not_met' | 'pending'; evidence?: string }>;
  nextSteps: Array<{ step: string; owner: string; deadline: Date; dependencies: string[] }>;
  monitoringPlan: Array<{
    metric: string;
    target: number;
    frequency: string;
    threshold: { warning: number; critical: number };
    action: string;
  }>;
}

export interface DecisionImplementation {
  status: DecisionOutcomeStatus;
  startedAt?: Date;
  completedAt?: Date;
  implementedBy?: string;
  actualOutcome?: {
    optionId: string;
    actualImpact: Record<string, any>;
    variance: Record<string, number>;
    lessonsLearned: string[];
  };
  milestones: Array<{
    id: string;
    name: string;
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    plannedDate: Date;
    actualDate?: Date;
    owner: string;
    deliverables: string[];
  }>;
  issues: Array<{
    id: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    owner: string;
    createdAt: Date;
    resolvedAt?: Date;
  }>;
  changeRequests: Array<{
    id: string;
    description: string;
    impact: string;
    status: 'pending' | 'approved' | 'rejected';
    requestedBy: string;
    requestedAt: Date;
    decidedAt?: Date;
  }>;
}

export interface DecisionAudit {
  version: number;
  changedBy: string;
  changedAt: Date;
  changes: Array<{
    field: string;
    oldValue: any;
    newValue: any;
    reason: string;
  }>;
}

@Entity('ai_decision_outcomes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'context_id'])
@Index(['organization_id', 'model_id'])
@Index(['organization_id', 'created_at'])
export class DecisionOutcome {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'context_id', type: 'uuid' })
  context_id: string;

  @ManyToOne(() => DecisionContext)
  @JoinColumn({ name: 'context_id' })
  context: DecisionContext;

  @Column({ name: 'model_id', type: 'uuid', nullable: true })
  model_id: string;

  @ManyToOne(() => DecisionModel, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: DecisionModel;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DecisionOutcomeStatus,
    default: DecisionOutcomeStatus.GENERATED,
  })
  status: DecisionOutcomeStatus;

  @Column({ name: 'options', type: 'jsonb' })
  options: DecisionOption[];

  @Column({ name: 'recommendation', type: 'jsonb', nullable: true })
  recommendation: DecisionRecommendation;

  @Column({ name: 'implementation', type: 'jsonb', nullable: true })
  implementation: DecisionImplementation;

  @Column({ name: 'generated_by', type: 'uuid' })
  generated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'generated_by' })
  generator: User;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewed_at: Date;

  @Column({ name: 'review_comments', type: 'text', nullable: true })
  review_comments: string;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approved_at: Date;

  @Column({ name: 'audit_trail', type: 'jsonb', default: [] })
  audit_trail: DecisionAudit[];

  @Column({ name: 'execution_time_ms', type: 'int', nullable: true })
  execution_time_ms: number;

  @Column({ name: 'tokens_used', type: 'int', nullable: true })
  tokens_used: number;

  @Column({ name: 'cost', type: 'decimal', precision: 12, scale: 4, nullable: true })
  cost: number;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}