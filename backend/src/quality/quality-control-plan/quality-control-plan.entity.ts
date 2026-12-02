import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INSPECTION_METHODS = [
  'visual',
  'dimensional',
  'hardness',
  'tensile',
  'chemical_analysis',
  'microscopy',
  'spectroscopy',
  'pressure_test',
  'leak_test',
  'random_sampling',
  'statistical_sampling',
  '100_percent',
] as const;

export const INSPECTION_FREQUENCY = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'per_lot',
  'per_shipment',
  'per_order',
  'continuous',
  'as_needed',
] as const;

export type InspectionMethod = (typeof INSPECTION_METHODS)[number];
export type InspectionFrequency = (typeof INSPECTION_FREQUENCY)[number];

@Index('IDX_qcp_org_product', ['organization_id', 'product_id'])
@Index('IDX_qcp_active', ['organization_id', 'is_active'])
@Entity('quality_control_plans')
export class QualityControlPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ length: 50 })
  frequency: InspectionFrequency;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true })
  product_id: string | null;

  @Column({ length: 200, nullable: true })
  product_name: string | null;

  @Column({ length: 120, nullable: true })
  sku: string | null;

  @Column({ nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, nullable: true })
  supplier_name: string | null;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  target_defect_rate: number | null;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  max_acceptable_defect_rate: number | null;

  @Column({ type: 'simple-json' })
  inspection_criteria: QCInspectionCriterion[];

  @Column({ type: 'simple-json', nullable: true })
  sampling_plan: {
    method: InspectionMethod;
    code: string;
    sample_size: number;
    acceptance_number: number;
    lot_size: number;
  } | null;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  process_capability_min: number | null;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  process_capability_target: number | null;

  @Column({ type: 'simple-json', nullable: true })
  corrective_actions: QCCorrectiveActionPlan[];

  @Column({ nullable: true })
  responsible_team_id: string | null;

  @Column({ length: 200, nullable: true })
  responsible_team_name: string | null;

  @Column({ nullable: true })
  owner_user_id: string | null;

  @Column({ length: 200, nullable: true })
  owner_user_name: string | null;

  @Column({ nullable: true })
  effective_date: Date | null;

  @Column({ nullable: true })
  expiry_date: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[] | null;

  @Column({ default: false })
  requires_approval: boolean;

  @Column({ length: 50, nullable: true })
  approval_status: 'pending' | 'approved' | 'rejected' | null;

  @Column('uuid', { nullable: true })
  approved_by_user_id: string | null;

  @Column({ length: 200, nullable: true })
  approved_by_user_name: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface QCInspectionCriterion {
  parameter: string;
  specification: string;
  method: InspectionMethod;
  tolerance_max: number;
  tolerance_min: number;
  units: string;
  critical: boolean;
  major: boolean;
  minor: boolean;
  ltpv: boolean;
}

export interface QCCorrectiveActionPlan {
  trigger: string;
  action: string;
  owner_id: string;
  due_date: Date;
  completed: boolean;
  completed_at?: Date;
}