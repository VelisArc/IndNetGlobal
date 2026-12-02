import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/* ------------------------------------------------------------------ */
/* Shared vocabulary                                                   */
/* ------------------------------------------------------------------ */

export const PRICE_BOOK_SCOPES = ['org', 'segment', 'channel', 'customer'] as const;
export type PriceBookScope = (typeof PRICE_BOOK_SCOPES)[number];

export const PRICE_BOOK_STATUSES = ['draft', 'active', 'expired', 'archived'] as const;
export type PriceBookStatus = (typeof PRICE_BOOK_STATUSES)[number];

export const PRICE_CAMPAIGN_KINDS = [
  'percent_discount',
  'flat_discount',
  'fixed_price',
] as const;
export type PriceCampaignKind = (typeof PRICE_CAMPAIGN_KINDS)[number];

export const PRICE_CAMPAIGN_TARGETS = ['all', 'products', 'category', 'slow_moving'] as const;
export type PriceCampaignTarget = (typeof PRICE_CAMPAIGN_TARGETS)[number];

export const PRICE_CAMPAIGN_STATUSES = [
  'draft',
  'pending_approval',
  'active',
  'rejected',
  'completed',
  'cancelled',
] as const;
export type PriceCampaignStatus = (typeof PRICE_CAMPAIGN_STATUSES)[number];

export const PRICE_RULE_KINDS = [
  'margin_floor',
  'change_cap',
  'stale_alert',
] as const;
export type PriceRuleKind = (typeof PRICE_RULE_KINDS)[number];

export interface PriceBookItem {
  product_id?: string | null;
  sku?: string;
  name?: string;
  unit_price: number;
  /** Quantity tiers (inclusive lower bound to upper exclusive bound). */
  min_quantity?: number;
  max_quantity?: number | null;
}

export interface CampaignImpact {
  product_count: number;
  current_value: number;
  new_value: number;
  value_delta: number;
  weighted_change_percent: number;
  margin_violations: number;
}

/* ------------------------------------------------------------------ */
/* Guard engine (pure)                                                 */
/* ------------------------------------------------------------------ */

export type PriceVerdict = 'allowed' | 'requires_approval' | 'blocked';

export interface PriceGuardInput {
  proposed_price: number;
  /** Unit cost (inventory average or last purchase). */
  cost: number | null | undefined;
  current_price: number | null | undefined;
  rules: {
    margin_floor_percent?: number | null;
    change_cap_percent?: number | null;
  };
}

export interface PriceGuardResult {
  verdict: PriceVerdict;
  margin_percent: number | null;
  change_percent: number | null;
  reasons: string[];
}

/** Evaluate a proposed price against margin floors and change caps. */
export function evaluatePriceGuard(input: PriceGuardInput): PriceGuardResult {
  const proposed = Number(input.proposed_price);
  const cost = input.cost == null ? null : Number(input.cost);
  const current = input.current_price == null ? null : Number(input.current_price);
  const reasons: string[] = [];
  let verdict: PriceVerdict = 'allowed';

  if (!Number.isFinite(proposed) || proposed <= 0) {
    return {
      verdict: 'blocked',
      margin_percent: null,
      change_percent: null,
      reasons: ['proposed_price must be a positive number'],
    };
  }

  let marginPercent: number | null = null;
  if (cost != null && Number.isFinite(cost) && cost > 0) {
    marginPercent = ((proposed - cost) / proposed) * 100;
    const floor = Number(input.rules.margin_floor_percent ?? 0);
    if (floor > 0 && marginPercent < floor) {
      reasons.push(
        `margin ${marginPercent.toFixed(2)}% is below the ${floor}% floor`,
      );
      verdict = 'blocked';
    }
  }

  let changePercent: number | null = null;
  if (current != null && Number.isFinite(current) && current > 0) {
    changePercent = ((proposed - current) / current) * 100;
    const cap = Number(input.rules.change_cap_percent ?? 0);
    if (cap > 0 && Math.abs(changePercent) > cap) {
      reasons.push(
        `price change of ${changePercent.toFixed(2)}% exceeds the ±${cap}% change cap`,
      );
      if (verdict !== 'blocked') verdict = 'requires_approval';
    }
  }

  return { verdict, margin_percent: marginPercent, change_percent: changePercent, reasons };
}

/**
 * Indian retail psychology: round DOWN to the nearest price ending in 9.
 * `1273` becomes `1269`, `100` becomes `99`, and a price already on a
 * 9-ending digit is returned unchanged.
 */
export function psychologicalPrice(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(value) || value <= 0) return Math.max(0, rounded);
  const v = Math.floor(rounded);
  if (v < 10) return v;
  return v % 10 === 9 ? v : v - (v % 10) - 1;
}

/** Apply a campaign rule to a base price (returns the candidate price). */
export function applyCampaignRule(
  kind: PriceCampaignKind,
  basePrice: number,
  params: { discount_percent?: number; flat_amount?: number; fixed_price?: number },
): number {
  const base = Math.max(0, Number(basePrice));
  switch (kind) {
    case 'percent_discount': {
      const discount = Math.min(100, Math.max(0, Number(params.discount_percent ?? 0)));
      return Math.round((base * (1 - discount / 100) + Number.EPSILON) * 100) / 100;
    }
    case 'flat_discount':
      return (
        Math.round((Math.max(0, base - Math.max(0, Number(params.flat_amount ?? 0))) + Number.EPSILON) * 100) /
        100
      );
    case 'fixed_price':
      return Math.max(0, Number(params.fixed_price ?? base));
    default:
      return base;
  }
}

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

@Entity('price_books')
@Index('IDX_price_books_org_status', ['organization_id', 'status', 'priority'])
export class PriceBook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'segment' })
  scope: PriceBookScope;

  /** Segment/channel/customer tag the book applies to. */
  @Column({ length: 120, default: '*' })
  scope_tag: string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: PriceBookStatus;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  margin_floor_percent: number;

  @Column({ type: 'simple-json', default: '[]' })
  items: PriceBookItem[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('price_campaigns')
@Index('IDX_price_campaigns_org_status', ['organization_id', 'status', 'start_date'])
export class PriceCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 24, default: 'percent_discount' })
  kind: PriceCampaignKind;

  @Column({ type: 'varchar', length: 24, default: 'all' })
  target: PriceCampaignTarget;

  @Column({ type: 'simple-json', default: '[]' })
  product_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  category_ids: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  flat_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  fixed_price: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_margin_percent: number;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  end_date: string | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: PriceCampaignStatus;

  @Column({ type: 'simple-json', nullable: true })
  impact: CampaignImpact | null;

  @Column({ type: 'int', default: 0 })
  applied_count: number;

  @Column({ nullable: true, type: 'uuid' })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ length: 500, default: '' })
  approval_note: string;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('price_history')
@Index('IDX_price_history_product', ['organization_id', 'product_id', 'created_at'])
export class PriceHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ length: 300, default: '' })
  product_name: string;

  @Column({ length: 20, default: 'manual' })
  source: string; // manual | campaign | book | sync

  @Column({ length: 20, default: 'unit_price' })
  field: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  old_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  new_value: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  delta_percent: number;

  @Column({ length: 300, default: '' })
  reason: string;

  @Column({ nullable: true, type: 'uuid' })
  campaign_id: string | null;

  @Column({ nullable: true, type: 'uuid' })
  changed_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('price_rules')
export class PriceRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 24 })
  kind: PriceRuleKind;

  @Column({ length: 200 })
  name: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  params: {
    margin_floor_percent?: number;
    change_cap_percent?: number;
    stale_days?: number;
    max_change_percent?: number;
  };

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
