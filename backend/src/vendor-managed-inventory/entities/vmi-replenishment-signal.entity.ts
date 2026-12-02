import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VMI_SIGNAL_STATUSES = [
  'draft',
  'sent',
  'acknowledged',
  'fulfilled',
  'cancelled',
] as const;
export type VmiSignalStatus = (typeof VMI_SIGNAL_STATUSES)[number];

export const VMI_SIGNAL_REASONS = [
  'below_min',
  'projected_shortage',
  'manual',
  'cycle_review',
] as const;
export type VmiSignalReason = (typeof VMI_SIGNAL_REASONS)[number];

export const VMI_SIGNAL_TRANSITIONS: Record<VmiSignalStatus, VmiSignalStatus[]> = {
  draft: ['sent', 'cancelled'],
  sent: ['acknowledged', 'cancelled'],
  acknowledged: ['fulfilled', 'cancelled'],
  fulfilled: [],
  cancelled: [],
};

/** Replenishment proposal computed from min/max, lead time and consumption velocity. */
@Entity('vmi_replenishment_signals')
@Check(
  'CHK_vmi_signal_status',
  "status IN ('draft','sent','acknowledged','fulfilled','cancelled')",
)
@Check(
  'CHK_vmi_signal_reason',
  "reason IN ('below_min','projected_shortage','manual','cycle_review')",
)
@Check('CHK_vmi_signal_qty', 'suggested_qty > 0')
@Index('UQ_vmi_signal_number', ['organization_id', 'signal_number'], { unique: true })
@Index('IDX_vmi_signal_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_vmi_signal_pool', ['organization_id', 'pool_id', 'status'])
export class VmiReplenishmentSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  signal_number: string;

  @Column('uuid')
  agreement_id: string;

  @Column('uuid')
  pool_id: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  suggested_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  target_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  velocity_per_day: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  days_of_cover: number;

  @Column({ type: 'varchar', length: 24, default: 'below_min' })
  reason: VmiSignalReason;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: VmiSignalStatus;

  @Column({ length: 160, default: '' })
  po_reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true })
  sent_at: Date | null;

  @Column({ nullable: true })
  fulfilled_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
