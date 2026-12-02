import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum RiskDimension {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  ESG = 'esg',
  CYBER = 'cyber',
  GEOPOLITICAL = 'geopolitical',
  REPUTATIONAL = 'reputational',
  STRATEGIC = 'strategic',
}

export enum RiskLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  MINIMAL = 'minimal',
}

export enum RiskSignalSource {
  NEWS = 'news',
  FINANCIAL_FILING = 'financial_filing',
  SANCTIONS_LIST = 'sanctions_list',
  ESG_DATABASE = 'esg_database',
  CYBER_THREAT_INTEL = 'cyber_threat_intel',
  REGULATORY_FILING = 'regulatory_filing',
  COURT_RECORD = 'court_record',
  TRADE_DATA = 'trade_data',
  SOCIAL_MEDIA = 'social_media',
  INTERNAL = 'internal',
  THIRD_PARTY = 'third_party',
}

export enum RiskSignalType {
  FINANCIAL_DISTRESS = 'financial_distress',
  BANKRUPTCY_RISK = 'bankruptcy_risk',
  LITIGATION = 'litigation',
  REGULATORY_ACTION = 'regulatory_action',
  SANCTIONS_HIT = 'sanctions_hit',
  ESG_INCIDENT = 'esg_incident',
  CYBER_BREACH = 'cyber_breach',
  DATA_LEAK = 'data_leak',
  OPERATIONAL_DISRUPTION = 'operational_disruption',
  SUPPLY_CHAIN_DISRUPTION = 'supply_chain_disruption',
  LEADERSHIP_CHANGE = 'leadership_change',
  MERGER_ACQUISITION = 'merger_acquisition',
  GEOPOLITICAL_EVENT = 'geopolitical_event',
  NATURAL_DISASTER = 'natural_disaster',
  REPUTATIONAL_DAMAGE = 'reputational_damage',
  CONTRACT_DISPUTE = 'contract_dispute',
  PAYMENT_DELAY = 'payment_delay',
  QUALITY_ISSUE = 'quality_issue',
  DELIVERY_FAILURE = 'delivery_failure',
  COMPLIANCE_VIOLATION = 'compliance_violation',
}

export enum AlertSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  MITIGATING = 'mitigating',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
  ESCALATED = 'escalated',
}

export enum MitigationStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  VERIFIED = 'verified',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum WatchlistStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

