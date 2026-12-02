import { ConflictException, BadRequestException } from '@nestjs/common';
import { RebateManagementService } from './rebate-management.service';

function repo() {
  return {
    create: jest.fn((value: any) => ({ ...value, id: 'generated-id' })),
    save: jest.fn(async (value: any) => value),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    })),
  };
}

function build() {
  const programRepo = repo();
  const tierRepo = repo();
  const transactionRepo = repo();
  const accrualRepo = repo();
  const claimRepo = repo();
  const chargebackRepo = repo();
  const managerRepo = repo();
  const dataSource = {
    transaction: jest.fn(async (callback: any) =>
      callback({ getRepository: () => managerRepo }),
    ),
    getRepository: jest.fn(() => repo()),
  };
  const auditService = { log: jest.fn().mockResolvedValue({}) };
  const service = new RebateManagementService(
    programRepo as any,
    tierRepo as any,
    transactionRepo as any,
    accrualRepo as any,
    claimRepo as any,
    chargebackRepo as any,
    dataSource as any,
    auditService as any,
    undefined as any,
  );
  return { service, programRepo, tierRepo, transactionRepo, accrualRepo, claimRepo, chargebackRepo, managerRepo, dataSource, auditService };
}

const user = { id: 'user-1', organization_id: 'org-1' };

describe('RebateManagementService', () => {
  it('refuses to record transactions against a draft programme', async () => {
    const { service, programRepo } = build();
    programRepo.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      status: 'draft',
    });
    await expect(
      service.recordTransactions(user, '11111111-1111-4111-8111-111111111111', {
        transactions: [
          {
            transaction_date: '2026-01-10',
            base_amount: 100,
            source_reference: 'PO-1',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('skips an identical replayed source transaction', async () => {
    const { service, programRepo, managerRepo } = build();
    programRepo.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      status: 'active',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      scope: 'all',
      supplier_id: null,
      product_ids: [],
      categories: [],
    });
    managerRepo.findOne.mockResolvedValue({ id: 'txn-1', base_amount: 100, status: 'eligible' });
    const result = await service.recordTransactions(user, '11111111-1111-4111-8111-111111111111', {
      transactions: [
        {
          transaction_date: '2026-01-10',
          base_amount: 100,
          source_reference: 'PO-1',
        },
      ],
    });
    expect(result.created).toBe(0);
    expect(result.skipped).toBe(1);
  });

  it('rejects a replayed source transaction whose amount changed', async () => {
    const { service, programRepo, managerRepo } = build();
    programRepo.findOne.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      organization_id: 'org-1',
      status: 'active',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      scope: 'all',
      supplier_id: null,
      product_ids: [],
      categories: [],
    });
    managerRepo.findOne.mockResolvedValue({ id: 'txn-1', base_amount: 500, status: 'eligible' });
    await expect(
      service.recordTransactions(user, '11111111-1111-4111-8111-111111111111', {
        transactions: [
          {
            transaction_date: '2026-01-10',
            base_amount: 900,
            source_reference: 'PO-1',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('blocks a claim submitter from reviewing their own claim', async () => {
    const { service, claimRepo } = build();
    claimRepo.findOne.mockResolvedValue({
      id: 'claim-1',
      organization_id: 'org-1',
      status: 'submitted',
      submitted_by: 'user-1',
      claimed_amount: 1000,
    });
    await expect(
      service.reviewClaim(user, 'claim-1', { decision: 'approved', approved_amount: 1000 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a chargeback recovery above the outstanding balance', async () => {
    const { service, chargebackRepo } = build();
    chargebackRepo.findOne.mockResolvedValue({
      id: 'cb-1',
      organization_id: 'org-1',
      status: 'approved',
      amount: 1000,
      recovered_amount: 200,
    });
    await expect(service.recoverChargeback(user, 'cb-1', { amount: 900 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
