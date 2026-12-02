import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  GlAccount,
  GlBalance,
  GlJournalEntry,
  GlJournalLine,
  GlPeriod,
} from './entities';
import type {
  GlAccountType,
  JournalEntrySource,
  LineSide,
  GlPeriodStatus,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  buildTrialBalanceLine,
  buildTrialBalanceSummary,
  groupByAccountType,
  isBalanced,
  round2,
  sumAmounts,
  TrialBalanceLine,
} from './gl-math.util';

const MAX_LINES = 500;

export interface GlActor {
  id: string;
  organization_id: string;
}

/**
 * General ledger engine. Tenant-scoped chart of accounts, balanced journal
 * entries, period control, trial balance and account balances. Every write is
 * transactional, audit-logged and emits a domain event.
 */
@Injectable()
export class GeneralLedgerService {
  private readonly logger = new Logger(GeneralLedgerService.name);

  constructor(
    @InjectRepository(GlAccount)
    private readonly accounts: Repository<GlAccount>,
    @InjectRepository(GlJournalEntry)
    private readonly entries: Repository<GlJournalEntry>,
    @InjectRepository(GlJournalLine)
    private readonly lines: Repository<GlJournalLine>,
    @InjectRepository(GlPeriod)
    private readonly periods: Repository<GlPeriod>,
    @InjectRepository(GlBalance)
    private readonly balances: Repository<GlBalance>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(
    organizationId: string,
    eventType: string,
    data: Record<string, any>,
  ): Promise<void> {
    await this.webhooks?.dispatchEvent(organizationId, eventType, data);
  }

  /* ------------------------------------------------------------------ *
   *  Chart of accounts
   * ------------------------------------------------------------------ */

  async listAccounts(organizationId: string, query: any) {
    const qb = this.accounts.createQueryBuilder('a').where(
      'a.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.code) qb.andWhere('a.code ILIKE :code', { code: `%${query.code}%` });
    if (query.name) qb.andWhere('a.name ILIKE :name', { name: `%${query.name}%` });
    if (query.accountType) qb.andWhere('a.account_type = :type', { type: query.accountType });
    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.parentId) qb.andWhere('a.parent_id = :parentId', { parentId: query.parentId });
    else if (query.parentId === '') qb.andWhere('a.parent_id IS NULL');

    const sort = query.sort ?? 'asc';
    qb.orderBy('a.code', sort === 'desc' ? 'DESC' : 'ASC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createAccount(actor: GlActor, dto: any) {
    const existing = await this.accounts.findOne({
      where: {
        organizationId: actor.organization_id,
        code: dto.code,
      },
    });
    if (existing) {
      throw new ConflictException(`Account code ${dto.code} already exists`);
    }

    let parent: GlAccount | null = null;
    let level = 0;
    if (dto.parentId) {
      parent = await this.accounts.findOne({
        where: { id: dto.parentId, organizationId: actor.organization_id },
      });
      if (!parent) {
        throw new NotFoundException('Parent account not found');
      }
      level = parent.level + 1;
      if (level > 10) {
        throw new BadRequestException('Account hierarchy exceeds 10 levels');
      }
    }

    const normalBalance = dto.normalBalance ?? this.defaultNormalBalance(dto.accountType);
    const account = this.accounts.create({
      organizationId: actor.organization_id,
      code: dto.code,
      name: dto.name,
      description: dto.description ?? null,
      accountType: dto.accountType,
      normalBalance,
      status: 'active',
      isActive: true,
      parentId: dto.parentId ?? null,
      level,
      isPostingAllowed: dto.isPostingAllowed ?? false,
      openingBalance: round2(Number(dto.openingBalance ?? 0)),
      currentBalance: round2(Number(dto.openingBalance ?? 0)),
      currencyCode: dto.currencyCode ?? 'INR',
    });
    const saved = await this.accounts.save(account);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'gl.account.created',
      resource_type: 'gl_account',
      resource_id: saved.id,
      metadata: { code: saved.code, name: saved.name, account_type: saved.accountType },
    });
    await this.emit(actor.organization_id, 'gl.account.created', {
      id: saved.id,
      code: saved.code,
      name: saved.name,
      account_type: saved.accountType,
    });

    return saved;
  }

  async updateAccount(actor: GlActor, id: string, dto: any) {
    const account = await this.accounts.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!account) throw new NotFoundException('Account not found');

