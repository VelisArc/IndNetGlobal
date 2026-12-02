import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import {
  PcardCard,
  PcardPolicyRule,
  PcardProgram,
  PcardReconciliation,
  PcardStatement,
  PcardTransaction,
  PcardViolation,
  PcardCardStatus,
  PcardViolationStatus,
} from './entities/pcard.entity';
import {
  classifyMcc,
  computeStatementTotals,
  evaluateRules,
  maskCardNumber,
  matchRate,
  statementPeriodFor,
  toDateStr,
  utilization,
} from './pcard-math.util';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const asDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};

@Injectable()
export class PcardService {
  private readonly logger = new Logger(PcardService.name);

  constructor(
    @InjectRepository(PcardProgram)
    private readonly programRepo: Repository<PcardProgram>,
    @InjectRepository(PcardCard)
    private readonly cardRepo: Repository<PcardCard>,
    @InjectRepository(PcardPolicyRule)
    private readonly ruleRepo: Repository<PcardPolicyRule>,
    @InjectRepository(PcardTransaction)
    private readonly txnRepo: Repository<PcardTransaction>,
    @InjectRepository(PcardViolation)
    private readonly violationRepo: Repository<PcardViolation>,
    @InjectRepository(PcardStatement)
    private readonly statementRepo: Repository<PcardStatement>,
    @InjectRepository(PcardReconciliation)
    private readonly reconRepo: Repository<PcardReconciliation>,
    private readonly audit: AuditService,
  ) {}

