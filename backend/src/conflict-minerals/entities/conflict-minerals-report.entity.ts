import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONFLICT_MINERALS = ['tantalum', 'tin', 'tungsten', 'gold'] as const;
export type ConflictMineral = (typeof CONFLICT_MINERALS)[number];

export const CM_REPORT_STATUS = [
  'draft',
  'collecting',
  'analysis',
  'filed',
  'archived',
] as const;
export type CmReportStatus = (typeof CM_REPORT_STATUS)[number];

export const CM_RISK_LEVEL = ['low', 'moderate', 'high', 'critical'] as const;
export type CmRiskLevel = (typeof CM_RISK_LEVEL)[number];

export interface SmelterRecord {
  smelter_name: string;
  mineral: ConflictMineral;
  country: string;
  conformant: boolean;
  rmap_audited: boolean;
  last_audit_date?: string | null;
}

export interface SupplierSurvey {
  supplier_name: string;
  supplier_id?: string | null;
  mineral: ConflictMineral;
  responded: boolean;
  response_date?: string | null;
  cmrt_version?: string | null;
  risk_flag?: boolean;
}

@Entity('conflict_minerals_reports')
@Index('IDX_cm_reports_org_year', ['organization_id', 'report_year'])
@Index('IDX_cm_reports_org_status', ['organization_id', 'status'])
export class ConflictMineralsReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  report_number: string;

  @Column({ type: 'int' })
  report_year: number;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CmReportStatus;

  @Column({ length: 120, nullable: true })
  rtin: string | null;

  @Column({ type: 'int', default: 0 })
  suppliers_surveyed: number;

  @Column({ type: 'int', default: 0 })
  suppliers_responded: number;

  @Column({ type: 'int', default: 0 })
  smelters_identified: number;

  @Column({ type: 'int', default: 0 })
  smelters_conformant: number;

  @Column({ type: 'int', default: 0 })
  smelters_non_conformant: number;

  @Column({ type: 'simple-json', default: '[]' })
  smelters: SmelterRecord[];

  @Column({ type: 'simple-json', default: '[]' })
  supplier_surveys: SupplierSurvey[];

  @Column({ type: 'simple-json', default: '{}' })
  minerals_in_scope: Record<ConflictMineral, boolean>;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  conformance_rate: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  response_rate: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  risk_level: CmRiskLevel;

  @Column({ type: 'int', default: 0 })
  products_in_scope: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamp', nullable: true })
  filed_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
