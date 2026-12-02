import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ASSEMBLY_STATUSES = [
  'draft',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type AssemblyStatus = (typeof ASSEMBLY_STATUSES)[number];

/** A build order that reserves and consumes bill-of-material quantities. */
@Entity('kit_assembly_orders')
@Check(
  'CHK_assembly_status',
  "status IN ('draft','in_progress','completed','cancelled')",
)
@Check(
  'CHK_assembly_qty',
  'quantity > 0 AND feasible_qty >= 0 AND shortfall_qty >= 0',
)
@Index('UQ_assembly_number', ['organization_id', 'order_number'], {
  unique: true,
})
@Index('IDX_assembly_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_assembly_kit', ['organization_id', 'kit_id'])
export class AssemblyOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  order_number: string;

  @Column('uuid')
  kit_id: string;

  @Column({ length: 40, default: '' })
  kit_code: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  feasible_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shortfall_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_cost: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: AssemblyStatus;

  @Column({ type: Date, nullable: true })
  completed_at: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
