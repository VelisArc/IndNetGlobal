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
import { Supplier } from '../../srm/entities/supplier.entity';

export enum ESGCategory {
  ENVIRONMENTAL = 'environmental',
  SOCIAL = 'social',
  GOVERNANCE = 'governance',
}

export enum ESGMetricType {
  // Environmental
  CARBON_EMISSIONS_SCOPE1 = 'carbon_emissions_scope1',
  CARBON_EMISSIONS_SCOPE2 = 'carbon_emissions_scope2',
  CARBON_EMISSIONS_SCOPE3 = 'carbon_emissions_scope3',
  ENERGY_CONSUMPTION = 'energy_consumption',
  RENEWABLE_ENERGY_PCT = 'renewable_energy_pct',
  WATER_USAGE = 'water_usage',
  WATER_RECYCLED_PCT = 'water_recycled_pct',
  WASTE_GENERATED = 'waste_generated',
  WASTE_RECYCLED_PCT = 'waste_recycled_pct',
  WASTE_HAZARDOUS = 'waste_hazardous',
  AIR_POLLUTION = 'air_pollution',
  BIODIVERSITY_IMPACT = 'biodiversity_impact',
  LAND_USE = 'land_use',

  // Social
  EMPLOYEE_COUNT = 'employee_count',
  FEMALE_EMPLOYEE_PCT = 'female_employee_pct',
  FEMALE_LEADERSHIP_PCT = 'female_leadership_pct',
  MINORITY_EMPLOYEE_PCT = 'minority_employee_pct',
  MINORITY_LEADERSHIP_PCT = 'minority_leadership_pct',
  EMPLOYEE_TURNOVER = 'employee_turnover',
  TRAINING_HOURS_PER_EMPLOYEE = 'training_hours_per_employee',
  LOST_TIME_INJURY_RATE = 'lost_time_injury_rate',
  FATALITIES = 'fatalities',
  LIVING_WAGE_COMPLIANCE = 'living_wage_compliance',
  CHILD_LABOR_POLICY = 'child_labor_policy',
  FORCED_LABOR_POLICY = 'forced_labor_policy',
  FREEDOM_OF_ASSOCIATION = 'freedom_of_association',
  COMMUNITY_INVESTMENT = 'community_investment',
  VOLUNTEER_HOURS = 'volunteer_hours',

  // Governance
  BOARD_INDEPENDENCE_PCT = 'board_independence_pct',
  BOARD_FEMALE_PCT = 'board_female_pct',
  BOARD_MINORITY_PCT = 'board_minority_pct',
  ANTI_CORRUPTION_POLICY = 'anti_corruption_policy',
  WHISTLEBLOWER_PROTECTION = 'whistleblower_protection',
  DATA_PRIVACY_COMPLIANCE = 'data_privacy_compliance',
  CYBERSECURITY_CERTIFICATION = 'cybersecurity_certification',
  ESG_REPORTING = 'esg_reporting',
  SUSTAINABILITY_LINKED_COMPENSATION = 'sustainability_linked_compensation',
  SUPPLIER_ESG_REQUIREMENTS = 'supplier_esg_requirements',
  POLITICAL_CONTRIBUTIONS = 'political_contributions',
  LOBBYING_EXPENDITURES = 'lobbying_expenditures',
  TAX_TRANSPARENCY = 'tax_transparency',
}

export enum ESGReportingFramework {
  GRI = 'gri',
  SASB = 'sasb',
  TCFD = 'tcfd',
  CDP = 'cdp',
  UNGC = 'ungc', // UN Global Compact
  SFDR = 'sfdr', // EU Sustainable Finance Disclosure Regulation
  CSRD = 'csrd', // EU Corporate Sustainability Reporting Directive
  ISSB = 'issb', // International Sustainability Standards Board
  CUSTOM = 'custom',
}

export enum ESGAssessmentStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum ESGRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('esg_assessments')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['assessment_date'])
export class ESGAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  supplier_id: string;

  @ManyToOne(() => Supplier, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'date' })
  assessment_date: Date;

  @Column({ type: 'date', nullable: true })
  period_start: Date;

  @Column({ type: 'date', nullable: true })
  period_end: Date;

  @Column({
    type: 'enum',
    enum: ESGAssessmentStatus,
    default: ESGAssessmentStatus.NOT_STARTED,
  })
  status: ESGAssessmentStatus;

  @Column('simple-json')
  frameworks: ESGReportingFramework[];

  @Column('simple-json')
  metrics: Array<{
    type: ESGMetricType;
    category: ESGCategory;
    value: number | string;
    unit: string;
    target?: number;
    baseline?: number;
    year_over_year_change?: number;
    data_quality: 'measured' | 'estimated' | 'reported' | 'not_available';
    source: string;
    verification_status: 'verified' | 'self_reported' | 'third_party' | 'not_verified';
    last_updated: Date;
  }>;

  @Column('simple-json', { nullable: true })
  scores: {
    environmental: number; // 0-100
    social: number;
    governance: number;
    overall: number;
    methodology: string;
  };

  @Column('simple-json', { nullable: true })
  risk_assessment: Array<{
    category: ESGCategory;
    risk: string;
    level: ESGRiskLevel;
    likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    impact: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';
    mitigation: string;
    owner: string;
  }>;

  @Column('simple-json', { nullable: true })
  targets: Array<{
    metric: ESGMetricType;
    target_value: number;
    target_date: Date;
    baseline_value: number;
    baseline_date: Date;
    progress: number; // 0-100
    status: 'on_track' | 'at_risk' | 'off_track' | 'achieved';
  }>;

  @Column('simple-json', { nullable: true })
  initiatives: Array<{
    name: string;
    description: string;
    category: ESGCategory;
    status: 'planned' | 'in_progress' | 'completed' | 'on_hold';
    start_date: Date;
    end_date?: Date;
    budget?: number;
    kpis: string[];
    owner: string;
  }>;

  @Column('simple-json', { nullable: true })
  certifications: Array<{
    name: string;
    issuer: string;
    issued_date: Date;
    expiry_date?: Date;
    scope: string;
    certificate_number: string;
  }>;

  @Column({ type: 'text', nullable: true })
  narrative_report: string;

  @Column({ nullable: true })
  prepared_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'prepared_by' })
  preparer: User;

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

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface ESGAssessmentCreateRequest {
  organization_id: string;
  supplier_id?: string;
  assessment_date: Date;
  period_start?: Date;
  period_end?: Date;
  frameworks: ESGReportingFramework[];
  metrics: ESGAssessment['metrics'];
}

export interface ESGMetricInput {
  type: ESGMetricType;
  category: ESGCategory;
  value: number | string;
  unit: string;
  target?: number;
  baseline?: number;
  data_quality: 'measured' | 'estimated' | 'reported' | 'not_available';
  source: string;
  verification_status: 'verified' | 'self_reported' | 'third_party' | 'not_verified';
}

export interface ESGReportRequest {
  organization_id: string;
  supplier_id?: string;
  framework: ESGReportingFramework;
  period_start: Date;
  period_end: Date;
  format: 'pdf' | 'excel' | 'json' | 'xbrl';
}

export interface ESGBenchmarkRequest {
  organization_id: string;
  industry?: string;
  region?: string;
  metrics: ESGMetricType[];
  peer_group?: string;
}
