import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CashPoolingService } from './cash-pooling.service';
import {
  CashPool,
  LiquidityForecast,
  LiquidityPosition,
  PoolAccount,
  SweepExecution,
  SweepInstruction,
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

describe('CashPoolingService', () => {
  let service: CashPoolingService;
  let poolsRepo: any;
  let accountsRepo: any;
  let sweepsRepo: any;
  let executionsRepo: any;
  let dataSource: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CashPoolingService,
        { provide: getRepositoryToken(CashPool), useValue: repoMock(CashPool) },
        { provide: getRepositoryToken(PoolAccount), useValue: repoMock(PoolAccount) },
        { provide: getRepositoryToken(SweepInstruction), useValue: repoMock(SweepInstruction) },
        { provide: getRepositoryToken(SweepExecution), useValue: repoMock(SweepExecution) },
        { provide: getRepositoryToken(LiquidityPosition), useValue: repoMock(LiquidityPosition) },
        { provide: getRepositoryToken(LiquidityForecast), useValue: repoMock(LiquidityForecast) },
        { provide: DataSource, useValue: { transaction: jest.fn((cb) => cb({})) } },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: WebhooksService, useValue: { dispatchEvent: jest.fn() } },
      ],
    }).compile();

    service = module.get(CashPoolingService);
    poolsRepo = module.get(getRepositoryToken(CashPool));
    accountsRepo = module.get(getRepositoryToken(PoolAccount));
    sweepsRepo = module.get(getRepositoryToken(SweepInstruction));
    executionsRepo = module.get(getRepositoryToken(SweepExecution));
    dataSource = module.get(DataSource);
  });

  it('creates a cash pool and rejects duplicate codes', async () => {
    poolsRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ code: 'X' });
    poolsRepo.save.mockResolvedValue({ id: 'p1', code: 'X' });

    await expect(
      service.createPool(USER, ORG, { code: 'X', name: 'Pool X', baseCurrency: 'INR' }),
    ).resolves.toMatchObject({ id: 'p1', code: 'X' });

    await expect(
      service.createPool(USER, ORG, { code: 'X', name: 'Pool X', baseCurrency: 'INR' }),
    ).rejects.toThrow('already exists');
  });

  it('executes an approved sweep moving funds between accounts', async () => {
    const sweep = {
      id: 's1',
      organizationId: ORG,
      poolId: 'p1',
      fromAccountId: 'a1',
      toAccountId: 'a2',
      currency: 'INR',
      amount: 1000,
      status: 'approved',
    };
    const fromAccount = {
      id: 'a1',
      organizationId: ORG,
      poolId: 'p1',
      availableBalance: 5000,
      currentBalance: 5000,
    };
    const toAccount = {
      id: 'a2',
      organizationId: ORG,
      poolId: 'p1',
      availableBalance: 1000,
      currentBalance: 1000,
    };

    sweepsRepo.findOne.mockResolvedValue(sweep);
    accountsRepo.findOne
      .mockResolvedValueOnce(fromAccount)
      .mockResolvedValueOnce(toAccount);
    accountsRepo.save.mockResolvedValue([fromAccount, toAccount]);
    sweepsRepo.save.mockResolvedValue(sweep);
    executionsRepo.save.mockResolvedValue({ id: 'e1' });

    const result = await service.executeSweep(USER, ORG, 's1', { bankReference: 'BANK123' });

    expect(result.execution.amount).toBe(1000);
    expect(fromAccount.availableBalance).toBe(4000);
    expect(toAccount.availableBalance).toBe(2000);
  });

  it('rejects execution of a non-approved sweep', async () => {
    sweepsRepo.findOne.mockResolvedValue({ status: 'pending' });
    await expect(service.executeSweep(USER, ORG, 's1', { bankReference: 'B' })).rejects.toThrow(
      'approved',
    );
  });
});
