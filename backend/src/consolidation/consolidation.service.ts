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
  ConsolidationElimination,
  ConsolidationEntity,
  ConsolidationFxRate,
  ConsolidationIntercompanyTransaction,
  ConsolidationRun,
  ConsolidationTrialBalance,
  ConsolidationTrialBalanceLine,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  consolidate,
  effectiveOwnership,
  matchIntercompany,
  resolveRate,
  round2,
  summarizeTrialBalance,
} from './consolidation-math.util';

export interface ConsolidationActor {
  id: string;
  organization_id: string;
}

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_ROWS = 500;

/**
 * Financial consolidation engine: legal-entity hierarchy, period trial
 * balances, intercompany matching, FX translation, minority interest,
 * elimination entries and immutable consolidated statement snapshots.
 *
 * Every read/write is tenant scoped. The caller's organisation is
 * authoritative; a client can never consolidate another tenant's books.
 */
@Injectable()
export class ConsolidationService {
  private readonly logger = new Logger(ConsolidationService.name);

  constructor(
    @InjectRepository(ConsolidationEntity)
    private readonly entities: Repository<ConsolidationEntity>,
    @InjectRepository(ConsolidationTrialBalance)
    private readonly trialBalances: Repository<ConsolidationTrialBalance>,
    @InjectRepository(ConsolidationTrialBalanceLine)
    private readonly trialLines: Repository<ConsolidationTrialBalanceLine>,
    @InjectRepository(ConsolidationIntercompanyTransaction)
    private readonly intercompany: Repository<ConsolidationIntercompanyTransaction>,
    @InjectRepository(ConsolidationFxRate)
    private readonly rates: Repository<ConsolidationFxRate>,
    @InjectRepository(ConsolidationRun)
    private readonly runs: Repository<ConsolidationRun>,
    @InjectRepository(ConsolidationElimination)
    private readonly eliminations: Repository<ConsolidationElimination>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): ConsolidationActor {
    return { id: userId, organization_id: organizationId };
  }

  private assertPeriod(period: string): void {
    if (!PERIOD_RE.test(String(period || ''))) {
      throw new BadRequestException('period must be a valid YYYY-MM value');
    }
  }

