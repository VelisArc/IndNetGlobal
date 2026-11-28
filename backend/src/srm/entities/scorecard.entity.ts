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
import { Supplier } from './supplier.entity';

export enum ScorecardType {
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
  PROJECT = 'project',
  AD_HOC = 'ad_hoc',
}

export enum ScorecardStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum MetricCategory {
  QUALITY = 'quality',
  DELIVERY = 'delivery',
  COST = 'cost',
  SERVICE = 'service',
  INNOVATION = 'innovation',
  SUSTAINABILITY = 'sustainability',
  COMPLIANCE = 'compliance',
  RISK = 'risk',
  RELATIONSHIP = 'relationship',
  CUSTOM = 'custom',
}

@Entity('srm_scorecards')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['supplier_id', 'status'])
export class SupplierScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Supplier, s => s.scorecards)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: ScorecardType,
    default: ScorecardType.QUARTERLY,
  })
  type: ScorecardType;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({
    type: 'enum',
    enum: ScorecardStatus,
    default: ScorecardStatus.DRAFT,
  })
  status: ScorecardStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_score: number; // 0-100

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  weighted_score: number;

  @Column('simple-json')
  metrics: Array<{
    id: string;
    category: MetricCategory;
    name: string;
    description?: string;
    weight: number; // 0-100, sum should be 100
    target: number;
    actual: number;
    unit: string;
    score: number; // 0-100
    trend: 'improving' | 'stable' | 'declining';
    benchmark?: number;
    data_source: string;
    last_updated: Date;
  }>;

  @Column('simple-json', { nullable: true })
  category_scores: Record<MetricCategory, {
    score: number;
    weight: number;
    metrics_count: number;
  }>;

  @Column('simple-json', { nullable: true })
  strengths: string[];

  @Column('simple-json', { nullable: true })
  improvement_areas: string[];

  @Column('simple-json', { nullable: true })
  action_items: Array<{
    id: string;
    description: string;
    owner: string;
    due_date: Date;
    status: 'pending' | 'in_progress' | 'completed' | 'overdue';
    priority: 'low' | 'medium' | 'high' | 'critical';
  }>;

  @Column({ type: 'text', nullable: true })
  reviewer_comments: string;

  @Column({ nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ nullable: true })
  previous_scorecard_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface ScorecardCreateRequest {
  organization_id: string;
  supplier_id: string;
  type?: ScorecardType;
  period_start: Date;
  period_end: Date;
  metrics: SupplierScorecard['metrics'];
  status?: ScorecardStatus;
}

export interface ScorecardMetricInput {
  category: MetricCategory;
  name: string;
  description?: string;
  weight: number;
  target: number;
  actual: number;
  unit: string;
  benchmark?: number;
  data_source: string;
}

export interface ScorecardResult {
  scorecard: SupplierScorecard;
  insights: string[];
  recommendations: string[];
}
