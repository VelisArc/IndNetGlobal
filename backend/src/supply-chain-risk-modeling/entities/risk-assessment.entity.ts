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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum RiskType {
  SUPPLIER = 'supplier',
  GEOGRAPHIC = 'geographic',
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  CYBER = 'cyber',
  REPUTATIONAL = 'reputational',
  ENVIRONMENTAL = 'environmental',
  POLITICAL = 'political',
  LOGISTICS = 'logistics',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AssessmentStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  REVIEWED = 'reviewed',
  ARCHIVED = 'archived',
}

export enum RiskTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DECLINING = 'declining',
  VOLATILE = 'volatile',
}

@Entity('supply_chain_risk_assessments')
@Index(['organization_id', 'status'])
@Index(['risk_type'])
@Index(['risk_level'])
@Index(['created_at'])
export class SupplyChainRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  assessment_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RiskType })
  risk_type: RiskType;

  @Column({ type: 'enum', enum: RiskLevel, default: RiskLevel.MEDIUM })
  risk_level: RiskLevel;

  @Column({ type: 'enum', enum: AssessmentStatus, default: AssessmentStatus.DRAFT })
  status: AssessmentStatus;

  @Column({ type: 'text', nullable: true })
  entity_name: string;

  @Column({ type: 'text', nullable: true })
  entity_type: string;

  @Column({ type: 'text', nullable: true })
  entity_location: string;

  @Column({ type: 'jsonb', default: {} })
  risk_factors: any;

  @Column({ type: 'jsonb', default: {} })
  risk_metrics: any;

  @Column({ type: 'jsonb', default: [] })
  risk_indicators: any[];

  @Column({ type: 'jsonb', default: {} })
  mitigation_strategies: any;

  @Column({ type: 'jsonb', default: [] })
  action_items: any[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  probability_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  impact_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'enum', enum: RiskTrend, default: RiskTrend.STABLE })
  risk_trend: RiskTrend;

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  reviewer_team: string;

  @Column({ type: 'jsonb', default: [] })
  dependencies: string[];

  @Column({ type: 'timestamp with time zone', nullable: true })
  assessed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_review_due: Date;

  @Column({ type: 'integer', default: 0 })
  review_frequency_days: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('risk_mitigation_actions')
@Index(['organization_id', 'assessment_id'])
@Index(['status'])
@Index(['created_at'])
export class RiskMitigationAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  assessment_id: string;

  @Column({ type: 'varchar' })
  action_title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'text', nullable: true })
  assigned_to: string;

  @Column({ type: 'date', nullable: true })
  due_date: Date;

  @Column({ type: 'text', nullable: true })
  completed_by: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  completion_notes: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actual_cost: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
