import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { BankAccount, BankAccountType, BankAccountStatus } from '../entities/bank-account.entity';
import { Account } from '../entities/account.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { FinancialTransaction, TransactionType, TransactionStatus, TransactionSource } from '../entities/financial-transaction.entity';
import { BankReconciliation, ReconciliationStatus } from '../entities/bank-reconciliation.entity';
import { CreateBankAccountDto, UpdateBankAccountDto, BankAccountQueryDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class BankAccountService {
  private readonly logger = new Logger(BankAccountService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<BankAccount> {
    return manager
      .getRepository(BankAccount)
      .createQueryBuilder('ba')
      .where('ba.organization_id = :org', { org: this.org(actor) });
  }

  private async getAccount(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<BankAccount> {
    const account = await this.base(actor, manager)
      .andWhere('ba.id = :id', { id })
      .getOne();

    if (!account) {
      throw new NotFoundException('Bank account not found');
    }
    return account;
  }

  async list(actor: Actor, query: BankAccountQueryDto) {
    const qb = this.base(actor);

    if (query.type) qb.andWhere('ba.type = :type', { type: query.type });
    if (query.status) qb.andWhere('ba.status = :status', { status: query.status });
    if (query.is_primary !== undefined) qb.andWhere('ba.is_primary = :is_primary', { is_primary: query.is_primary });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(ba.name) LIKE :search OR LOWER(ba.account_number) LIKE :search OR LOWER(ba.bank_name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('ba.gl_account', 'gl_account')
      .leftJoinAndSelect('ba.credit_card_gl_account', 'cc_gl_account')
      .orderBy('ba.is_primary', 'DESC')
      .addOrderBy('ba.name', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async detail(actor: Actor, id: string) {
    const account = await this.getAccount(actor, id);

    const recentTransactions = await this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .leftJoinAndSelect('txn.account', 'account')
      .where('txn.bank_account_id = :id AND txn.organization_id = :org', { id, org: this.org(actor) })
      .andWhere('txn.status = :status', { status: 'posted' })
      .orderBy('txn.transaction_date', 'DESC')
      .addOrderBy('txn.id', 'DESC')
      .take(20)
      .getMany();

    const reconciliations = await this.db
      .getRepository(BankReconciliation)
      .createQueryBuilder('recon')
      .where('recon.bank_account_id = :id AND recon.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('recon.statement_date', 'DESC')
      .take(10)
      .getMany();

    return {
      ...account,
      recent_transactions: recentTransactions,
      reconciliations,
    };
  }

  async create(actor: Actor, dto: CreateBankAccountDto) {
    return this.db.transaction(async (manager) => {
      // Check for duplicate account number
      if (dto.account_number) {
        const existing = await manager.getRepository(BankAccount).findOne({
          where: { organization_id: this.org(actor), account_number: dto.account_number },
        });
        if (existing) {
          throw new ConflictException('Bank account number already exists');
        }
      }

      // If this is set as primary, unset other primary accounts
      if (dto.is_primary) {
        await manager
          .getRepository(BankAccount)
          .createQueryBuilder()
          .update(BankAccount)
          .set({ is_primary: false })
          .where('organization_id = :org AND is_primary = true', { org: this.org(actor) })
          .execute();
      }

      // Validate GL accounts
      if (dto.gl_account_id) {
        const glAccount = await manager.getRepository(Account).findOne({
          where: { id: dto.gl_account_id, organization_id: this.org(actor) },
        });
        if (!glAccount) {
          throw new NotFoundException('GL account not found');
        }
      }

      if (dto.credit_card_gl_account_id) {
        const ccGlAccount = await manager.getRepository(Account).findOne({
          where: { id: dto.credit_card_gl_account_id, organization_id: this.org(actor) },
        });
        if (!ccGlAccount) {
          throw new NotFoundException('Credit card GL account not found');
        }
      }

      const account = manager.getRepository(BankAccount).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        name: dto.name,
        account_number: dto.account_number,
        routing_number: dto.routing_number,
        iban: dto.iban,
        swift_bic: dto.swift_bic,
        type: dto.type,
        status: BankAccountStatus.PENDING_VERIFICATION,
        bank_name: dto.bank_name,
        bank_address: dto.bank_address,
        currency: dto.currency || 'USD',
        opening_balance: dto.opening_balance || 0,
        current_balance: dto.opening_balance || 0,
        available_balance: dto.opening_balance || 0,
        ledger_balance: dto.opening_balance || 0,
        opening_balance_date: dto.opening_balance_date ? new Date(dto.opening_balance_date) : new Date(),
        is_primary: dto.is_primary || false,
        allow_payments: dto.allow_payments !== false,
        allow_receipts: dto.allow_receipts !== false,
        enable_bank_feed: dto.enable_bank_feed || false,
        bank_feed_provider: dto.bank_feed_provider,
        bank_feed_credentials: dto.bank_feed_credentials,
        notes: dto.notes,
        gl_account_id: dto.gl_account_id,
        credit_card_gl_account_id: dto.credit_card_gl_account_id,
      });

      return manager.getRepository(BankAccount).save(account);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateBankAccountDto) {
    return this.db.transaction(async (manager) => {
      const account = await this.getAccount(actor, id, manager);

      // If this is set as primary, unset other primary accounts
      if (dto.is_primary && !account.is_primary) {
        await manager
          .getRepository(BankAccount)
          .createQueryBuilder()
          .update(BankAccount)
          .set({ is_primary: false })
          .where('organization_id = :org AND is_primary = true AND id != :id', { org: this.org(actor), id })
          .execute();
      }

      // Validate GL accounts
      if (dto.gl_account_id) {
        const glAccount = await manager.getRepository(Account).findOne({
          where: { id: dto.gl_account_id, organization_id: this.org(actor) },
        });
        if (!glAccount) {
          throw new NotFoundException('GL account not found');
        }
      }

      if (dto.credit_card_gl_account_id) {
        const ccGlAccount = await manager.getRepository(Account).findOne({
          where: { id: dto.credit_card_gl_account_id, organization_id: this.org(actor) },
        });
        if (!ccGlAccount) {
          throw new NotFoundException('Credit card GL account not found');
        }
      }

      if (dto.name) account.name = dto.name;
      if (dto.bank_name) account.bank_name = dto.bank_name;
      if (dto.bank_address) account.bank_address = dto.bank_address;
      if (dto.status) account.status = dto.status;
      if (dto.is_primary !== undefined) account.is_primary = dto.is_primary;
      if (dto.allow_payments !== undefined) account.allow_payments = dto.allow_payments;
      if (dto.allow_receipts !== undefined) account.allow_receipts = dto.allow_receipts;
      if (dto.enable_bank_feed !== undefined) account.enable_bank_feed = dto.enable_bank_feed;
      if (dto.bank_feed_provider !== undefined) account.bank_feed_provider = dto.bank_feed_provider;
      if (dto.bank_feed_credentials !== undefined) account.bank_feed_credentials = dto.bank_feed_credentials;
      if (dto.notes !== undefined) account.notes = dto.notes;
      if (dto.gl_account_id !== undefined) account.gl_account_id = dto.gl_account_id;
      if (dto.credit_card_gl_account_id !== undefined) account.credit_card_gl_account_id = dto.credit_card_gl_account_id;

      return manager.getRepository(BankAccount).save(account);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const account = await this.getAccount(actor, id, manager);

      // Check for transactions
      const transactionCount = await manager.getRepository(FinancialTransaction).count({
        where: { bank_account_id: id, organization_id: this.org(actor) },
      });
      if (transactionCount > 0) {
        throw new BadRequestException('Cannot delete bank account with transactions');
      }

      // Check for reconciliations
      const reconCount = await manager.getRepository(BankReconciliation).count({
        where: { bank_account_id: id, organization_id: this.org(actor) },
      });
      if (reconCount > 0) {
        throw new BadRequestException('Cannot delete bank account with reconciliations');
      }

      await manager.getRepository(BankAccount).remove(account);
      return { success: true };
    });
  }

  async updateBalance(actor: Actor, id: string, amount: number, isAvailable: boolean = false) {
    return this.db.transaction(async (manager) => {
      const account = await this.getAccount(actor, id, manager);

      if (isAvailable) {
        account.available_balance = Number(account.available_balance) + amount;
      } else {
        account.current_balance = Number(account.current_balance) + amount;
        account.ledger_balance = Number(account.ledger_balance) + amount;
      }

      return manager.getRepository(BankAccount).save(account);
    });
  }

  async startReconciliation(actor: Actor, bankAccountId: string, statementDate: string, statementEndingBalance: number) {
    return this.db.transaction(async (manager) => {
      const bankAccount = await this.getAccount(actor, bankAccountId, manager);

      // Check for existing open reconciliation
      const existing = await manager.getRepository(BankReconciliation).findOne({
        where: {
          bank_account_id: bankAccountId,
          organization_id: this.org(actor),
          status: ReconciliationStatus.IN_PROGRESS,
        },
      });
      if (existing) {
        throw new BadRequestException('There is already an open reconciliation for this account');
      }

      const statementDateObj = new Date(statementDate);
      const reconciliationNumber = `REC-${statementDateObj.getFullYear()}-${(statementDateObj.getMonth() + 1).toString().padStart(2, '0')}-${bankAccount.account_number?.slice(-4) || 'XXXX'}`;

      // Get the last completed reconciliation for starting balance
      const lastRecon = await manager.getRepository(BankReconciliation).findOne({
        where: {
          bank_account_id: bankAccountId,
          organization_id: this.org(actor),
          status: ReconciliationStatus.COMPLETED,
        },
        order: { statement_date: 'DESC' },
      });

      const statementStartingBalance = lastRecon?.statement_ending_balance || bankAccount.opening_balance;
      const bookStartingBalance = lastRecon?.adjusted_book_balance || bankAccount.opening_balance;

      const reconciliation = manager.getRepository(BankReconciliation).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        reconciliation_number: reconciliationNumber,
        bank_account_id: bankAccountId,
        statement_date: statementDateObj,
        status: ReconciliationStatus.IN_PROGRESS,
        statement_starting_balance: Number(statementStartingBalance),
        statement_ending_balance: statementEndingBalance,
        book_starting_balance: Number(bookStartingBalance),
        book_ending_balance: bankAccount.current_balance,
        adjusted_bank_balance: statementEndingBalance,
        adjusted_book_balance: bankAccount.current_balance,
        difference: statementEndingBalance - bankAccount.current_balance,
      });

      return manager.getRepository(BankReconciliation).save(reconciliation);
    });
  }

  async getReconciliation(actor: Actor, id: string) {
    const reconciliation = await this.db
      .getRepository(BankReconciliation)
      .createQueryBuilder('recon')
      .leftJoinAndSelect('recon.bank_account', 'bank_account')
      .leftJoinAndSelect('recon.created_by', 'creator')
      .leftJoinAndSelect('recon.completed_by', 'completer')
      .where('recon.id = :id AND recon.organization_id = :org', { id, org: this.org(actor) })
      .getOne();

    if (!reconciliation) {
      throw new NotFoundException('Reconciliation not found');
    }

    // Get all transactions for the period
    const transactions = await this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .leftJoinAndSelect('txn.account', 'account')
      .where('txn.bank_account_id = :bankAccountId AND txn.organization_id = :org', {
        bankAccountId: reconciliation.bank_account_id,
        org: this.org(actor),
      })
      .andWhere('txn.status = :status', { status: 'posted' })
      .andWhere('txn.transaction_date <= :statementDate', { statementDate: reconciliation.statement_date })
      .orderBy('txn.transaction_date', 'ASC')
      .addOrderBy('txn.id', 'ASC')
      .getMany();

    return {
      ...reconciliation,
      transactions,
    };
  }

  async completeReconciliation(actor: Actor, id: string, adjustments: Array<{ account_id: string; amount: number; description: string }> = []) {
    return this.db.transaction(async (manager) => {
      const reconciliation = await this.db
        .getRepository(BankReconciliation)
        .findOne({
          where: { id, organization_id: this.org(actor) },
        });

      if (!reconciliation) {
        throw new NotFoundException('Reconciliation not found');
      }

      if (reconciliation.status === ReconciliationStatus.COMPLETED) {
        throw new BadRequestException('Reconciliation is already completed');
      }

      let adjustedBookBalance = Number(reconciliation.book_ending_balance);

      // Apply adjustments
      for (const adj of adjustments) {
        const account = await manager.getRepository(Account).findOne({
          where: { id: adj.account_id, organization_id: this.org(actor) },
        });
        if (!account) {
          throw new NotFoundException(`Adjustment account ${adj.account_id} not found`);
        }

        adjustedBookBalance += adj.amount;

        // Create adjustment transaction
        await manager.getRepository(FinancialTransaction).save(
          manager.getRepository(FinancialTransaction).create({
            organization_id: this.org(actor),
            created_by_id: actor.id,
            reference_number: `${reconciliation.reconciliation_number}-ADJ-${adj.account_id.slice(-8)}`,
            transaction_date: reconciliation.statement_date,
            posting_date: new Date(),
            type: adj.amount >= 0 ? TransactionType.DEBIT : TransactionType.CREDIT,
            amount: Math.abs(adj.amount),
            base_amount: Math.abs(adj.amount),
            currency: account.currency,
            exchange_rate: 1,
            description: `Reconciliation adjustment: ${adj.description}`,
            status: TransactionStatus.POSTED,
            source: TransactionSource.ADJUSTMENT,
            source_id: reconciliation.id,
            account_id: adj.account_id,
            posted_by_id: actor.id,
            posted_at: new Date(),
          })
        );

        // Update account balance
        account.current_balance = Number(account.current_balance) + adj.amount;
        await manager.getRepository(Account).save(account);
      }

      reconciliation.status = ReconciliationStatus.COMPLETED;
      reconciliation.completed_date = new Date();
      reconciliation.completed_by_id = actor.id;
      reconciliation.adjusted_book_balance = adjustedBookBalance;
      reconciliation.difference = Number(reconciliation.statement_ending_balance) - adjustedBookBalance;

      if (Math.abs(reconciliation.difference) > 0.01) {
        reconciliation.status = ReconciliationStatus.DISCREPANCY;
      }

      return manager.getRepository(BankReconciliation).save(reconciliation);
    });
  }
}
