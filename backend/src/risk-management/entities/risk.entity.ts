import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';

export enum RiskCategory {
  SUPPLIER = 'supplier',
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  STRATEGIC = 'strategic',
  REPUTATIONAL = 'reputational',
  CYBER = 'cyber',
  ENVIRONMENTAL = 'environmental',
  GEOPOLITICAL = 'geopolitical',
  MARKET = 'market',
  TECHNOLOGY = 'technology',
  LEGAL = 'legal',
  BUSINESS_CONTINUITY = 'business_continuity',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSING = 'assessing',
  ASSESSED = 'assessed',
  MITIGATING = 'mitigating',
  MONITORED = 'monitored',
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

export enum RiskRating {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum MitigationStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

@Entity('rm_risks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'risk_rating'])
@Index(['organization_id', 'identified_date'])
@Index(['risk_number', 'organization_id'], { unique: true })
@Index(['owner_id', 'status'])
@Index(['supplier_id', 'status'])
@Index(['product_id', 'status'])
export class Risk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  risk_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RiskCategory })
  category: RiskCategory;

  @Column({ type: 'enum', enum: RiskStatus, default: RiskStatus.IDENTIFIED })
  status: RiskStatus;

  @Column({ type: 'enum', enum: RiskRating, default: RiskRating.MEDIUM })
  risk_rating: RiskRating;

  @Column({ type: 'enum', enum: RiskLikelihood })
  likelihood: RiskLikelihood;

  @Column({ type: 'enum', enum: RiskImpact })
  impact: RiskImpact;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  business_unit_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  identified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'identified_by_id' })
  identified_by: User;

  @Column({ type: 'date' })
  @Index()
  identified_date: Date;

  @Column({ type: 'date', nullable: true })
  assessed_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assessed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assessed_by_id' })
  assessed_by: User;

  @Column({ type: 'text', nullable: true })
  risk_cause: string;

  @Column({ type: 'text', nullable: true })
  risk_consequence: string;

  @Column({ type: 'jsonb', nullable: true })
  risk_drivers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  existing_controls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  control_effectiveness: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  inherent_risk_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  residual_risk_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  target_risk_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_financial_impact: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  risk_appetite_alignment: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  key_risk_indicators: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RiskMitigation, (m) => m.risk)
  mitigations: RiskMitigation[];

  @OneToMany(() => RiskReview, (r) => r.risk)
  reviews: RiskReview[];

  @OneToMany(() => RiskIncident, (i) => i.risk)
  incidents: RiskIncident[];

  get is_overdue(): boolean {
    if (this.status === RiskStatus.CLOSED) return false;
    // Check if any mitigation is overdue
    return this.mitigations?.some(m => m.is_overdue) || false;
  }

  get risk_level(): string {
    if (this.risk_score >= 20) return 'Critical';
    if (this.risk_score >= 15) return 'High';
    if (this.risk_score >= 10) return 'Medium';
    return 'Low';
  }
}

@Entity('rm_risk_mitigations')
@Index(['risk_id', 'status'])
@Index(['owner_id', 'status', 'due_date'])
export class RiskMitigation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  risk_id: string;

  @ManyToOne(() => Risk, (r) => r.mitigations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['AVOID', 'REDUCE', 'TRANSFER', 'ACCEPT', 'EXPLOIT', 'ENHANCE', 'SHARE'] })
  strategy: string;

  @Column({ type: 'enum', enum: MitigationStatus, default: MitigationStatus.NOT_STARTED })
  status: MitigationStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'date', nullable: true })
  @Index()
  due_date: Date;

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  completed_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progress_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  effectiveness: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  risk_reduction: number;

  @Column({ type: 'jsonb', nullable: true })
  action_plan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  success_criteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get is_overdue(): boolean {
    if (!this.due_date || this.status === MitigationStatus.COMPLETED || this.status === MitigationStatus.CANCELLED) return false;
    return new Date() > new Date(this.due_date);
  }
}

@Entity('rm_risk_reviews')
@Index(['risk_id', 'review_date'])
export class RiskReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  risk_id: string;

  @ManyToOne(() => Risk, (r) => r.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'date' })
  review_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewer_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ type: 'enum', enum: RiskLikelihood })
  likelihood: RiskLikelihood;

  @Column({ type: 'enum', enum: RiskImpact })
  impact: RiskImpact;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'enum', enum: RiskRating })
  risk_rating: RiskRating;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

