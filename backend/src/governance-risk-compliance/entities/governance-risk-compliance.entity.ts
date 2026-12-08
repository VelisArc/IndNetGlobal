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

export enum RegulationType {
  GDPR = 'gdpr',
  CCPA = 'ccpa',
  SOX = 'sox',
  HIPAA = 'hipaa',
  PCI_DSS = 'pci_dss',
  ISO_27001 = 'iso_27001',
  ISO_9001 = 'iso_9001',
  ISO_14001 = 'iso_14001',
  ISO_45001 = 'iso_45001',
  NIST_CSF = 'nist_csf',
  NIST_800_53 = 'nist_800_53',
  SOC2 = 'soc2',
  FEDRAMP = 'fedramp',
  CMMC = 'cmmc',
  CUSTOMS = 'customs',
  TRADE = 'trade',
  ENVIRONMENTAL = 'environmental',
  LABOR = 'labor',
  ANTI_CORRUPTION = 'anti_corruption',
  DATA_LOCALIZATION = 'data_localization',
  INDUSTRY_SPECIFIC = 'industry_specific',
  CUSTOM = 'custom',
}

export enum RegulationStatus {
  APPLICABLE = 'applicable',
  NOT_APPLICABLE = 'not_applicable',
  UNDER_REVIEW = 'under_review',
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PARTIAL = 'partial',
  EXEMPT = 'exempt',
}

export enum RiskCategory {
  STRATEGIC = 'strategic',
  OPERATIONAL = 'operational',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
  REPUTATIONAL = 'reputational',
  CYBERSECURITY = 'cybersecurity',
  PHYSICAL_SECURITY = 'physical_security',
  BUSINESS_CONTINUITY = 'business_continuity',
  THIRD_PARTY = 'third_party',
  ENVIRONMENTAL = 'environmental',
  LEGAL = 'legal',
  HUMAN_CAPITAL = 'human_capital',
  TECHNOLOGY = 'technology',
  MARKET = 'market',
  CREDIT = 'credit',
  LIQUIDITY = 'liquidity',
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
  VERY_LOW = 'very_low',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
  CRITICAL = 'critical',
}

export enum ControlType {
  PREVENTIVE = 'preventive',
  DETECTIVE = 'detective',
  CORRECTIVE = 'corrective',
  DIRECTIVE = 'directive',
  COMPENSATING = 'compensating',
}

export enum ControlStatus {
  DESIGNED = 'designed',
  IMPLEMENTED = 'implemented',
  TESTED = 'tested',
  EFFECTIVE = 'effective',
  INEFFECTIVE = 'ineffective',
  DEPRECATED = 'deprecated',
}

export enum ControlFrequency {
  CONTINUOUS = 'continuous',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUALLY = 'semi_annually',
  ANNUALLY = 'annually',
  AD_HOC = 'ad_hoc',
}

export enum PolicyStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  SUPERSEDED = 'superseded',
}

export enum AuditType {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
  REGULATORY = 'regulatory',
  SUPPLIER = 'supplier',
  IT = 'it',
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  COMPLIANCE = 'compliance',
  SECURITY = 'security',
  PRIVACY = 'privacy',
  ESG = 'esg',
  CUSTOM = 'custom',
}

export enum AuditStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  FIELDWORK = 'fieldwork',
  REPORTING = 'reporting',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum FindingSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum FindingStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  VERIFIED = 'verified',
  CLOSED = 'closed',
  ACCEPTED_RISK = 'accepted_risk',
  DEFERRED = 'deferred',
}

export enum IncidentType {
  DATA_BREACH = 'data_breach',
  SECURITY_INCIDENT = 'security_incident',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  OPERATIONAL_FAILURE = 'operational_failure',
  SERVICE_OUTAGE = 'service_outage',
  SAFETY_INCIDENT = 'safety_incident',
  ENVIRONMENTAL_INCIDENT = 'environmental_incident',
  FRAUD = 'fraud',
  WHISTLEBLOWER = 'whistleblower',
  THIRD_PARTY = 'third_party',
  NEAR_MISS = 'near_miss',
  OTHER = 'other',
}