@Entity('supplier_risk_profiles')
@Index(['organization_id', 'supplier_id'], { unique: true })
@Index(['organization_id', 'overall_risk_level'])
@Index(['organization_id', 'last_assessed_at'])
export class SupplierRiskProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  overall_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  financial_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  financial_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  operational_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  operational_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  compliance_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  esg_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  esg_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  cyber_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  cyber_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  geopolitical_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  geopolitical_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  reputational_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  reputational_risk_level: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  strategic_risk_score: number;

  @Column({ type: 'varchar', length: 20, default: RiskLevel.MINIMAL })
  strategic_risk_level: RiskLevel;

  @Column({ type: 'simple-json', nullable: true })
  risk_trend: {
    direction: 'improving' | 'stable' | 'deteriorating';
    changePercent: number;
    periodDays: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  key_risk_factors: Array<{
    dimension: RiskDimension;
    factor: string;
    severity: RiskLevel;
    description: string;
    evidence: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  mitigation_summary: {
    totalPlans: number;
    activePlans: number;
    completedPlans: number;
    overduePlans: number;
    estimatedRiskReduction: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  peer_benchmark: {
    industry: string;
    percentile: number;
    peerAverage: number;
    peerMedian: number;
    topQuartile: number;
    bottomQuartile: number;
  };

  @Column({ type: Date, nullable: true })
  last_assessed_at: Date;

  @Column({ type: Date, nullable: true })
  next_assessment_due: Date;

  @Column({ type: 'int', default: 90 })
  assessment_frequency_days: number;

  @Column({ type: 'uuid', nullable: true })
  assessed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assessed_by_id' })
  assessed_by: User;

  @Column({ type: 'varchar', length: 50, nullable: true })
  model_version: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_score: number;

  @Column({ type: 'simple-json', nullable: true })
  data_sources_used: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @OneToMany(() => RiskSignal, (signal) => signal.risk_profile)
  risk_signals: RiskSignal[];

  @OneToMany(() => RiskAlert, (alert) => alert.risk_profile)
  risk_alerts: RiskAlert[];

  @OneToMany(() => RiskMitigationPlan, (plan) => plan.risk_profile)
  mitigation_plans: RiskMitigationPlan[];

  @OneToMany(() => RiskAssessmentHistory, (history) => history.risk_profile)
  assessment_history: RiskAssessmentHistory[];
}

@Entity('risk_signals')
@Index(['organization_id', 'supplier_id', 'detected_at'])
@Index(['organization_id', 'signal_type', 'severity'])
@Index(['organization_id', 'source', 'detected_at'])
@Index(['supplier_id', 'status'])
export class RiskSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  risk_profile_id: string;

  @ManyToOne(() => SupplierRiskProfile, (profile) => profile.risk_signals)
  @JoinColumn({ name: 'risk_profile_id' })
  risk_profile: SupplierRiskProfile;

  @Column({ type: 'varchar', length: 60 })
  signal_type: RiskSignalType;

  @Column({ type: 'varchar', length: 60 })
  source: RiskSignalSource;

  @Column({ type: 'varchar', length: 500, nullable: true })
  source_reference: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  source_url: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  dimension: RiskDimension;

  @Column({ type: 'varchar', length: 20 })
  severity: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  confidence: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  impact_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  likelihood_score: number;

  @Column({ type: Date })
  detected_at: Date;

  @Column({ type: Date, nullable: true })
  event_date: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  entities: Array<{
    type: 'company' | 'person' | 'location' | 'product' | 'regulation';
    name: string;
    identifier?: string;
    role: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  geolocation: {
    country?: string;
    region?: string;
    city?: string;
    lat?: number;
    lng?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  financial_impact: {
    estimatedMin?: number;
    estimatedMax?: number;
    currency?: string;
    timeframe?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  related_signals: string[];

  @Column({ type: 'simple-json', nullable: true })
  ai_analysis: {
    summary: string;
    keyPoints: string[];
    recommendedActions: string[];
    relatedRisks: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RiskAlert, (alert) => alert.trigger_signal)
  triggered_alerts: RiskAlert[];
}

@Entity('risk_models')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'dimension', 'is_active'])
export class RiskModel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  dimension: RiskDimension;

  @Column({ type: 'varchar', length: 100 })
  model_type: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  framework: string;

  @Column({ type: 'simple-json' })
  features: Array<{
    name: string;
    type: 'numeric' | 'categorical' | 'text' | 'temporal';
    source: string;
    weight: number;
    required: boolean;
  }>;

  @Column({ type: 'simple-json' })
  hyperparameters: Record<string, any>;

  @Column({ type: 'simple-json' })
  training_config: {
    trainSplit: number;
    validationSplit: number;
    testSplit: number;
    targetMetric: string;
    crossValidationFolds: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance_metrics: {
    train: Record<string, number>;
    validation: Record<string, number>;
    test: Record<string, number>;
    featureImportance: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  drift_config: {
    enabled: boolean;
    metrics: string[];
    thresholds: Record<string, number>;
    checkFrequency: string;
  };

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status: string;

  @Column({ type: 'boolean', default: false })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'simple-json', nullable: true })
  model_artifact: {
    storagePath: string;
    format: string;
    sizeBytes: number;
    checksum: string;
  };

  @Column({ type: Date, nullable: true })
  last_trained_at: Date;

  @Column({ type: 'int', nullable: true })
  training_duration_seconds: number;

  @Column({ type: 'uuid', nullable: true })
  trained_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'trained_by_id' })
  trained_by: User;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('risk_alerts')
@Index(['organization_id', 'supplier_id', 'status'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'created_at'])
@Index(['risk_profile_id', 'status'])
export class RiskAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  risk_profile_id: string;

  @ManyToOne(() => SupplierRiskProfile, (profile) => profile.risk_alerts)
  @JoinColumn({ name: 'risk_profile_id' })
  risk_profile: SupplierRiskProfile;

  @Column({ type: 'uuid', nullable: true })
  trigger_signal_id: string;

  @ManyToOne(() => RiskSignal, (signal) => signal.triggered_alerts)
  @JoinColumn({ name: 'trigger_signal_id' })
  trigger_signal: RiskSignal;

  @Column({ type: 'varchar', length: 100 })
  alert_type: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  dimension: RiskDimension;

  @Column({ type: 'varchar', length: 20 })
  severity: AlertSeverity;

  @Column({ type: 'varchar', length: 20, default: AlertStatus.OPEN })
  status: AlertStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  risk_score_delta: number;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledged_by: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by_id' })
  resolved_by: User;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'int', default: 0 })
  escalation_level: number;

  @Column({ type: 'uuid', nullable: true })
  escalated_to_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'escalated_to_id' })
  escalated_to: User;

  @Column({ type: Date, nullable: true })
  escalated_at: Date;

  @Column({ type: Date, nullable: true })
  sla_due_at: Date;

  @Column({ type: 'boolean', default: false })
  sla_breached: boolean;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RiskMitigationPlan, (plan) => plan.alert)
  mitigation_plans: RiskMitigationPlan[];
}

