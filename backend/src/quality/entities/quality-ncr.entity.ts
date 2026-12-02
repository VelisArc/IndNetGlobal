import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const NCR_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type NcrSeverity = (typeof NCR_SEVERITIES)[number];

export const NCR_STATUSES = [
  'open',
  'containment',
  'root_cause',
  'capa_verified',
  'closed',
] as const;
export type NcrStatus = (typeof NCR_STATUSES)[number];

export const NCR_DEFECT_CATEGORIES = [
  'dimensional',
  'material',
  'cosmetic',
  'documentation',
  'packaging',
  'contamination',
  'performance',
  'other',
] as const;
export type NcrDefectCategory = (typeof NCR_DEFECT_CATEGORIES)[number];

@Entity('quality_ncrs')
@Check('CHK_quality_ncr_severity', "severity IN ('minor','major','critical')")
@Check(
  'CHK_quality_ncr_status',
  "status IN ('open','containment','root_cause','capa_verified','closed')",
)
@Check('CHK_quality_ncr_copq', 'cost_of_poor_quality >= 0')
@Index('UQ_quality_ncr_number', ['organization_id', 'ncr_number'], {
  unique: true,
})
@Index('IDX_quality_ncrs_org_status', [
  'organization_id',
  'status',
  'severity',
  'created_at',
])
export class QualityNcr {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  ncr_number: string;

  @Column('uuid', { nullable: true })
  inspection_id: string | null;

  @Column('uuid', { nullable: true })
  inbound_plan_id: string | null;

  @Column('uuid', { nullable: true })
  inbound_return_id: string | null;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ length: 250 })
  title: string;

  @Column({ type: 'varchar', length: 20, default: 'major' })
  severity: NcrSeverity;

  @Column({ type: 'varchar', length: 30, default: 'open' })
  status: NcrStatus;

  @Column({ length: 40, default: 'other' })
  defect_category: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'text', default: '' })
  containment_action: string;

  @Column({ type: 'text', default: '' })
  root_cause_analysis: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'text', default: '' })
  preventive_action: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  cost_of_poor_quality: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  due_date: string | null;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