export enum IncidentStatus {
  REPORTED = 'reported',
  TRIAGED = 'triaged',
  INVESTIGATING = 'investigating',
  CONTAINED = 'contained',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum IncidentSeverity {
  SEV1 = 'sev1', // Critical - immediate response
  SEV2 = 'sev2', // High - urgent response
  SEV3 = 'sev3', // Medium - timely response
  SEV4 = 'sev4', // Low - scheduled response
  SEV5 = 'sev5', // Informational
}

export enum TrainingStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
  OVERDUE = 'overdue',
  EXEMPT = 'exempt',
}

@Entity('grc_regulations')
@Index(['organization_id', 'regulation_type', 'jurisdiction'], { unique: true })
@Index(['organization_id', 'status'])
export class GRCRegulation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: RegulationType,
  })
  regulation_type: RegulationType;

  @Column({ length: 100 })
  jurisdiction: string; // Country, state, region

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  official_reference: string; // URL or document reference

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    business_units?: string[];
    data_types?: string[];
    processes?: string[];
    systems?: string[];
    third_parties?: boolean;
    geographies?: string[];
  };

  @Column({
    type: 'simple-enum',
    enum: RegulationStatus,
    default: RegulationStatus.UNDER_REVIEW,
  })
  status: RegulationStatus;

  @Column({ nullable: true })
  effective_date: Date;

  @Column({ nullable: true })
  last_updated: Date;

  @Column({ nullable: true })
  next_review_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  requirements: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    mandatory: boolean;
    testing_frequency: ControlFrequency;
    evidence_required: string[];
    related_controls?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  penalties: {
    monetary_fines?: { min: number; max: number; currency: string };
    non_monetary?: string[];
    enforcement_actions?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  exemptions: Array<{
    reason: string;
    approved_by: string;
    approved_at: string;
    expires_at?: string;
    conditions?: string[];
  }>;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_risks')
@Index(['organization_id', 'risk_number'], { unique: true })
@Index(['organization_id', 'category', 'status'])
@Index(['organization_id', 'owner_id'])
@Index(['organization_id', 'inherent_rating'])
export class GRCRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  risk_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: RiskCategory,
  })
  category: RiskCategory;

  @Column({ length: 100, nullable: true })
  sub_category: string;

  @Column({ type: 'simple-json', nullable: true })
  risk_statement: {
    event: string;
    cause: string;
    impact: string;
  };

  @Column({
    type: 'simple-enum',
    enum: RiskLikelihood,
  })
  inherent_likelihood: RiskLikelihood;

  @Column({
    type: 'simple-enum',
    enum: RiskImpact,
  })
  inherent_impact: RiskImpact;

  @Column({
    type: 'simple-enum',
    enum: RiskRating,
  })
  inherent_rating: RiskRating;

  @Column({
    type: 'simple-enum',
    enum: RiskLikelihood,
    nullable: true,
  })
  residual_likelihood: RiskLikelihood;

  @Column({
    type: 'simple-enum',
    enum: RiskImpact,
    nullable: true,
  })
  residual_impact: RiskImpact;

  @Column({
    type: 'simple-enum',
    enum: RiskRating,
    nullable: true,
  })
  residual_rating: RiskRating;

  @Column({
    type: 'simple-enum',
    enum: RiskLikelihood,
    nullable: true,
  })
  target_likelihood: RiskLikelihood;

  @Column({
    type: 'simple-enum',
    enum: RiskImpact,
    nullable: true,
  })
  target_impact: RiskImpact;

  @Column({
    type: 'simple-enum',
    enum: RiskRating,
    nullable: true,
  })
  target_rating: RiskRating;

  @Column({ type: 'simple-json', nullable: true })
  risk_drivers: Array<{
    driver: string;
    description: string;
    likelihood_contribution: number;
    impact_contribution: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  consequences: Array<{
    category: string;
    description: string;
    financial_impact?: { min: number; max: number; currency: string };
    non_financial_impact?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  key_risk_indicators: Array<{
    name: string;
    description: string;
    threshold_green: number;
    threshold_yellow: number;
    threshold_red: number;
    current_value?: number;
    frequency: ControlFrequency;
    data_source: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  risk_appetite: {
    statement: string;
    tolerance_level: RiskRating;
    approved_by: string;
    approved_at: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  treatment_plan: {
    strategy: 'avoid' | 'reduce' | 'transfer' | 'accept' | 'exploit';
    description: string;
    target_date: string;
    owner: string;
    budget?: number;
    success_criteria: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  related_regulations: string[];

  @Column({ type: 'simple-json', nullable: true })
  related_risks: string[];

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'varchar', default: 'active' })
  status: 'active' | 'monitoring' | 'closed' | 'archived';

  @Column({ nullable: true })
  identified_at: Date;

  @Column({ nullable: true })
  last_assessed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  assessed_by_id: string;

  @Column({ nullable: true })
  next_assessment_due: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_controls')
@Index(['organization_id', 'control_number'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'owner_id'])
@Index(['organization_id', 'frequency'])
export class GRCControl {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  control_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ControlType,
  })
  type: ControlType;

  @Column({
    type: 'simple-enum',
    enum: ControlStatus,
    default: ControlStatus.DESIGNED,
  })
  status: ControlStatus;

  @Column({
    type: 'simple-enum',
    enum: ControlFrequency,
  })
  frequency: ControlFrequency;

  @Column({ type: 'simple-json', nullable: true })
  automation: {
    automated: boolean;
    tool?: string;
    script?: string;
    scheduling?: string;
    alerting?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  procedure: {
    steps: Array<{
      order: number;
      description: string;
      responsible_role: string;
      evidence_required: string[];
      system_references?: string[];
    }>;
    inputs: string[];
    outputs: string[];
    exception_handling?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  design_effectiveness: {
    assessed: boolean;
    rating?: 'effective' | 'needs_improvement' | 'ineffective';
    assessed_by?: string;
    assessed_at?: string;
    findings?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  operating_effectiveness: {
    assessed: boolean;
    rating?: 'effective' | 'needs_improvement' | 'ineffective';
    assessed_by?: string;
    assessed_at?: string;
    sample_size?: number;
    exceptions_found?: number;
    findings?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  testing: {
    last_tested_at?: string;
    next_test_due?: string;
    test_plan?: string;
    test_results?: Array<{
      period: string;
      sample_size: number;
      exceptions: number;
      rating: 'pass' | 'fail' | 'conditional';
      tested_by: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  mapped_risks: string[];

  @Column({ type: 'simple-json', nullable: true })
  mapped_regulations: string[];

  @Column({ type: 'simple-json', nullable: true })
  mapped_policies: string[];

  @Column({ type: 'simple-json', nullable: true })
  mapped_frameworks: string[]; // NIST, ISO, COSO, COBIT, etc;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  reviewer_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewer_id' })
  reviewer: User;

  @Column({ nullable: true })
  implemented_at: Date;

  @Column({ nullable: true })
  last_reviewed_at: Date;

  @Column({ nullable: true })
  next_review_due: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_policies')
@Index(['organization_id', 'policy_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
export class GRCPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  policy_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    business_units?: string[];
    roles?: string[];
    geographies?: string[];
    systems?: string[];
    third_parties?: boolean;
  };

  @Column({
    type: 'simple-enum',
    enum: PolicyStatus,
    default: PolicyStatus.DRAFT,
  })
  status: PolicyStatus;

  @Column({ type: 'simple-json' })
  content: {
    sections: Array<{
      id: string;
      title: string;
      content: string;
      order: number;
      mandatory: boolean;
    }>;
    definitions?: Record<string, string>;
    references?: Array<{ title: string; url: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  version: {
    number: string;
    effective_date: string;
    previous_version_id?: string;
    change_summary: string;
  };

  @Column({ nullable: true })
  review_cycle_months: number;

  @Column({ nullable: true })
  last_reviewed_at: Date;

  @Column({ nullable: true })
  next_review_due: Date;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  approver_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  acknowledgments: Array<{
    user_id: string;
    acknowledged_at: string;
    version: string;
    method: 'electronic' | 'physical' | 'training';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  exceptions: Array<{
    reason: string;
    approved_by: string;
    approved_at: string;
    expires_at: string;
    conditions: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  related_regulations: string[];

  @Column({ type: 'simple-json', nullable: true })
  related_controls: string[];

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_audits')
@Index(['organization_id', 'audit_number'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'planned_start', 'planned_end'])
export class GRCAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  audit_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({
    type: 'simple-enum',
    enum: AuditType,
  })
  type: AuditType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    business_units: string[];
    processes: string[];
    systems: string[];
    locations: string[];
    regulations: string[];
    controls: string[];
    time_period: { start: string; end: string };
  };

  @Column({ type: 'simple-json', nullable: true })
  criteria: string[];

  @Column({
    type: 'simple-enum',
    enum: AuditStatus,
    default: AuditStatus.PLANNED,
  })
  status: AuditStatus;

  @Column({ nullable: true })
  planned_start: Date;

  @Column({ nullable: true })
  planned_end: Date;

  @Column({ nullable: true })
  actual_start: Date;

  @Column({ nullable: true })
  actual_end: Date;

  @Column({ type: 'simple-json' })
  team: {
    lead_auditor: string;
    auditors: Array<{
      user_id: string;
      role: string;
      allocated_days: number;
    }>;
    observers?: Array<{ user_id: string; role: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  schedule: Array<{
    phase: string;
    planned_start: string;
    planned_end: string;
    actual_start?: string;
    actual_end?: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
    deliverables: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  findings_summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  report: {
    executive_summary: string;
    detailed_findings: string;
    recommendations: string[];
    management_response: string;
    report_url?: string;
    issued_at?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_findings')
@Index(['organization_id', 'audit_id'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'owner_id', 'status'])
export class GRCFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  audit_id: string;

  @ManyToOne(() => GRCAudit)
  @JoinColumn({ name: 'audit_id' })
  audit: GRCAudit;

  @Column({ length: 50 })
  finding_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: FindingSeverity,
  })
  severity: FindingSeverity;

  @Column({
    type: 'simple-enum',
    enum: FindingStatus,
    default: FindingStatus.OPEN,
  })
  status: FindingStatus;

  @Column({ type: 'simple-json' })
  criteria: {
    requirement: string;
    control_reference?: string;
    regulation_reference?: string;
    policy_reference?: string;
  };

  @Column({ type: 'simple-json' })
  condition: {
    observed: string;
    evidence: string[];
    root_cause: string;
    affected_entities: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  impact: {
    financial?: { amount: number; currency: string };
    operational?: string;
    reputational?: string;
    compliance?: string;
    risk_rating?: RiskRating;
  };

  @Column({ type: 'simple-json', nullable: true })
  recommendation: {
    description: string;
    priority: 'immediate' | 'high' | 'medium' | 'low';
    estimated_effort: string;
    estimated_cost?: number;
    target_date: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  management_response: {
    agreed: boolean;
    response: string;
    action_plan: string;
    responsible_person: string;
    target_completion_date: string;
    resources_required: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  remediation: {
    actions_taken: Array<{
      action: string;
      completed_at: string;
      completed_by: string;
      evidence: string[];
    }>;
    verification: {
      verified: boolean;
      verified_by?: string;
      verified_at?: string;
      verification_method: string;
      evidence: string[];
    };
    residual_risk?: FindingSeverity;
  };

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ nullable: true })
  target_date: Date;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by_id' })
  resolved_by: User;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_incidents')
@Index(['organization_id', 'incident_number'], { unique: true })
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'reported_at'])
export class GRCIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  incident_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({
    type: 'simple-enum',
    enum: IncidentType,
  })
  type: IncidentType;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: IncidentSeverity,
  })
  severity: IncidentSeverity;

  @Column({
    type: 'simple-enum',
    enum: IncidentStatus,
    default: IncidentStatus.REPORTED,
  })
  status: IncidentStatus;

  @Column({ type: 'simple-json', nullable: true })
  timeline: Array<{
    timestamp: string;
    event: string;
    actor: string;
    details: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  affected_systems: string[];

  @Column({ type: 'simple-json', nullable: true })
  affected_data: {
    categories: string[];
    record_count?: number;
    pii_involved: boolean;
    sensitivity: 'public' | 'internal' | 'confidential' | 'restricted';
  };

  @Column({ type: 'simple-json', nullable: true })
  root_cause: {
    identified: boolean;
    description?: string;
    contributing_factors?: string[];
    identified_at?: string;
    identified_by?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  containment: {
    actions: Array<{
      action: string;
      performed_by: string;
      performed_at: string;
      status: 'planned' | 'in_progress' | 'completed';
    }>;
    completed_at?: string;
    effectiveness?: 'full' | 'partial' | 'failed';
  };

  @Column({ type: 'simple-json', nullable: true })
  remediation: {
    actions: Array<{
      action: string;
      owner: string;
      due_date: string;
      status: 'not_started' | 'in_progress' | 'completed';
      completed_at?: string;
    }>;
    lessons_learned: string[];
    process_improvements: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  notifications: {
    internal: Array<{
      role: string;
      notified_at: string;
      method: string;
    }>;
    external: Array<{
      party: string;
      notified_at: string;
      method: string;
      reference?: string;
    }>;
    regulatory: Array<{
      authority: string;
      notified_at: string;
      deadline: string;
      reference: string;
    }>;
    affected_parties: Array<{
      party: string;
      notified_at: string;
      method: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  financial_impact: {
    direct_costs: number;
    indirect_costs: number;
    regulatory_fines: number;
    legal_costs: number;
    insurance_recovery: number;
    currency: string;
  };

  @Column({ type: 'uuid', nullable: true })
  reporter_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column()
  reported_at: Date;

  @Column({ nullable: true })
  triaged_at: Date;

  @Column({ nullable: true })
  contained_at: Date;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ nullable: true })
  closed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_training')
@Index(['organization_id', 'policy_id'])
@Index(['organization_id', 'user_id', 'status'])
@Index(['organization_id', 'due_date', 'status'])
export class GRCTraining {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  policy_id: string;

  @ManyToOne(() => GRCPolicy)
  @JoinColumn({ name: 'policy_id' })
  policy: GRCPolicy;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  content: {
    modules: Array<{
      id: string;
      title: string;
      duration_minutes: number;
      content_type: 'video' | 'document' | 'interactive' | 'quiz' | 'scenario';
      url?: string;
      passing_score?: number;
    }>;
    total_duration_minutes: number;
    language: string;
  };

  @Column({
    type: 'simple-enum',
    enum: TrainingStatus,
    default: TrainingStatus.NOT_STARTED,
  })
  status: TrainingStatus;

  @Column({ nullable: true })
  assigned_at: Date;

  @Column({ nullable: true })
  due_date: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score: number;

  @Column({ type: 'simple-json', nullable: true })
  attempts: Array<{
    attempt_number: number;
    started_at: string;
    completed_at: string;
    score: number;
    passed: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  certificate: {
    issued: boolean;
    issued_at?: string;
    certificate_number?: string;
    expires_at?: string;
    verification_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  reminders_sent: Array<{
    sent_at: string;
    type: 'email' | 'in_app' | 'sms';
  }>;

  @Column({ type: 'uuid', nullable: true })
  assigned_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_by_id' })
  assigned_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_third_party_risk')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'inherent_risk_rating'])
@Index(['organization_id', 'assessment_status'])
export class GRCThirdPartyRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ length: 50 })
  assessment_number: string;

  @Column({ type: 'varchar', length: 100 })
  tier: 'critical' | 'high' | 'medium' | 'low';

  @Column({ type: 'simple-json' })
  assessment_scope: {
    categories: string[];
    regulations: string[];
    certifications_required: string[];
    questionnaires: string[];
    onsite_visit_required: boolean;
  };

  @Column({
    type: 'simple-enum',
    enum: RiskRating,
  })
  inherent_risk_rating: RiskRating;

  @Column({
    type: 'simple-enum',
    enum: RiskRating,
    nullable: true,
  })
  residual_risk_rating: RiskRating;

  @Column({ type: 'varchar', default: 'not_started' })
  assessment_status: 'not_started' | 'in_progress' | 'under_review' | 'completed' | 'expired';

  @Column({ type: 'simple-json', nullable: true })
  questionnaire_responses: Array<{
    question_id: string;
    question: string;
    response: string;
    evidence_provided: boolean;
    reviewer_notes?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  document_review: Array<{
    document_type: string;
    provided: boolean;
    reviewed: boolean;
    expiry_date?: string;
    findings?: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  onsite_visit: {
    conducted: boolean;
    date?: string;
    auditors: string[];
    findings: string[];
    report_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  continuous_monitoring: {
    enabled: boolean;
    data_sources: string[];
    alerts_configured: string[];
    last_check: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  contract_provisions: {
    right_to_audit: boolean;
    data_protection: boolean;
    business_continuity: boolean;
    incident_notification: boolean;
    insurance_requirements: boolean;
    termination_clauses: boolean;
  };

  @Column({ nullable: true })
  assessed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  assessed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assessed_by_id' })
  assessed_by: User;

  @Column({ nullable: true })
  next_assessment_due: Date;

  @Column({ nullable: true })
  contract_expiry: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('grc_business_continuity')
@Index(['organization_id', 'plan_number'], { unique: true })
@Index(['organization_id', 'status'])
export class GRCBusinessContinuity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  plan_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'simple-json' })
  scope: {
    business_functions: string[];
    systems: string[];
    locations: string[];
    maximum_tolerable_downtime_hours: number;
    recovery_time_objective_hours: number;
    recovery_point_objective_hours: number;
  };

  @Column({ type: 'simple-json' })
  strategies: {
    prevention: string[];
    mitigation: string[];
    response: string[];
    recovery: string[];
  };

  @Column({ type: 'simple-json' })
  teams: Array<{
    name: string;
    role: string;
    members: Array<{ user_id: string; contact: string; backup?: string }>;
    responsibilities: string[];
  }>;

  @Column({ type: 'simple-json' })
  communication_plan: {
    internal: Array<{ audience: string; channels: string[]; frequency: string }>;
    external: Array<{ stakeholder: string; contact: string; template: string }>;
    regulatory: Array<{ authority: string; contact: string; timeline: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  testing: {
    last_test: string;
    next_test: string;
    test_type: 'tabletop' | 'simulation' | 'parallel' | 'full_cutover';
    results: {
      passed: boolean;
      rto_achieved: boolean;
      rpo_achieved: boolean;
      issues: string[];
      improvements: string[];
    };
  };

  @Column({ type: 'varchar', default: 'draft' })
  status: 'draft' | 'approved' | 'active' | 'under_review' | 'archived';

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  last_reviewed_at: Date;

  @Column({ nullable: true })
  next_review_due: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}