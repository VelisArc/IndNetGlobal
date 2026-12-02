import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { IcPricingMethod } from './ic-agreement.entity';

export const IC_TRANSACTION_STATUSES = [
  'draft',
  'confirmed',
  'settled',
  'eliminated',
  'disputed',
  'cancelled',
] as const;
export type IcTransactionStatus = (typeof IC_TRANSACTION_STATUSES)[number];

/** One mirrored intercompany sale between two legal entities. */
@Entity('ic_transactions')
@Check(
  'CHK_ic_transaction_status',
  "status IN ('draft','confirmed','settled','eliminated','disputed','cancelled')",
)
@Check(
  'CHK_ic_transaction_method',
  "pricing_method IN ('cost_plus','market_based','negotiated','resale_minus')",
)
@Check(
  'CHK_ic_transaction_amounts',
  'quantity > 0 AND cost_amount >= 0 AND transfer_price >= 0',
)
@Index('UQ_ic_transaction_number', ['organization_id', 'transaction_number'], {
  unique: true,
})
@Index('IDX_ic_transaction_org_status', [
  'organization_id',
  'status',
  'transaction_date',
])
@Index('IDX_ic_transaction_agreement', ['organization_id', 'agreement_id'])
export class IcTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  transaction_number: string;

  @Column('uuid')
  agreement_id: string;

  @Column('uuid', { nullable: true })
  price_rule_id: string | null;

  @Column({ length: 120 })
  seller_entity: string;

  @Column({ length: 120 })
  buyer_entity: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ length: 240, default: '' })
  description: string;

  @Column({ type: 'numeric', precision: 14, scale: 3 })
  quantity: number;

  @Column({ length: 40, default: 'EA' })
  unit: string;

  /** Standard cost captured at creation time, immune to later edits. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  cost_amount: number;

  /** Price the seller actually charged before tax. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  transfer_price: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'cost_plus' })
  pricing_method: IcPricingMethod;

  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 })
  markup_pct: number;

  /** Signed intercompany margin: price minus cost, before tax. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  margin_amount: number;

  @Column({ type: Date })
  transaction_date: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: IcTransactionStatus;

  @Column('uuid', { nullable: true })
  settlement_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
