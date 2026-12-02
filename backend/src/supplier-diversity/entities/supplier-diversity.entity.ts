import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Ownership classifications recognised by enterprise supplier-diversity programmes. */
export const DIVERSITY_CATEGORIES = [
  'minority_owned',
  'women_owned',
  'veteran_owned',
  'disabled_owned',
  'lgbtq_owned',
  'tribal_owned',
  'small_business',
  'micro_business',
  'socially_disadvantaged',
  'student_owned',
] as const;
export type DiversityCategory = (typeof DIVERSITY_CATEGORIES)[number];

export const VERIFICATION_STATUSES = [
  'pending',
  'verified',
  'rejected',
  'expired',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const CERTIFICATION_TYPES = [
  'minority_business_enterprise',
  'women_business_enterprise',
  'veteran_business_enterprise',
  'disabled_business_enterprise',
  'small_business_enterprise',
  'small_disadvantaged_business',
  'tribal_business',
  'lgbtq_business',
  'green_business',
  'local_content',
  'custom',
] as const;
export type CertificationType = (typeof CERTIFICATION_TYPES)[number];

export const GOAL_PERIOD_TYPES = ['annual', 'quarterly', 'monthly'] as const;
export type GoalPeriodType = (typeof GOAL_PERIOD_TYPES)[number];

export const GOAL_STATUSES = [
  'draft',
  'active',
  'achieved',
  'at_risk',
  'missed',
  'closed',
] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const TENDER_STATUSES = ['draft', 'active', 'waived', 'closed'] as const;
export type TenderStatus = (typeof TENDER_STATUSES)[number];

export const ASSESSMENT_BANDS = [
  'excellent',
  'strong',
  'developing',
  'weak',
] as const;
export type AssessmentBand = (typeof ASSESSMENT_BANDS)[number];

export interface ScoreBreakdown {
  ownership: number;
  certification: number;
  transparency: number;
  concentration: number;
}

export interface AssessmentEvidence {
  label: string;
  detail: string;
}

@Entity('diversity_supplier_profiles')
@Check(
  'CHK_diversity_profile_verification',
  "verification_status IN ('pending','verified','rejected','expired')",
)
@Check(
  'CHK_diversity_profile_status',
  "status IN ('active','inactive','suspended')",
)
@Index('UQ_diversity_profile_supplier', ['organization_id', 'supplier_id'], {
  unique: true,
})
@Index('UQ_diversity_profile_code', ['organization_id', 'profile_code'], {
  unique: true,
})
@Index('IDX_diversity_profile_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_diversity_profile_org_verification', [
  'organization_id',
  'verification_status',
])
export class DiversitySupplierProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  profile_code: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string | null;

  @Column({ length: 240 })
  supplier_name: string;

  @Column({ length: 120, default: '' })
  supplier_code: string;

  @Column({ type: 'simple-json', default: '[]' })
  categories: DiversityCategory[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  ownership_percentage: number;

  @Column({ length: 120, default: '' })
  country: string;

  @Column({ length: 120, default: '' })
  state: string;

  @Column({ length: 120, default: '' })
  region: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  verification_status: VerificationStatus;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string | null;

  @Column({ type: Date, nullable: true })
  verified_at: Date | null;

  @Column({ type: Date, nullable: true })
  certification_expires_on: string | null;

  @Column({ type: 'text', default: '' })
  evidence_reference: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  diversity_score: number;

  @Column({ length: 20, default: 'active' })
  status: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('diversity_certifications')
@Check(
  'CHK_diversity_cert_verification',
  "verification_status IN ('pending','verified','rejected','expired')",
)
@Index('UQ_diversity_cert_number', ['organization_id', 'certificate_number'], {
  unique: true,
})
@Index('IDX_diversity_cert_expiry', [
  'organization_id',
  'verification_status',
  'expiry_date',
])
export class DiversityCertification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  profile_id: string;

  @Column({ type: 'varchar', length: 60 })
  certification_type: CertificationType;

  @Column({ length: 40 })
  certificate_number: string;

  @Column({ length: 200, default: '' })
  issuing_body: string;

  @Column({ type: Date })
  issue_date: string;

  @Column({ type: Date })
  expiry_date: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  verification_status: VerificationStatus;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string | null;

  @Column({ type: Date, nullable: true })
  verified_at: Date | null;

  @Column({ length: 500, default: '' })
  document_url: string;

  @Column({ length: 200, default: '' })
  scope: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('diversity_spend_goals')
@Check(
  'CHK_diversity_goal_period',
  "period_type IN ('annual','quarterly','monthly')",
)
@Check(
  'CHK_diversity_goal_status',
  "status IN ('draft','active','achieved','at_risk','missed','closed')",
)
@Index('UQ_diversity_goal_period', ['organization_id', 'period_key', 'category'], {
  unique: true,
})
@Index('IDX_diversity_goal_org_status', ['organization_id', 'status'])
export class DiversitySpendGoal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 20 })
  period_key: string;

  @Column({ type: 'varchar', length: 16, default: 'annual' })
  period_type: GoalPeriodType;

  @Column({ length: 120, default: 'all' })
  category: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  target_percentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  target_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_spend_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  diversity_spend_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  actual_percentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  gap_amount: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: GoalStatus;

  @Column({ type: 'uuid', nullable: true })
  owner_user_id: string | null;

  @Column({ type: Date, nullable: true })
  calculated_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('diversity_tender_requirements')
@Check(
  'CHK_diversity_tender_status',
  "status IN ('draft','active','waived','closed')",
)
@Index('IDX_diversity_tender_org_status', ['organization_id', 'status'])
export class DiversityTenderRequirement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  requirement_name: string;

  @Column({ type: 'uuid', nullable: true })
  rfx_id: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_participation_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  target_award_percentage: number;

  @Column({ default: false })
  enforce_on_award: boolean;

  @Column({ type: 'simple-json', default: '[]' })
  invited_supplier_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  diverse_participant_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  diverse_awarded_ids: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  participation_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  award_percentage: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: TenderStatus;

  @Column({ type: 'text', default: '' })
  waiver_reason: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('diversity_assessments')
@Check(
  'CHK_diversity_assessment_band',
  "score_band IN ('excellent','strong','developing','weak')",
)
@Index('IDX_diversity_assessment_org_profile', [
  'organization_id',
  'profile_id',
  'created_at',
])
export class DiversityAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  profile_id: string;

  @Column({ type: Date })
  assessment_date: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_score: number;

  @Column({ type: 'varchar', length: 20, default: 'developing' })
  score_band: AssessmentBand;

  @Column({ type: 'simple-json', default: '{}' })
  criteria_scores: ScoreBreakdown;

  @Column({ type: 'simple-json', default: '[]' })
  strengths: AssessmentEvidence[];

  @Column({ type: 'simple-json', default: '[]' })
  gaps: AssessmentEvidence[];

  @Column({ type: 'simple-json', default: '[]' })
  recommendations: AssessmentEvidence[];

  @Column({ type: 'uuid', nullable: true })
  assessor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('diversity_program_configs')
@Index('UQ_diversity_program_org', ['organization_id'], { unique: true })
export class DiversityProgramConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 160, default: 'Supplier Diversity Programme' })
  program_name: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ default: 4 })
  fiscal_year_start_month: number;

  @Column({ default: 90 })
  certification_expiry_warning_days: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 80 })
  goal_alert_threshold_pct: number;

  @Column({ type: 'simple-json', default: '[]' })
  categories: DiversityCategory[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
