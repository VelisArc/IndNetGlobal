import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import {
  COUPON_CODE_ALPHABET,
  COUPON_CODE_PATTERN,
  COUPON_SCOPE_TYPES,
  COUPON_STATUS_TRANSITIONS,
  COUPON_STATUSES,
  DISCOUNT_TYPES,
  PromotionCoupon,
  type CouponScopeType,
  type CouponStatus,
  type DiscountType,
} from './entities/promotion-coupon.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Statuses a freshly created coupon may be given. */
const CREATABLE_STATUSES: CouponStatus[] = ['draft', 'active'];

/** Window used by the "expiring soon" summary bucket and the date sweep. */
const EXPIRING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const CODE_ALPHABET_LENGTH = COUPON_CODE_ALPHABET.length;

/** Random 6-character A-Z0-9 token, always inside the 4..24 key length. */
const randomCouponCode = (): string =>
  Array.from(
    { length: 6 },
    () => COUPON_CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET_LENGTH)],
  ).join('');

interface CouponValidationOutcome {
  valid: boolean;
  reason: string | null;
  discount_amount: number;
  final_amount: number;
  coupon: PromotionCoupon;
}

interface CouponRules {
  name: string;
  description: string;
  discount_type: DiscountType;
  value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  usage_limit_total: number | null;
  usage_limit_per_org: number | null;
  scope_type: CouponScopeType;
  scope_values: string[];
  valid_from: Date;
  valid_until: Date | null;
}

const optionalBoundedInt = (
  value: unknown,
  field: string,
  min: number,
  fallback: number | null,
): number | null => {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  const parsed = requireNumber(value, field, { min });
  return parsed === undefined ? null : Math.trunc(parsed);
};

/** Optional money column: accepts a rounded decimal, `null`/`''` clears it. */
const optionalAmount = (
  value: unknown,
  field: string,
  fallback: number | null,
): number | null => {
  if (value === undefined) return fallback;
  if (value === null || value === '') return null;
  const parsed = requireNumber(value, field, { min: 0 });
  return parsed === undefined ? null : round2(parsed);
};

const asStringArray = (
  value: unknown,
  field: string,
  existing: string[],
): string[] => {
  if (value === undefined) return existing;
  if (!Array.isArray(value)) {
    throw new BadRequestException(`${field} must be an array of strings`);
  }
  return value
    .slice(0, 100)
    .map((entry) => String(entry ?? '').trim())
    .filter((entry) => entry.length > 0);
};

/**
 * Promotions, coupons & discounts.
 *
 * Coupons are workspace-owned discount codes with a percentage or flat value, an
 * optional validity window, optional scope (category / product list) and usage
 * caps both globally and per redeeming organisation. Redemptions are written to
 * an append-only ledger; the per-org cap is always derived by counting that
 * ledger, never from a counter column, so two concurrent redemptions cannot both
 * slip past the cap.
 */