  private async log(
    actor: ConsolidationActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Consolidation audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Consolidation event ${topic} failed: ${String(error)}`);
    }
  }

  private async entityOrThrow(organizationId: string, id: string) {
    const entity = await this.entities.findOne({ where: { id, organizationId } });
    if (!entity) throw new NotFoundException('Consolidation entity not found');
    return entity;
  }

  private async assertParentIsSafe(
    organizationId: string,
    entityId: string | null,
    parentId: string,
  ): Promise<void> {
    if (!parentId) return;
    if (entityId && parentId === entityId) {
      throw new BadRequestException('An entity cannot be its own parent');
    }
    const parent = await this.entities.findOne({
      where: { id: parentId, organizationId },
    });
    if (!parent) throw new NotFoundException('Parent entity not found');
    if (!entityId) return;

    // Walk up from the proposed parent; reaching the edited entity would
    // create a cycle and make effective ownership undefined.
    let cursor: ConsolidationEntity | null = parent;
    const seen = new Set<string>();
    while (cursor) {
      if (cursor.id === entityId) {
        throw new BadRequestException('Entity hierarchy would contain a cycle');
      }
      if (seen.has(cursor.id)) break;
      seen.add(cursor.id);
      if (!cursor.parentId) break;
      cursor = await this.entities.findOne({
        where: { id: cursor.parentId, organizationId },
      });
    }
  }

  // ------------------------------------------------------------------ Entities

  async createEntity(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.entities.findOne({
      where: { organizationId, code },
    });
    if (duplicate) throw new ConflictException(`Entity code ${code} already exists`);
    if (input.parent_id) {
      await this.assertParentIsSafe(organizationId, null, input.parent_id);
    }
    const entity = this.entities.create({
      organizationId,
      code,
      name,
      country: input.country || null,
      functionalCurrency: String(input.functional_currency || 'INR').toUpperCase(),
      parentId: input.parent_id || null,
      ownershipPct:
        input.ownership_pct === undefined ? 100 : Number(input.ownership_pct),
      consolidationMethod: input.consolidation_method || 'full',
      status: 'active',
      fiscalYearEnd: input.fiscal_year_end || '03-31',
      isHolding: Boolean(input.is_holding),
      notes: input.notes || null,
    });
    const saved = await this.entities.save(entity);
    await this.log(actor, 'consolidation.entity.created', 'cons_entity', saved.id, {
      code: saved.code,
    });
    await this.emit(organizationId, 'consolidation.entity.created', {
      entity_id: saved.id,
      code: saved.code,
    });
    return saved;
  }

  async listEntities(organizationId: string, filters: { status?: string } = {}) {
    const qb = this.entities
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('e.status = :status', { status: filters.status });
    }
    return qb.orderBy('e.code', 'ASC').getMany();
  }

  async getEntityTree(organizationId: string) {
    const entities = await this.listEntities(organizationId);
    const nodes = entities.map((entity) => ({
      ...entity,
      effective_pct: effectiveOwnership(entity.id, entities as any).pct,
      children: [] as any[],
    }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const roots: any[] = [];
    for (const node of nodes) {
      if (node.parentId && byId.has(node.parentId)) {
        byId.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return { roots, total: nodes.length };
  }

  async updateEntity(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const entity = await this.entityOrThrow(organizationId, id);
    if (input.parent_id !== undefined) {
      if (input.parent_id) {
        await this.assertParentIsSafe(organizationId, id, input.parent_id);
      }
      entity.parentId = input.parent_id || null;
    }
    if (input.name !== undefined) entity.name = String(input.name).trim();
    if (input.country !== undefined) entity.country = input.country || null;
    if (input.functional_currency !== undefined) {
      entity.functionalCurrency = String(input.functional_currency).toUpperCase();
    }
    if (input.ownership_pct !== undefined) {
      entity.ownershipPct = Number(input.ownership_pct);
    }
    if (input.consolidation_method !== undefined) {
      entity.consolidationMethod = input.consolidation_method;
    }
    if (input.fiscal_year_end !== undefined) entity.fiscalYearEnd = input.fiscal_year_end;
    if (input.is_holding !== undefined) entity.isHolding = Boolean(input.is_holding);
    if (input.notes !== undefined) entity.notes = input.notes || null;
    const saved = await this.entities.save(entity);
    await this.log(actor, 'consolidation.entity.updated', 'cons_entity', id, {
      changed: Object.keys(input || {}),
    });
    return saved;
  }

  async setEntityStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const entity = await this.entityOrThrow(organizationId, id);
    if (!['active', 'inactive'].includes(status)) {
      throw new BadRequestException('status must be active or inactive');
    }
    if (status === 'inactive') {
      const activeChildren = await this.entities.count({
        where: { organizationId, parentId: id, status: 'active' },
      });
      if (activeChildren > 0) {
        throw new BadRequestException(
          'Deactivate child entities before deactivating their parent',
        );
      }
    }
    entity.status = status as any;
    const saved = await this.entities.save(entity);
    await this.log(actor, 'consolidation.entity.status_changed', 'cons_entity', id, {
      status,
    });
    return saved;
  }

  // ----------------------------------------------------------------- FX rates

  async upsertRate(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    const from = String(input.from_currency || '').toUpperCase();
    const to = String(input.to_currency || '').toUpperCase();
    if (!from || !to) throw new BadRequestException('currency codes are required');
    if (from === to) throw new BadRequestException('from and to currencies must differ');
    const rate = Number(input.rate);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new BadRequestException('rate must be a positive number');
    }
    let row = await this.rates.findOne({
      where: {
        organizationId,
        period: input.period,
        fromCurrency: from,
        toCurrency: to,
        rateType: input.rate_type,
      },
    });
    if (!row) {
      row = this.rates.create({
        organizationId,
        period: input.period,
        fromCurrency: from,
        toCurrency: to,
        rateType: input.rate_type,
        rate,
        source: input.source || null,
      });
    } else {
      row.rate = rate;
      row.source = input.source || null;
    }
    const saved = await this.rates.save(row);
    await this.log(actor, 'consolidation.fx_rate.upserted', 'cons_fx_rate', saved.id, {
      period: saved.period,
      pair: `${from}/${to}`,
      rate_type: saved.rateType,
    });
    return saved;
  }

  async listRates(
    organizationId: string,
    filters: { period?: string; currency?: string } = {},
  ) {
    const qb = this.rates
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.period) qb.andWhere('r.period = :period', { period: filters.period });
    if (filters.currency) {
      qb.andWhere(
        '(r.from_currency = :currency OR r.to_currency = :currency)',
        { currency: String(filters.currency).toUpperCase() },
      );
    }
    return qb.orderBy('r.period', 'DESC').addOrderBy('r.from_currency', 'ASC').getMany();
  }

  // ----------------------------------------------------------- Trial balances

  async createTrialBalance(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    const entity = await this.entityOrThrow(organizationId, input.entity_id);
    if (entity.status !== 'active') {
      throw new BadRequestException('Cannot open books for an inactive entity');
    }
    const duplicate = await this.trialBalances.findOne({
      where: {
        organizationId,
        entityId: input.entity_id,
        period: input.period,
      },
    });
    if (duplicate) {
      throw new ConflictException('A trial balance already exists for this entity and period');
    }
    const currency = String(
      input.currency || entity.functionalCurrency || 'INR',
    ).toUpperCase();
    if (currency !== String(entity.functionalCurrency).toUpperCase()) {
      throw new BadRequestException(
        `Trial balance currency must equal the entity functional currency (${entity.functionalCurrency})`,
      );
    }
    const row = this.trialBalances.create({
      organizationId,
      entityId: input.entity_id,
      period: input.period,
      currency,
      status: 'draft',
      totalDebit: 0,
      totalCredit: 0,
      difference: 0,
      lineCount: 0,
      createdBy: actor.id,
      notes: input.notes || null,
    });
    const saved = await this.trialBalances.save(row);
    await this.log(actor, 'consolidation.trial_balance.created', 'cons_trial_balance', saved.id, {
      entity_id: saved.entityId,
      period: saved.period,
    });
    return saved;
  }

  async listTrialBalances(
    organizationId: string,
    filters: {
      period?: string;
      entityId?: string;
      status?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.trialBalances
      .createQueryBuilder('tb')
      .where('tb.organization_id = :organizationId', { organizationId });
    if (filters.period) qb.andWhere('tb.period = :period', { period: filters.period });
    if (filters.entityId) {
      qb.andWhere('tb.entity_id = :entityId', { entityId: filters.entityId });
    }
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('tb.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('tb.period', 'DESC')
      .addOrderBy('tb.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getTrialBalance(organizationId: string, id: string) {
    const tb = await this.trialBalances.findOne({
      where: { id, organizationId },
    });
    if (!tb) throw new NotFoundException('Trial balance not found');
    const lines = await this.trialLines.find({
      where: { organizationId, trialBalanceId: id },
      order: { accountCode: 'ASC' },
    });
    const entity = await this.entities.findOne({
      where: { id: tb.entityId, organizationId },
    });
    return { ...tb, entity, lines };
  }

  private validateLines(lines: any[]): void {
    if (!Array.isArray(lines) || lines.length < 2) {
      throw new BadRequestException('A trial balance needs at least two lines');
    }
    for (const line of lines) {
      const code = String(line.account_code || '').trim();
      const name = String(line.account_name || '').trim();
      if (!code || !name) {
        throw new BadRequestException('Every line needs an account code and name');
      }
      if (!['asset', 'liability', 'equity', 'revenue', 'expense'].includes(line.account_type)) {
        throw new BadRequestException(`Invalid account type for ${code}`);
      }
      const debit = Number(line.debit || 0);
      const credit = Number(line.credit || 0);
      if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0) {
        throw new BadRequestException(`Debit and credit must be non-negative for ${code}`);
      }
      if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
        throw new BadRequestException(
          `Line ${code} must carry exactly one of debit or credit`,
        );
      }
    }
    const totals = summarizeTrialBalance(lines as any);
    if (!totals.balanced) {
      throw new BadRequestException(
        `Trial balance is out of balance by ${totals.difference}`,
      );
    }
  }

  async replaceTrialBalanceLines(
    userId: string,
    organizationId: string,
    id: string,
    lines: any[],
  ) {
    const actor = this.actor(userId, organizationId);
    const tb = await this.trialBalances.findOne({ where: { id, organizationId } });
    if (!tb) throw new NotFoundException('Trial balance not found');
    if (tb.status !== 'draft') {
      throw new BadRequestException('Only a draft trial balance can be edited');
    }
    this.validateLines(lines);
    const totals = summarizeTrialBalance(lines as any);

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(ConsolidationTrialBalanceLine, {
        organizationId,
        trialBalanceId: id,
      });
      const rows = lines.map((line) =>
        manager.create(ConsolidationTrialBalanceLine, {
          organizationId,
          trialBalanceId: id,
          accountCode: String(line.account_code).trim(),
          accountName: String(line.account_name).trim(),
          accountType: line.account_type,
          debit: Number(line.debit || 0),
          credit: Number(line.credit || 0),
        }),
      );
      await manager.save(rows);
      await manager.update(ConsolidationTrialBalance, id, {
        totalDebit: totals.total_debit,
        totalCredit: totals.total_credit,
        difference: totals.difference,
        lineCount: totals.line_count,
      });
    });

    await this.log(actor, 'consolidation.trial_balance.lines_replaced', 'cons_trial_balance', id, {
      line_count: totals.line_count,
      total_debit: totals.total_debit,
    });
    return this.getTrialBalance(organizationId, id);
  }

  async submitTrialBalance(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const tb = await this.trialBalances.findOne({ where: { id, organizationId } });
    if (!tb) throw new NotFoundException('Trial balance not found');
    if (tb.status !== 'draft') {
      throw new BadRequestException('Only a draft trial balance can be submitted');
    }
    if (tb.lineCount < 2) {
      throw new BadRequestException('Add at least two lines before submitting');
    }
    if (Math.abs(Number(tb.difference)) > 0.01) {
      throw new BadRequestException('Trial balance is not balanced');
    }
    tb.status = 'submitted';
    tb.submittedAt = new Date();
    tb.submittedBy = actor.id;
    const saved = await this.trialBalances.save(tb);
    await this.log(actor, 'consolidation.trial_balance.submitted', 'cons_trial_balance', id);
    await this.emit(organizationId, 'consolidation.trial_balance.submitted', {
      trial_balance_id: id,
      entity_id: tb.entityId,
      period: tb.period,
    });
    return saved;
  }

  async approveTrialBalance(
    userId: string,
    organizationId: string,
    id: string,
    notes?: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const tb = await this.trialBalances.findOne({ where: { id, organizationId } });
    if (!tb) throw new NotFoundException('Trial balance not found');
    if (tb.status !== 'submitted') {
      throw new BadRequestException('Only a submitted trial balance can be approved');
    }
    if (tb.submittedBy === actor.id || tb.createdBy === actor.id) {
      throw new BadRequestException(
        'Trial balance approval requires an independent reviewer',
      );
    }
    if (Math.abs(Number(tb.difference)) > 0.01) {
      throw new BadRequestException('Trial balance is not balanced');
    }
    tb.status = 'approved';
    tb.approvedAt = new Date();
    tb.approvedBy = actor.id;
    if (notes !== undefined) tb.notes = notes || null;
    const saved = await this.trialBalances.save(tb);
    await this.log(actor, 'consolidation.trial_balance.approved', 'cons_trial_balance', id);
    await this.emit(organizationId, 'consolidation.trial_balance.approved', {
      trial_balance_id: id,
      entity_id: tb.entityId,
      period: tb.period,
    });
    return saved;
  }

  async lockTrialBalance(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const tb = await this.trialBalances.findOne({ where: { id, organizationId } });
    if (!tb) throw new NotFoundException('Trial balance not found');
    if (tb.status !== 'approved') {
      throw new BadRequestException('Only an approved trial balance can be locked');
    }
    tb.status = 'locked';
    const saved = await this.trialBalances.save(tb);
    await this.log(actor, 'consolidation.trial_balance.locked', 'cons_trial_balance', id);
    return saved;
  }

  // --------------------------------------------------------- Intercompany legs

  async createIntercompany(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    if (input.from_entity_id === input.to_entity_id) {
      throw new BadRequestException('Intercompany entities must differ');
    }
    const from = await this.entityOrThrow(organizationId, input.from_entity_id);
    const to = await this.entityOrThrow(organizationId, input.to_entity_id);
    if (from.status !== 'active' || to.status !== 'active') {
      throw new BadRequestException('Both intercompany entities must be active');
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be positive');
    }
    const reference = String(input.reference || '').trim();
    if (!reference) throw new BadRequestException('reference is required');
    const duplicate = await this.intercompany.findOne({
      where: {
        organizationId,
        period: input.period,
        fromEntityId: input.from_entity_id,
        toEntityId: input.to_entity_id,
        reference,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        'An intercompany transaction with this reference already exists',
      );
    }
    const row = this.intercompany.create({
      organizationId,
      period: input.period,
      fromEntityId: input.from_entity_id,
      toEntityId: input.to_entity_id,
      docType: input.doc_type || 'invoice',
      reference,
      amount: round2(amount),
      currency: String(input.currency || from.functionalCurrency || 'INR').toUpperCase(),
      status: 'open',
      description: input.description || null,
    });
    const saved = await this.intercompany.save(row);
    await this.log(actor, 'consolidation.intercompany.created', 'cons_ic_transaction', saved.id, {
      period: saved.period,
      reference: saved.reference,
    });
    return saved;
  }

  async listIntercompany(
    organizationId: string,
    filters: {
      period?: string;
      status?: string;
      entityId?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.intercompany
      .createQueryBuilder('ic')
      .where('ic.organization_id = :organizationId', { organizationId });
    if (filters.period) qb.andWhere('ic.period = :period', { period: filters.period });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('ic.status = :status', { status: filters.status });
    }
    if (filters.entityId) {
      qb.andWhere(
        '(ic.from_entity_id = :entityId OR ic.to_entity_id = :entityId)',
        { entityId: filters.entityId },
      );
    }
    const [items, total] = await qb
      .orderBy('ic.period', 'DESC')
      .addOrderBy('ic.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async matchIntercompanyTransactions(
    userId: string,
    organizationId: string,
    filters: { period?: string; tolerance?: number } = {},
  ) {
    const actor = this.actor(userId, organizationId);
    if (filters.period) this.assertPeriod(filters.period);
    const qb = this.intercompany
      .createQueryBuilder('ic')
      .where('ic.organization_id = :organizationId', { organizationId })
      .andWhere('ic.status IN (:...statuses)', {
        statuses: ['open', 'disputed', 'matched'],
      });
    if (filters.period) qb.andWhere('ic.period = :period', { period: filters.period });
    const rows = await qb.getMany();
    const result = matchIntercompany(
      rows.map((row) => ({
        id: row.id,
        from_entity_id: row.fromEntityId,
        to_entity_id: row.toEntityId,
        period: row.period,
        currency: row.currency,
        amount: Number(row.amount),
        doc_type: row.docType,
        reference: row.reference,
      })),
      filters.tolerance ?? 0.01,
    );

    await this.dataSource.transaction(async (manager) => {
      for (const pair of result.pairs) {
        await manager.update(ConsolidationIntercompanyTransaction, pair.a.id, {
          status: 'matched',
          matchedTransactionId: pair.b.id,
        });
        await manager.update(ConsolidationIntercompanyTransaction, pair.b.id, {
          status: 'matched',
          matchedTransactionId: pair.a.id,
        });
      }
    });

    await this.log(actor, 'consolidation.intercompany.matched', 'cons_ic_transaction', 'bulk', {
      period: filters.period || 'all',
      matched_pairs: result.pairs.length,
      unmatched: result.unmatched.length,
    });
    return {
      matched_pairs: result.pairs.length,
      unmatched: result.unmatched.length,
      pairs: result.pairs.map((pair) => ({
        from: pair.a.from_entity_id,
        to: pair.a.to_entity_id,
        reference: pair.a.reference,
        amount: pair.amount,
        difference: pair.difference,
      })),
    };
  }

  async setIntercompanyStatus(
    userId: string,
    organizationId: string,
    id: string,
    status: string,
  ) {
    const actor = this.actor(userId, organizationId);
    const row = await this.intercompany.findOne({ where: { id, organizationId } });
    if (!row) throw new NotFoundException('Intercompany transaction not found');
    if (status === 'eliminated') {
      throw new BadRequestException(
        'Eliminated status is set by a posted consolidation run',
      );
    }
    if (!['open', 'disputed'].includes(status)) {
      throw new BadRequestException('status must be open or disputed');
    }
    if (row.status === 'matched' && status !== 'open') {
      throw new BadRequestException('A matched transaction must be reopened first');
    }
    if (status === 'open' && row.matchedTransactionId) {
      const counterpart = await this.intercompany.findOne({
        where: { id: row.matchedTransactionId, organizationId },
      });
      await this.dataSource.transaction(async (manager) => {
        await manager.update(ConsolidationIntercompanyTransaction, row.id, {
          status: 'open',
          matchedTransactionId: null,
        });
        if (counterpart) {
          await manager.update(ConsolidationIntercompanyTransaction, counterpart.id, {
            status: 'open',
            matchedTransactionId: null,
          });
        }
      });
    } else {
      row.status = status as any;
      row.matchedTransactionId = null;
      await this.intercompany.save(row);
    }
    await this.log(actor, 'consolidation.intercompany.status_changed', 'cons_ic_transaction', id, {
      status,
    });
    return this.intercompany.findOne({ where: { id, organizationId } });
  }

  // --------------------------------------------------------------------- Runs

  async runConsolidation(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    this.assertPeriod(input.period);
    const baseCurrency = String(input.base_currency || '').toUpperCase();
    if (!baseCurrency) throw new BadRequestException('base_currency is required');

    const existing = await this.runs.findOne({
      where: { organizationId, period: input.period, baseCurrency },
    });
    if (existing && ['posted', 'locked'].includes(existing.status)) {
      throw new BadRequestException(
        `Consolidation for ${input.period} in ${baseCurrency} is already ${existing.status}`,
      );
    }

    const allEntities = await this.entities.find({
      where: { organizationId },
      order: { code: 'ASC' },
    });
    const active = allEntities.filter((entity) => entity.status === 'active');
    if (active.length === 0) {
      throw new BadRequestException('Register at least one active entity before consolidating');
    }

    const tbs = await this.trialBalances.find({
      where: { organizationId, period: input.period },
    });
    const unapproved = tbs.filter(
      (tb) => !['approved', 'locked'].includes(tb.status),
    );
    if (unapproved.length > 0) {
      throw new BadRequestException(
        `Trial balances must be approved or locked: ${unapproved
          .map((tb) => tb.entityId)
          .join(', ')}`,
      );
    }
    if (tbs.length === 0) {
      throw new BadRequestException('No approved trial balances exist for this period');
    }

    const rates = await this.rates.find({
      where: { organizationId, period: input.period },
    });
    const rateInputs = rates.map((rate) => ({
      from_currency: rate.fromCurrency,
      to_currency: rate.toCurrency,
      rate_type: rate.rateType,
      rate: Number(rate.rate),
    }));
    for (const tb of tbs) {
      const currency = String(tb.currency || '').toUpperCase();
      if (currency === baseCurrency) continue;
      if (resolveRate(rateInputs as any, currency, baseCurrency, 'closing') === null) {
        throw new BadRequestException(
          `Missing closing FX rate ${currency}->${baseCurrency} for ${input.period}`,
        );
      }
      if (resolveRate(rateInputs as any, currency, baseCurrency, 'average') === null) {
        throw new BadRequestException(
          `Missing average FX rate ${currency}->${baseCurrency} for ${input.period}`,
        );
      }
    }

    const linesByTb = new Map<string, any[]>();
    for (const tb of tbs) {
      const lines = await this.trialLines.find({
        where: { organizationId, trialBalanceId: tb.id },
        order: { accountCode: 'ASC' },
      });
      linesByTb.set(tb.id, lines);
    }

    const icRows = await this.intercompany.find({
      where: {
        organizationId,
        period: input.period,
        status: In(['open', 'matched', 'disputed']),
      },
    });

    const result = consolidate({
      period: input.period,
      base_currency: baseCurrency,
      entities: allEntities as any,
      trial_balances: tbs.map((tb) => ({
        entity_id: tb.entityId,
        currency: tb.currency,
        lines: (linesByTb.get(tb.id) || []).map((line) => ({
          account_code: line.accountCode,
          account_name: line.accountName,
          account_type: line.accountType,
          debit: Number(line.debit),
          credit: Number(line.credit),
        })),
      })),
      rates: rates.map((rate) => ({
        from_currency: rate.fromCurrency,
        to_currency: rate.toCurrency,
        rate_type: rate.rateType,
        rate: Number(rate.rate),
      })),
      intercompany: icRows.map((row) => ({
        id: row.id,
        from_entity_id: row.fromEntityId,
        to_entity_id: row.toEntityId,
        period: row.period,
        currency: row.currency,
        amount: Number(row.amount),
        doc_type: row.docType,
        reference: row.reference,
      })),
      manual_eliminations: (input.manual_eliminations || []).map((item: any) => ({
        ...item,
        amount: Number(item.amount),
      })),
      tolerance: input.tolerance,
      eliminate_unmatched: input.eliminate_unmatched === true,
    });

    const c = result.consolidated;
    const run = existing || this.runs.create({ organizationId, period: input.period, baseCurrency });

    await this.dataSource.transaction(async (manager) => {
      run.status = 'calculated';
      run.entityCount = result.entities.filter((entity) => entity.included).length;
      run.eliminationCount = result.eliminations.length;
      run.totalAssets = c.assets;
      run.totalLiabilities = c.liabilities;
      run.totalEquity = c.total_equity;
      run.totalRevenue = c.revenue;
      run.totalExpenses = c.expenses;
      run.netIncome = c.net_income;
      run.minorityInterest = c.minority_interest;
      run.translationReserve = c.translation_reserve;
      run.balanceCheck = c.balance_check;
      run.warnings = result.warnings;
      run.statement = result as unknown as Record<string, unknown>;
      run.calculatedAt = new Date();
      run.calculatedBy = actor.id;
      run.postedAt = null;
      run.postedBy = null;
      const savedRun = await manager.save(ConsolidationRun, run);

      await manager.delete(ConsolidationElimination, {
        organizationId,
        runId: savedRun.id,
      });
      if (result.eliminations.length > 0) {
        const rows = result.eliminations.map((elimination) =>
          manager.create(ConsolidationElimination, {
            organizationId,
            runId: savedRun.id,
            kind: elimination.kind as any,
            fromEntityId: elimination.from_entity_id || null,
            toEntityId: elimination.to_entity_id || null,
            accountCode: elimination.account_code || null,
            accountName: elimination.account_name || null,
            accountType: elimination.account_type || null,
            amount: elimination.amount,
            description: elimination.description,
            autoGenerated: elimination.auto_generated,
          }),
        );
        await manager.save(rows);
      }
      (run as any).id = savedRun.id;
    });

    await this.log(actor, 'consolidation.run.calculated', 'cons_run', run.id, {
      period: input.period,
      base_currency: baseCurrency,
      warnings: result.warnings.length,
    });
    await this.emit(organizationId, 'consolidation.run.calculated', {
      run_id: run.id,
      period: input.period,
      base_currency: baseCurrency,
      balanced: c.balanced,
    });
    return this.getRun(organizationId, run.id);
  }

  async listRuns(
    organizationId: string,
    filters: { period?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.runs
      .createQueryBuilder('run')
      .where('run.organization_id = :organizationId', { organizationId });
    if (filters.period) qb.andWhere('run.period = :period', { period: filters.period });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('run.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('run.period', 'DESC')
      .addOrderBy('run.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getRun(organizationId: string, id: string) {
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Consolidation run not found');
    const eliminations = await this.eliminations.find({
      where: { organizationId, runId: id },
      order: { createdAt: 'ASC' },
    });
    return { ...run, eliminations };
  }

  async postRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Consolidation run not found');
    if (run.status !== 'calculated') {
      throw new BadRequestException('Only a calculated run can be posted');
    }
    if (Math.abs(Number(run.balanceCheck)) > 0.01) {
      throw new BadRequestException(
        `Run is out of balance by ${run.balanceCheck} and cannot be posted`,
      );
    }
    if (run.calculatedBy === actor.id) {
      throw new BadRequestException(
        'Posting a consolidation requires a reviewer other than the preparer',
      );
    }
    run.status = 'posted';
    run.postedAt = new Date();
    run.postedBy = actor.id;
    const saved = await this.runs.save(run);

    // Matched intercompany legs consumed by this run become eliminated.
    const statement: any = run.statement || {};
    const matchedRefs = new Set(
      (statement.eliminations || [])
        .filter((item: any) => item.auto_generated && item.kind === 'intercompany_balance')
        .map((item: any) => `${item.from_entity_id}|${item.to_entity_id}`),
    );
    if (matchedRefs.size > 0) {
      const rows = await this.intercompany.find({
        where: { organizationId, period: run.period, status: 'matched' },
      });
      const consumed = rows.filter((row) =>
        matchedRefs.has(`${row.fromEntityId}|${row.toEntityId}`),
      );
      if (consumed.length > 0) {
        await this.intercompany.update(
          { id: In(consumed.map((row) => row.id)) },
          { status: 'eliminated' },
        );
      }
    }

    await this.log(actor, 'consolidation.run.posted', 'cons_run', id, {
      period: run.period,
      base_currency: run.baseCurrency,
    });
    await this.emit(organizationId, 'consolidation.run.posted', {
      run_id: id,
      period: run.period,
      base_currency: run.baseCurrency,
    });
    return this.getRun(organizationId, id);
  }

  async lockRun(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const run = await this.runs.findOne({ where: { id, organizationId } });
    if (!run) throw new NotFoundException('Consolidation run not found');
    if (run.status !== 'posted') {
      throw new BadRequestException('Only a posted run can be locked');
    }
    run.status = 'locked';
    const saved = await this.runs.save(run);
    await this.log(actor, 'consolidation.run.locked', 'cons_run', id);
    return saved;
  }

  async getRunCsv(organizationId: string, id: string) {
    const run = await this.getRun(organizationId, id);
    const statement: any = run.statement || {};
    const rows: string[][] = [
      ['Section', 'Entity / Account', 'Amount', 'Currency'],
      ['Consolidated', 'Revenue', String(run.totalRevenue), run.baseCurrency],
      ['Consolidated', 'Expenses', String(run.totalExpenses), run.baseCurrency],
      ['Consolidated', 'Net income', String(run.netIncome), run.baseCurrency],
      ['Consolidated', 'Assets', String(run.totalAssets), run.baseCurrency],
      ['Consolidated', 'Liabilities', String(run.totalLiabilities), run.baseCurrency],
      ['Consolidated', 'Minority interest', String(run.minorityInterest), run.baseCurrency],
      ['Consolidated', 'Translation reserve', String(run.translationReserve), run.baseCurrency],
      ['Consolidated', 'Total equity', String(run.totalEquity), run.baseCurrency],
      ['Consolidated', 'Balance check', String(run.balanceCheck), run.baseCurrency],
    ];
    for (const entity of statement.entities || []) {
      if (!entity.included) continue;
      rows.push([
        'Entity',
        `${entity.code} ${entity.name}`,
        String(entity.assets),
        run.baseCurrency,
      ]);
    }
    for (const elimination of run.eliminations || []) {
      rows.push([
        'Elimination',
        elimination.description || elimination.kind,
        String(elimination.amount),
        run.baseCurrency,
      ]);
    }
    const escape = (value: string) =>
      /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    return {
      filename: `consolidation-${run.period}-${run.baseCurrency}.csv`,
      mime_type: 'text/csv',
      content: rows.map((row) => row.map(escape).join(',')).join('\n'),
    };
  }

  // ------------------------------------------------------------------ Summary

  async getSummary(organizationId: string) {
    const entities = await this.entities.find({ where: { organizationId } });
    const tbs = await this.trialBalances.find({ where: { organizationId } });
    const ic = await this.intercompany.find({ where: { organizationId } });
    const latest = await this.runs.findOne({
      where: { organizationId },
      order: { calculatedAt: 'DESC' },
    });
    const byStatus = (rows: { status: string }[]) =>
      rows.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = (acc[row.status] || 0) + 1;
        return acc;
      }, {});
    return {
      entities: {
        total: entities.length,
        active: entities.filter((entity) => entity.status === 'active').length,
      },
      trial_balances: {
        total: tbs.length,
        by_status: byStatus(tbs),
      },
      intercompany: {
        total: ic.length,
        open: ic.filter((row) => row.status === 'open').length,
        matched: ic.filter((row) => row.status === 'matched').length,
        disputed: ic.filter((row) => row.status === 'disputed').length,
      },
      latest_run: latest
        ? {
            id: latest.id,
            period: latest.period,
            base_currency: latest.baseCurrency,
            status: latest.status,
            total_assets: Number(latest.totalAssets),
            total_equity: Number(latest.totalEquity),
            net_income: Number(latest.netIncome),
            minority_interest: Number(latest.minorityInterest),
            balance_check: Number(latest.balanceCheck),
            calculated_at: latest.calculatedAt,
          }
        : null,
    };
  }
}
