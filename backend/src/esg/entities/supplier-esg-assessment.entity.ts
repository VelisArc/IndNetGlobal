import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ESG_ASSESSMENT_STATUSES = ['draft', 'approved'] as const;
export type EsgAssessmentStatus = (typeof ESG_ASSESSMENT_STATUSES)[number];

export interface EsgCertification {
  name: string;
  issuer: string;
  valid_until: string;
  verified: boolean;
}

@Entity('esg_supplier_assessments')
@Check(
  'CHK_esg_assessment_status',
  "status IN ('draft','approved')",
)
@Check('CHK_esg_assessment_env', 'environment_score >= 0 AND environment_score <= 100')
@Check('CHK_esg_assessment_social', 'social_score >= 0 AND social_score <= 100')
@Check('CHK_esg_assessment_gov', 'governance_score >= 0 AND governance_score <= 100')
@Check('CHK_esg_assessment_overall', 'overall_score >= 0 AND overall_score <= 100')
@Check('CHK_esg_assessment_renewable', 'renewable_energy_pct >= 0 AND renewable_energy_pct <= 100')
@Check('CHK_esg_assessment_waste', 'waste_recycled_pct >= 0 AND waste_recycled_pct <= 100')
@Index('IDX_esg_assessment_org_status', [
  'organization_id',
  'status',
  'assessment_date',
])
export class SupplierEsgAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 300 })
  supplier_name: string;

  @Column({ length: 15, nullable: true })
  supplier_gstin: string | null;

  @Column({ type: Date })
  assessment_date: string;

  @Column({ length: 8, nullable: true })
  period: string | null;

  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  environment_score: number;

  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  social_score: number;

  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  governance_score: number;

  /** Server-computed: 40% environment + 30% social + 30% governance. */
  @Column('decimal', { precision: 8, scale: 2, default: 0 })
  overall_score: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: EsgAssessmentStatus;

  @Column({ type: 'simple-json', default: '[]' })
  certifications: EsgCertification[];

  /** kgCO2e per unit of supplier output. */
  @Column('decimal', { precision: 12, scale: 4, nullable: true, default: null })
  carbon_intensity: number | null;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  renewable_energy_pct: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  waste_recycled_pct: number;

  @Column({ length: 160, nullable: true })
  assessor: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
