import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BankPaymentHubService } from './bank-payment-hub.service';
import {
  BankAccount,
  BankConnection,
  BankStatement,
  PaymentFile,
  PaymentInstruction,
  PaymentReconciliation,
  StatementTransaction,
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
    update: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    })),
  };
}

describe('BankPaymentHubService', () => {
  let service: BankPaymentHubService;
  let bankAccountsRepo: any;
  let paymentFilesRepo: any;
  let paymentInstructionsRepo: any;
  let statementTransactionsRepo: any;
  let reconciliationsRepo: any;
  let bankStatementsRepo: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BankPaymentHubService,
        { provide: getRepositoryToken(BankAccount), useValue: repoMock(BankAccount) },
        { provide: getRepositoryToken(BankConnection), useValue: repoMock(BankConnection) },
        { provide: getRepositoryToken(PaymentFile), useValue: repoMock(PaymentFile) },
        { provide: getRepositoryToken(PaymentInstruction), useValue: repoMock(PaymentInstruction) },
        { provide: getRepositoryToken(BankStatement), useValue: repoMock(BankStatement) },
        { provide: getRepositoryToken(StatementTransaction), useValue: repoMock(StatementTransaction) },
        { provide: getRepositoryToken(PaymentReconciliation), useValue: repoMock(PaymentReconciliation) },
        { provide: DataSource, useValue: { transaction: jest.fn((cb) => cb({})) } },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: WebhooksService, useValue: { dispatchEvent: jest.fn() } },
      ],
    }).compile();

    service = module.get(BankPaymentHubService);
    bankAccountsRepo = module.get(getRepositoryToken(BankAccount));
    paymentFilesRepo = module.get(getRepositoryToken(PaymentFile));
    paymentInstructionsRepo = module.get(getRepositoryToken(PaymentInstruction));
    statementTransactionsRepo = module.get(getRepositoryToken(StatementTransaction));
    reconciliationsRepo = module.get(getRepositoryToken(PaymentReconciliation));
    bankStatementsRepo = module.get(getRepositoryToken(BankStatement));
  });

  it('creates a bank account and rejects duplicate account numbers', async () => {
    bankAccountsRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ accountNumber: 'ACC1' });
    bankAccountsRepo.save.mockResolvedValue({ id: 'ba1', accountNumber: 'ACC1' });

    await expect(
      service.createBankAccount(USER, ORG, {
        bankName: 'Test Bank',
        accountNumber: 'ACC1',
        currency: 'INR',
      }),
    ).resolves.toMatchObject({ id: 'ba1', accountNumber: 'ACC1' });

    await expect(
      service.createBankAccount(USER, ORG, {
        bankName: 'Test Bank',
        accountNumber: 'ACC1',
        currency: 'INR',
      }),
    ).rejects.toThrow('already exists');
  });

  it('generates a payment file from draft instructions and marks them in_payment', async () => {
    const account = { id: 'acc1', organizationId: ORG, currency: 'INR' };
    const instructions = [
      { id: 'pi1', organizationId: ORG, status: 'draft', currency: 'INR', amount: 1000 },
      { id: 'pi2', organizationId: ORG, status: 'draft', currency: 'INR', amount: 2000 },
    ];
    bankAccountsRepo.findOne.mockResolvedValue(account);
    paymentInstructionsRepo.find.mockResolvedValue(instructions);
    paymentFilesRepo.save.mockResolvedValue({ id: 'pf1' });
    paymentInstructionsRepo.update.mockResolvedValue({});

    const result = await service.generatePaymentFile(USER, ORG, {
      bankAccountId: 'acc1',
      fileName: 'PAY001',
      paymentInstructionIds: ['pi1', 'pi2'],
    });

    expect(result.paymentCount).toBe(2);
    expect(result.totalAmount).toBe(3000);
    expect(paymentInstructionsRepo.update).toHaveBeenCalled();
  });

  it('auto-reconciles a statement transaction to a payment', async () => {
    const statement = { id: 'stmt1', organizationId: ORG };
    const statements = [
      {
        id: 'st1', organizationId: ORG, statementId: 'stmt1', bankReference: 'REF1',
        transactionDate: new Date(), debitCredit: 'CRDT', amount: 1000, balanceAfter: 1000,
      },
    ];
    const payments = [
      {
        id: 'pi1', organizationId: ORG, paymentReference: 'PAY1', amount: 1000, currency: 'INR',
        valueDate: new Date(), beneficiaryName: 'Acme', status: 'in_payment',
      },
    ];

    bankStatementsRepo.findOne.mockResolvedValue(statement);
    statementTransactionsRepo.find.mockResolvedValue(statements);
    paymentInstructionsRepo.find.mockResolvedValue(payments);
    reconciliationsRepo.findOne.mockResolvedValue(null);
    reconciliationsRepo.save.mockResolvedValue({ id: 'rec1' });
    statementTransactionsRepo.save.mockResolvedValue({});

    const result = await service.autoReconcile(USER, ORG, 'stmt1', {});
    expect(result.matches.length).toBe(1);
  });
});
