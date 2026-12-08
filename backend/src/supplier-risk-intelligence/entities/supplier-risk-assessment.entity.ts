import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SUPPLIER_RISK_LEVEL = [
  'critical',
  'high',
  'medium',
  'low',
  'minimal',
] as const;
export type SupplierRiskLevel = (typeof SUPPLIER_RISK_LEVEL)[number];

export const SUPPLIER_RISK_CATEGORY = [
  'financial',
  'operational',
  'compliance',
  'geopolitical',
  'cybersecurity',
  'esg',
  'concentration',
] as const;
export type SupplierRiskCategory = (typeof SUPPLIER_RISK_CATEGORY)[number];

export interface SupplierRiskFactor {
  category: SupplierRiskCategory;
  score: number;
  weight: number;
  description: string;
  evidence: string[];
  trend: 'improving' | 'stable' | 'declining';
  last_assessed: string;
}

export interface SupplierRiskMitigation {
  id?: string;
  action: string;
  owner: string;
  due_date: string;
  status: 'open' | 'in_progress' | 'completed' | 'overdue';
  effectiveness: number;
  created_at?: string;
}

@Entity('supplier_risk_assessments')
@Index('IDX_supplier_risk_org_supplier', [
  'organization_id',
  'supplier_id',
  'assessment_date',
])
@Index('IDX_supplier_risk_org_level', [
  'organization_id',
  'overall_risk_level',
])
export class SupplierRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  supplier_id: string;

  @Column({ length: 200 })
  supplier_name: string;

  @Column({ type: 'varchar', length: 40 })
  overall_risk_level: SupplierRiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'simple-json', default: '[]' })
  risk_factors: SupplierRiskFactor[];

  @Column({ type: 'simple-json', default: '[]' })
  mitigations: SupplierRiskMitigation[];

  @Column({ type: 'simple-json', default: '{}' })
  financial_indicators: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  compliance_indicators: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  cybersecurity_indicators: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  assessment_date: string | null;

  @Column({ type: Date, nullable: true })
  next_review_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
