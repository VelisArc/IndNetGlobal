import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DISCOUNT_TYPES = ['percent', 'amount'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const COUPON_SCOPE_TYPES = ['all', 'category', 'products'] as const;
export type CouponScopeType = (typeof COUPON_SCOPE_TYPES)[number];

export const COUPON_STATUSES = [
  'draft',
  'active',
  'paused',
  'expired',
  'archived',
] as const;
export type CouponStatus = (typeof COUPON_STATUSES)[number];

/**
 * Lifecycle of a coupon. Anything reachable from `draft`/`active`/`paused` can
 * still be operated on; `expired` (set by the date sweep) and `archived` are
 * terminal — an archived or expired coupon can never be reactivated, so a
 * customer-facing code cannot silently come back to life after it was retired;
 */
export const COUPON_STATUS_TRANSITIONS: Record<CouponStatus, CouponStatus[]> = {
  draft: ['active', 'paused', 'archived'],
  active: ['paused', 'archived'],
  paused: ['active', 'archived'],
  expired: [],
  archived: [],
};

/** Business key: uppercase alphanumerics, 4-24 characters, unique per org. */
export const COUPON_CODE_PATTERN = /^[A-Z0-9]{4,24}$/;

export const COUPON_CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

@Entity('promotion_coupons')
@Check(
  'CHK_promotion_coupon_discount_type',
  "discount_type IN ('percent','amount')",
)
@Check(
  'CHK_promotion_coupon_scope',
  "scope_type IN ('all','category','products')",
)
@Check(
  'CHK_promotion_coupon_status',
  "status IN ('draft','active','paused','expired','archived')",
)
@Check(
  'CHK_promotion_coupon_value',
  "(discount_type = 'percent' AND value >= 1 AND value <= 90) OR (discount_type = 'amount' AND value > 0)",
)
@Check('CHK_promotion_coupon_min_order', 'min_order_amount >= 0')
@Check(
  'CHK_promotion_coupon_usage_total',
  'usage_limit_total IS NULL OR usage_limit_total >= 1',
)
@Check(
  'CHK_promotion_coupon_usage_org',
  'usage_limit_per_org IS NULL OR usage_limit_per_org >= 1',
)
@Index('UQ_promotion_coupon_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_promotion_coupon_org_status', [
  'organization_id',
  'status',
  'valid_until',
])
export class PromotionCoupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 24 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 10, default: 'percent' })
  discount_type: DiscountType;

  /** Percent (1-90) or a flat amount, depending on `discount_type`. */
  @Column('decimal', { precision: 15, scale: 2 })
  value: number;

  /** Upper bound of a percentage discount. Only meaningful for `percent`. */
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  max_discount_amount: number | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  min_order_amount: number;

  @Column({ type: 'int', nullable: true })
  usage_limit_total: number | null;

  @Column({ type: 'int', default: 1, nullable: true })
  usage_limit_per_org: number | null;

  /**
   * Denormalised total redemption counter, incremented transactionally on every
   * redemption so summaries stay cheap. The authoritative per-org counter is
   * always derived from `coupon_redemptions`; `redemption_count` is never used
   * to enforce a limit on its own;
   */
  @Column({ type: 'int', default: 0 })
  redemption_count: number;

  @Column({ type: 'varchar', length: 10, default: 'all' })
  scope_type: CouponScopeType;

  @Column({ type: 'simple-json', default: '[]' })
  scope_values: string[];

  @Column({ type: Date, default: () => 'CURRENT_TIMESTAMP' })
  valid_from: Date;

  /** `null` means the coupon is open-ended until it is expired or archived. */
  @Column({ type: Date, nullable: true })
  valid_until: Date | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CouponStatus;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
