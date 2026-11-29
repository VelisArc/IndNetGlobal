import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PromotionCoupon } from './entities/promotion-coupon.entity';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import { PromotionsService } from './promotions.service';

const ORG = 'org-1';
const COUPON_UUID = 'b1e5f7a2-3c4d-4e5f-8a9b-0c1d2e3f4a5b';
const DAY = 24 * 60 * 60 * 1000;

const actor = { id: 'user-1', organization_id: ORG };

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  count: jest.fn().mockResolvedValue(0),
  create: jest.fn((v: any) => ({ id: COUPON_UUID, ...v })),
  save: jest.fn(async (v: any) => (Array.isArray(v) ? v : { id: v.id || COUPON_UUID, ...v })),
  createQueryBuilder: jest.fn(() => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    getOne: jest.fn().mockResolvedValue(null),
  })),
});

const makeCoupon = (overrides: Partial<PromotionCoupon> = {}): PromotionCoupon =>
  ({
    id: COUPON_UUID,
    organization_id: ORG,
    code: 'SAVE10',
    name: 'Monsoon 10% off',
    description: '',
    discount_type: 'percent',
    value: 10,
    max_discount_amount: null,
    min_order_amount: 0,
    usage_limit_total: null,
    usage_limit_per_org: 1,
    redemption_count: 0,
    scope_type: 'all',
    scope_values: [],
    valid_from: new Date(Date.now() - DAY),
    valid_until: null,
    status: 'active',
    created_by: 'user-1',
    version: 1,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  }) as PromotionCoupon;

const buildService = (
  couponRepo: any,
  redemptionRepo: any,
  dataSource: any = {},
  webhooks: any = { dispatchEvent: jest.fn().mockResolvedValue(undefined) },
) =>
  new PromotionsService(
    couponRepo,
    redemptionRepo,
    dataSource,
    { log: jest.fn().mockResolvedValue({}) } as any,
    webhooks,
  );

