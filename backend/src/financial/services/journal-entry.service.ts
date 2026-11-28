import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { JournalEntry, JournalEntryStatus, JournalEntryType } from '../entities/journal-entry.entity';
import { FinancialTransaction, TransactionType, TransactionStatus, TransactionSource } from '../entities/financial-transaction.entity';
import { Account } from '../entities/account.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateJournalEntryDto, UpdateJournalEntryDto, JournalEntryQueryDto, PostJournalEntryDto, ReverseJournalEntryDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class JournalEntryService {
  private readonly logger = new Logger(JournalEntryService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<JournalEntry> {
    return manager
      .getRepository(JournalEntry)
      .createQueryBuilder('je')
      .where('je.organization_id = :org', { org: this.org(actor) });
  }

  private async getEntry(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<JournalEntry> {
    const entry = await this.base(actor, manager)
      .andWhere('je.id = :id', { id })
      .getOne();

    if (!entry) {
      throw new NotFoundException('Journal entry not found');
    }
    return entry;
  }

  async list(actor: Actor, query: JournalEntryQueryDto) {
    const qb = this.base(actor);

    if (query.status) qb.andWhere('je.status = :status', { status: query.status });
    if (query.type) qb.andWhere('je.type = :type', { type: query.type });
    if (query.start_date) qb.andWhere('je.entry_date >= :start_date', { start_date: query.start_date });
    if (query.end_date) qb.andWhere('je.entry_date <= :end_date', { end_date: query.end_date });
    if (query.created_by_id) qb.andWhere('je.created_by_id = :created_by_id', { created_by_id: query.created_by_id });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(je.entry_number) LIKE :search OR LOWER(je.description) LIKE :search OR LOWER(je.memo) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('je.created_by', 'creator')
      .leftJoinAndSelect('je.approved_by', 'approver')
      .leftJoinAndSelect('je.posted_by', 'poster')
      .orderBy('je.entry_date', 'DESC')
      .addOrderBy('je.id', 'DESC')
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
    const entry = await this.getEntry(actor, id);

    const transactions = await this.db
      .getRepository(FinancialTransaction)
      .createQueryBuilder('txn')
      .leftJoinAndSelect('txn.account', 'account')
      .where('txn.journal_entry_id = :id AND txn.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('txn.type', 'DESC')
      .addOrderBy('txn.id', 'ASC')
      .getMany();

    return {
      ...entry,
      transactions,
    };
  }

  private async generateEntryNumber(actor: Actor, manager: EntityManager): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `JE-${year}-`;

    const lastEntry = await manager
      .getRepository(JournalEntry)
      .createQueryBuilder('je')
      .where('je.organization_id = :org', { org: this.org(actor) })
      .andWhere('je.entry_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('je.entry_number', 'DESC')
      .getOne();

    let sequence = 1;
    if (lastEntry) {
      const lastSeq = parseInt(lastEntry.entry_number.replace(prefix, ''), 10);
      if (!isNaN(lastSeq)) {
        sequence = lastSeq + 1;
      }
    }

    return `${prefix}${sequence.toString().padStart(6, '0')}`;
  }

  private validateBalance(lines: CreateJournalEntryDto['lines']): { totalDebit: number; totalCredit: number } {
    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of lines) {
      const amount = Number(line.amount);
      if (line.type === TransactionType.DEBIT) {
        totalDebit += amount;
      } else {
        totalCredit += amount;
      }
    }

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new BadRequestException(
        `Journal entry must be balanced. Debits: ${totalDebit}, Credits: ${totalCredit}`,
      );
    }

    return { totalDebit, totalCredit };
  }

  async create(actor: Actor, dto: CreateJournalEntryDto) {
    const { totalDebit, totalCredit } = this.validateBalance(dto.lines);

    return this.db.transaction(async (manager) => {
      const entryNumber = await this.generateEntryNumber(actor, manager);

      // Validate all accounts exist and allow direct posting
      for (const line of dto.lines) {
        const account = await manager.getRepository(Account).findOne({
          where: { id: line.account_id, organization_id: this.org(actor) },
        });
        if (!account) {
          throw new NotFoundException(`Account ${line.account_id} not found`);
        }
        if (!account.allow_direct_posting && account.children.length > 0) {
          throw new BadRequestException(`Account ${account.code} - ${account.name} does not allow direct posting`);
        }
        if (!account.is_active) {
          throw new BadRequestException(`Account ${account.code} - ${account.name} is not active`);
        }
      }

      const entry = manager.getRepository(JournalEntry).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        entry_number: entryNumber,
        entry_date: new Date(dto.entry_date),
        posting_date: dto.posting_date ? new Date(dto.posting_date) : null,
        type: dto.type || JournalEntryType.STANDARD,
        status: JournalEntryStatus.DRAFT,
        description: dto.description || '',
        memo: dto.memo || '',
        currency: dto.currency || 'USD',
        exchange_rate: dto.exchange_rate || 1,
        total_debit: totalDebit,
        total_credit: totalCredit,
        base_total_debit: totalDebit,
        base_total_credit: totalCredit,
        is_balanced: true,
      });

      const savedEntry = await manager.getRepository(JournalEntry).save(entry);

      // Create transactions
      const transactions = dto.lines.map((line, index) => {
        const baseAmount = line.currency && line.currency !== dto.currency
          ? Number(line.amount) * (line.exchange_rate || 1)
          : Number(line.amount);

        return manager.getRepository(FinancialTransaction).create({
          organization_id: this.org(actor),
          created_by_id: actor.id,
          reference_number: `${entryNumber}-${(index + 1).toString().padStart(3, '0')}`,
          transaction_date: new Date(dto.entry_date),
          type: line.type,
          amount: Number(line.amount),
          base_amount: baseAmount,
          currency: line.currency || dto.currency || 'USD',
          exchange_rate: line.exchange_rate || dto.exchange_rate || 1,
          description: line.description || '',
          status: TransactionStatus.PENDING,
          source: TransactionSource.JOURNAL_ENTRY,
          source_id: savedEntry.id,
          account_id: line.account_id,
          journal_entry_id: savedEntry.id,
          dimensions: Object.fromEntries(Object.entries({
            cost_center_id: line.cost_center_id,
            project_id: line.project_id,
            dimension1: line.dimension1,
            dimension2: line.dimension2,
          }).filter(([, value]) => value !== undefined)) as Record<string, string>,
        });
      });

      await manager.getRepository(FinancialTransaction).save(transactions);

      return this.getEntry(actor, savedEntry.id, manager);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateJournalEntryDto) {
    return this.db.transaction(async (manager) => {
      const entry = await this.getEntry(actor, id, manager);

      if (entry.status !== JournalEntryStatus.DRAFT) {
        throw new BadRequestException('Can only update draft journal entries');
      }

      if (dto.lines) {
        const { totalDebit, totalCredit } = this.validateBalance(dto.lines);

        // Validate all accounts
        for (const line of dto.lines) {
          const account = await manager.getRepository(Account).findOne({
            where: { id: line.account_id, organization_id: this.org(actor) },
          });
          if (!account) {
            throw new NotFoundException(`Account ${line.account_id} not found`);
          }
          if (!account.allow_direct_posting && account.children.length > 0) {
            throw new BadRequestException(`Account ${account.code} - ${account.name} does not allow direct posting`);
          }
        }

        // Delete existing transactions
        await manager.getRepository(FinancialTransaction).delete({
          journal_entry_id: id,
          organization_id: this.org(actor),
        });

        // Create new transactions
        const transactions = dto.lines.map((line, index) => {
          const baseAmount = line.currency && line.currency !== (dto.currency || entry.currency)
            ? Number(line.amount) * (line.exchange_rate || 1)
            : Number(line.amount);

          return manager.getRepository(FinancialTransaction).create({
            organization_id: this.org(actor),
            created_by_id: actor.id,
            reference_number: `${entry.entry_number}-${(index + 1).toString().padStart(3, '0')}`,
            transaction_date: new Date(dto.entry_date || entry.entry_date),
            type: line.type,
            amount: Number(line.amount),
            base_amount: baseAmount,
            currency: line.currency || dto.currency || entry.currency,
            exchange_rate: line.exchange_rate || dto.exchange_rate || entry.exchange_rate,
            description: line.description || '',
            status: TransactionStatus.PENDING,
            source: TransactionSource.JOURNAL_ENTRY,
            source_id: entry.id,
            account_id: line.account_id,
            journal_entry_id: entry.id,
            dimensions: Object.fromEntries(Object.entries({
              cost_center_id: line.cost_center_id,
              project_id: line.project_id,
              dimension1: line.dimension1,
              dimension2: line.dimension2,
            }).filter(([, value]) => value !== undefined)) as Record<string, string>,
          });
        });

        await manager.getRepository(FinancialTransaction).save(transactions);

        // Update entry totals
        entry.total_debit = totalDebit;
        entry.total_credit = totalCredit;
        entry.base_total_debit = totalDebit;
        entry.base_total_credit = totalCredit;
      }

      if (dto.entry_date) entry.entry_date = new Date(dto.entry_date);
      if (dto.posting_date) entry.posting_date = new Date(dto.posting_date);
      if (dto.type) entry.type = dto.type;
      if (dto.description !== undefined) entry.description = dto.description || '';
      if (dto.memo !== undefined) entry.memo = dto.memo || '';
      if (dto.currency) entry.currency = dto.currency;
      if (dto.exchange_rate) entry.exchange_rate = dto.exchange_rate;

      return manager.getRepository(JournalEntry).save(entry);
    });
  }

  async post(actor: Actor, id: string, dto: PostJournalEntryDto) {
    return this.db.transaction(async (manager) => {
      const entry = await this.getEntry(actor, id, manager);

      if (entry.status === JournalEntryStatus.POSTED) {
        throw new BadRequestException('Journal entry is already posted');
      }

      if (entry.status === JournalEntryStatus.REVERSED || entry.status === JournalEntryStatus.VOIDED) {
        throw new BadRequestException('Cannot post a reversed or voided journal entry');
      }

      const postingDate = dto.posting_date ? new Date(dto.posting_date) : new Date();

      // Update transactions to posted
      await manager
        .getRepository(FinancialTransaction)
        .createQueryBuilder()
        .update(FinancialTransaction)
        .set({
          status: TransactionStatus.POSTED,
          posting_date: postingDate,
          posted_by_id: actor.id,
          posted_at: new Date(),
        })
        .where('journal_entry_id = :id AND organization_id = :org', { id, org: this.org(actor) })
        .execute();

      // Update account balances
      const transactions = await manager.getRepository(FinancialTransaction).find({
        where: { journal_entry_id: id, organization_id: this.org(actor) },
      });

      for (const txn of transactions) {
        const account = await manager.getRepository(Account).findOne({
          where: { id: txn.account_id, organization_id: this.org(actor) },
        });
        if (account) {
          const signedAmount = txn.type === TransactionType.DEBIT ? Number(txn.amount) : -Number(txn.amount);
          account.current_balance = Number(account.current_balance) + signedAmount;
          await manager.getRepository(Account).save(account);
        }
      }

      // Update entry
      entry.status = JournalEntryStatus.POSTED;
      entry.posting_date = postingDate;
      entry.posted_by_id = actor.id;
      entry.posted_at = new Date();

      return manager.getRepository(JournalEntry).save(entry);
    });
  }

  async reverse(actor: Actor, id: string, dto: ReverseJournalEntryDto) {
    return this.db.transaction(async (manager) => {
      const entry = await this.getEntry(actor, id, manager);

      if (entry.status !== JournalEntryStatus.POSTED) {
        throw new BadRequestException('Can only reverse posted journal entries');
      }

      if (entry.reversed_entry_id) {
        throw new BadRequestException('Journal entry has already been reversed');
      }

      const reversalDate = new Date(dto.reversal_date);

      // Create reversing entry
      const reversalEntryNumber = await this.generateEntryNumber(actor, manager);
      const reversalEntry = manager.getRepository(JournalEntry).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        entry_number: reversalEntryNumber,
        entry_date: reversalDate,
        posting_date: reversalDate,
        type: dto.reversing_entry_type || JournalEntryType.REVERSING,
        status: JournalEntryStatus.POSTED,
        description: `Reversal of ${entry.entry_number}: ${entry.description}`,
        memo: dto.reversal_reason,
        currency: entry.currency,
        exchange_rate: entry.exchange_rate,
        total_debit: entry.total_credit,
        total_credit: entry.total_debit,
        base_total_debit: entry.base_total_credit,
        base_total_credit: entry.base_total_debit,
        is_balanced: true,
        reversed_entry_id: entry.id,
        posted_by_id: actor.id,
        posted_at: new Date(),
      });

      const savedReversal = await manager.getRepository(JournalEntry).save(reversalEntry);

      // Create reversing transactions (swap debit/credit)
      const originalTransactions = await manager.getRepository(FinancialTransaction).find({
        where: { journal_entry_id: id, organization_id: this.org(actor) },
      });

      const reversalTransactions = originalTransactions.map((txn, index) => {
        const reversedType = txn.type === TransactionType.DEBIT ? TransactionType.CREDIT : TransactionType.DEBIT;

        return manager.getRepository(FinancialTransaction).create({
          organization_id: this.org(actor),
          created_by_id: actor.id,
          reference_number: `${reversalEntryNumber}-${(index + 1).toString().padStart(3, '0')}`,
          transaction_date: reversalDate,
          posting_date: reversalDate,
          type: reversedType,
          amount: txn.amount,
          base_amount: txn.base_amount,
          currency: txn.currency,
          exchange_rate: txn.exchange_rate,
          description: `Reversal: ${txn.description}`,
          status: TransactionStatus.POSTED,
          source: TransactionSource.JOURNAL_ENTRY,
          source_id: savedReversal.id,
          account_id: txn.account_id,
          journal_entry_id: savedReversal.id,
          posted_by_id: actor.id,
          posted_at: new Date(),
          dimensions: txn.dimensions,
        });
      });

      await manager.getRepository(FinancialTransaction).save(reversalTransactions);

      // Reverse account balances
      for (const txn of originalTransactions) {
        const account = await manager.getRepository(Account).findOne({
          where: { id: txn.account_id, organization_id: this.org(actor) },
        });
        if (account) {
          const signedAmount = txn.type === TransactionType.DEBIT ? -Number(txn.amount) : Number(txn.amount);
          account.current_balance = Number(account.current_balance) + signedAmount;
          await manager.getRepository(Account).save(account);
        }
      }

      // Update original entry
      entry.status = JournalEntryStatus.REVERSED;
      entry.reversed_entry_id = savedReversal.id;
      entry.reversed_by_id = actor.id;
      entry.reversed_at = new Date();
      entry.reversal_reason = dto.reversal_reason;

      await manager.getRepository(JournalEntry).save(entry);

      return this.getEntry(actor, savedReversal.id, manager);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const entry = await this.getEntry(actor, id, manager);

      if (entry.status !== JournalEntryStatus.DRAFT) {
        throw new BadRequestException('Can only delete draft journal entries');
      }

      await manager.getRepository(FinancialTransaction).delete({
        journal_entry_id: id,
        organization_id: this.org(actor),
      });

      await manager.getRepository(JournalEntry).remove(entry);

      return { success: true };
    });
  }

  async getNextEntryNumber(actor: Actor) {
    return this.generateEntryNumber(actor, this.db.manager);
  }
}
