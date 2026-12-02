import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FxHedgingService } from './fx-hedging.service';
import {
  FxExposure,
  FxHedge,
  FxHedgeEffectivenessTest,
  FxHedgeRelationship,
  FxMarkToMarket,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';

const ORG = 'org-1';
const USER = 'user-1';

function repoMock<T>(entity: any): any {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    })),
  };
}

describe('FxHedgingService', () => {
  let service: FxHedgingService;
  let exposuresRepo: any;
  let hedgesRepo: any;
  let relationshipsRepo: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FxHedgingService,
        { provide: getRepositoryToken(FxExposure), useValue: repoMock(FxExposure) },
        { provide: getRepositoryToken(FxHedge), useValue: repoMock(FxHedge) },
        { provide: getRepositoryToken(FxHedgeRelationship), useValue: repoMock(FxHedgeRelationship) },
        { provide: getRepositoryToken(FxHedgeEffectivenessTest), useValue: repoMock(FxHedgeEffectivenessTest) },
        { provide: getRepositoryToken(FxMarkToMarket), useValue: repoMock(FxMarkToMarket) },
        { provide: DataSource, useValue: { transaction: jest.fn((cb) => cb({})) } },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: WebhooksService, useValue: { dispatchEvent: jest.fn() } },
      ],
    }).compile();

    service = module.get(FxHedgingService);
    exposuresRepo = module.get(getRepositoryToken(FxExposure));
    hedgesRepo = module.get(getRepositoryToken(FxHedge));
    relationshipsRepo = module.get(getRepositoryToken(FxHedgeRelationship));
  });

  it('creates an exposure and rejects duplicate codes', async () => {
    exposuresRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ code: 'X' });
    exposuresRepo.save.mockResolvedValue({ id: 'e1', code: 'X' });

    await expect(
      service.createExposure(USER, ORG, {
        code: 'X',
        description: 'USD receivable',
        exposureType: 'receivable',
        currency: 'USD',
        amount: 10000,
        functionalAmount: 830000,
        transactionDate: new Date(),
        dueDate: new Date(),
        baseCurrency: 'INR',
        spotRate: 83,
      }),
    ).resolves.toMatchObject({ id: 'e1', code: 'X' });

    await expect(
      service.createExposure(USER, ORG, {
        code: 'X',
        description: 'USD receivable',
        exposureType: 'receivable',
        currency: 'USD',
        amount: 10000,
        functionalAmount: 830000,
        transactionDate: new Date(),
        dueDate: new Date(),
        baseCurrency: 'INR',
        spotRate: 83,
      }),
    ).rejects.toThrow('already exists');
  });

  it('creates a hedge relationship and updates exposure hedged percent', async () => {
    const exposure = {
      id: 'e1',
      organizationId: ORG,
      amount: 10000,
      hedgedPercent: 0,
      status: 'open',
      save: jest.fn(),
    };
    const hedge = { id: 'h1', organizationId: ORG, notional: 10000 };
    exposuresRepo.findOne.mockResolvedValue(exposure);
    hedgesRepo.findOne.mockResolvedValue(hedge);
    relationshipsRepo.findOne.mockResolvedValue(null);
    relationshipsRepo.save.mockResolvedValue({ id: 'r1' });
    exposuresRepo.save.mockResolvedValue(exposure);

    const result = await service.createRelationship(USER, ORG, {
      exposureId: 'e1',
      hedgeId: 'h1',
      hedgeRatio: 100,
    });

    expect(result.id).toBe('r1');
    expect(exposure.hedgedPercent).toBe(100);
    expect(exposure.status).toBe('fully_hedged');
  });
});