describe('PromotionsService', () => {
  describe('validateCoupon', () => {
    it('caps a percentage discount at max_discount_amount', async () => {
      const couponRepo = makeRepo();
      const coupon = makeCoupon({ value: 20, max_discount_amount: 250 });
      couponRepo.findOne.mockResolvedValue(coupon);
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, {
        code: 'save10',
        amount: 2000,
      });

      expect(result.valid).toBe(true);
      // 20% of 2000 = 400, clamped down to the 250 ceiling.
      expect(result.discount_amount).toBe(250);
      expect(result.final_amount).toBe(1750);
    });

    it('rejects an order below min_order_amount', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ min_order_amount: 500 }));
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, { code: 'SAVE10', amount: 100 });

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('minimum of 500');
      expect(result.discount_amount).toBe(0);
    });

    it('rejects a coupon whose validity window has closed', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(
        makeCoupon({
          status: 'active',
          valid_until: new Date(Date.now() - DAY),
        }),
      );
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, { code: 'SAVE10', amount: 1000 });

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Coupon has expired');
    });

    it('enforces the per-organisation usage limit from the redemption ledger', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ usage_limit_per_org: 2 }));
      const redemptionRepo = makeRepo();
      // This org has already redeemed the coupon twice.
      redemptionRepo.count.mockResolvedValue(2);
      const service = buildService(couponRepo, redemptionRepo);

      const result = await service.validateCoupon(ORG, { code: 'SAVE10', amount: 1000 });

      expect(redemptionRepo.count).toHaveBeenCalledWith({
        where: { organization_id: ORG, coupon_id: COUPON_UUID },
      });
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Coupon usage limit reached for this organisation');
    });

    it('enforces the total usage limit', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(
        makeCoupon({ usage_limit_total: 100, redemption_count: 100 }),
      );
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, { code: 'SAVE10', amount: 1000 });

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Coupon usage limit reached');
    });

    it('rejects a coupon whose category scope does not cover the order', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(
        makeCoupon({ scope_type: 'category', scope_values: ['fasteners'] }),
      );
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, {
        code: 'SAVE10',
        amount: 1000,
        category: 'bearings',
      });

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Coupon is not valid for this category');
    });

    it('applies a flat amount discount without exceeding the order total', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(
        makeCoupon({ discount_type: 'amount', value: 300, max_discount_amount: null }),
      );
      const service = buildService(couponRepo, makeRepo());

      const result = await service.validateCoupon(ORG, { code: 'SAVE10', amount: 150 });

      expect(result.discount_amount).toBe(150);
      expect(result.final_amount).toBe(0);
    });

    it('reports an unknown code as invalid rather than throwing', async () => {
      const service = buildService(makeRepo(), makeRepo());

      const result = await service.validateCoupon(ORG, { code: 'NOPE', amount: 100 });

      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Coupon code not found');
    });
  });

  describe('redeemCoupon', () => {
    const setupTransaction = (
      couponRepo: any,
      redemptionRepo: any,
      type = 'postgres',
    ) => ({
      options: { type },
      transaction: async (fn: any) =>
        fn({
          getRepository: (entity: any) =>
            entity.name === 'PromotionCoupon' ? couponRepo : redemptionRepo,
        }),
    });

    /** Reusable query-builder mock whose `getOne` resolves to `coupon`. */
    const lockedRow = (couponRepo: any, coupon: PromotionCoupon) => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(coupon),
      };
      couponRepo.createQueryBuilder.mockReturnValue(qb);
      return qb;
    };

    it('locks the coupon row and re-validates it inside the transaction', async () => {
      const couponRepo = makeRepo();
      const active = makeCoupon();
      const qb = lockedRow(couponRepo, active);

      const redemptionRepo = makeRepo();
      const dataSource = setupTransaction(couponRepo, redemptionRepo);
      const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
      const service = buildService(couponRepo, redemptionRepo, dataSource, webhooks);

      const result = await service.redeemCoupon(actor, COUPON_UUID, {
        amount: 1000,
        reference_type: 'purchase_order',
        reference_id: 'PO-77',
        currency: 'inr',
      });

      expect(qb.setLock).toHaveBeenCalledWith('pessimistic_write');
      expect(redemptionRepo.save).toHaveBeenCalledTimes(1);
      expect(result.redemption.discount_amount).toBe(100);
      expect(result.redemption.currency).toBe('INR');
      expect(active.redemption_count).toBe(1);
      expect(active.version).toBe(2);
      expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
        ORG,
        'promotion.coupon_redeemed',
        expect.objectContaining({ code: 'SAVE10', discount_amount: 100 }),
      );
    });

    it('rejects the redemption when the re-read row shows the cap was already hit (race)', async () => {
      const couponRepo = makeRepo();
      // Another redemption committed between the caller's read and this one.
      const alreadyMaxed = makeCoupon({ usage_limit_total: 1, redemption_count: 1 });
      const qb = lockedRow(couponRepo, alreadyMaxed);

      const redemptionRepo = makeRepo();
      const dataSource = setupTransaction(couponRepo, redemptionRepo);
      const service = buildService(couponRepo, redemptionRepo, dataSource);

      await expect(
        service.redeemCoupon(actor, COUPON_UUID, { amount: 1000 }),
      ).rejects.toThrow(BadRequestException);
      expect(redemptionRepo.save).not.toHaveBeenCalled();
      expect(couponRepo.save).not.toHaveBeenCalled();
    });

    it('does not lock rows on non-postgres drivers but still re-validates', async () => {
      const couponRepo = makeRepo();
      const active = makeCoupon();
      const qb = lockedRow(couponRepo, active);

      const redemptionRepo = makeRepo();
      const service = buildService(
        couponRepo,
        redemptionRepo,
        setupTransaction(couponRepo, redemptionRepo, 'sqlite'),
      );

      await service.redeemCoupon(actor, COUPON_UUID, { amount: 500 });

      expect(qb.setLock).not.toHaveBeenCalled();
      expect(redemptionRepo.save).toHaveBeenCalledTimes(1);
      expect(active.redemption_count).toBe(1);
    });

    it('rejects a redemption whose reason explains why the code is unusable', async () => {
      const couponRepo = makeRepo();
      lockedRow(couponRepo, makeCoupon({ status: 'paused' }));

      const service = buildService(
        couponRepo,
        makeRepo(),
        setupTransaction(couponRepo, makeRepo()),
      );

      await expect(
        service.redeemCoupon(actor, COUPON_UUID, { amount: 1000 }),
      ).rejects.toThrow('Coupon is paused');
    });
  });

  describe('createCoupon', () => {
    it('normalises a supplied code to uppercase and persists the coupon', async () => {
      const couponRepo = makeRepo();
      const service = buildService(couponRepo, makeRepo());

      const created = await service.createCoupon(actor, {
        name: 'Monsoon 10% off',
        code: 'monsoon10',
        discount_type: 'percent',
        value: 10,
      });

      expect(created.code).toBe('MONSOON10');
      expect(created.status).toBe('active');
      expect(created.organization_id).toBe(ORG);
      expect(couponRepo.findOne).toHaveBeenCalledWith({
        where: { organization_id: ORG, code: 'MONSOON10' },
      });
    });

    it('rejects a duplicate code with a conflict', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ code: 'SAVE10' }));
      const service = buildService(couponRepo, makeRepo());

      await expect(
        service.createCoupon(actor, {
          name: 'Duplicate',
          code: 'save10',
          discount_type: 'percent',
          value: 10,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('generates a unique random code when none is supplied', async () => {
      const couponRepo = makeRepo();
      const service = buildService(couponRepo, makeRepo());

      const created = await service.createCoupon(actor, {
        name: 'Auto code',
        discount_type: 'percent',
        value: 15,
        status: 'draft',
      });

      expect(created.code).toMatch(/^[A-Z0-9]{6}$/);
      expect(created.status).toBe('draft');
    });

    it('rejects a percentage value outside 1..90', async () => {
      const service = buildService(makeRepo(), makeRepo());

      await expect(
        service.createCoupon(actor, {
          name: 'Bad percent',
          discount_type: 'percent',
          value: 150,
        }),
      ).rejects.toThrow('Percentage discount value must be between 1 and 90');
    });

    it('requires scope_values for a scoped coupon', async () => {
      const service = buildService(makeRepo(), makeRepo());

      await expect(
        service.createCoupon(actor, {
          name: 'Category only',
          discount_type: 'percent',
          value: 10,
          scope_type: 'category',
          scope_values: [],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects valid_until that is not after valid_from', async () => {
      const service = buildService(makeRepo(), makeRepo());
      const validFrom = new Date(Date.now() + 2 * DAY).toISOString();

      await expect(
        service.createCoupon(actor, {
          name: 'Broken window',
          discount_type: 'percent',
          value: 10,
          valid_from: validFrom,
          valid_until: validFrom,
        }),
      ).rejects.toThrow('valid_until must be after valid_from');
    });
  });

  describe('setStatus', () => {
    it('moves a draft coupon to active', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ status: 'draft', version: 3 }));
      const service = buildService(couponRepo, makeRepo());

      const saved = await service.setStatus(actor, COUPON_UUID, 'active');

      expect(saved.status).toBe('active');
      expect(saved.version).toBe(4);
    });

    it('refuses a terminal transition out of archived', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ status: 'archived' }));
      const service = buildService(couponRepo, makeRepo());

      await expect(service.setStatus(actor, COUPON_UUID, 'active')).rejects.toThrow(
        ConflictException,
      );
    });

    it('refuses to pause an already expired coupon', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ status: 'expired' }));
      const service = buildService(couponRepo, makeRepo());

      await expect(service.setStatus(actor, COUPON_UUID, 'paused')).rejects.toThrow(
        'Cannot move coupon status from expired to paused',
      );
    });
  });

  describe('updateCoupon', () => {
    it('refuses to reprice a live active coupon', async () => {
      const couponRepo = makeRepo();
      couponRepo.findOne.mockResolvedValue(makeCoupon({ status: 'active' }));
      const service = buildService(couponRepo, makeRepo());

      await expect(
        service.updateCoupon(actor, COUPON_UUID, {
          value: 25,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('allows renaming a live coupon without touching its economics', async () => {
      const couponRepo = makeRepo();
      const coupon = makeCoupon({ status: 'active' });
      couponRepo.findOne.mockResolvedValue(coupon);
      const service = buildService(couponRepo, makeRepo());

      const saved = await service.updateCoupon(actor, COUPON_UUID, {
        name: 'Monsoon sale',
      });

      expect(saved.name).toBe('Monsoon sale');
      expect(saved.value).toBe(10);
      expect(saved.version).toBe(2);
    });
  });

  describe('getSummary', () => {
    it('aggregates live counters and expires overdue coupons', async () => {
      const couponRepo = makeRepo();
      const active = makeCoupon({ id: 'a', code: 'AAAAAA', redemption_count: 4 });
      const stale = makeCoupon({
        id: 'b',
        code: 'BBBBBB',
        status: 'active',
        valid_until: new Date(Date.now() - DAY),
      });
      const draft = makeCoupon({ id: 'c', code: 'CCCCCC', status: 'draft' });

      couponRepo.find.mockImplementation(async (options: any) =>
        options?.where?.status === 'active' ? [active, stale] : [active, stale, draft],
      );

      const redemptionRepo = makeRepo();
      redemptionRepo.find.mockResolvedValue([
        { coupon_id: 'a', discount_amount: 100, created_at: new Date() },
        { coupon_id: 'a', discount_amount: 50, created_at: new Date() },
        {
          coupon_id: 'a',
          discount_amount: 999,
          created_at: new Date(Date.now() - 45 * DAY),
        },
      ]);

      const service = buildService(couponRepo, redemptionRepo);

      const summary = await service.getSummary(ORG);

      // The overdue coupon was swept to `expired` before the counters ran.
      expect(stale.status).toBe('expired');
      expect(couponRepo.save).toHaveBeenCalled();
      expect(summary.total_coupons).toBe(3);
      // `stale` was swept to `expired`, leaving only the genuinely active code.
      expect(summary.active_coupons).toBe(1);
      expect(summary.redemptions_30d).toBe(2);
      expect(summary.total_discount_30d).toBe(150);
      expect(summary.top_coupons[0]).toEqual({
        id: 'a',
        code: 'AAAAAA',
        name: 'Monsoon 10% off',
        count: 4,
      });
      expect(summary.expired_soon).toHaveLength(0);
    });

    it('flags coupons that expire within the next 7 days', async () => {
      const couponRepo = makeRepo();
      const soon = makeCoupon({
        id: 'a',
        code: 'SOON42',
        valid_until: new Date(Date.now() + 2 * DAY),
      });
      couponRepo.find.mockImplementation(async (options: any) =>
        options?.where?.status === 'active' ? [soon] : [soon],
      );

      const service = buildService(couponRepo, makeRepo());

      const summary = await service.getSummary(ORG);

      expect(summary.expired_soon).toEqual([
        {
          id: 'a',
          code: 'SOON42',
          name: 'Monsoon 10% off',
          valid_until: soon.valid_until,
        },
      ]);
    });
  });

  describe('listRedemptions', () => {
    it('joins coupon codes onto the ledger page', async () => {
      const redemptionRepo = makeRepo();
      const redemption = {
        id: 'r1',
        organization_id: ORG,
        coupon_id: COUPON_UUID,
        discount_amount: 100,
      };
      // Partial query-builder mock: `as any` avoids restating every chainable
      // method the shared factory types, which this test never calls.
      redemptionRepo.createQueryBuilder.mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[redemption], 1]),
      } as any);

      const couponRepo = makeRepo();
      couponRepo.find.mockResolvedValue([
        makeCoupon({ id: COUPON_UUID, code: 'SAVE10' }),
      ]);

      const service = buildService(couponRepo, redemptionRepo);

      const page = await service.listRedemptions(ORG, { coupon_id: COUPON_UUID });

      expect(page.meta.total).toBe(1);
      expect(page.data[0].coupon_code).toBe('SAVE10');
      expect(CouponRedemption.name).toBe('CouponRedemption');
      expect(PromotionCoupon.name).toBe('PromotionCoupon');
    });
  });
});