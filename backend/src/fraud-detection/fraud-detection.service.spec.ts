import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { FraudDetectionService } from './fraud-detection.service';
import { FraudRule } from './entities/fraud-rule.entity';
import { FraudAlert } from './entities/fraud-alert.entity';
import { FraudCase } from './entities/fraud-case.entity';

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

describe('FraudDetectionService', () => {
  let service: FraudDetectionService;
  let ruleRepo: Repository<FraudRule>;
  let alertRepo: Repository<FraudAlert>;
  let caseRepo: Repository<FraudCase>;

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        FraudDetectionService,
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
        { provide: getRepositoryToken(FraudRule), useFactory: mockRepo },
        { provide: getRepositoryToken(FraudAlert), useFactory: mockRepo },
        { provide: getRepositoryToken(FraudCase), useFactory: mockRepo },
        { provide: AuditService, useValue: mockAuditService },
        { provide: WebhooksService, useValue: mockWebhooks },
      ],
    }).compile();

    service = testingModule.get(FraudDetectionService);
    ruleRepo = testingModule.get(getRepositoryToken(FraudRule));
    alertRepo = testingModule.get(getRepositoryToken(FraudAlert));
    caseRepo = testingModule.get(getRepositoryToken(FraudCase));
  });

  describe('getSummary', () => {
    it('should return aggregated fraud stats', async () => {
      const orgId = 'org-1';
      (ruleRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'active' },
        { organization_id: orgId, status: 'paused' },
      ]);
      (alertRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'open', triggered_rules: [{ severity: 'high' }] },
        { organization_id: orgId, status: 'confirmed', triggered_rules: [{ severity: 'critical' }] },
        { organization_id: orgId, status: 'dismissed', triggered_rules: [] },
      ]);
      (caseRepo.find as jest.Mock).mockResolvedValue([
        { organization_id: orgId, status: 'open', total_financial_impact: 5000, total_recovered: 1000 },
        { organization_id: orgId, status: 'resolved', total_financial_impact: 3000, total_recovered: 2000 },
      ]);

      const result = await service.getSummary(orgId);

      expect(result.total_rules).toBe(2);
      expect(result.active_rules).toBe(1);
      expect(result.total_alerts).toBe(3);
      expect(result.open_alerts).toBe(1);
      expect(result.confirmed_alerts).toBe(1);
      expect(result.total_cases).toBe(2);
      expect(result.total_financial_impact).toBe(8000);
      expect(result.total_recovered).toBe(3000);
    });
  });

  describe('createRule', () => {
    it('should create a rule', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (ruleRepo.findOne as jest.Mock).mockResolvedValue(null);
      (ruleRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'rule-1' }),
      );

      const result = await service.createRule(actor, {
        name: 'High Value Transaction',
        type: 'transaction_amount',
        severity: 'high',
        conditions: [{ field: 'amount', operator: 'gt', value: 100000, weight: 1 }],
        actions: [{ type: 'flag' }],
      });

      expect(result.name).toBe('High Value Transaction');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException on duplicate name', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (ruleRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: orgId,
        name: 'High Value Transaction',
      });

      await expect(
        service.createRule(actor, {
          name: 'High Value Transaction',
          type: 'transaction_amount',
          severity: 'high',
          conditions: [{ field: 'amount', operator: 'gt', value: 1, weight: 1 }],
          actions: [{ type: 'flag' }],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('evaluateTransaction', () => {
    it('should evaluate a transaction and create an alert', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (alertRepo.findOne as jest.Mock).mockResolvedValue(null);
      (ruleRepo.find as jest.Mock).mockResolvedValue([
        {
          id: 'rule-1',
          organization_id: orgId,
          name: 'High Value',
          type: 'transaction_amount',
          severity: 'high',
          conditions: [{ field: 'amount', operator: 'gt', value: 100000, weight: 1 }],
          actions: [],
        },
      ]);
      (alertRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'alert-1' }),
      );
      (ruleRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'rule-1',
        trigger_count: 0,
        save: jest.fn().mockResolvedValue({}),
      });

      const result = await service.evaluateTransaction(
        orgId,
        {
          reference_type: 'payment',
          reference_id: 'pay-1',
          amount: 250000,
          currency: 'INR',
        },
        actor,
      );

      expect(result.risk_score.overall).toBeGreaterThan(0);
      expect(result.triggered_rules.length).toBeGreaterThan(0);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException if alert already exists', async () => {
      (alertRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'existing',
        organization_id: 'org-1',
      });

      await expect(
        service.evaluateTransaction('org-1', {
          reference_type: 'payment',
          reference_id: 'pay-1',
          amount: 1000,
        } as any, { id: 'user-1', organization_id: 'org-1' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('decideAlert', () => {
    it('should approve/reject an alert', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const alert = {
        id: 'alert-1',
        organization_id: orgId,
        reference_id: 'pay-1',
        status: 'open',
        decision: null,
        version: 1,
        save: jest.fn().mockResolvedValue({}),
      };
      (alertRepo.findOne as jest.Mock).mockResolvedValue(alert);

      const result = await service.decideAlert(orgId, 'alert-1', actor, {
        decision: 'reject',
        reason: 'Confirmed fraud',
      });

      expect(result.status).toBe('confirmed');
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown alert', async () => {
      (alertRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(
        service.decideAlert('org-1', 'unknown', { id: 'user-1', organization_id: 'org-1' }, {
          decision: 'approve',
          reason: 'OK',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createCase', () => {
    it('should create a fraud case', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      (caseRepo.save as jest.Mock).mockImplementation((entity) =>
        Promise.resolve({ ...entity, id: 'case-1' }),
      );

      const result = await service.createCase(actor, {
        title: 'Suspicious Vendor Payment',
        priority: 'high',
        alert_ids: ['alert-1'],
      });

      expect(result.case_number).toMatch(/^FRAUD-/);
      expect(mockAuditService.log).toHaveBeenCalled();
    });
  });

  describe('resolveCase', () => {
    it('should resolve a case', async () => {
      const orgId = 'org-1';
      const actor = { id: 'user-1', organization_id: orgId };
      const caseItem = {
        id: 'case-1',
        organization_id: orgId,
        case_number: 'FRAUD-001',
        status: 'open',
        resolution: null,
        save: jest.fn().mockResolvedValue({}),
      };
      (caseRepo.findOne as jest.Mock).mockResolvedValue(caseItem);

      const result = await service.resolveCase(orgId, 'case-1', actor, {
        resolution: 'confirmed_fraud',
        summary: 'Vendor submitted fake invoices',
        financial_loss: 50000,
        recovered_amount: 10000,
      });

      expect(result.status).toBe('resolved');
      expect(result.total_financial_impact).toBe(50000);
      expect(mockAuditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException if already closed', async () => {
      const caseItem = {
        id: 'case-1',
        organization_id: 'org-1',
        status: 'closed',
      };
      (caseRepo.findOne as jest.Mock).mockResolvedValue(caseItem);

      await expect(
        service.resolveCase('org-1', 'case-1', { id: 'user-1', organization_id: 'org-1' }, {
          resolution: 'confirmed_fraud',
          summary: 'Test',
          financial_loss: 1000,
          recovered_amount: 0,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