@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(PromotionCoupon)
    private readonly couponRepo: Repository<PromotionCoupon>,
    @InjectRepository(CouponRedemption)
    private readonly redemptionRepo: Repository<CouponRedemption>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ==========================================================
  // Summaries & reads
  // ==========================================================

  /**
   * Mark every active coupon whose `valid_until` has passed as `expired`.
   *
   * There is deliberately no scheduler for this: the sweep runs opportunistically
   * before `getSummary` and `listCoupons`, which are the only places an expired
   * code could be surfaced to a user. It is idempotent and safe to call on every
   * request. Returns the number of coupons transitioned.
   */
  async expireDueCoupons(orgId: string): Promise<number> {
    const now = Date.now();
    const active = await this.couponRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    const due = active.filter(
      (coupon) =>
        coupon.valid_until !== null &&
        coupon.valid_until !== undefined &&
        new Date(coupon.valid_until).getTime() < now,
    );
    if (!due.length) return 0;

    for (const coupon of due) {
      coupon.status = 'expired';
      coupon.version += 1;
    }
    await this.couponRepo.save(due);
    return due.length;
  }

  async getSummary(orgId: string) {
    await this.expireDueCoupons(orgId);

    const [coupons, redemptions] = await Promise.all([
      this.couponRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
      }),
      this.redemptionRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
      }),
    ]);

    const since30d = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recent = redemptions.filter(
      (r) => new Date(r.created_at).getTime() >= since30d,
    );
    const totalDiscount30d = recent.reduce(
      (sum, r) => sum + Number(r.discount_amount || 0),
      0,
    );

    const expiringCutoff = Date.now() + EXPIRING_WINDOW_MS;
    const expiredSoon = coupons
      .filter(
        (c) =>
          c.status === 'active' &&
          c.valid_until !== null &&
          c.valid_until !== undefined &&
          new Date(c.valid_until).getTime() <= expiringCutoff,
      )
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        valid_until: c.valid_until,
      }));

    const topCoupons = coupons
      .slice()
      .sort(
        (a, b) => Number(b.redemption_count || 0) - Number(a.redemption_count || 0),
      )
      .slice(0, 5)
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        count: Number(c.redemption_count || 0),
      }));

    return {
      active_coupons: coupons.filter((c) => c.status === 'active').length,
      total_coupons: coupons.length,
      redemptions_30d: recent.length,
      total_discount_30d: round2(totalDiscount30d),
      top_coupons: topCoupons,
      expired_soon: expiredSoon,
    };
  }

  async listCoupons(
    orgId: string,
    filters: { status?: string; q?: string; page?: unknown; limit?: unknown } = {},
  ) {
    await this.expireDueCoupons(orgId);

    const { page, limit, skip, take } = parsePagination(filters, {
      defaultLimit: 20,
      maxLimit: 100,
    });

    const qb = this.couponRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) {
      const status = requireEnum(
        filters.status,
        'status',
        COUPON_STATUSES,
      ) as CouponStatus;
      qb.andWhere('c.status = :status', { status });
    }
    if (filters.q) {
      const pattern = `%${String(filters.q).trim().toLowerCase()}%`;
      qb.andWhere('(LOWER(c.code) LIKE :pattern OR LOWER(c.name) LIKE :pattern)', {
        pattern,
      });
    }

    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();

    const counts = await this.countRedemptionsByCoupon(
      orgId,
      items.map((c) => c.id),
    );

    return {
      data: items.map((coupon) => ({
        ...coupon,
        redemption_count: counts.get(coupon.id) ?? Number(coupon.redemption_count || 0),
      })),
      meta: {
        total,
        page,
        limit,
        total_pages: Math.max(Math.ceil(total / limit), 1),
      },
    };
  }

  async getCoupon(orgId: string, id: string) {
    const coupon = await this.couponRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const redemptions = await this.redemptionRepo.find({
      where: { organization_id: orgId, coupon_id: id },
      order: { created_at: 'DESC' },
      take: 50,
    });

    return { coupon, redemptions };
  }

  // ==========================================================
  // Writes
  // ==========================================================

  async createCoupon(actor: any, body: any): Promise<PromotionCoupon> {
    const orgId = actor.organization_id;
    const rules = this.resolveCouponRules(null, body);
    const code = await this.resolveUniqueCode(orgId, body?.code);

    const requestedStatus = body?.status;
    const status: CouponStatus =
      requestedStatus === undefined
        ? 'active'
        : requireEnum(requestedStatus, 'status', CREATABLE_STATUSES);

    const saved = await this.couponRepo.save(
      this.couponRepo.create({
        organization_id: orgId,
        code,
        name: rules.name,
        description: rules.description,
        discount_type: rules.discount_type,
        value: rules.value,
        max_discount_amount: rules.max_discount_amount,
        min_order_amount: rules.min_order_amount,
        usage_limit_total: rules.usage_limit_total,
        usage_limit_per_org: rules.usage_limit_per_org,
        scope_type: rules.scope_type,
        scope_values: rules.scope_values,
        valid_from: rules.valid_from,
        valid_until: rules.valid_until,
        status,
        redemption_count: 0,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'promotion.coupon_create',
      resource_type: 'promotion_coupon',
      resource_id: saved.id,
      metadata: {
        code: saved.code,
        discount_type: saved.discount_type,
        value: saved.value,
        status: saved.status,
      },
    });

    return saved;
  }

  /**
   * Update a coupon. Core economics (discount type/value, caps, scope, validity
   * window) may only change while the coupon is `draft` or `paused`, so a live
   * code cannot be silently repriced or have its scope widened underneath
   * customers who already hold it. Descriptive fields and usage limits may be
   * edited in any non-terminal state.
   */
  async updateCoupon(actor: any, id: string, body: any): Promise<PromotionCoupon> {
    const orgId = actor.organization_id;
    const coupon = await this.couponRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const rules = this.resolveCouponRules(coupon, body);
    const economicsChanged = this.economicsTouched(coupon, rules);
    if (economicsChanged && !['draft', 'paused'].includes(coupon.status)) {
      throw new ConflictException(
        `Discount, scope and validity rules can only be edited while the coupon is draft or paused (current status: ${coupon.status})`,
      );
    }

    coupon.name = rules.name;
    coupon.description = rules.description;
    coupon.discount_type = rules.discount_type;
    coupon.value = rules.value;
    coupon.max_discount_amount = rules.max_discount_amount;
    coupon.min_order_amount = rules.min_order_amount;
    coupon.usage_limit_total = rules.usage_limit_total;
    coupon.usage_limit_per_org = rules.usage_limit_per_org;
    coupon.scope_type = rules.scope_type;
    coupon.scope_values = rules.scope_values;
    coupon.valid_from = rules.valid_from;
    coupon.valid_until = rules.valid_until;
    coupon.version += 1;

    const saved = await this.couponRepo.save(coupon);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'promotion.coupon_update',
      resource_type: 'promotion_coupon',
      resource_id: saved.id,
      metadata: {
        code: saved.code,
        economics_changed: economicsChanged,
        status: saved.status,
      },
    });

    return saved;
  }

  async setStatus(
    actor: any,
    id: string,
    status: unknown,
  ): Promise<PromotionCoupon> {
    const orgId = actor.organization_id;
    const next = requireEnum(status, 'status', COUPON_STATUSES);
    const coupon = await this.couponRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!coupon) throw new NotFoundException('Coupon not found');

    const allowed = COUPON_STATUS_TRANSITIONS[coupon.status] || [];
    if (!allowed.includes(next)) {
      throw new ConflictException(
        `Cannot move coupon status from ${coupon.status} to ${next} (allowed: ${
          allowed.length ? allowed.join(', ') : 'none — terminal state'
        })`,
      );
    }

    const previousStatus = coupon.status;
    coupon.status = next;
    coupon.version += 1;
    const saved = await this.couponRepo.save(coupon);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'promotion.coupon_status',
      resource_type: 'promotion_coupon',
      resource_id: saved.id,
      metadata: { from: previousStatus, to: next, code: saved.code },
    });

    return saved;
  }

  // ==========================================================
  // Validation & redemption
  // ==========================================================

  /**
   * Dry-run a coupon against a hypothetical order. Never throws for a coupon
   * problem — the caller gets `{ valid: false, reason }` so the checkout UI can
   * explain exactly why a code was refused.
   */
  async validateCoupon(
    orgId: string,
    body: {
      code: string;
      amount: number;
      currency?: string;
      category?: string;
      product_ids?: string[];
    },
  ) {
    const code = requireString(body?.code, 'code', { min: 1, max: 24 })!
      .trim()
      .toUpperCase();
    const amount = requireNumber(body?.amount, 'amount', {
      min: 0,
      required: true,
    })!;

    const coupon = await this.couponRepo.findOne({
      where: { organization_id: orgId, code },
    });

    if (!coupon) {
      return {
        valid: false,
        reason: 'Coupon code not found',
        discount_amount: 0,
        final_amount: round2(amount),
      };
    }

    return this.evaluate(orgId, coupon, amount, {
      category: body?.category,
      product_ids: body?.product_ids,
      countOrgRedemptions: (c) => this.countOrgRedemptions(orgId, c.id),
    });
  }

  /**
   * Redeem a coupon and append it to the ledger.
   *
   * The coupon row is re-read inside the transaction under a pessimistic write
   * lock (Postgres) and the whole rule set is re-evaluated against that fresh
   * row, so two concurrent redemptions cannot both slip past a usage cap: the
   * second one sees the first one's already-committed counter and fails with the
   * reason attached.
   */
  async redeemCoupon(
    actor: any,
    couponId: string,
    body: {
      reference_type?: string;
      reference_id?: string;
      amount: number;
      currency?: string;
      category?: string;
      product_ids?: string[];
      note?: string;
    },
  ) {
    const orgId = actor.organization_id;
    optionalUuid(couponId, 'coupon_id');

    const amount = requireNumber(body?.amount, 'amount', {
      min: 0.01,
      required: true,
    })!;
    const referenceType = requireEnum(
      body?.reference_type ?? 'manual',
      'reference_type',
      ['purchase_order', 'quote', 'manual'] as const,
    );
    const currency = String(body?.currency || 'INR')
      .trim()
      .toUpperCase()
      .slice(0, 10);
    const note = String(body?.note || '').trim().slice(0, 300);

    const result = await this.dataSource.transaction(async (manager) => {
      const couponRepo = manager.getRepository(PromotionCoupon);
      const redemptionRepo = manager.getRepository(CouponRedemption);

      const coupon = await this.lockedCoupon(couponRepo, orgId, couponId);
      const evaluation = await this.evaluate(orgId, coupon, amount, {
        category: body?.category,
        product_ids: body?.product_ids,
        countOrgRedemptions: (c) =>
          redemptionRepo.count({
            where: { organization_id: orgId, coupon_id: c.id },
          }),
      });

      if (!evaluation.valid) {
        throw new BadRequestException(
          evaluation.reason || 'Coupon cannot be redeemed',
        );
      }

      const redemption = await redemptionRepo.save(
        redemptionRepo.create({
          organization_id: orgId,
          coupon_id: coupon.id,
          redeemed_by_user_id: actor.id || null,
          reference_type: referenceType,
          reference_id: body?.reference_id
            ? String(body.reference_id).trim().slice(0, 120)
            : null,
          order_amount: round2(amount),
          discount_amount: evaluation.discount_amount,
          currency,
          note: note || null,
        }),
      );

      coupon.redemption_count = Number(coupon.redemption_count || 0) + 1;
      coupon.version += 1;
      await couponRepo.save(coupon);

      return { coupon, redemption, evaluation };
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'promotion.coupon_redeem',
      resource_type: 'coupon_redemption',
      resource_id: result.redemption.id,
      metadata: {
        coupon_id: result.coupon.id,
        code: result.coupon.code,
        reference_type: result.redemption.reference_type,
        reference_id: result.redemption.reference_id,
        order_amount: result.redemption.order_amount,
        discount_amount: result.redemption.discount_amount,
        redemption_count: Number(result.coupon.redemption_count || 0),
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'promotion.coupon_redeemed', {
      coupon_id: result.coupon.id,
      code: result.coupon.code,
      redemption_id: result.redemption.id,
      reference_type: result.redemption.reference_type,
      reference_id: result.redemption.reference_id,
      order_amount: result.redemption.order_amount,
      discount_amount: result.redemption.discount_amount,
      currency: result.redemption.currency,
    });

    return result;
  }

  async listRedemptions(
    orgId: string,
    filters: { coupon_id?: string; page?: unknown; limit?: unknown } = {},
  ) {
    const { page, limit, skip, take } = parsePagination(filters, {
      defaultLimit: 50,
      maxLimit: 200,
    });

    const qb = this.redemptionRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.coupon_id) {
      optionalUuid(filters.coupon_id, 'coupon_id');
      qb.andWhere('r.coupon_id = :couponId', { couponId: filters.coupon_id });
    }

    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();

    const couponIds = [...new Set(items.map((r) => r.coupon_id))];
    const coupons = couponIds.length
      ? await this.couponRepo.find({
          where: { organization_id: orgId, id: In(couponIds) },
        })
      : [];
    const couponById = new Map(coupons.map((c) => [c.id, c]));

    return {
      data: items.map((redemption) => ({
        ...redemption,
        coupon_code: couponById.get(redemption.coupon_id)?.code || null,
        coupon_name: couponById.get(redemption.coupon_id)?.name || null,
      })),
      meta: {
        total,
        page,
        limit,
        total_pages: Math.max(Math.ceil(total / limit), 1),
      },
    };
  }

  // ==========================================================
  // Internals
  // ==========================================================

  /**
   * Re-read the coupon inside an open transaction. On Postgres the row is locked
   * with `SELECT ... FOR UPDATE` so a concurrent redemption serialises behind
   * this one; every other driver falls back to a plain re-read, which still
   * closes the stale-read window inside the transaction.
   */
  private async lockedCoupon(
    repo: Repository<PromotionCoupon>,
    orgId: string,
    couponId: string,
  ): Promise<PromotionCoupon> {
    const qb = repo
      .createQueryBuilder('c')
      .where('c.id = :id AND c.organization_id = :orgId', {
        id: couponId,
        orgId,
      });
    if (this.dataSource?.options?.type === 'postgres') {
      qb.setLock('pessimistic_write');
    }
    const coupon = await qb.getOne();
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon;
  }

  private async countOrgRedemptions(
    orgId: string,
    couponId: string,
  ): Promise<number> {
    return this.redemptionRepo.count({
      where: { organization_id: orgId, coupon_id: couponId },
    });
  }

  private async countRedemptionsByCoupon(
    orgId: string,
    couponIds: string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (!couponIds.length) return counts;

    const rows = await this.redemptionRepo.find({
      where: { organization_id: orgId, coupon_id: In(couponIds) },
      select: ['id', 'coupon_id'],
    });
    for (const row of rows) {
      counts.set(row.coupon_id, (counts.get(row.coupon_id) || 0) + 1);
    }
    return counts;
  }

  /** Evaluate every coupon rule and compute the discount for `amount`. */
  private async evaluate(
    orgId: string,
    coupon: PromotionCoupon,
    amount: number,
    options: {
      category?: string;
      product_ids?: string[];
      countOrgRedemptions: (coupon: PromotionCoupon) => Promise<number>;
    },
  ): Promise<CouponValidationOutcome> {
    const reject = (reason: string): CouponValidationOutcome => ({
      valid: false,
      reason,
      discount_amount: 0,
      final_amount: round2(amount),
      coupon,
    });

    if (coupon.status !== 'active') {
      return reject(`Coupon is ${coupon.status}`);
    }

    const now = Date.now();
    const from = new Date(coupon.valid_from).getTime();
    if (Number.isFinite(from) && from > now) {
      return reject('Coupon is not yet active');
    }
    if (
      coupon.valid_until !== null &&
      coupon.valid_until !== undefined &&
      new Date(coupon.valid_until).getTime() < now
    ) {
      return reject('Coupon has expired');
    }

    const minOrder = Number(coupon.min_order_amount || 0);
    if (amount < minOrder) {
      return reject(`Order does not meet the minimum of ${minOrder}`);
    }

    const scopeReason = this.scopeMismatch(coupon, options);
    if (scopeReason) return reject(scopeReason);

    const orgRedemptions = await options.countOrgRedemptions(coupon);
    if (
      coupon.usage_limit_per_org !== null &&
      coupon.usage_limit_per_org !== undefined &&
      orgRedemptions >= coupon.usage_limit_per_org
    ) {
      return reject('Coupon usage limit reached for this organisation');
    }

    if (
      coupon.usage_limit_total !== null &&
      coupon.usage_limit_total !== undefined &&
      Number(coupon.redemption_count || 0) >= coupon.usage_limit_total
    ) {
      return reject('Coupon usage limit reached');
    }

    const value = Number(coupon.value || 0);
    const cap =
      coupon.max_discount_amount !== null &&
      coupon.max_discount_amount !== undefined
        ? Number(coupon.max_discount_amount)
        : Number.POSITIVE_INFINITY;
    const rawDiscount =
      coupon.discount_type === 'percent'
        ? Math.min((amount * value) / 100, cap)
        : Math.min(value, amount);
    const discount = round2(Math.max(0, Math.min(rawDiscount, amount)));

    return {
      valid: true,
      reason: null,
      discount_amount: discount,
      final_amount: round2(amount - discount),
      coupon,
    };
  }

  private scopeMismatch(
    coupon: PromotionCoupon,
    options: { category?: string; product_ids?: string[] },
  ): string | null {
    if (coupon.scope_type === 'all') return null;

    const scopeValues = (coupon.scope_values || []).map((v) => String(v).trim());
    if (coupon.scope_type === 'category') {
      const category = options.category ? String(options.category).trim() : '';
      if (!category) {
        return 'Coupon only applies to specific categories — send a category to validate it';
      }
      if (!scopeValues.includes(category)) {
        return 'Coupon is not valid for this category';
      }
      return null;
    }

    const productIds = Array.isArray(options.product_ids)
      ? options.product_ids.map((p) => String(p ?? '').trim()).filter(Boolean)
      : [];
    if (!productIds.length) {
      return 'Coupon only applies to specific products — send product_ids to validate it';
    }
    if (!productIds.some((p) => scopeValues.includes(p))) {
      return 'Coupon is not valid for the products in this order';
    }
    return null;
  }

  /**
   * Merge an incoming patch (or a create payload) with the existing row and
   * validate every economic rule against the merged result, so a partial patch
   * can never leave a coupon in an inconsistent state.
   */
  private resolveCouponRules(
    existing: PromotionCoupon | null,
    body: any,
  ): CouponRules {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('request body must be an object');
    }

    const name = requireString(
      body.name !== undefined ? body.name : existing?.name,
      'name',
      { min: 2, max: 200, required: true },
    )!;

    const description =
      body.description !== undefined
        ? String(body.description).trim().slice(0, 2000)
        : String(existing?.description || '');

    const discountType = requireEnum(
      body.discount_type !== undefined
        ? body.discount_type
        : (existing?.discount_type ?? 'percent'),
      'discount_type',
      DISCOUNT_TYPES,
    );

    const value = requireNumber(
      body.value !== undefined ? body.value : existing?.value,
      'value',
      { min: 0.01, required: true },
    )!;
    if (discountType === 'percent' && (value < 1 || value > 90)) {
      throw new BadRequestException(
        'Percentage discount value must be between 1 and 90',
      );
    }

    const maxDiscountAmount = optionalAmount(
      body.max_discount_amount,
      'max_discount_amount',
      existing?.max_discount_amount ?? null,
    );
    if (
      discountType !== 'percent' &&
      maxDiscountAmount !== null &&
      maxDiscountAmount !== undefined
    ) {
      throw new BadRequestException(
        'max_discount_amount only applies to percent discounts',
      );
    }

    const minOrderAmount = round2(
      requireNumber(
        body.min_order_amount !== undefined
          ? body.min_order_amount
          : (existing?.min_order_amount ?? 0),
        'min_order_amount',
        { min: 0 },
      ) ?? 0,
    );

    const usageLimitTotal = optionalBoundedInt(
      body.usage_limit_total,
      'usage_limit_total',
      1,
      existing?.usage_limit_total ?? null,
    );
    const usageLimitPerOrg = optionalBoundedInt(
      body.usage_limit_per_org,
      'usage_limit_per_org',
      1,
      existing?.usage_limit_per_org ?? 1,
    );

    const scopeType = requireEnum(
      body.scope_type !== undefined
        ? body.scope_type
        : (existing?.scope_type ?? 'all'),
      'scope_type',
      COUPON_SCOPE_TYPES,
    );
    const scopeValues = asStringArray(
      body.scope_values,
      'scope_values',
      Array.isArray(existing?.scope_values) ? existing!.scope_values : [],
    );
    if (scopeType !== 'all' && scopeValues.length === 0) {
      throw new BadRequestException(
        'scope_values must list at least one category or product when scope_type is not "all"',
      );
    }
    if (scopeType === 'all' && scopeValues.length > 0) {
      throw new BadRequestException(
        'scope_values must be empty when scope_type is "all"',
      );
    }

    const validFrom =
      optionalDate(body.valid_from, 'valid_from') ??
      (existing?.valid_from ? new Date(existing.valid_from) : new Date());
    const validUntil =
      optionalDate(body.valid_until, 'valid_until') ??
      (existing?.valid_until ? new Date(existing.valid_until) : null);
    if (validUntil && validUntil.getTime() <= validFrom.getTime()) {
      throw new BadRequestException('valid_until must be after valid_from');
    }

    return {
      name,
      description,
      discount_type: discountType,
      value: round2(value),
      max_discount_amount:
        maxDiscountAmount === null || maxDiscountAmount === undefined
          ? null
          : round2(maxDiscountAmount as number),
      min_order_amount: minOrderAmount,
      usage_limit_total: usageLimitTotal,
      usage_limit_per_org: usageLimitPerOrg,
      scope_type: scopeType,
      scope_values: scopeValues,
      valid_from: validFrom,
      valid_until: validUntil,
    };
  }

  private economicsTouched(
    coupon: PromotionCoupon,
    rules: CouponRules,
  ): boolean {
    const normalizeAmount = (value: unknown): number | null => {
      if (value === null || value === undefined) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return (
      coupon.discount_type !== rules.discount_type ||
      Number(coupon.value) !== rules.value ||
      normalizeAmount(coupon.max_discount_amount) !== rules.max_discount_amount ||
      Number(coupon.min_order_amount || 0) !== rules.min_order_amount ||
      coupon.scope_type !== rules.scope_type ||
      JSON.stringify(coupon.scope_values || []) !==
        JSON.stringify(rules.scope_values) ||
      new Date(coupon.valid_from).getTime() !== rules.valid_from.getTime() ||
      ((coupon.valid_until ? new Date(coupon.valid_until).getTime() : null) !==
        (rules.valid_until ? rules.valid_until.getTime() : null))
    );
  }

  /**
   * Normalise a supplied code (uppercased, pattern-checked, unique per org) or
   * generate a random 6-character token when none was supplied. Generated codes
   * are retried against the table so a collision resolves to a fresh token
   * rather than a 409.
   */
  private async resolveUniqueCode(
    orgId: string,
    raw: unknown,
  ): Promise<string> {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return this.generateUniqueCode(orgId);
    }
    if (typeof raw !== 'string') {
      throw new BadRequestException('code must be a string');
    }
    const code = raw.trim().toUpperCase();
    if (!COUPON_CODE_PATTERN.test(code)) {
      throw new BadRequestException(
        'code must be 4-24 uppercase letters and digits',
      );
    }
    const existing = await this.couponRepo.findOne({
      where: { organization_id: orgId, code },
    });
    if (existing) {
      throw new ConflictException(`Coupon code ${code} already exists`);
    }
    return code;
  }

  private async generateUniqueCode(orgId: string): Promise<string> {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = randomCouponCode();
      const existing = await this.couponRepo.findOne({
        where: { organization_id: orgId, code },
      });
      if (!existing) return code;
    }
    throw new ConflictException(
      'Could not generate a unique coupon code — please supply one',
    );
  }
}