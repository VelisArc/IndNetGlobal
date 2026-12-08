import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MINERAL_TYPE = [
  'tin',
  'tantalum',
  'tungsten',
  'gold',
  'cobalt',
  'mica',
  'copper',
  'lithium',
  'nickel',
  'other',
] as const;
export type MineralType = (typeof MINERAL_TYPE)[number];

export const RISK_DETERMINATION = [
  'negligible',
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type RiskDetermination = (typeof RISK_DETERMINATION)[number];

export const DUE_DILIGENCE_STATUS = [
  'not_started',
  'in_progress',
  'completed',
  'requires_action',
  'blocked',
] as const;
export type DueDiligenceStatus = (typeof DUE_DILIGENCE_STATUS)[number];

export interface SmelterRefinerInfo {
  name: string;
  location_country: string;
  facility_id?: string;
  rmci_conformant?: boolean;
  audit_date?: string;
}

export interface RiskAssessmentDetail {
  category: string;
  score: number;
  determination: RiskDetermination;
  evidence?: string;
}

@Entity('conflict_mineral_due_diligence')
@Index('IDX_cmd_org_status', ['organization_id', 'due_diligence_status'])
@Index('IDX_cmd_org_mineral', ['organization_id', 'mineral_type'])
export class ConflictMineralDueDiligence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  supply_chain_name: string;

  @Column({ type: 'varchar', length: 32, default: 'tin' })
  mineral_type: MineralType;

  @Column({ type: 'simple-json', default: '[]' })
  mineral_types: MineralType[];

  @Column({ type: 'text', nullable: true })
  product_description: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  smelters_refiners: SmelterRefinerInfo[];

  @Column({ type: 'simple-json', default: '[]' })
  country_of_origin: string[];

  @Column({ type: 'simple-json', default: '[]' })
  risk_assessment: RiskAssessmentDetail[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  risk_determination: RiskDetermination;

  @Column({ type: 'varchar', length: 24, default: 'not_started' })
  due_diligence_status: DueDiligenceStatus;

  @Column({ type: 'text', nullable: true })
  mitigation_plan: string | null;

  @Column({ type: 'text', nullable: true })
  third_party_audit_report: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  oecd_steps: Record<string, unknown>;

  @Column({ type: 'boolean', default: false })
  conflict_free_declaration: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  supporting_documents: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  next_review_date: string | null;

  @Column({ type: Date, nullable: true })
  last_assessed_at: string | null;

  @Column({ nullable: true })
  assessed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
