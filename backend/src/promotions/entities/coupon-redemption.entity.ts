import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PromotionCoupon } from './promotion-coupon.entity';

export const REDEMPTION_REFERENCE_TYPES = [
  'purchase_order',
  'quote',
  'manual',
] as const;
export type RedemptionReferenceType =
  (typeof REDEMPTION_REFERENCE_TYPES)[number];

/**
 * Append-only ledger of coupon usages. It is the source of truth for the
 * per-organisation usage limit (there is deliberately no counter column that a
 * concurrent redemption could read stale) and the denominator of every
 * discount summary on the promotions dashboard.
 */
@Entity('coupon_redemptions')
@Check(
  'CHK_coupon_redemption_reference',
  "reference_type IN ('purchase_order','quote','manual')",
)
@Check(
  'CHK_coupon_redemption_amounts',
  'order_amount >= 0 AND discount_amount >= 0 AND discount_amount <= order_amount',
)
@Index('IDX_coupon_redemption_org_created', [
  'organization_id',
  'created_at',
  'DESC',
])
@Index('IDX_coupon_redemption_coupon_created', [
  'coupon_id',
  'created_at',
  'DESC',
])
export class CouponRedemption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** The organisation that redeemed the coupon (not necessarily its owner). */
  @Column()
  organization_id: string;

  @ForeignKey(() => PromotionCoupon)
  @Column('uuid')
  coupon_id: string;

  @Column('uuid', { nullable: true })
  redeemed_by_user_id: string | null;

  @Column({ length: 20, default: 'manual' })
  reference_type: RedemptionReferenceType;

  @Column({ length: 120, nullable: true })
  reference_id: string | null;

  @Column('decimal', { precision: 15, scale: 2 })
  order_amount: number;

  @Column('decimal', { precision: 15, scale: 2 })
  discount_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 300, nullable: true })
  note: string | null;

  @CreateDateColumn()
  created_at: Date;
}