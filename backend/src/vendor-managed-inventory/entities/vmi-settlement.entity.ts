import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VMI_SETTLEMENT_STATUSES = [
  'draft',
  'approved',
  'paid',
  'disputed',
] as const;
export type VmiSettlementStatus = (typeof VMI_SETTLEMENT_STATUSES)[number];

export const VMI_SETTLEMENT_TRANSITIONS: Record<
  VmiSettlementStatus,
  VmiSettlementStatus[]
> = {
  draft: ['approved', 'disputed'],
  approved: ['paid', 'disputed'],
  paid: [],
  disputed: ['draft'],
};

/** Period settlement that freezes the consumption events it consumes. */
@Entity('vmi_settlements')
@Check('CHK_vmi_settlement_status', "status IN ('draft','approved','paid','disputed')")
@Check(
  'CHK_vmi_settlement_totals',
  'consumed_qty > 0 AND gross_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0',
)
@Index('UQ_vmi_settlement_period', ['organization_id', 'agreement_id', 'period_start'], {
  unique: true,
})
@Index('IDX_vmi_settlement_org_status', ['organization_id', 'status', 'created_at'])
export class VmiSettlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  settlement_number: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  consumed_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  gross_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  total_amount: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: VmiSettlementStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  approved_by: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  paid_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
