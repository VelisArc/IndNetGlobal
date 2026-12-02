import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IC_SETTLEMENT_STATUSES = [
  'draft',
  'confirmed',
  'paid',
  'disputed',
  'cancelled',
] as const;
export type IcSettlementStatus = (typeof IC_SETTLEMENT_STATUSES)[number];

/** A period settlement batch that confirms a group of mirrored transactions. */
@Entity('ic_settlements')
@Check(
  'CHK_ic_settlement_status',
  "status IN ('draft','confirmed','paid','disputed','cancelled')",
)
@Check(
  'CHK_ic_settlement_counts',
  'transaction_count >= 0 AND total_amount >= 0',
)
@Index('UQ_ic_settlement_number', ['organization_id', 'settlement_number'], {
  unique: true,
})
@Index('IDX_ic_settlement_org_status', ['organization_id', 'status', 'period'])
export class IcSettlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  settlement_number: string;

  @Column('uuid', { nullable: true })
  agreement_id: string | null;

  @Column({ length: 7 })
  period: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ length: 120, default: '' })
  seller_entity: string;

  @Column({ length: 120, default: '' })
  buyer_entity: string;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'integer', default: 0 })
  transaction_count: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  transfer_total: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  cost_total: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  margin_total: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  tax_total: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: IcSettlementStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
