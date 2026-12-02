import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONTAINMENT_STATUSES = [
  'open',
  'in_progress',
  'complete',
  'verified',
  'cancelled',
] as const;
export type ContainmentStatus = (typeof CONTAINMENT_STATUSES)[number];

/**
 * Immediate containment for a supplier NCR: sorting at the supplier or in
 * house, 100% inspection and a certificate of conformance, with the screened
 * and defective quantities that drive the effectiveness calculation.
 */
@Entity('sq_containments')
@Check(
  'CHK_sq_containment_status',
  "status IN ('open','in_progress','complete','verified','cancelled')",
)
@Check(
  'CHK_sq_containment_quantities',
  'sorted_qty >= 0 AND defective_qty >= 0 AND defective_qty <= sorted_qty',
)
@Index('UQ_sq_containment_number', ['organization_id', 'containment_number'], {
  unique: true,
})
@Index('UQ_sq_containment_ncr', ['organization_id', 'ncr_id'], { unique: true })
@Index('IDX_sq_containment_org_status', ['organization_id', 'status', 'due_date'])
export class ContainmentAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  containment_number: string;

  @Column('uuid')
  ncr_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ type: 'boolean', default: false })
  sort_at_supplier: boolean;

  @Column({ type: 'boolean', default: false })
  sort_in_house: boolean;

  @Column({ type: 'boolean', default: false })
  hundred_percent_inspection: boolean;

  @Column({ type: 'boolean', default: false })
  certificate_of_conformance: boolean;

  @Column({ type: 'integer', default: 0 })
  sorted_qty: number;

  @Column({ type: 'integer', default: 0 })
  defective_qty: number;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: Date, nullable: true })
  completed_date: string | null;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: ContainmentStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
