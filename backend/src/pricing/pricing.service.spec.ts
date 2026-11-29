import { BadRequestException, ConflictException } from '@nestjs/common';
import { Product } from '../catalog/entities/product.entity';
import {
  applyCampaignRule,
  evaluatePriceGuard,
  psychologicalPrice,
} from './entities/pricing.entity';
import { PriceBook, PriceCampaign, PriceHistory, PriceRule } from './entities/pricing.entity';
import { PricingService } from './pricing.service';

const actor = { id: 'user-1', organization_id: 'org-1', role: 'owner' };

const makeRepo = () => ({
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn().mockResolvedValue(null),
  save: jest.fn(async (v) => ({ id: v.id || 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', ...v })),
});

const buildService = (overrides: Record<string, any> = {}) =>
  new PricingService(
    (overrides.bookRepo ?? makeRepo()) as any,
    (overrides.campaignRepo ?? makeRepo()) as any,
    (overrides.historyRepo ?? makeRepo()) as any,
    (overrides.ruleRepo ?? makeRepo()) as any,
    (overrides.dataSource ?? { transaction: jest.fn() }) as any,
    { log: jest.fn().mockResolvedValue({}) } as any,
    { dispatchEvent: jest.fn().mockResolvedValue(undefined) } as any,
  );

describe('price guard', () => {
  it('blocks prices below the configured margin floor', () => {
    const result = evaluatePriceGuard({
      proposed_price: 105,
      cost: 100,
      current_price: 110,
      rules: { margin_floor_percent: 20, change_cap_percent: 50 },
    });
    expect(result.verdict).toBe('blocked');
    expect(result.margin_percent).toBeCloseTo(4.76, 2);
    expect(result.reasons[0]).toContain('below');
  });

  it('requires approval for changes beyond the cap', () => {
    const result = evaluatePriceGuard({
      proposed_price: 200,
      cost: 100,
      current_price: 100,
      rules: { margin_floor_percent: 10, change_cap_percent: 25 },
    });
    expect(result.verdict).toBe('requires_approval');
  });

  it('allows compliant prices', () => {
    const result = evaluatePriceGuard({
      proposed_price: 150,
      cost: 100,
      current_price: 149,
      rules: { margin_floor_percent: 10, change_cap_percent: 25 },
    });
    expect(result.verdict).toBe('allowed');
    expect(result.reasons).toHaveLength(0);
  });
});

describe('campaign rules', () => {
  it('applies percent, flat and fixed rule kinds', () => {
    expect(applyCampaignRule('percent_discount', 1000, { discount_percent: 12 })).toBe(880);
    expect(applyCampaignRule('flat_discount', 1000, { flat_amount: 150 })).toBe(850);
    expect(applyCampaignRule('fixed_price', 1000, { fixed_price: 777 })).toBe(777);
  });

  it('rounds suggestions down to a nine-ending price', () => {
    expect(psychologicalPrice(1273)).toBe(1269);
    expect(psychologicalPrice(100)).toBe(99);
    expect(psychologicalPrice(567)).toBe(559);
  });
});

describe('PricingService', () => {
  it('resolves the quantity-tier price of an active book', async () => {
    const service = buildService();
    const product = { id: 'p1', organization_id: 'org-1', base_price: 1200, sku: 'SKU-1' };
    const bookRepo = makeRepo();
    bookRepo.find = jest.fn().mockResolvedValue([
      {
        id: 'book-1',
        organization_id: 'org-1',
        status: 'active',
        priority: 100,
        scope_tag: '*',
        effective_from: null,
        effective_to: null,
        items: [
          { product_id: 'p1', unit_price: 1100, min_quantity: 1 },
          { product_id: 'p1', unit_price: 1020, min_quantity: 10 },
        ],
      },
    ]);
    (service as any).bookRepo = bookRepo;
    (service as any).dataSource = {
      getRepository: jest.fn(() => ({
        findOne: jest.fn().mockResolvedValue(product),
      })) as any,
    };
    const single = await service.resolvePrice('org-1', 'p1', { quantity: 5 });
    expect(single.effective_price).toBe(1100);
    const bulk = await service.resolvePrice('org-1', 'p1', { quantity: 25 });
    expect(bulk.effective_price).toBe(1020);
  });

  it('rejects campaign creation with impossible discounts', async () => {
    const service = buildService();
    await expect(
      service.createCampaign(actor, { name: 'Bad', kind: 'percent_discount', discount_percent: 0 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('applies an approved campaign and records price history', async () => {
    const campaignRepo = makeRepo();
    const historyRepo = makeRepo();
    const productRepo = {
      find: jest.fn().mockResolvedValue([
        { id: 'p1', name: 'Plate', base_price: 1000, organization_id: 'org-1' },
        { id: 'p2', name: 'Bar', base_price: 500, organization_id: 'org-1' },
      ]),
      update: jest.fn(),
    };
    const ruleRepo = makeRepo();
    ruleRepo.find = jest.fn().mockResolvedValue([]);

    const service = buildService({ campaignRepo, historyRepo, ruleRepo });
    const campaign = {
      id: 'c1',
      organization_id: 'org-1',
      name: 'Monsoon',
      kind: 'percent_discount',
      target: 'all',
      product_ids: [],
      category_ids: [],
      discount_percent: 10,
      status: 'pending_approval',
    } as unknown as PriceCampaign;
    campaignRepo.findOne = jest.fn().mockResolvedValue(campaign);
    campaignRepo.save = jest.fn(async (v) => v);
    historyRepo.save = jest.fn(async (v) => ({ id: 'h1', ...v }));
    productRepo.update = jest.fn();

    (service as any).dataSource = {
      getRepository: (entity: any) =>
        entity === Product ? productRepo : (makeRepo() as unknown as typeof productRepo),
      transaction: async (cb: any) => {
        const manager = {
          getRepository: (entity: any) =>
            entity === Product
              ? productRepo
              : entity === PriceHistory
                ? historyRepo
                : campaignRepo,
        };
        await cb(manager);
      },
    };

    const result = await service.applyCampaign(actor, 'c1');
    expect(result.applied_count).toBe(2);
    expect(productRepo.update).toHaveBeenCalledTimes(2);
    expect(historyRepo.save).toHaveBeenCalledTimes(2);
    expect(campaign.status).toBe('active');
  });

  it('refuses to activate an archived book', async () => {
    const service = buildService();
    (service as any).bookRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'b1', status: 'archived' }),
    };
    await expect(service.activateBook(actor, 'b1')).rejects.toThrow(ConflictException);
  });

  it('keeps price rule definitions validated', async () => {
    const service = buildService();
    await expect(
      service.upsertRule(actor, { kind: 'magic', name: 'x' }),
    ).rejects.toThrow(BadRequestException);
    const ruleRepo = makeRepo();
    (service as any).ruleRepo = ruleRepo;
    const saved = await service.upsertRule(actor, {
      kind: 'margin_floor',
      name: 'Floor 20',
      margin_floor_percent: 20,
    });
    expect((saved as PriceRule).params?.margin_floor_percent).toBe(20);
  });
});