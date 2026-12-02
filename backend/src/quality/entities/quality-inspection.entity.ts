import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INSPECTION_DISPOSITIONS = [
  'pending',
  'passed',
  'conditional_accept',
  'rejected',
] as const;

export type InspectionDisposition = (typeof INSPECTION_DISPOSITIONS)[number];

export interface InspectionCheckItem {
  parameter: string;
  specification: string;
  measured: string;
  passed: boolean;
}

@Entity('quality_inspections')
@Check('CHK_quality_insp_sample', 'sample_size > 0')
@Check(
  'CHK_quality_insp_defects',
  'defects_found >= 0 AND defects_found <= sample_size',
)
@Check(
  'CHK_quality_insp_disp',
  "disposition IN ('pending','passed','conditional_accept','rejected')",
)
@Index('UQ_quality_inspection_number', ['organization_id', 'inspection_number'], {
  unique: true,
})
@Index('IDX_quality_inspections_org_disp', [
  'organization_id',
  'disposition',
  'created_at',
])
export class QualityInspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  inspection_number: string;

  @Column('uuid', { nullable: true })
  inbound_plan_id: string | null;

  @Column('uuid', { nullable: true })
  inbound_receipt_id: string | null;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ length: 120 })
  sku: string;

  @Column({ length: 300 })
  item_name: string;

  @Column({ length: 120, nullable: true })
  lot_number: string | null;

  @Column({ type: 'int' })
  sample_size: number;

  @Column({ type: 'int', default: 0 })
  defects_found: number;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  disposition: InspectionDisposition;

  @Column({ type: 'simple-json', default: '[]' })
  checklist: InspectionCheckItem[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  inspector_id: string | null;

  @Column({ length: 200, default: '' })
  inspector_name: string;

  @Column({ default: () => 'CURRENT_TIMESTAMP' })
  inspected_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