  private async auditEvent(
    orgId: string,
    userId: string | null,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: userId || undefined,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      // Auditing must never roll back a legitimate business operation.
      this.logger.warn(`Audit write failed for ${action}: ${String(error)}`);
    }
  }

  private async getCard(orgId: string, cardId: string): Promise<PcardCard> {
    const card = await this.cardRepo.findOne({
      where: { id: cardId, organization_id: orgId },
    });
    if (!card) throw new NotFoundException('P-Card not found');
    return card;
  }

  private async getProgram(orgId: string, id: string): Promise<PcardProgram> {
    const program = await this.programRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!program) throw new NotFoundException('P-Card program not found');
    return program;
  }

  // ==========================================================
  // PROGRAMS
  // ==========================================================

  async createProgram(
    orgId: string,
    userId: string,
    dto: {
      name: string;
      card_network?: string;
      currency?: string;
      statement_cycle_day?: number;
      settings?: Record<string, unknown>;
    },
  ) {
    if (!dto?.name?.trim()) throw new BadRequestException('name is required');
    const cycle = num(dto.statement_cycle_day) || 1;
    if (cycle < 1 || cycle > 28)
      throw new BadRequestException('statement_cycle_day must be between 1 and 28');
    const program = await this.programRepo.save(
      this.programRepo.create({
        organization_id: orgId,
        name: dto.name.trim(),
        card_network: dto.card_network || 'visa',
        currency: (dto.currency || 'INR').toUpperCase(),
        status: 'active',
        statement_cycle_day: cycle,
        settings: dto.settings || {},
        created_by: userId,
      } as unknown) as PcardProgram,
    );
    await this.auditEvent(orgId, userId, 'pcard.program.create', 'pcard_program', program.id);
    return program;
  }

  async listPrograms(
    orgId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.programRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    qb.orderBy('p.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getProgramById(orgId: string, id: string) {
    return this.getProgram(orgId, id);
  }

  async updateProgram(
    orgId: string,
    userId: string,
    id: string,
    dto: Partial<PcardProgram>,
  ) {
    const program = await this.getProgram(orgId, id);
    if (dto.statement_cycle_day !== undefined) {
      const cycle = num(dto.statement_cycle_day);
      if (cycle < 1 || cycle > 28)
        throw new BadRequestException('statement_cycle_day must be between 1 and 28');
    }
    const allowed = ['name', 'card_network', 'currency', 'status', 'statement_cycle_day', 'settings'];
    for (const key of allowed) {
      if ((dto as any)[key] !== undefined) (program as any)[key] = (dto as any)[key];
    }
    const saved = await this.programRepo.save(program);
    await this.auditEvent(orgId, userId, 'pcard.program.update', 'pcard_program', saved.id, dto as any);
    return saved;
  }

  // ==========================================================
  // CARDS
  // ==========================================================

  async createCard(
    orgId: string,
    userId: string,
    dto: {
      program_id: string;
      cardholder_name: string;
      card_number: string;
      holder_user_id?: string;
      monthly_limit?: number;
      daily_limit?: number;
      per_txn_limit?: number;
      currency?: string;
      expiry_month?: number;
      expiry_year?: number;
    },
  ) {
    if (!dto?.program_id || !dto?.cardholder_name?.trim() || !dto?.card_number)
      throw new BadRequestException('program_id, cardholder_name and card_number are required');
    const program = await this.getProgram(orgId, dto.program_id);
    if (program.status !== 'active')
      throw new BadRequestException('Cannot issue a card on a non-active program');
    const digits = String(dto.card_number).replace(/\D/g, '');
    if (digits.length < 12 || digits.length > 19)
      throw new BadRequestException('card_number must contain 12-19 digits');
    const card = await this.cardRepo.save(
      this.cardRepo.create({
        organization_id: orgId,
        program_id: program.id,
        holder_user_id: dto.holder_user_id || null,
        cardholder_name: dto.cardholder_name.trim(),
        card_number_masked: maskCardNumber(digits),
        status: 'active',
        monthly_limit: dto.monthly_limit != null ? num(dto.monthly_limit) : null,
        daily_limit: dto.daily_limit != null ? num(dto.daily_limit) : null,
        per_txn_limit: dto.per_txn_limit != null ? num(dto.per_txn_limit) : null,
        currency: (dto.currency || program.currency).toUpperCase(),
        expiry_month: dto.expiry_month ?? null,
        expiry_year: dto.expiry_year ?? null,
        created_by: userId,
      } as unknown) as PcardCard,
    );
    await this.auditEvent(orgId, userId, 'pcard.card.create', 'pcard_card', card.id, {
      program_id: program.id,
      card_number_masked: card.card_number_masked,
    });
    return card;
  }

  async listCards(
    orgId: string,
    filters: { program_id?: string; status?: string; holder_user_id?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.cardRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.program_id)
      qb.andWhere('c.program_id = :program_id', { program_id: filters.program_id });
    if (filters.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.holder_user_id)
      qb.andWhere('c.holder_user_id = :holder_user_id', { holder_user_id: filters.holder_user_id });
    qb.orderBy('c.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getCardById(orgId: string, id: string) {
    return this.getCard(orgId, id);
  }

  async updateCard(orgId: string, userId: string, id: string, dto: Partial<PcardCard>) {
    const card = await this.getCard(orgId, id);
    const allowed = [
      'cardholder_name',
      'holder_user_id',
      'monthly_limit',
      'daily_limit',
      'per_txn_limit',
      'currency',
      'expiry_month',
      'expiry_year',
    ];
    for (const key of allowed) {
      if ((dto as any)[key] !== undefined) (card as any)[key] = (dto as any)[key];
    }
    const saved = await this.cardRepo.save(card);
    await this.auditEvent(orgId, userId, 'pcard.card.update', 'pcard_card', saved.id, dto as any);
    return saved;
  }

  async setCardStatus(orgId: string, userId: string, id: string, status: PcardCardStatus) {
    if (!['active', 'frozen', 'closed'].includes(status))
      throw new BadRequestException('Invalid card status');
    const card = await this.getCard(orgId, id);
    card.status = status;
    const saved = await this.cardRepo.save(card);
    await this.auditEvent(orgId, userId, `pcard.card.${status}`, 'pcard_card', saved.id);
    return saved;
  }

  // ==========================================================
  // POLICY RULES
  // ==========================================================

  async createRule(
    orgId: string,
    userId: string,
    dto: {
      program_id?: string;
      name: string;
      rule_type: string;
      config: Record<string, any>;
      severity?: 'warning' | 'block';
    },
  ) {
    if (!dto?.name?.trim() || !dto?.rule_type || !dto?.config)
      throw new BadRequestException('name, rule_type and config are required');
    if (dto.program_id) await this.getProgram(orgId, dto.program_id);
    const rule = await this.ruleRepo.save(
      this.ruleRepo.create({
        organization_id: orgId,
        program_id: dto.program_id || null,
        name: dto.name.trim(),
        rule_type: dto.rule_type,
        config: dto.config,
        severity: dto.severity === 'warning' ? 'warning' : 'block',
        is_active: true,
        created_by: userId,
      } as unknown) as PcardPolicyRule,
    );
    await this.auditEvent(orgId, userId, 'pcard.rule.create', 'pcard_policy_rule', rule.id);
    return rule;
  }

  async listRules(orgId: string, filters: { program_id?: string; active_only?: boolean } = {}) {
    const qb = this.ruleRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.active_only) qb.andWhere('r.is_active = :active', { active: true });
    if (filters.program_id)
      qb.andWhere('(r.program_id = :program_id OR r.program_id IS NULL)', {
        program_id: filters.program_id,
      });
    qb.orderBy('r.created_at', 'DESC');
    return qb.getMany();
  }

  async updateRule(orgId: string, userId: string, id: string, dto: Partial<PcardPolicyRule>) {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Policy rule not found');
    const allowed = ['name', 'config', 'severity', 'is_active'];
    for (const key of allowed) {
      if ((dto as any)[key] !== undefined) (rule as any)[key] = (dto as any)[key];
    }
    const saved = await this.ruleRepo.save(rule);
    await this.auditEvent(orgId, userId, 'pcard.rule.update', 'pcard_policy_rule', saved.id, dto as any);
    return saved;
  }

  // ==========================================================
  // TRANSACTIONS — feed import + policy evaluation
  // ==========================================================

  async importTransactions(
    orgId: string,
    userId: string,
    body: {
      transactions: Array<{
        card_id: string;
        merchant_name: string;
        merchant_mcc?: string;
        category?: string;
        amount: number;
        currency?: string;
        fx_rate?: number;
        txn_at?: string;
        status?: string;
        description?: string;
        receipt_url?: string;
        metadata?: Record<string, unknown>;
      }>;
    },
  ) {
    const rows = body?.transactions;
    if (!Array.isArray(rows) || rows.length === 0)
      throw new BadRequestException('transactions array is required');
    if (rows.length > 500)
      throw new BadRequestException('A single import may contain at most 500 transactions');

    let imported = 0;
    let violations = 0;
    const ids: string[] = [];

    for (const row of rows) {
      const card = await this.getCard(orgId, row.card_id);
      const program = await this.getProgram(orgId, card.program_id);
      const txnAt = asDate(row.txn_at) || new Date();
      const fxRate = num(row.fx_rate) || 1;
      const amount = num(row.amount);
      if (amount === 0) throw new BadRequestException('Transaction amount must be non-zero');

      const { start, end } = this.periodBoundaries(program.statement_cycle_day, txnAt);
      const periodSpend = num(
        await this.txnRepo
          .createQueryBuilder('t')
          .select('COALESCE(SUM(t.amount_base), 0)', 'total')
          .where('t.organization_id = :orgId', { orgId })
          .andWhere('t.card_id = :cardId', { cardId: card.id })
          .andWhere('t.txn_at >= :start AND t.txn_at < :end', { start, end })
          .getRawOne()
          .then((r: any) => r?.total),
      );
      const recent = await this.txnRepo.find({
        where: { organization_id: orgId, card_id: card.id },
        order: { txn_at: 'DESC' },
        take: 200,
      });
      const rules = await this.listRules(orgId, {
        program_id: program.id,
        active_only: true,
      });
      const txnLike = {
        merchant_name: row.merchant_name || 'Unknown merchant',
        merchant_mcc: row.merchant_mcc || null,
        category: row.category || classifyMcc(row.merchant_mcc),
        amount_base: Math.abs(amount) * fxRate,
        txn_at: txnAt,
      };
      const hits = evaluateRules(rules, txnLike, {
        period_spend_so_far: periodSpend,
        recent_txns: recent.map((t) => ({
          merchant_name: t.merchant_name,
          merchant_mcc: t.merchant_mcc,
          category: t.category,
          amount_base: num(t.amount_base),
          txn_at: t.txn_at,
        })),
      });

      const txn = await this.txnRepo.save(
        this.txnRepo.create({
          organization_id: orgId,
          card_id: card.id,
          program_id: program.id,
          merchant_name: txnLike.merchant_name,
          merchant_mcc: txnLike.merchant_mcc,
          category: txnLike.category,
          amount: round2(amount),
          currency: (row.currency || card.currency).toUpperCase(),
          fx_rate: fxRate,
          amount_base: round2(amount * fxRate),
          txn_at: txnAt,
          posted_at: row.status === 'posted' ? new Date() : null,
          status: row.status === 'posted' ? 'posted' : 'pending',
          description: row.description || null,
          receipt_url: row.receipt_url || null,
          metadata: row.metadata || {},
          created_by: userId,
        } as unknown) as PcardTransaction,
      );
      ids.push(txn.id);
      imported += 1;

      for (const hit of hits) {
        await this.violationRepo.save(
          this.violationRepo.create({
            organization_id: orgId,
            transaction_id: txn.id,
            rule_id: hit.rule_id,
            rule_type: hit.rule_type,
            severity: hit.severity,
            description: hit.description,
            status: 'open',
          } as unknown) as PcardViolation,
        );
        violations += 1;
      }
    }

    await this.auditEvent(orgId, userId, 'pcard.transactions.import', 'pcard_transaction', orgId, {
      imported,
      violations,
    });
    return { imported, violations, transaction_ids: ids };
  }

  private periodBoundaries(cycleDay: number, ref: Date) {
    const [s, e] = statementPeriodFor(ref, cycleDay);
    return {
      start: new Date(`${s}T00:00:00.000Z`),
      end: new Date(`${e}T23:59:59.999Z`),
    };
  }

  async listTransactions(
    orgId: string,
    filters: {
      card_id?: string;
      program_id?: string;
      status?: string;
      merchant_mcc?: string;
      matched?: boolean;
      from?: string;
      to?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.txnRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    if (filters.card_id) qb.andWhere('t.card_id = :card_id', { card_id: filters.card_id });
    if (filters.program_id)
      qb.andWhere('t.program_id = :program_id', { program_id: filters.program_id });
    if (filters.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters.merchant_mcc)
      qb.andWhere('t.merchant_mcc = :merchant_mcc', { merchant_mcc: filters.merchant_mcc });
    if (filters.matched === true)
      qb.andWhere('(t.purchase_order_id IS NOT NULL OR t.invoice_id IS NOT NULL)');
    if (filters.matched === false)
      qb.andWhere('t.purchase_order_id IS NULL AND t.invoice_id IS NULL');
    if (filters.from) qb.andWhere('t.txn_at >= :from', { from: new Date(filters.from) });
    if (filters.to) qb.andWhere('t.txn_at <= :to', { to: new Date(filters.to) });
    if (filters.q) {
      qb.andWhere('LOWER(t.merchant_name) LIKE :q', {
        q: `%${filters.q.toLowerCase()}%`,
      });
    }
    qb.orderBy('t.txn_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getTransactionById(orgId: string, id: string) {
    const txn = await this.txnRepo.findOne({ where: { id, organization_id: orgId } });
    if (!txn) throw new NotFoundException('Transaction not found');
    const violations = await this.violationRepo.find({
      where: { transaction_id: id, organization_id: orgId },
    });
    return { ...txn, violations };
  }

  async matchTransaction(
    orgId: string,
    userId: string,
    id: string,
    dto: { purchase_order_id?: string; invoice_id?: string; receipt_url?: string },
  ) {
    const txn = await this.txnRepo.findOne({ where: { id, organization_id: orgId } });
    if (!txn) throw new NotFoundException('Transaction not found');
    if (!dto?.purchase_order_id && !dto?.invoice_id && !dto?.receipt_url)
      throw new BadRequestException('Provide a purchase_order_id, invoice_id or receipt_url');
    if (dto.purchase_order_id) txn.purchase_order_id = dto.purchase_order_id;
    if (dto.invoice_id) txn.invoice_id = dto.invoice_id;
    if (dto.receipt_url) txn.receipt_url = dto.receipt_url;
    if (txn.status === 'pending') txn.status = 'posted';
    const saved = await this.txnRepo.save(txn);
    await this.auditEvent(orgId, userId, 'pcard.transaction.match', 'pcard_transaction', saved.id, {
      ...dto,
    });
    return saved;
  }

  async disputeTransaction(orgId: string, userId: string, id: string, reason?: string) {
    const txn = await this.txnRepo.findOne({ where: { id, organization_id: orgId } });
    if (!txn) throw new NotFoundException('Transaction not found');
    txn.status = 'disputed';
    txn.metadata = { ...(txn.metadata || {}), dispute_reason: reason || '' };
    const saved = await this.txnRepo.save(txn);
    await this.auditEvent(orgId, userId, 'pcard.transaction.dispute', 'pcard_transaction', saved.id);
    return saved;
  }

  // ==========================================================
  // STATEMENTS & RECONCILIATION
  // ==========================================================

  async generateStatement(
    orgId: string,
    userId: string,
    cardId: string,
    opts: { period_start?: string; period_end?: string } = {},
  ) {
    const card = await this.getCard(orgId, cardId);
    const program = await this.getProgram(orgId, card.program_id);
    const today = new Date();
    let [start, end] = statementPeriodFor(today, program.statement_cycle_day);
    if (opts.period_start && opts.period_end) {
      start = opts.period_start;
      end = opts.period_end;
      if (new Date(end) < new Date(start))
        throw new BadRequestException('period_end must not precede period_start');
    }
    const duplicate = await this.statementRepo.findOne({
      where: { organization_id: orgId, card_id: cardId, period_start: start },
    });
    if (duplicate) throw new ConflictException('A statement for this period already exists');

    const previous = await this.statementRepo.findOne({
      where: { organization_id: orgId, card_id: cardId },
      order: { period_end: 'DESC' },
    });
    const lines = await this.txnRepo.find({
      where: {
        organization_id: orgId,
        card_id: cardId,
        txn_at: Between(new Date(`${start}T00:00:00.000Z`), new Date(`${end}T23:59:59.999Z`)),
      },
    });
    const totals = computeStatementTotals(num(previous?.closing_balance), lines as any, 0);
    const statement = await this.statementRepo.save(
      this.statementRepo.create({
        organization_id: orgId,
        card_id: cardId,
        period_start: start,
        period_end: end,
        opening_balance: num(previous?.closing_balance),
        spend: totals.spend,
        credits: totals.credits,
        payments: 0,
        closing_balance: totals.closing_balance,
        txn_count: totals.txn_count,
        status: 'open',
        generated_at: new Date(),
      } as unknown) as PcardStatement,
    );
    await this.auditEvent(orgId, userId, 'pcard.statement.generate', 'pcard_statement', statement.id);
    return statement;
  }

  async listStatements(
    orgId: string,
    filters: { card_id?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.statementRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId });
    if (filters.card_id) qb.andWhere('s.card_id = :card_id', { card_id: filters.card_id });
    if (filters.status) qb.andWhere('s.status = :status', { status: filters.status });
    qb.orderBy('s.period_end', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async getStatementById(orgId: string, id: string) {
    const statement = await this.statementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!statement) throw new NotFoundException('Statement not found');
    return statement;
  }

  async closeStatement(
    orgId: string,
    userId: string,
    id: string,
    dto: { payments?: number } = {},
  ) {
    const statement = await this.getStatementById(orgId, id);
    if (statement.status === 'reconciled')
      throw new BadRequestException('A reconciled statement cannot be closed again');
    const payments = Math.max(0, num(dto.payments));
    statement.payments = round2(payments);
    statement.closing_balance = round2(
      num(statement.opening_balance) +
        num(statement.spend) -
        num(statement.credits) -
        payments,
    );
    statement.status = 'closed';
    statement.closed_at = new Date();
    const saved = await this.statementRepo.save(statement);
    await this.auditEvent(orgId, userId, 'pcard.statement.close', 'pcard_statement', saved.id, {
      payments,
    });
    return saved;
  }

  async reconcileStatement(orgId: string, userId: string, id: string, notes?: string) {
    const statement = await this.getStatementById(orgId, id);
    const txns = await this.txnRepo.find({
      where: {
        organization_id: orgId,
        card_id: statement.card_id,
        txn_at: Between(
          new Date(`${statement.period_start}T00:00:00.000Z`),
          new Date(`${statement.period_end}T23:59:59.999Z`),
        ),
      },
    });
    const matched = txns.filter(
      (t) => t.purchase_order_id || t.invoice_id || t.receipt_url,
    );
    const matchedAmount = round2(matched.reduce((s, t) => s + num(t.amount_base), 0));
    const totalAmount = round2(txns.reduce((s, t) => s + num(t.amount_base), 0));

    let recon = await this.reconRepo.findOne({
      where: { organization_id: orgId, statement_id: statement.id },
    });
    if (!recon) {
      recon = this.reconRepo.create({ organization_id: orgId, statement_id: statement.id } as unknown) as PcardReconciliation;
    }
    Object.assign(recon, {
      matched_count: matched.length,
      unmatched_count: txns.length - matched.length,
      total_amount: totalAmount,
      matched_amount: matchedAmount,
      match_rate: matchRate(totalAmount, matchedAmount),
      reconciled_by: userId,
      notes: notes || null,
      reconciled_at: new Date(),
    });
    const saved = await this.reconRepo.save(recon);
    statement.status = 'reconciled';
    statement.reconciled_at = new Date();
    await this.statementRepo.save(statement);
    await this.auditEvent(orgId, userId, 'pcard.statement.reconcile', 'pcard_statement', statement.id, {
      match_rate: saved.match_rate,
    });
    return saved;
  }

  async getReconciliation(orgId: string, statementId: string) {
    const recon = await this.reconRepo.findOne({
      where: { organization_id: orgId, statement_id: statementId },
    });
    if (!recon) throw new NotFoundException('Reconciliation not found');
    return recon;
  }

  // ==========================================================
  // VIOLATIONS
  // ==========================================================

  async listViolations(
    orgId: string,
    filters: {
      status?: PcardViolationStatus;
      severity?: string;
      rule_type?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, num(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, num(filters.limit) || 20));
    const qb = this.violationRepo
      .createQueryBuilder('v')
      .where('v.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('v.status = :status', { status: filters.status });
    if (filters.severity) qb.andWhere('v.severity = :severity', { severity: filters.severity });
    if (filters.rule_type) qb.andWhere('v.rule_type = :rule_type', { rule_type: filters.rule_type });
    qb.orderBy('v.created_at', 'DESC').skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async resolveViolation(
    orgId: string,
    userId: string,
    id: string,
    dto: { status: PcardViolationStatus; notes?: string },
  ) {
    if (!['acknowledged', 'waived', 'resolved'].includes(dto?.status))
      throw new BadRequestException('status must be acknowledged, waived or resolved');
    const violation = await this.violationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!violation) throw new NotFoundException('Violation not found');
    violation.status = dto.status;
    violation.resolved_by = userId;
    violation.resolved_at = new Date();
    violation.resolution_notes = dto.notes || null;
    const saved = await this.violationRepo.save(violation);
    await this.auditEvent(orgId, userId, `pcard.violation.${dto.status}`, 'pcard_violation', saved.id);
    return saved;
  }

  // ==========================================================
  // ANALYTICS
  // ==========================================================

  async overview(orgId: string) {
    const today = new Date();
    const periodCards = await this.cardRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    let monthSpend = 0;
    for (const card of periodCards) {
      const program = await this.programRepo.findOne({ where: { id: card.program_id } });
      const { start, end } = this.periodBoundaries(program?.statement_cycle_day || 1, today);
      const row = await this.txnRepo
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount_base), 0)', 'total')
        .where('t.organization_id = :orgId', { orgId })
        .andWhere('t.card_id = :cardId', { cardId: card.id })
        .andWhere('t.txn_at >= :start AND t.txn_at < :end', { start, end })
        .getRawOne();
      monthSpend += num(row?.total);
    }
    const cumulative = await this.txnRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount_base), 0)', 'total')
      .where('t.organization_id = :orgId', { orgId })
      .getRawOne();
    const openViolations = await this.violationRepo.count({
      where: { organization_id: orgId, status: 'open' },
    });
    const maverickRow = await this.txnRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount_base), 0)', 'total')
      .where('t.organization_id = :orgId', { orgId })
      .andWhere('t.purchase_order_id IS NULL AND t.invoice_id IS NULL')
      .andWhere("t.status != 'void'")
      .getRawOne();
    const utilizations = periodCards.map((c) =>
      utilization(c.monthly_limit, monthSpend / Math.max(1, periodCards.length)),
    );
    return {
      active_cards: periodCards.length,
      period_spend: round2(monthSpend),
      lifetime_spend: round2(num(cumulative?.total)),
      open_violations: openViolations,
      maverick_spend: round2(num(maverickRow?.total)),
      average_limit_utilization_pct:
        utilizations.length > 0
          ? round2(utilizations.reduce((a, b) => a + b, 0) / utilizations.length)
          : 0,
      generated_at: today.toISOString(),
    };
  }

  async spendByCategory(orgId: string, from?: string, to?: string) {
    const qb = this.txnRepo
      .createQueryBuilder('t')
      .select('COALESCE(t.category, \'Uncategorized\')', 'category')
      .addSelect('COUNT(*)', 'txn_count')
      .addSelect('SUM(t.amount_base)', 'amount')
      .where('t.organization_id = :orgId', { orgId })
      .andWhere("t.status != 'void'")
      .groupBy('category')
      .orderBy('amount', 'DESC');
    if (from) qb.andWhere('t.txn_at >= :from', { from: new Date(from) });
    if (to) qb.andWhere('t.txn_at <= :to', { to: new Date(to) });
    const rows = await qb.getRawMany();
    return rows.map((r: any) => ({
      category: r.category,
      txn_count: num(r.txn_count),
      amount: round2(num(r.amount)),
    }));
  }

  async topMerchants(orgId: string, limit = 10) {
    const rows = await this.txnRepo
      .createQueryBuilder('t')
      .select('t.merchant_name', 'merchant_name')
      .addSelect('COUNT(*)', 'txn_count')
      .addSelect('SUM(t.amount_base)', 'amount')
      .where('t.organization_id = :orgId', { orgId })
      .andWhere("t.status != 'void'")
      .groupBy('t.merchant_name')
      .orderBy('amount', 'DESC')
      .limit(Math.min(50, Math.max(1, limit)))
      .getRawMany();
    return rows.map((r: any) => ({
      merchant_name: r.merchant_name,
      txn_count: num(r.txn_count),
      amount: round2(num(r.amount)),
    }));
  }

  async limitUtilization(orgId: string) {
    const cards = await this.cardRepo.find({ where: { organization_id: orgId } });
    const result: Array<Record<string, unknown>> = [];
    for (const card of cards) {
      const { start, end } = this.periodBoundaries(1, new Date());
      const row = await this.txnRepo
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount_base), 0)', 'total')
        .where('t.organization_id = :orgId', { orgId })
        .andWhere('t.card_id = :cardId', { cardId: card.id })
        .andWhere('t.txn_at >= :start AND t.txn_at < :end', { start, end })
        .getRawOne();
      const used = round2(num(row?.total));
      result.push({
        card_id: card.id,
        cardholder_name: card.cardholder_name,
        card_number_masked: card.card_number_masked,
        status: card.status,
        monthly_limit: num(card.monthly_limit),
        period_spend: used,
        available: round2(num(card.monthly_limit) - used),
        utilization_pct: utilization(card.monthly_limit, used),
      });
    }
    return result;
  }

  // ==========================================================
  // SCHEDULED MAINTENANCE
  // ==========================================================

  /** Generate closed-period statements for cards that do not have one yet. */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDueStatements(): Promise<void> {
    try {
      const cards = await this.cardRepo.find({ where: { status: 'active' } });
      const yesterday = new Date(Date.now() - 86_400_000);
      let generated = 0;
      for (const card of cards) {
        const program = await this.programRepo.findOne({ where: { id: card.program_id } });
        if (!program) continue;
        const [start, end] = statementPeriodFor(yesterday, program.statement_cycle_day);
        if (toDateStr(yesterday) !== end) continue;
        const exists = await this.statementRepo.findOne({
          where: {
            organization_id: card.organization_id,
            card_id: card.id,
            period_start: start,
          },
        });
        if (exists) continue;
        await this.generateStatement(card.organization_id, 'system', card.id, {
          period_start: start,
          period_end: end,
        });
        generated += 1;
      }
      if (generated > 0)
        this.logger.log(`Generated ${generated} P-Card statements from the daily cycle.`);
    } catch (error) {
      this.logger.error(`P-Card statement cron failed: ${String(error)}`);
    }
  }
}