@Entity('risk_mitigation_plans')
@Index(['organization_id', 'supplier_id', 'status'])
@Index(['organization_id', 'risk_dimension', 'status'])
@Index(['alert_id', 'status'])
export class RiskMitigationPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  risk_profile_id: string;

  @ManyToOne(() => SupplierRiskProfile, (profile) => profile.mitigation_plans)
  @JoinColumn({ name: 'risk_profile_id' })
  risk_profile: SupplierRiskProfile;

  @Column({ type: 'uuid', nullable: true })
  alert_id: string;

  @ManyToOne(() => RiskAlert, (alert) => alert.mitigation_plans)
  @JoinColumn({ name: 'alert_id' })
  alert: RiskAlert;

  @Column({ type: 'varchar', length: 40 })
  risk_dimension: RiskDimension;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  objective: string;

  @Column({ type: 'varchar', length: 20, default: MitigationStatus.PLANNED })
  status: MitigationStatus;

  @Column({ type: 'int', default: 3 })
  priority: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  estimated_risk_reduction: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  actual_risk_reduction: number;

  @Column({ type: 'uuid' })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  assignees: string[];

  @Column({ type: Date, nullable: true })
  start_date: Date;

  @Column({ type: Date })
  target_date: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  actions: Array<{
    id: string;
    description: string;
    assigneeId: string;
    dueDate: Date;
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    completedAt?: Date;
    evidence?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    targetDate: Date;
    completedAt?: Date;
    status: 'pending' | 'completed';
  }>;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  budget: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  actual_cost: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  success_criteria: string;

  @Column({ type: 'text', nullable: true })
  lessons_learned: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('supplier_watchlists')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
export class SupplierWatchlist {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20, default: WatchlistStatus.ACTIVE })
  status: WatchlistStatus;

  @Column({ type: 'simple-json' })
  criteria: {
    riskDimensions?: RiskDimension[];
    minRiskLevel?: RiskLevel;
    maxRiskLevel?: RiskLevel;
    signalTypes?: RiskSignalType[];
    geographies?: string[];
    industries?: string[];
    supplierTags?: string[];
    customFilters?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  supplier_ids: string[];

  @Column({ type: 'boolean', default: false })
  auto_add_suppliers: boolean;

  @Column({ type: 'boolean', default: true })
  notification_enabled: boolean;

  @Column({ type: 'varchar', length: 20, default: 'immediate' })
  notification_frequency: string;

  @Column({ type: 'simple-json', nullable: true })
  notification_recipients: string[];

  @Column({ type: Date, nullable: true })
  last_evaluated_at: Date;

  @Column({ type: 'int', default: 24 })
  evaluation_frequency_hours: number;

  @Column({ type: 'int', default: 0 })
  matched_count: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('risk_assessment_history')
@Index(['organization_id', 'supplier_id', 'assessed_at'])
@Index(['risk_profile_id', 'assessed_at'])
export class RiskAssessmentHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  risk_profile_id: string;

  @ManyToOne(() => SupplierRiskProfile, (profile) => profile.assessment_history)
  @JoinColumn({ name: 'risk_profile_id' })
  risk_profile: SupplierRiskProfile;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  overall_risk_score: number;

  @Column({ type: 'varchar', length: 20 })
  overall_risk_level: RiskLevel;

  @Column({ type: 'simple-json' })
  dimension_scores: Record<RiskDimension, { score: number; level: RiskLevel }>;

  @Column({ type: 'simple-json', nullable: true })
  key_factors: Array<{
    dimension: RiskDimension;
    factor: string;
    severity: RiskLevel;
    description: string;
  }>;

  @Column({ type: 'int', default: 0 })
  signals_considered: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  model_version: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_score: number;

  @Column({ type: 'varchar', length: 50, default: 'scheduled' })
  assessment_type: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  triggered_by: string;

  @Column({ type: 'uuid', nullable: true })
  assessed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assessed_by_id' })
  assessed_by: User;

  @Column({ type: Date })
  assessed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('peer_benchmarking')
@Index(['organization_id', 'industry', 'dimension'])
@Index(['organization_id', 'supplier_id', 'dimension'])
export class PeerBenchmarking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'varchar', length: 100 })
  industry: string;

  @Column({ type: 'varchar', length: 40 })
  dimension: RiskDimension;

  @Column({ type: 'int' })
  peer_group_size: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  peer_average: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  peer_median: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  top_quartile: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  bottom_quartile: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  percentile: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  supplier_score: number;

  @Column({ type: 'int', nullable: true })
  supplier_rank: number;

  @Column({ type: Date })
  benchmark_date: Date;

  @Column({ type: 'varchar', length: 100 })
  data_source: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export const AISupplierRiskIntelligenceEntities = [
  SupplierRiskProfile,
  RiskSignal,
  RiskModel,
  RiskAlert,
  RiskMitigationPlan,
  SupplierWatchlist,
  RiskAssessmentHistory,
  PeerBenchmarking,
];
