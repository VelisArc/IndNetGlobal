import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DecisionType {
  STRATEGIC = 'strategic',
  TACTICAL = 'tactical',
  OPERATIONAL = 'operational',
  AUTOMATED = 'automated',
  MANUAL_OVERRIDE = 'manual_override',
  ESCALATION = 'escalation',
}

export enum DecisionStatus {
  PENDING = 'pending',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXECUTED = 'executed',
  ROLLED_BACK = 'rolled_back',
  EXPIRED = 'expired',
}

export enum DecisionImpact {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('decision_records')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'decision_type'])
@Index(['organization_id', 'created_at'])
@Index(['related_insight_id'])
export class DecisionRecordEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({
    name: 'decision_type',
    type: 'enum',
    enum: DecisionType,
  })
  decision_type: DecisionType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DecisionStatus,
    default: DecisionStatus.PENDING,
  })
  status: DecisionStatus;

  @Column({
    name: 'impact_level',
    type: 'enum',
    enum: DecisionImpact,
    default: DecisionImpact.MEDIUM,
  })
  impact_level: DecisionImpact;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'rationale', type: 'text', nullable: true })
  rationale: string;

  @Column({ name: 'context', type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ name: 'options_considered', type: 'jsonb', default: [] })
  options_considered: Array<{
    option: string;
    pros: string[];
    cons: string[];
    score: number;
    selected: boolean;
  }>;

  @Column({ name: 'selected_option', nullable: true })
  selected_option: string;

  @Column({ name: 'supporting_insights', type: 'jsonb', default: [] })
  supporting_insights: string[];

  @Column({ name: 'related_insight_id', nullable: true })
  related_insight_id: string;

  @Column({ name: 'decision_maker', nullable: true })
  decision_maker: string;

  @Column({ name: 'decision_maker_role', nullable: true })
  decision_maker_role: string;

  @Column({ name: 'reviewers', type: 'jsonb', default: [] })
  reviewers: Array<{ user_id: string; role: string; decision: string; comments?: string }>;

  @Column({ name: 'approval_threshold', type: 'int', default: 1 })
  approval_threshold: number;

  @Column({ name: 'current_approvals', type: 'int', default: 0 })
  current_approvals: number;

  @Column({ name: 'execution_plan', type: 'jsonb', nullable: true })
  execution_plan: Record<string, any>;

  @Column({ name: 'execution_result', type: 'jsonb', nullable: true })
  execution_result: Record<string, any>;

  @Column({ name: 'executed_by', nullable: true })
  executed_by: string;

  @Column({ name: 'executed_at', type: 'timestamptz', nullable: true })
  executed_at: Date;

  @Column({ name: 'rollback_reason', type: 'text', nullable: true })
  rollback_reason: string;

  @Column({ name: 'rolled_back_by', nullable: true })
  rolled_back_by: string;

  @Column({ name: 'rolled_back_at', type: 'timestamptz', nullable: true })
  rolled_back_at: Date;

  @Column({ name: 'kpis_to_track', type: 'jsonb', default: [] })
  kpis_to_track: string[];

  @Column({ name: 'expected_outcome', type: 'jsonb', nullable: true })
  expected_outcome: Record<string, any>;

  @Column({ name: 'actual_outcome', type: 'jsonb', nullable: true })
  actual_outcome: Record<string, any>;

  @Column({ name: 'outcome_measured_at', type: 'timestamptz', nullable: true })
  outcome_measured_at: Date;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'risk_assessment', type: 'jsonb', nullable: true })
  risk_assessment: Record<string, any>;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  due_date: Date;
}