import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { RevenueRecognitionService } from './revenue-recognition.service';
import { RevenueContract } from './entities/revenue-contract.entity';
import { RevenuePerformanceObligation } from './entities/revenue-performance-obligation.entity';
import { RevenueRecognitionSchedule } from './entities/revenue-recognition-schedule.entity';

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

describe('RevenueRecognitionService', () => {
  let service: RevenueRecognitionService;
  let contractRepo: Repository<RevenueContract>;
  let poRepo: Repository<RevenuePerformanceObligation>;
  let scheduleRepo: Repository<RevenueRecognitionSchedule>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        RevenueRecognitionService,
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
        { provide: getRepositoryToken(RevenueContract), useFactory: mockRepo },
        { provide: getRepositoryToken(RevenuePerformanceObligation), useFactory: mockRepo },
        { provide: getRepositoryToken(RevenueRecognitionSchedule), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(RevenueRecognitionService);
    contractRepo = testingModule.get(getRepositoryToken(RevenueContract));
    poRepo = testingModule.get(getRepositoryToken(RevenuePerformanceObligation));
    scheduleRepo = testingModule.get(getRepositoryToken(RevenueRecognitionSchedule));
  });

  describe('getSummary', () => {
    it('should return aggregated revenue stats', async () => {
      const orgId = 'org-1';
      (contractRepo.find as jest.Mock).mockResolvedValue([
        {
          organization_id: orgId,
          status: 'active',
          type: 'sale_of_goods',
          total_contract_value: 100000,
          total_recognized_revenue: 40000,
          total_deferred_revenue: 60000,
        },
        {
          organization_id: orgId,
          status: 'draft',
          type: 'subscription',
          total_contract_value: 50000,
          total_recognized_revenue: 0,
          total_deferred_revenue: 50000,
        },
      ]);
      (poRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, unbilled_revenue: 10000, transaction_price: 50000, recognized_revenue: 20000 },
      ]);
      (scheduleRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'recognized', net_amount: 15000 },
        { organization_id: orgId, status: 'pending', net_amount: 5000 },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_contracts).toBe(2);
      expect(result.active_contracts).toBe(1);
      expect(result.total_contract_value).toBe(150000);
      expect(result.total_recognized_revenue).toBe(40000);
      expect(result.total_deferred_revenue).toBe(110000);
      expect(result.total_unbilled_revenue).toBe(10000);
      expect(result.recognized_this_period).toBe(15000);
      expect(result.contracts_by_type).toEqual({ sale_of_goods: 100000, subscription: 50000 });
    });
  });

  describe('createContract', () => {
    it('should create a contract', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (contractRepo.findOne as jest.Mock).mockResolvedValue(null);
      (contractRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'contract-1' }),
      );

      const result = await service.createContract(actor, {
        contract_number: 'RC-2026-001',
        title: 'Annual Maintenance Contract',
        type: 'maintenance',
        total_contract_value: 120000,
      });

      expect(result.contract_number).toBe('RC-2026-001');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate contract_number', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (contractRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        contract_number: 'RC-2026-001',
      });

      await expect(
        service.createContract(actor, {
          contract_number: 'RC-2026-001',
          title: 'Dup Contract',
          type: 'maintenance',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('activateContract', () => {
    it('should activate a draft contract', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const contract = {
        id: 'contract-1',
        organization_id: orgId,
        contract_number: 'RC-2026-001',
        status: 'draft',
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (contractRepo.findOne as jest.Mock).mockResolvedValue(contract);

      const result = await service.activateContract(orgId, 'contract-1', actor);

      expect(contract.status).toBe('active');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException if not draft', async () => {
      const contract = {
        id: 'contract-1',
        organization_id: 'org-1',
        status: 'active',
      };
      (contractRepo.findOne as jest.Mock).mockResolvedValue(contract);

      await expect(
        service.activateContract('org-1', 'contract-1', { id: 'user-1', organization_id: 'org-1' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('createPerformanceObligation', () => {
    it('should create a performance obligation', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const contract = {
        id: 'contract-1',
        organization_id: orgId,
        total_allocated_value: 0,
        total_deferred_revenue: 0,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (contractRepo.findOne as jest.Mock).mockResolvedValue(contract);
      (poRepo.findOne as jest.Mock).mockResolvedValue(null);
      (poRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'po-1' }),
      );

      const result = await service.createPerformanceObligation(
        orgId,
        'contract-1',
        actor,
        {
          obligation_number: 'PO-001',
          title: 'Hardware Delivery',
          type: 'goods',
          recognition_method: 'point_in_time',
          transaction_price: 50000,
        },
      );

      expect(result.obligation_number).toBe('PO-001');
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('recognizeRevenue', () => {
    it('should recognize revenue from a PO', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const po = {
        id: 'po-1',
        organization_id: orgId,
        contract_id: 'contract-1',
        deferred_revenue: 50000,
        recognized_revenue: 0,
        transaction_price: 50000,
        unbilled_revenue: 50000,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (poRepo.findOne as jest.Mock).mockResolvedValue(po);
      (scheduleRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'schedule-1' }),
      );
      (contractRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'contract-1',
        organization_id: orgId,
        total_recognized_revenue: 0,
        total_deferred_revenue: 50000,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      });

      const result = await service.recognizeRevenue(orgId, 'po-1', actor, {
        recognition_date: '2026-01-31',
        recognized_amount: 10000,
      });

      expect(po.recognized_revenue).toBe(10000);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw BadRequestException if amount exceeds deferred', async () => {
      const po = {
        id: 'po-1',
        organization_id: 'org-1',
        deferred_revenue: 5000,
      };
      (poRepo.findOne as jest.Mock).mockResolvedValue(po);

      await expect(
        service.recognizeRevenue('org-1', 'po-1', { id: 'user-1', organization_id: 'org-1' }, {
          recognition_date: '2026-01-31',
          recognized_amount: 10000,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('reverseRecognition', () => {
    it('should reverse a recognized schedule', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const schedule = {
        id: 'schedule-1',
        organization_id: orgId,
        schedule_number: 'REV-20260131-1234',
        recognized_amount: 10000,
        reversed_amount: 0,
        net_amount: 10000,
        status: 'recognized',
        events: [],
        performance_obligation_id: 'po-1',
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (scheduleRepo.findOne as jest.Mock).mockResolvedValue(schedule);
      (poRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'po-1',
        organization_id: orgId,
        recognized_revenue: 10000,
        deferred_revenue: 40000,
        unbilled_revenue: 40000,
        transaction_price: 50000,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      });

      const result = await service.reverseRecognition(orgId, 'schedule-1', actor, {
        reason: 'Customer returned goods',
      });

      expect(schedule.status).toBe('reversed');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException if not recognized', async () => {
      const schedule = {
        id: 'schedule-1',
        organization_id: 'org-1',
        status: 'pending',
      };
      (scheduleRepo.findOne as jest.Mock).mockResolvedValue(schedule);

      await expect(
        service.reverseRecognition('org-1', 'schedule-1', { id: 'user-1', organization_id: 'org-1' }, {
          reason: 'Test',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
