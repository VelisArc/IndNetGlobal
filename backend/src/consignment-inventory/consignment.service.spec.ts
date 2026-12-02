import { Test, TestingModule } from '@nestjs/testing';
import { ConsignmentService } from './consignment.service';
import { AuditService } from '../audit/audit.service';

describe('ConsignmentService', () => {
  let service: ConsignmentService;

  const actor = { id: 'user-1', organization_id: 'org-1', first_name: 'Test', last_name: 'User', email: 'test@example.com' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsignmentService,
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: 'ConsignmentAgreementRepository', useValue: {} },
        { provide: 'ConsignmentStockRepository', useValue: {} },
        { provide: 'ConsignmentConsumptionRepository', useValue: {} },
        { provide: 'ConsignmentSettlementRepository', useValue: {} },
      ],
    }).compile();

    service = module.get(ConsignmentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('exposes stock, consumption, settlement and valuation surfaces', () => {
    expect(typeof service.createAgreement).toBe('function');
    expect(typeof service.createStock).toBe('function');
    expect(typeof service.recordConsumption).toBe('function');
    expect(typeof service.createSettlement).toBe('function');
    expect(typeof service.getValuation).toBe('function');
    expect(typeof service.getReorderSignals).toBe('function');
    expect(typeof service.getAgeing).toBe('function');
    expect(typeof service.getSummary).toBe('function');
  });

  describe('createSettlement validation', () => {
    it('rejects inverted period', async () => {
      await expect(
        service.createSettlement(actor, { period_start: '2026-02-01', period_end: '2026-01-01' } as any),
      ).rejects.toThrow();
    });
  });
});
