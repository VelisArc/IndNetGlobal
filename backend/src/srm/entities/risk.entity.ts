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

export enum RiskCategory {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  CYBERSECURITY = 'cybersecurity',
  SUPPLY_CHAIN = 'supply_chain',
  GEOPOLITICAL = 'geopolitical',
  ENVIRONMENTAL = 'environmental',
  LEGAL = 'legal',
}

export enum RiskSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSING = 'assessing',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  ACCEPTED = 'accepted',
  CLOSED = 'closed',
  ESCALATED = 'escalated',
}

export enum RiskLikelihood {
  RARE = 'rare',
  UNLIKELY = 'unlikely',
  POSSIBLE = 'possible',
  LIKELY = 'likely',
  ALMOST_CERTAIN = 'almost_certain',
}

export enum RiskImpact {
  INSIGNIFICANT = 'insignificant',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  CATASTROPHIC = 'catastrophic',
}

@Entity('srm_risks')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['category', 'severity'])
export class SupplierRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Supplier, s => s.risks)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: RiskCategory,
  })
  category: RiskCategory;

  @Column({
    type: 'enum',
    enum: RiskSeverity,
  })
  severity: RiskSeverity;

  @Column({
    type: 'enum',
    enum: RiskStatus,
    default: RiskStatus.IDENTIFIED,
  })
  status: RiskStatus;

  @Column({
    type: 'enum',
    enum: RiskLikelihood,
  })
  likelihood: RiskLikelihood;

  @Column({
    type: 'enum',
    enum: RiskImpact,
  })
  impact: RiskImpact;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number; // 0-100, calculated from likelihood x impact

  @Column('simple-json', { nullable: true })
  indicators: Array<{
    name: string;
    value: number | string;
    threshold: number | string;
    status: 'normal' | 'warning' | 'breach';
    last_checked: Date;
    source: string;
  }>;

  @Column('simple-json', { nullable: true })
  root_causes: string[];

  @Column('simple-json', { nullable: true })
  consequences: Array<{
    description: string;
    financial_impact?: number;
    operational_impact?: string;
    reputational_impact?: string;
  }>;

  @Column('simple-json', { nullable: true })
  mitigation_plan: Array<{
    id: string;
    action: string;
    owner: string;
    due_date: Date;
    status: 'planned' | 'in_progress' | 'completed' | 'overdue';
    effectiveness: 'low' | 'medium' | 'high';
    cost_estimate?: number;
    progress: number; // 0-100
  }>;

  @Column('simple-json', { nullable: true })
  contingency_plan: Array<{
    trigger: string;
    action: string;
    owner: string;
    resources_needed: string[];
  }>;

  @Column({ nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ nullable: true })
  identified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'identified_by' })
  identifier: User;

  @Column({ nullable: true })
  identified_at: Date;

  @Column({ nullable: true })
  assessed_at: Date;

  @Column({ nullable: true })
  last_reviewed_at: Date;

  @Column({ nullable: true })
  next_review_date: Date;

  @Column({ type: 'int', default: 30 })
  review_frequency_days: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  residual_risk_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  mitigation_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  potential_loss: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column('simple-json', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface RiskCreateRequest {
  organization_id: string;
  supplier_id: string;
  title: string;
  description?: string;
  category: RiskCategory;
  likelihood: RiskLikelihood;
  impact: RiskImpact;
  indicators?: SupplierRisk['indicators'];
  root_causes?: string[];
  consequences?: SupplierRisk['consequences'];
  mitigation_plan?: SupplierRisk['mitigation_plan'];
  contingency_plan?: SupplierRisk['contingency_plan'];
  owner_id?: string;
  identified_by?: string;
  review_frequency_days?: number;
  potential_loss?: number;
  notes?: string;
  tags?: string[];
}

export interface RiskAssessmentResult {
  risk: SupplierRisk;
  risk_matrix_position: { x: number; y: number };
  recommendations: string[];
}