export enum IncidentSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum IncidentStatus {
  REPORTED = 'reported',
  INVESTIGATING = 'investigating',
  CONTAINED = 'contained',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

@Entity('rm_risk_incidents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'reported_date'])
@Index(['risk_id', 'status'])
export class RiskIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  incident_number: string;

  @Column({ type: 'uuid' })
  @Index()
  risk_id: string;

  @ManyToOne(() => Risk, (r) => r.incidents)
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: IncidentSeverity })
  severity: IncidentSeverity;

  @Column({ type: 'enum', enum: IncidentStatus, default: IncidentStatus.REPORTED })
  status: IncidentStatus;

  @Column({ type: 'date' })
  @Index()
  reported_date: Date;

  @Column({ type: 'date', nullable: true })
  occurred_date: Date;

  @Column({ type: 'date', nullable: true })
  resolved_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reported_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reported_by_id' })
  reported_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  financial_impact: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  root_cause: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lessons_learned: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  corrective_actions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum HeatMapType {
  LIKELIHOOD_IMPACT = 'likelihood_impact',
  CATEGORY_RATING = 'category_rating',
  SUPPLIER_RISK = 'supplier_risk',
  PRODUCT_RISK = 'product_risk',
  GEOGRAPHIC = 'geographic',
  FINANCIAL_EXPOSURE = 'financial_exposure',
}

@Entity('rm_risk_heat_maps')
@Index(['organization_id', 'heat_map_type'])
export class RiskHeatMap {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: HeatMapType })
  heat_map_type: HeatMapType;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum RiskAppetiteType {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  STRATEGIC = 'strategic',
}

export enum RiskAppetiteLevel {
  AVERSE = 'averse',
  MINIMAL = 'minimal',
  CAUTIOUS = 'cautious',
  OPEN = 'open',
  HUNGRY = 'hungry',
}

@Entity('rm_risk_appetite')
@Index(['organization_id', 'appetite_type'])
export class RiskAppetite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: RiskAppetiteType })
  appetite_type: RiskAppetiteType;

  @Column({ type: 'enum', enum: RiskAppetiteLevel })
  level: RiskAppetiteLevel;

  @Column({ type: 'text', nullable: true })
  statement: string;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  review_date: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum BCPlanStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  TESTING = 'testing',
  UNDER_REVIEW = 'under_review',
  ARCHIVED = 'archived',
}

export enum BCPriority {
  TIER_1 = 'tier_1', // Mission critical - RTO < 4 hours
  TIER_2 = 'tier_2', // Critical - RTO < 24 hours
  TIER_3 = 'tier_3', // Important - RTO < 72 hours
  TIER_4 = 'tier_4', // Standard - RTO < 1 week
}

@Entity('rm_business_continuity_plans')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'priority'])
export class BusinessContinuityPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  plan_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BCPlanStatus, default: BCPlanStatus.DRAFT })
  status: BCPlanStatus;

  @Column({ type: 'enum', enum: BCPriority })
  priority: BCPriority;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  business_process_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  business_process_name: string;

  @Column({ type: 'int', default: 4 }) // hours
  rto_hours: number;

  @Column({ type: 'int', default: 1 }) // hours
  rpo_hours: number;

  @Column({ type: 'jsonb', nullable: true })
  recovery_strategies: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resources_required: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  contact_list: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  escalation_procedures: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  test_results: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  last_tested_date: Date;

  @Column({ type: 'date', nullable: true })
  next_test_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum ThirdPartyRiskTier {
  TIER_1 = 'tier_1', // Critical - High dependency, high risk
  TIER_2 = 'tier_2', // High - Significant dependency
  TIER_3 = 'tier_3', // Medium - Moderate dependency
  TIER_4 = 'tier_4', // Low - Low dependency
}

@Entity('rm_third_party_risks')
@Index(['organization_id', 'supplier_id', 'tier'])
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'assessment_status'])
export class ThirdPartyRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'enum', enum: ThirdPartyRiskTier })
  tier: ThirdPartyRiskTier;

  @Column({ type: 'enum', enum: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'WAIVED'], default: 'NOT_STARTED' })
  assessment_status: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'jsonb', nullable: true })
  category_scores: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  questionnaire_responses: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidence_documents: Record<string, any>;

  @Column({ type: 'date', nullable: true })
  assessment_date: Date;

  @Column({ type: 'date', nullable: true })
  next_assessment_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assessed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assessed_by_id' })
  assessed_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  remediation_plan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  monitoring_alerts: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}