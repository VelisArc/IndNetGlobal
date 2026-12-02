import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { BankReconciliationService } from './bank-reconciliation.service';
import { BankStatement } from './entities/bank-statement.entity';
import { BankTransaction } from './entities/bank-transaction.entity';
import { ReconciliationRule } from './entities/reconciliation-rule.entity';
import { ReconciliationMatch } from './entities/reconciliation-match.entity';
import { ReconciliationSession } from './entities/reconciliation-session.entity';

const orgId = '11111111-1111-1111-1111-111111111111';
const userId = '22222222-2222-2222-2222-222222222222';
const statementId = '33333333-3333-3333-3333-333333333333';

function repoMock<T>(): jest.Mocked<any> {
  return ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v: any) => v),
    save: jest.fn(async (v: any) => ({ id: 'id-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(0),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  } as any);
}

describe('BankReconciliationService', () => {
  const actor = { id: userId, organization_id: orgId };

  function makeService() {
    const statementRepo = repoMock();
    const transactionRepo = repoMock();
    const ruleRepo = repoMock();
    const matchRepo = repoMock();
    const sessionRepo = repoMock();
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    const dataSource = {
      transaction: jest.fn().mockImplementation(async (callback: any) => {
        const manager = {
          getRepository: jest.fn((entity: any) => {
            if (entity === BankStatement) return statementRepo;
            if (entity === BankTransaction) return transactionRepo;
            if (entity === ReconciliationRule) return ruleRepo;
            if (entity === ReconciliationMatch) return matchRepo;
            if (entity === ReconciliationSession) return sessionRepo;
            return repoMock();
          }),
        };
        return callback(manager);
      }),
    } as any;

    const service = new BankReconciliationService(
      statementRepo,
      transactionRepo,
      ruleRepo,
      matchRepo,
      sessionRepo,
      dataSource,
      auditService,
      webhooks,
    );
    return { service, statementRepo, transactionRepo, ruleRepo, matchRepo, sessionRepo, auditService, webhooks };
  }

  describe('getSummary', () => {
    it('should return aggregated reconciliation counts', async () => {
      const { service, statementRepo, transactionRepo, ruleRepo, sessionRepo } = makeService();
      statementRepo.find.mockResolvedValue([
        { status: 'imported' },
        { status: 'reconciled' },
      ]);
      transactionRepo.find.mockResolvedValue([
        { status: 'matched', amount: 1000 },
        { status: 'unreconciled', amount: 500 },
        { status: 'matched_partial', amount: 200 },
      ]);
      ruleRepo.find.mockResolvedValue([
        { is_enabled: true },
        { is_enabled: false },
      ]);
      sessionRepo.find.mockResolvedValue([{ status: 'completed' }]);

      const result = await service.getSummary(orgId);
      expect(result.total_statements).toBe(2);
      expect(result.reconciled_statements).toBe(1);
      expect(result.total_transactions).toBe(3);
      expect(result.matched_transactions).toBe(1);
      expect(result.unreconciled_transactions).toBe(1);
      expect(result.enabled_rules).toBe(1);
      expect(result.completed_sessions).toBe(1);
    });
  });

  describe('importStatement', () => {
    const body = {
      reference: 'BSTM-20261204-001',
      account_number: '1234567890',
      currency: 'INR',
      statement_date: '2026-12-04',
      opening_balance: 10000,
      closing_balance: 12000,
      transactions: [
        {
          transaction_ref: 'TXN-001',
          transaction_date: '2026-12-01',
          type: 'credit',
          amount: 2000,
          description: 'Customer payment',
          counterparty_name: 'Acme Corp',
          utr_number: 'UTR123456',
        },
      ],
    };

    it('should import statement and create transactions', async () => {
      const { service, statementRepo, transactionRepo, auditService } = makeService();
      statementRepo.findOne.mockResolvedValue(null);
      statementRepo.save.mockResolvedValue({ id: 'stmt-1', ...body, transaction_count: body.transactions.length });
      transactionRepo.save.mockResolvedValue([{ ...body.transactions[0], id: 'txn-1' }]);

      const result = await service.importStatement(actor, body);
      expect(result.transaction_count).toBe(1);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject duplicate reference', async () => {
      const { service, statementRepo } = makeService();
      statementRepo.findOne.mockResolvedValue({ id: 'existing' });
      await expect(service.importStatement(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should reject missing transactions', async () => {
      const { service, statementRepo } = makeService();
      statementRepo.findOne.mockResolvedValue(null);
      await expect(
        service.importStatement(actor, { ...body, transactions: [] }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('autoReconcile', () => {
    it('should auto-match transactions using rules', async () => {
      const { service, statementRepo, ruleRepo, transactionRepo, matchRepo, sessionRepo, auditService } = makeService();
      const statement = {
        id: statementId,
        organization_id: orgId,
        status: 'imported',
        opening_balance: 10000,
        closing_balance: 12000,
      };
      statementRepo.findOne.mockResolvedValue(statement);
      ruleRepo.find.mockResolvedValue([
        {
          id: 'rule-1',
          match_type: 'exact_amount',
          match_config: { amount: 2000 },
          amount_tolerance: 0,
          action: 'auto_match',
          rule_name: 'Exact Amount Rule',
        },
      ]);
      transactionRepo.find.mockResolvedValue([
        {
          id: 'txn-1',
          organization_id: orgId,
          bank_statement_id: statementId,
          status: 'unreconciled',
          amount: 2000,
          description: '',
          counterparty_name: '',
          utr_number: '',
          cheque_number: '',
        },
      ]);
      matchRepo.save.mockResolvedValue({ id: 'match-1' });
      transactionRepo.save.mockResolvedValue({});
      statementRepo.save.mockResolvedValue(statement);
      sessionRepo.save.mockResolvedValue({ id: 'session-1' });

      const result = await service.autoReconcile(actor, statementId);
      expect(result.matched_transactions).toBe(1);
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject missing statement', async () => {
      const { service, statementRepo } = makeService();
      statementRepo.findOne.mockResolvedValue(null);
      await expect(service.autoReconcile(actor, statementId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should reject when no rules enabled', async () => {
      const { service, statementRepo, ruleRepo } = makeService();
      statementRepo.findOne.mockResolvedValue({
        id: statementId,
        organization_id: orgId,
        status: 'imported',
      });
      ruleRepo.find.mockResolvedValue([]);
      await expect(service.autoReconcile(actor, statementId)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('manualMatch', () => {
    const body = {
      bank_transaction_id: 'txn-1',
      matched_document_id: 'inv-1',
      matched_document_type: 'invoice',
      matched_document_number: 'INV-001',
      matched_amount: 2000,
    };

    it('should create a manual match', async () => {
      const { service, transactionRepo, matchRepo, auditService } = makeService();
      const tx = {
        id: 'txn-1',
        organization_id: orgId,
        status: 'unreconciled',
        amount: 2000,
      };
      transactionRepo.findOne.mockResolvedValue(tx);
      matchRepo.save.mockResolvedValue({ id: 'match-1' });
      transactionRepo.save.mockResolvedValue(tx);

      const result = await service.manualMatch(actor, body);
      expect(result.transaction.status).toBe('matched');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should reject already matched transaction', async () => {
      const { service, transactionRepo } = makeService();
      transactionRepo.findOne.mockResolvedValue({
        id: 'txn-1',
        organization_id: orgId,
        status: 'matched',
      });
      await expect(service.manualMatch(actor, body)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
