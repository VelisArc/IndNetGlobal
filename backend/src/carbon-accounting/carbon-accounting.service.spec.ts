import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CarbonAccountingService } from './carbon-accounting.service';
import { CarbonFootprint } from './entities/carbon-footprint.entity';
import { CarbonTarget } from './entities/carbon-target.entity';
import { CarbonCredit } from './entities/carbon-credit.entity';
import { OffsetListing } from './entities/offset-listing.entity';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v) => v),
  save: jest.fn(async (v) => ({ id: v?.id || 'mock-id', ...v })),
});

const mockAuditService = {
  log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
};

const mockWebhooks = {
  dispatchEvent: jest.fn().mockResolvedValue(undefined),
};

let testingModule: TestingModule;

describe('CarbonAccountingService', () => {
  let service: CarbonAccountingService;
  let footprintRepo: Repository<CarbonFootprint>;
  let targetRepo: Repository<CarbonTarget>;
  let creditRepo: Repository<CarbonCredit>;
  let listingRepo: Repository<OffsetListing>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        CarbonAccountingService,
        // Services wrap multi-table writes in dataSource.transaction();
        // the mock proxies repositories out of the compiled module so
        // assertions still observe the repository mocks.
        {
          provide: DataSource,
          useValue: {
            // Multi-table writes run inside dataSource.transaction(); the
            // mock proxies repositories out of the compiled module so
            // assertions still observe the repository mocks.
            transaction: (fn: any) =>
              fn({
                getRepository: (entity: any) =>
                  testingModule.get(getRepositoryToken(entity)),
              }),
          },
        },
        { provide: getRepositoryToken(CarbonFootprint), useFactory: mockRepo },
        { provide: getRepositoryToken(CarbonTarget), useFactory: mockRepo },
        { provide: getRepositoryToken(CarbonCredit), useFactory: mockRepo },
        { provide: getRepositoryToken(OffsetListing), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(CarbonAccountingService);
    footprintRepo = testingModule.get(getRepositoryToken(CarbonFootprint));
    targetRepo = testingModule.get(getRepositoryToken(CarbonTarget));
    creditRepo = testingModule.get(getRepositoryToken(CarbonCredit));
    listingRepo = testingModule.get(getRepositoryToken(OffsetListing));
  });

  describe('getSummary', () => {
    it('should return aggregated carbon stats', async () => {
      const orgId = 'org-1';
      (footprintRepo.find as jest.Mock).mockResolvedValue([
        {
          organization_id: orgId,
          summary: { scope_1_total_kg: 1000, scope_2_total_kg: 2000, scope_3_total_kg: 3000, grand_total_kg: 6000, grand_total_tons: 6 },
          period_start: '2026-01-01',
          period_end: '2026-01-31',
        },
      ]);
      (targetRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'active' },
        { organization_id: orgId, status: 'achieved' },
      ]);
      (creditRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, quantity: 100, retired_quantity: 30, available_quantity: 70 },
      ]);
      (listingRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'active', available_quantity: 50 },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_footprints).toBe(1);
      expect(result.total_scope1_kg).toBe(1000);
      expect(result.total_scope2_kg).toBe(2000);
      expect(result.total_scope3_kg).toBe(3000);
      expect(result.grand_total_tons).toBe(6);
      expect(result.total_targets).toBe(2);
      expect(result.active_targets).toBe(1);
      expect(result.achieved_targets).toBe(1);
      expect(result.total_credits_issued).toBe(100);
      expect(result.total_credits_retired).toBe(30);
      expect(result.total_credits_available).toBe(70);
      expect(result.active_listings).toBe(1);
    });
  });

  describe('createFootprint', () => {
    it('should create a footprint with computed summary', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (footprintRepo.findOne as jest.Mock).mockResolvedValue(null);
      (footprintRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'fp-1' }),
      );

      const result = await service.createFootprint(actor, {
        period_start: '2026-01-01',
        period_end: '2026-01-31',
        entries: [
          {
            scope: 'scope_1',
            category: 'stationary_combustion',
            source_name: 'Diesel Generator',
            activity_data: 100,
            activity_unit: 'liters',
            emission_factor: 2.68,
            emission_factor_unit: 'kg CO2e/liter',
            emission_factor_source: 'DEFRA',
            calculation_method: 'activity_based',
          },
        ],
      });

      expect(result.entry_count).toBe(1);
      expect(result.summary.grand_total_kg).toBe(268);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate period', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (footprintRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        period_start: '2026-01-01',
        period_end: '2026-01-31',
      });

      await expect(
        service.createFootprint(actor, {
          period_start: '2026-01-01',
          period_end: '2026-01-31',
          entries: [
            {
              scope: 'scope_1',
              category: 'stationary_combustion',
              source_name: 'Diesel Generator',
              activity_data: 100,
              emission_factor: 2.68,
            },
          ],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createTarget', () => {
    it('should create a carbon target', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (targetRepo.findOne as jest.Mock).mockResolvedValue(null);
      (targetRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'target-1' }),
      );

      const result = await service.createTarget(actor, {
        name: 'Net Zero 2030',
        type: 'net_zero',
        baseline: { value: 1000 },
        target: { value: 0 },
      });

      expect(result.name).toBe('Net Zero 2030');
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('createCredit', () => {
    it('should create a carbon credit', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (creditRepo.findOne as jest.Mock).mockResolvedValue(null);
      (creditRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'credit-1' }),
      );

      const result = await service.createCredit(actor, {
        credit_id: 'CC-001',
        name: 'Wind Power Credit',
        type: 'verified_emission_reduction',
        project: { project_name: 'Wind Farm A', location: 'India' },
        quantity: 500,
      });

      expect(result.credit_id).toBe('CC-001');
      expect(result.available_quantity).toBe(500);
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('retireCredit', () => {
    it('should retire a credit', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const credit = {
        id: 'credit-1',
        organization_id: orgId,
        credit_id: 'CC-001',
        name: 'Wind Power Credit',
        status: 'issued',
        quantity: 500,
        available_quantity: 500,
        retired_quantity: 0,
        currency: 'INR',
        transactions: [],
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (creditRepo.findOne as jest.Mock).mockResolvedValue(credit);

      const result = await service.retireCredit(orgId, 'credit-1', actor, {
        quantity: 100,
        reason: 'Offset Q1 emissions',
      });

      expect(credit.available_quantity).toBe(400);
      expect(credit.retired_quantity).toBe(100);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw BadRequestException if insufficient quantity', async () => {
      const credit = {
        id: 'credit-1',
        organization_id: 'org-1',
        available_quantity: 50,
      };
      (creditRepo.findOne as jest.Mock).mockResolvedValue(credit);

      await expect(
        service.retireCredit('org-1', 'credit-1', { id: 'user-1', organization_id: 'org-1' }, {
          quantity: 100,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('createOffsetListing', () => {
    it('should create an offset listing', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (listingRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'listing-1' }),
      );

      const result = await service.createOffsetListing(actor, {
        title: 'Solar Offset Credits',
        type: 'carbon_credit',
        project: { project_name: 'Solar Farm', location: 'Rajasthan' },
        total_quantity: 1000,
        pricing: { price_per_unit: 500, currency: 'INR', minimum_quantity: 1 },
        location: { country: 'India', state: 'Rajasthan' },
      });

      expect(result.title).toBe('Solar Offset Credits');
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('getEmissionFactors', () => {
    it('should return emission factors', async () => {
      const factors = await service.getEmissionFactors();
      expect(Array.isArray(factors)).toBe(true);
      expect(factors.length).toBeGreaterThan(0);
    });
  });
});
