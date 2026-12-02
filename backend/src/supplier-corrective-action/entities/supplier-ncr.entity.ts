import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SUPPLIER_NCR_STATUSES = [
  'open',
  'containment',
  'supplier_response',
  'scar_issued',
  'verification',
  'closed',
  'cancelled',
] as const;
export type SupplierNcrStatus = (typeof SUPPLIER_NCR_STATUSES)[number];

export const DEFECT_CATEGORIES = [
  'dimensional',
  'material',
  'packaging',
  'documentation',
  'functionality',
  'contamination',
  'quantity',
  'labeling',
  'other',
] as const;
export type DefectCategory = (typeof DEFECT_CATEGORIES)[number];

export const NCR_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type NcrSeverity = (typeof NCR_SEVERITIES)[number];

export const DETECTION_STAGES = [
  'incoming',
  'in_process',
  'final',
  'customer',
  'field',
] as const;
export type DetectionStage = (typeof DETECTION_STAGES)[number];

/** A supplier nonconformance report raised against a received lot. */
@Entity('sq_ncrs')
@Check(
  'CHK_sq_ncr_status',
  "status IN ('open','containment','supplier_response','scar_issued','verification','closed','cancelled')",
)
@Check(
  'CHK_sq_ncr_defect_category',
  "defect_category IN ('dimensional','material','packaging','documentation','functionality','contamination','quantity','labeling','other')",
)
@Check(
  'CHK_sq_ncr_severity',
  "severity IN ('minor','major','critical')",
)
@Check(
  'CHK_sq_ncr_detection_stage',
  "detection_stage IN ('incoming','in_process','final','customer','field')",
)
@Check(
  'CHK_sq_ncr_quantities',
  'quantity_affected >= 0 AND quantity_received >= 0 AND quantity_affected <= quantity_received',
)
@Check('CHK_sq_ncr_copq', 'cost_of_poor_quality >= 0')
@Index('UQ_sq_ncr_number', ['organization_id', 'ncr_number'], { unique: true })
@Index('IDX_sq_ncr_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_sq_ncr_org_supplier', ['organization_id', 'supplier_id', 'created_at'])
@Index('IDX_sq_ncr_org_severity', ['organization_id', 'severity', 'status'])
export class SupplierNcr {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  ncr_number: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ length: 80, default: '' })
  po_number: string;

  @Column('uuid', { nullable: true })
  receipt_id: string | null;

  @Column({ length: 80, default: '' })
  receipt_number: string;

  @Column('uuid', { nullable: true })
  inspection_id: string | null;

  @Column({ length: 80, default: '' })
  inspection_number: string;

  @Column({ length: 120, default: '' })
  part_number: string;

  @Column({ length: 240, default: '' })
  part_description: string;

  @Column({ type: 'varchar', length: 20, default: 'other' })
  defect_category: DefectCategory;

  @Column({ type: 'varchar', length: 12, default: 'minor' })
  severity: NcrSeverity;

  @Column({ type: 'varchar', length: 16, default: 'incoming' })
  detection_stage: DetectionStage;

  @Column({ type: 'integer', default: 0 })
  quantity_affected: number;

  @Column({ type: 'integer', default: 0 })
  quantity_received: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  cost_of_poor_quality: number;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: SupplierNcrStatus;

  @Column({ type: Date, nullable: true })
  detected_date: string | null;

  @Column({ length: 200, default: '' })
  description: string;

  @Column({ length: 200, default: '' })
  supplier_contact: string;

  @Column({ length: 200, default: '' })
  supplier_contact_email: string;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column({ type: Date, nullable: true })
  closed_date: string | null;

  @Column({ type: 'text', default: '' })
  closure_notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
