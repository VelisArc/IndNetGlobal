import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Account, AccountType, AccountSubType } from '../entities/account.entity';
import { FinancialTransaction } from '../entities/financial-transaction.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateAccountDto, UpdateAccountDto, AccountQueryDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<Account> {
    return manager
      .getRepository(Account)
      .createQueryBuilder('account')
      .where('account.organization_id = :org', { org: this.org(actor) });
  }

  private async getAccount(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<Account> {
    const account = await this.base(actor, manager)
      .andWhere('account.id = :id', { id })
      .getOne();

    if (!account) {
      throw new NotFoundException('Account not found');
    }
    return account;
  }

  async list(actor: Actor, query: AccountQueryDto) {
    const qb = this.base(actor);

    if (query.type) qb.andWhere('account.type = :type', { type: query.type });
    if (query.sub_type) qb.andWhere('account.sub_type = :sub_type', { sub_type: query.sub_type });
    if (query.is_active !== undefined) qb.andWhere('account.is_active = :is_active', { is_active: query.is_active });
    if (query.is_system_account !== undefined) qb.andWhere('account.is_system_account = :is_system_account', { is_system_account: query.is_system_account });
    if (query.parent_account_id) qb.andWhere('account.parent_account_id = :parent_account_id', { parent_account_id: query.parent_account_id });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(account.code) LIKE :search OR LOWER(account.name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('account.parent_account', 'parent')
      .orderBy('account.code', 'ASC')
      .addOrderBy('account.id', 'ASC')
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

  async getTree(actor: Actor) {
    const accounts = await this.base(actor)
      .leftJoinAndSelect('account.parent_account', 'parent')
      .orderBy('account.code', 'ASC')
      .getMany();

    const accountMap = new Map<string, Account>();
    const roots: Account[] = [];

    for (const account of accounts) {
      accountMap.set(account.id, Object.assign(account, { children: [] as Account[] }));
    }

    for (const account of accounts) {
      const node = accountMap.get(account.id)!;
      if (account.parent_account_id) {
        const parent = accountMap.get(account.parent_account_id);
        if (parent) {
          parent.children.push(node);
        } else {
          roots.push(node);
        }
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  async detail(actor: Actor, id: string) {
    const account = await this.getAccount(actor, id);
    const children = await this.base(actor)
      .andWhere('account.parent_account_id = :id', { id })
      .orderBy('account.code', 'ASC')
      .getMany();

    const transactionCount = await this.db
      .getRepository(FinancialTransaction)
      .count({
        where: { account_id: id, organization_id: this.org(actor) },
      });

    const recentTransactions = await this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .where('txn.account_id = :id AND txn.organization_id = :org', { id, org: this.org(actor) })
      .andWhere('txn.status = :status', { status: 'posted' })
      .orderBy('txn.transaction_date', 'DESC')
      .addOrderBy('txn.created_at', 'DESC')
      .take(10)
      .getMany();

    return {
      ...account,
      children,
      transaction_count: transactionCount,
      recent_transactions: recentTransactions,
    };
  }

  async create(actor: Actor, dto: CreateAccountDto) {
    if (!dto.code?.trim()) {
      throw new BadRequestException('Account code is required');
    }
    if (!dto.name?.trim()) {
      throw new BadRequestException('Account name is required');
    }

    return this.db.transaction(async (manager) => {
      const existing = await manager.getRepository(Account).findOne({
        where: { organization_id: this.org(actor), code: dto.code.trim() },
      });
      if (existing) {
        throw new ConflictException('Account code already exists in this organization');
      }

      if (dto.parent_account_id) {
        const parent = await this.getAccount(actor, dto.parent_account_id, manager);
        if (parent.type !== dto.type) {
          throw new BadRequestException('Parent account must be of the same type');
        }
      }

      const account = manager.getRepository(Account).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        code: dto.code.trim(),
        name: dto.name.trim(),
        description: dto.description || '',
        type: dto.type,
        sub_type: dto.sub_type,
        currency: dto.currency || 'USD',
        opening_balance: dto.opening_balance || 0,
        current_balance: dto.opening_balance || 0,
        is_active: dto.is_active !== false,
        allow_direct_posting: dto.allow_direct_posting || false,
        parent_account_id: dto.parent_account_id || null,
      });

      return manager.getRepository(Account).save(account);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateAccountDto) {
    return this.db.transaction(async (manager) => {
      const account = await this.getAccount(actor, id, manager);

      if (account.is_system_account) {
        throw new ForbiddenException('Cannot modify system accounts');
      }

      if (dto.parent_account_id) {
        if (dto.parent_account_id === id) {
          throw new BadRequestException('Account cannot be its own parent');
        }
        const parent = await this.getAccount(actor, dto.parent_account_id, manager);
        if (parent.type !== account.type) {
          throw new BadRequestException('Parent account must be of the same type');
        }
        // Check for circular reference
        let current = parent;
        while (current.parent_account_id) {
          if (current.parent_account_id === id) {
            throw new BadRequestException('Cannot create circular reference');
          }
          current = await this.getAccount(actor, current.parent_account_id, manager);
        }
      }

      const changes: Record<string, unknown> = {};
      for (const field of ['name', 'description', 'sub_type', 'currency', 'is_active', 'allow_direct_posting', 'parent_account_id'] as const) {
        if (dto[field] !== undefined && JSON.stringify(dto[field]) !== JSON.stringify((account as any)[field])) {
          (account as any)[field] = dto[field];
          changes[field] = { before: (account as any)[field], after: dto[field] };
        }
      }

      if (!Object.keys(changes).length) {
        return account;
      }

      return manager.getRepository(Account).save(account);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const account = await this.getAccount(actor, id, manager);

      if (account.is_system_account) {
        throw new ForbiddenException('Cannot delete system accounts');
      }

      const childrenCount = await manager.getRepository(Account).count({
        where: { parent_account_id: id, organization_id: this.org(actor) },
      });
      if (childrenCount > 0) {
        throw new BadRequestException('Cannot delete account with child accounts');
      }

      const transactionCount = await manager.getRepository(FinancialTransaction).count({
        where: { account_id: id, organization_id: this.org(actor) },
      });
      if (transactionCount > 0) {
        throw new BadRequestException('Cannot delete account with posted transactions');
      }

      await manager.getRepository(Account).remove(account);
      return { success: true };
    });
  }

  async getBalance(actor: Actor, accountId: string, asOfDate?: Date) {
    const account = await this.getAccount(actor, accountId);

    const qb = this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .where('txn.account_id = :accountId AND txn.organization_id = :org', {
        accountId,
        org: this.org(actor),
      })
      .andWhere('txn.status = :status', { status: 'posted' });

    if (asOfDate) {
      qb.andWhere('txn.transaction_date <= :asOfDate', { asOfDate });
    }

    const transactions = await qb.getMany();

    let balance = account.opening_balance;
    for (const txn of transactions) {
      balance += txn.signed_amount;
    }

    return {
      account_id: account.id,
      account_code: account.code,
      account_name: account.name,
      opening_balance: account.opening_balance,
      current_balance: balance,
      as_of_date: asOfDate || new Date(),
      transaction_count: transactions.length,
    };
  }

  async getTrialBalance(actor: Actor, asOfDate?: Date) {
    const accounts = await this.base(actor)
      .andWhere('account.is_active = :active', { active: true })
      .orderBy('account.code', 'ASC')
      .getMany();

    const accountIds = accounts.map((a) => a.id);

    const qb = this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .where('txn.account_id IN (:...accountIds) AND txn.organization_id = :org', {
        accountIds,
        org: this.org(actor),
      })
      .andWhere('txn.status = :status', { status: 'posted' });

    if (asOfDate) {
      qb.andWhere('txn.transaction_date <= :asOfDate', { asOfDate });
    }

    const transactions = await qb.getMany();

    const balances = new Map<string, { debit: number; credit: number }>();

    for (const txn of transactions) {
      const existing = balances.get(txn.account_id) || { debit: 0, credit: 0 };
      if (txn.type === 'debit') {
        existing.debit += Number(txn.amount);
      } else {
        existing.credit += Number(txn.amount);
      }
      balances.set(txn.account_id, existing);
    }

    const result = accounts.map((account) => {
      const bal = balances.get(account.id) || { debit: 0, credit: 0 };
      const opening = Number(account.opening_balance);
      const netBalance = opening + bal.debit - bal.credit;

      return {
        account_id: account.id,
        account_code: account.code,
        account_name: account.name,
        account_type: account.type,
        opening_balance: opening,
        debit_total: bal.debit,
        credit_total: bal.credit,
        closing_balance: netBalance,
      };
    });

    const totalDebits = result.reduce((sum, r) => sum + r.debit_total, 0);
    const totalCredits = result.reduce((sum, r) => sum + r.credit_total, 0);
    const totalOpening = result.reduce((sum, r) => sum + r.opening_balance, 0);
    const totalClosing = result.reduce((sum, r) => sum + r.closing_balance, 0);

    return {
      as_of_date: asOfDate || new Date(),
      accounts: result,
      totals: {
        opening_balance: totalOpening,
        debits: totalDebits,
        credits: totalCredits,
        closing_balance: totalClosing,
        is_balanced: Math.abs(totalDebits - totalCredits) < 0.01,
      },
    };
  }

  async initializeSystemAccounts(actor: Actor) {
    const systemAccounts = [
      // Assets
      { code: '1000', name: 'Current Assets', type: AccountType.ASSET, sub_type: AccountSubType.CURRENT_ASSET, is_system: true },
      { code: '1100', name: 'Cash and Cash Equivalents', type: AccountType.ASSET, sub_type: AccountSubType.CASH, is_system: true, parent: '1000' },
      { code: '1110', name: 'Checking Account', type: AccountType.ASSET, sub_type: AccountSubType.BANK, is_system: true, parent: '1100' },
      { code: '1120', name: 'Savings Account', type: AccountType.ASSET, sub_type: AccountSubType.BANK, is_system: true, parent: '1100' },
      { code: '1130', name: 'Petty Cash', type: AccountType.ASSET, sub_type: AccountSubType.CASH, is_system: true, parent: '1100' },
      { code: '1200', name: 'Accounts Receivable', type: AccountType.ASSET, sub_type: AccountSubType.ACCOUNTS_RECEIVABLE, is_system: true, parent: '1000' },
      { code: '1300', name: 'Inventory', type: AccountType.ASSET, sub_type: AccountSubType.INVENTORY, is_system: true, parent: '1000' },
      { code: '1400', name: 'Prepaid Expenses', type: AccountType.ASSET, sub_type: AccountSubType.PREPAID_EXPENSE, is_system: true, parent: '1000' },
      { code: '1500', name: 'Fixed Assets', type: AccountType.ASSET, sub_type: AccountSubType.FIXED_ASSET, is_system: true },
      { code: '1510', name: 'Equipment', type: AccountType.ASSET, sub_type: AccountSubType.FIXED_ASSET, is_system: true, parent: '1500' },
      { code: '1520', name: 'Vehicles', type: AccountType.ASSET, sub_type: AccountSubType.FIXED_ASSET, is_system: true, parent: '1500' },
      { code: '1530', name: 'Accumulated Depreciation', type: AccountType.ASSET, sub_type: AccountSubType.FIXED_ASSET, is_system: true, parent: '1500' },

      // Liabilities
      { code: '2000', name: 'Current Liabilities', type: AccountType.LIABILITY, sub_type: AccountSubType.CURRENT_LIABILITY, is_system: true },
      { code: '2100', name: 'Accounts Payable', type: AccountType.LIABILITY, sub_type: AccountSubType.ACCOUNTS_PAYABLE, is_system: true, parent: '2000' },
      { code: '2200', name: 'Accrued Expenses', type: AccountType.LIABILITY, sub_type: AccountSubType.ACCRUED_EXPENSE, is_system: true, parent: '2000' },
      { code: '2300', name: 'Tax Payable', type: AccountType.LIABILITY, sub_type: AccountSubType.TAX_PAYABLE, is_system: true, parent: '2000' },
      { code: '2400', name: 'Short-term Loans', type: AccountType.LIABILITY, sub_type: AccountSubType.LOAN_PAYABLE, is_system: true, parent: '2000' },
      { code: '2500', name: 'Long-term Liabilities', type: AccountType.LIABILITY, sub_type: AccountSubType.LONG_TERM_LIABILITY, is_system: true },

      // Equity
      { code: '3000', name: 'Equity', type: AccountType.EQUITY, sub_type: AccountSubType.OWNERS_EQUITY, is_system: true },
      { code: '3100', name: 'Owner\'s Capital', type: AccountType.EQUITY, sub_type: AccountSubType.OWNERS_EQUITY, is_system: true, parent: '3000' },
      { code: '3200', name: 'Retained Earnings', type: AccountType.EQUITY, sub_type: AccountSubType.RETAINED_EARNINGS, is_system: true, parent: '3000' },
      { code: '3300', name: 'Current Year Earnings', type: AccountType.EQUITY, sub_type: AccountSubType.RETAINED_EARNINGS, is_system: true, parent: '3000' },

      // Revenue
      { code: '4000', name: 'Revenue', type: AccountType.REVENUE, sub_type: AccountSubType.PRODUCT_REVENUE, is_system: true },
      { code: '4100', name: 'Product Sales', type: AccountType.REVENUE, sub_type: AccountSubType.PRODUCT_REVENUE, is_system: true, parent: '4000' },
      { code: '4200', name: 'Service Revenue', type: AccountType.REVENUE, sub_type: AccountSubType.SERVICE_REVENUE, is_system: true, parent: '4000' },
      { code: '4300', name: 'Subscription Revenue', type: AccountType.REVENUE, sub_type: AccountSubType.SUBSCRIPTION_REVENUE, is_system: true, parent: '4000' },
      { code: '4900', name: 'Other Income', type: AccountType.REVENUE, sub_type: AccountSubType.OTHER_INCOME, is_system: true, parent: '4000' },

      // Expenses
      { code: '5000', name: 'Cost of Goods Sold', type: AccountType.EXPENSE, sub_type: AccountSubType.COST_OF_GOODS_SOLD, is_system: true },
      { code: '6000', name: 'Operating Expenses', type: AccountType.EXPENSE, sub_type: AccountSubType.OPERATING_EXPENSE, is_system: true },
      { code: '6100', name: 'Payroll', type: AccountType.EXPENSE, sub_type: AccountSubType.PAYROLL_EXPENSE, is_system: true, parent: '6000' },
      { code: '6200', name: 'Rent', type: AccountType.EXPENSE, sub_type: AccountSubType.RENT_EXPENSE, is_system: true, parent: '6000' },
      { code: '6300', name: 'Utilities', type: AccountType.EXPENSE, sub_type: AccountSubType.UTILITIES_EXPENSE, is_system: true, parent: '6000' },
      { code: '6400', name: 'Marketing', type: AccountType.EXPENSE, sub_type: AccountSubType.MARKETING_EXPENSE, is_system: true, parent: '6000' },
      { code: '6500', name: 'Travel', type: AccountType.EXPENSE, sub_type: AccountSubType.TRAVEL_EXPENSE, is_system: true, parent: '6000' },
      { code: '6600', name: 'Depreciation', type: AccountType.EXPENSE, sub_type: AccountSubType.DEPRECIATION_EXPENSE, is_system: true, parent: '6000' },
      { code: '6700', name: 'Interest Expense', type: AccountType.EXPENSE, sub_type: AccountSubType.INTEREST_EXPENSE, is_system: true, parent: '6000' },
      { code: '6800', name: 'Tax Expense', type: AccountType.EXPENSE, sub_type: AccountSubType.TAX_EXPENSE, is_system: true, parent: '6000' },
      { code: '6900', name: 'Other Expenses', type: AccountType.EXPENSE, sub_type: AccountSubType.OTHER_EXPENSE, is_system: true, parent: '6000' },
    ];

    const created: Account[] = [];
    const codeToId = new Map<string, string>();

    for (const acc of systemAccounts) {
      const existing = await this.db.getRepository(Account).findOne({
        where: { organization_id: this.org(actor), code: acc.code },
      });

      if (existing) {
        codeToId.set(acc.code, existing.id);
        continue;
      }

      const account = this.db.getRepository(Account).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        sub_type: acc.sub_type,
        is_active: true,
        is_system_account: acc.is_system,
        allow_direct_posting: !acc.parent,
      });

      const saved = await this.db.getRepository(Account).save(account);
      codeToId.set(acc.code, saved.id);
      created.push(saved);
    }

    // Set parent relationships
    for (const acc of systemAccounts) {
      if (acc.parent) {
        const parentId = codeToId.get(acc.parent);
        const accountId = codeToId.get(acc.code);
        if (parentId && accountId) {
          await this.db.getRepository(Account).update(accountId, { parent_account_id: parentId });
        }
      }
    }

    return { created: created.length, total: systemAccounts.length };
  }
}