    if (dto.name !== undefined) account.name = dto.name;
    if (dto.description !== undefined) account.description = dto.description ?? null;
    if (dto.status !== undefined) account.status = dto.status;
    if (dto.isActive !== undefined) account.isActive = dto.isActive;
    if (dto.isPostingAllowed !== undefined) account.isPostingAllowed = dto.isPostingAllowed;

    const saved = await this.accounts.save(account);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'gl.account.updated',
      resource_type: 'gl_account',
      resource_id: account.id,
      metadata: dto,
    });
    await this.emit(actor.organization_id, 'gl.account.updated', {
      id: account.id,
      changes: dto,
    });

    return saved;
  }

  private defaultNormalBalance(accountType: GlAccountType): 'debit' | 'credit' {
    switch (accountType) {
      case 'asset':
      case 'expense':
      case 'cost_of_goods_sold':
        return 'debit';
      case 'liability':
      case 'equity':
      case 'revenue':
        return 'credit';
    }
    return 'debit';
  }

  /* ------------------------------------------------------------------ *
   *  Periods
   * ------------------------------------------------------------------ */

  async listPeriods(organizationId: string) {
    return this.periods.find({
      where: { organizationId },
      order: { startDate: 'ASC' },
    });
  }

  async createPeriod(actor: GlActor, dto: any) {
    const existingCode = await this.periods.findOne({
      where: { organizationId: actor.organization_id, code: dto.code },
    });
    if (existingCode) {
      throw new ConflictException(`Period code ${dto.code} already exists`);
    }

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);
    if (end < start) {
      throw new BadRequestException('Period end date must be on or after start date');
    }

    const overlapping = await this.periods
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('p.start_date <= :end', { end })
      .andWhere('p.end_date >= :start', { start })
      .getOne();
    if (overlapping) {
      throw new ConflictException(`Period overlaps with existing period ${overlapping.code}`);
    }

    const period = this.periods.create({
      organizationId: actor.organization_id,
      code: dto.code,
      startDate: start,
      endDate: end,
      status: dto.status ?? 'open',
      isAdjustmentPeriod: dto.isAdjustmentPeriod ?? false,
    });
    const saved = await this.periods.save(period);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'gl.period.created',
      resource_type: 'gl_period',
      resource_id: saved.id,
      metadata: { code: saved.code, start_date: saved.startDate, end_date: saved.endDate },
    });
    await this.emit(actor.organization_id, 'gl.period.created', {
      id: saved.id,
      code: saved.code,
    });

    return saved;
  }

  async closePeriod(actor: GlActor, id: string, dto: any) {
    const period = await this.periods.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!period) throw new NotFoundException('Period not found');
    if (period.status === 'closed' || period.status === 'locked') {
      throw new BadRequestException(`Period is already ${period.status}`);
    }

    period.status = 'closed';
    period.closedBy = actor.id;
    period.closedAt = new Date();
    const saved = await this.periods.save(period);

    await this.audit.log({
      organization_id: actor.organization_id,
      actorUserId: actor.id,
      action: 'gl.period.closed',
      resource_type: 'gl_period',
      resource_id: period.id,
      metadata: { code: period.code, note: dto.note },
    });
    await this.emit(actor.organization_id, 'gl.period.closed', {
      id: period.id,
      code: period.code,
    });

    return saved;
  }

  /* ------------------------------------------------------------------ *
   *  Journal entries
   * ------------------------------------------------------------------ */

  async listEntries(organizationId: string, query: any) {
    const qb = this.entries.createQueryBuilder('e').where(
      'e.organization_id = :orgId',
      { orgId: organizationId },
    );

    if (query.status) qb.andWhere('e.status = :status', { status: query.status });
    if (query.source) qb.andWhere('e.source = :source', { source: query.source });
    if (query.fromDate) qb.andWhere('e.entry_date >= :from', { from: query.fromDate });
    if (query.toDate) qb.andWhere('e.entry_date <= :to', { to: query.toDate });
    if (query.search) {
      qb.andWhere(
        '(e.entry_number ILIKE :search OR e.description ILIKE :search OR e.reference ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const sort = query.sort ?? 'desc';
    qb.orderBy('e.entry_date', sort === 'desc' ? 'DESC' : 'ASC')
      .addOrderBy('e.created_at', sort === 'desc' ? 'DESC' : 'ASC');

    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(query.limit ?? '50', 10)));
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const entryIds = items.map((e) => e.id);
    let allLines: GlJournalLine[] = [];
    if (entryIds.length) {
      allLines = await this.lines.find({
        where: { organizationId, journalEntryId: In(entryIds) },
        order: { lineNo: 'ASC' },
      });
    }
    const linesByEntry = new Map<string, GlJournalLine[]>();
    for (const line of allLines) {
      const arr = linesByEntry.get(line.journalEntryId) ?? [];
      arr.push(line);
      linesByEntry.set(line.journalEntryId, arr);
    }
    return {
      items: items.map((e) => ({ ...e, lines: linesByEntry.get(e.id) ?? [] })),
      total,
      page,
      limit,
    };
  }

  async getEntry(organizationId: string, id: string) {
    const entry = await this.entries.findOne({
      where: { id, organizationId },
    });
    if (!entry) throw new NotFoundException('Journal entry not found');
    const entryLines = await this.lines.find({
      where: { organizationId, journalEntryId: id },
      order: { lineNo: 'ASC' },
    });
    return { ...entry, lines: entryLines };
  }

  async createEntry(actor: GlActor, dto: any) {
    if (!dto.lines || dto.lines.length === 0) {
      throw new BadRequestException('Journal entry must have at least one line');
    }
    if (dto.lines.length > MAX_LINES) {
      throw new BadRequestException(`Journal entry exceeds ${MAX_LINES} lines`);
    }

    const totalDebit = round2(
      sumAmounts(dto.lines.filter((l: any) => l.side === 'debit').map((l: any) => l.amount)),
    );
    const totalCredit = round2(
      sumAmounts(dto.lines.filter((l: any) => l.side === 'credit').map((l: any) => l.amount)),
    );

    if (!isBalanced(totalDebit, totalCredit)) {
      throw new BadRequestException('Journal entry is not balanced: debits do not equal credits');
    }

    const accountIds = [...new Set(dto.lines.map((l: any) => l.accountId))];
    const accounts = await this.accounts.findBy({
      organizationId: actor.organization_id,
      id: In(accountIds),
    });
    if (accounts.length !== accountIds.length) {
      throw new BadRequestException('One or more accounts not found for this organization');
    }
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    for (const line of dto.lines) {
      const acct = accountById.get(line.accountId);
      if (!acct.isPostingAllowed) {
        throw new BadRequestException(`Account ${acct.code} does not allow direct posting`);
      }
    }

    const last = await this.entries.findOne({
      where: { organizationId: actor.organization_id },
      order: { createdAt: 'DESC' },
    });
    const seq = last ? parseInt(last.entryNumber.replace(/^JE-/, ''), 10) + 1 : 1;
    const entryNumber = `JE-${String(seq).padStart(6, '0')}`;

    const entryDate = new Date(dto.entryDate);
    const postingDate = new Date(dto.postingDate);

    return this.dataSource.transaction(async (manager) => {
      const entry = manager.create(GlJournalEntry, {
        organizationId: actor.organization_id,
        entryNumber,
        status: 'draft',
        source: dto.source ?? 'manual',
        entryDate,
        postingDate,
        reference: dto.reference ?? null,
        description: dto.description ?? null,
        totalDebit,
        totalCredit,
        lineCount: dto.lines.length,
        sourceDocument: dto.sourceDocument ?? null,
        sourceDocumentId: dto.sourceDocumentId ?? null,
        createdBy: actor.id,
      });
      const savedEntry = await manager.save(entry);

      const lineEntities = dto.lines.map((line: any, idx: number) =>
        manager.create(GlJournalLine, {
          organizationId: actor.organization_id,
          journalEntryId: savedEntry.id,
          accountId: line.accountId,
          lineNo: line.lineNo ?? idx + 1,
          side: line.side,
          amount: round2(Number(line.amount)),
          memo: line.memo ?? null,
          trackingCategory: line.trackingCategory ?? null,
          trackingValue: line.trackingValue ?? null,
          transactionDate: line.transactionDate ? new Date(line.transactionDate) : postingDate,
        }),
      );
      await manager.save(lineEntities);

      // Update account balances and gl_balances per account
      for (const acct of accounts) {
        const acctLines = lineEntities.filter((l) => l.accountId === acct.id);
        const acctDebit = round2(
          sumAmounts(acctLines.filter((l) => l.side === 'debit').map((l) => l.amount)),
        );
        const acctCredit = round2(
          sumAmounts(acctLines.filter((l) => l.side === 'credit').map((l) => l.amount)),
        );
        await manager.query(
          `INSERT INTO gl_balances (organization_id, account_id, period_id, opening_balance, debit_turnover, credit_turnover, closing_balance, as_of_date)
           VALUES ($1, $2, (SELECT id FROM gl_periods WHERE organization_id = $1 AND $3::date >= start_date AND $3::date <= end_date LIMIT 1), 0, $4, $5, $6, $7)
           ON CONFLICT (organization_id, account_id, period_id) DO UPDATE SET
             debit_turnover = gl_balances.debit_turnover + EXCLUDED.debit_turnover,
             credit_turnover = gl_balances.credit_turnover + EXCLUDED.credit_turnover,
             closing_balance = gl_balances.closing_balance + EXCLUDED.closing_balance,
             updated_at = CURRENT_TIMESTAMP`,
          [
            actor.organization_id,
            acct.id,
            postingDate,
            acctDebit,
            acctCredit,
            acctDebit - acctCredit,
            postingDate,
          ],
        );

        const delta =
          acct.normalBalance === 'debit' ? acctDebit - acctCredit : acctCredit - acctDebit;
        const newBalance = round2(acct.currentBalance + delta);
        await manager.query(
          `UPDATE gl_accounts SET current_balance = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
          [newBalance, acct.id],
        );
      }

      await this.audit.log({
        organization_id: actor.organization_id,
        actorUserId: actor.id,
        action: 'gl.entry.created',
        resource_type: 'gl_journal_entry',
        resource_id: savedEntry.id,
        metadata: {
          entry_number: savedEntry.entryNumber,
          total_debit: totalDebit,
          total_credit: totalCredit,
          line_count: dto.lines.length,
        },
      });
      await this.emit(actor.organization_id, 'gl.entry.created', {
        id: savedEntry.id,
        entry_number: savedEntry.entryNumber,
        total_debit: totalDebit,
        total_credit: totalCredit,
      });

      return { ...savedEntry, lines: lineEntities };
    });
  }

  async postEntry(actor: GlActor, id: string, dto: any) {
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(GlJournalEntry, {
        where: { id, organizationId: actor.organization_id },
      });
      if (!entry) throw new NotFoundException('Journal entry not found');
      if (entry.status !== 'draft') {
        throw new BadRequestException(`Only draft entries can be posted (current: ${entry.status})`);
      }

      const containing = await manager.query(
        `SELECT id, status FROM gl_periods WHERE organization_id = $1 AND $2::date >= start_date AND $2::date <= end_date`,
        [actor.organization_id, entry.entryDate],
      );
      if (!containing[0] || containing[0].status !== 'open') {
        throw new BadRequestException('Entry date does not fall within an open accounting period');
      }

      entry.status = 'posted';
      entry.postedBy = actor.id;
      entry.postedAt = new Date();
      if (dto.description) entry.description = dto.description;
      await manager.save(entry);

      await this.audit.log({
        organization_id: actor.organization_id,
        actorUserId: actor.id,
        action: 'gl.entry.posted',
        resource_type: 'gl_journal_entry',
        resource_id: entry.id,
        metadata: { entry_number: entry.entryNumber, posted_by: actor.id },
      });
      await this.emit(actor.organization_id, 'gl.entry.posted', {
        id: entry.id,
        entry_number: entry.entryNumber,
        posted_by: actor.id,
      });

      return entry;
    });
  }

  async reverseEntry(actor: GlActor, id: string, dto: any) {
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(GlJournalEntry, {
        where: { id, organizationId: actor.organization_id },
      });
      if (!entry) throw new NotFoundException('Journal entry not found');
      if (entry.status !== 'posted') {
        throw new BadRequestException('Only posted entries can be reversed');
      }
      if (entry.reversingEntryId) {
        throw new BadRequestException('Entry already has a reversing entry');
      }

      const lines = await manager.find(GlJournalLine, {
        where: { journalEntryId: id, organizationId: actor.organization_id },
        order: { lineNo: 'ASC' },
      });

      const last = await manager.findOne(GlJournalEntry, {
        where: { organizationId: actor.organization_id },
        order: { createdAt: 'DESC' },
      });
      const seq = last ? parseInt(last.entryNumber.replace(/^JE-/, ''), 10) + 1 : 1;
      const entryNumber = `JE-${String(seq).padStart(6, '0')}`;

      const reversalDate = new Date(dto.reversalDate ?? entry.entryDate);
      const reversal = manager.create(GlJournalEntry, {
        organizationId: actor.organization_id,
        entryNumber,
        status: 'posted',
        source: 'adjustment',
        entryDate: reversalDate,
        postingDate: reversalDate,
        reference: `REV-${entry.entryNumber}`,
        description: dto.reason ?? `Reversal of ${entry.entryNumber}`,
        totalDebit: entry.totalCredit,
        totalCredit: entry.totalDebit,
        lineCount: lines.length,
        createdBy: actor.id,
        postedBy: actor.id,
        postedAt: new Date(),
        reversingEntryId: entry.id,
      });
      const savedReversal = await manager.save(reversal);

      const reversalLines = lines.map((line, idx) =>
        manager.create(GlJournalLine, {
          organizationId: actor.organization_id,
          journalEntryId: savedReversal.id,
          accountId: line.accountId,
          lineNo: line.lineNo ?? idx + 1,
          side: line.side === 'debit' ? 'credit' : 'debit',
          amount: line.amount,
          memo: line.memo ? `Reversal: ${line.memo}` : null,
          trackingCategory: line.trackingCategory,
          trackingValue: line.trackingValue,
          transactionDate: reversalDate,
        }),
      );
      await manager.save(reversalLines);

      entry.status = 'reversed';
      entry.reversedBy = actor.id;
      entry.reversedAt = new Date();
      await manager.save(entry);

      await this.audit.log({
        organization_id: actor.organization_id,
        actorUserId: actor.id,
        action: 'gl.entry.reversed',
        resource_type: 'gl_journal_entry',
        resource_id: entry.id,
        metadata: {
          entry_number: entry.entryNumber,
          reversing_entry_id: savedReversal.id,
          reason: dto.reason,
        },
      });
      await this.emit(actor.organization_id, 'gl.entry.reversed', {
        id: entry.id,
        entry_number: entry.entryNumber,
        reversing_entry_id: savedReversal.id,
      });

      return { original: entry, reversal: savedReversal, lines: reversalLines };
    });
  }

  /* ------------------------------------------------------------------ *
   *  Trial balance & reporting
   * ------------------------------------------------------------------ */

  async trialBalance(organizationId: string, asOfDate: string) {
    const date = new Date(asOfDate);

    const period = await this.periods
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId })
      .andWhere(':date::date >= p.start_date', { date })
      .andWhere(':date::date <= p.end_date', { date })
      .getOne();

    const accounts = await this.accounts.find({
      where: { organizationId, isActive: true },
      order: { code: 'ASC' },
    });

    const lines: TrialBalanceLine[] = [];
    for (const acct of accounts) {
      const balances = await this.balances.find({
        where: { organizationId, accountId: acct.id },
      });

      let openingBalance = round2(acct.openingBalance);
      let debitTurnover = 0;
      let creditTurnover = 0;
      for (const bal of balances) {
        if (bal.asOfDate <= date) {
          openingBalance = round2(bal.openingBalance);
          debitTurnover = round2(debitTurnover + bal.debitTurnover);
          creditTurnover = round2(creditTurnover + bal.creditTurnover);
        }
      }

      lines.push(
        buildTrialBalanceLine({
          accountId: acct.id,
          accountCode: acct.code,
          accountName: acct.name,
          accountType: acct.accountType,
          normalBalance: acct.normalBalance,
          openingBalance,
          debitTurnover,
          creditTurnover,
        }),
      );
    }

    const summary = buildTrialBalanceSummary(lines);
    const groups = groupByAccountType(lines);

    return {
      asOfDate,
      period: period ? { id: period.id, code: period.code, status: period.status } : null,
      lines,
      summary,
      groups,
    };
  }

  async accountBalance(organizationId: string, accountId: string) {
    const acct = await this.accounts.findOne({
      where: { id: accountId, organizationId },
    });
    if (!acct) throw new NotFoundException('Account not found');

    const balances = await this.balances.find({
      where: { organizationId, accountId },
      order: { asOfDate: 'DESC' },
    });
    const latest = balances[0];

    return {
      accountId: acct.id,
      accountCode: acct.code,
      accountName: acct.name,
      accountType: acct.accountType,
      normalBalance: acct.normalBalance,
      openingBalance: acct.openingBalance,
      currentBalance: acct.currentBalance,
      latestPeriodBalance: latest
        ? {
            periodId: latest.periodId,
            asOfDate: latest.asOfDate,
            debitTurnover: latest.debitTurnover,
            creditTurnover: latest.creditTurnover,
            closingBalance: latest.closingBalance,
          }
        : null,
    };
  }
}
