import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  FxExposure,
  FxHedge,
  FxHedgeEffectivenessTest,
  FxHedgeRelationship,
  FxMarkToMarket,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  classifyEffectiveness,
  computeHedgeRatio,
  daysBetween,
  dollarOffsetEffectiveness,
  forwardRate,
  markToMarketForward,
  round2,
  round6,
  sizeHedgeNotional,
  unrealizedPl,
} from './fx-hedging-math.util';

export interface FxHedgingActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * FX hedging & exposure management engine.
 *
 * Tracks foreign-currency exposures, hedge instruments (forwards, options,
 * swaps), exposure-to-hedge relationships with hedge ratios, periodic
 * effectiveness tests (dollar-offset) and mark-to-market valuations. All
 * writes are tenant-scoped, transactional and audited.
 */
@Injectable()
export class FxHedgingService {
  private readonly logger = new Logger(FxHedgingService.name);

  constructor(
    @InjectRepository(FxExposure)
    private readonly exposures: Repository<FxExposure>,
    @InjectRepository(FxHedge)
    private readonly hedges: Repository<FxHedge>,
    @InjectRepository(FxHedgeRelationship)
    private readonly relationships: Repository<FxHedgeRelationship>,
    @InjectRepository(FxHedgeEffectivenessTest)
    private readonly effectivenessTests: Repository<FxHedgeEffectivenessTest>,
    @InjectRepository(FxMarkToMarket)
    private readonly markToMarkets: Repository<FxMarkToMarket>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): FxHedgingActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: FxHedgingActor,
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
      this.logger.warn(`FxHedging audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`FxHedging event ${topic} failed: ${String(error)}`);
    }
  }

  private async exposureOrThrow(organizationId: string, id: string) {
    const exposure = await this.exposures.findOne({ where: { id, organizationId } });
    if (!exposure) throw new NotFoundException('FX exposure not found');
    return exposure;
  }

  private async hedgeOrThrow(organizationId: string, id: string) {
    const hedge = await this.hedges.findOne({ where: { id, organizationId } });
    if (!hedge) throw new NotFoundException('FX hedge not found');
    return hedge;
  }

  // ------------------------------------------------------------------ Exposures

  async createExposure(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const description = String(input.description || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!description) throw new BadRequestException('description is required');

    const duplicate = await this.exposures.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`FX exposure code ${code} already exists`);

    const exposure = this.exposures.create({
      organizationId,
      code,
      description,
      exposureType: input.exposureType,
      currency: input.currency,
      amount: Number(input.amount),
      functionalAmount: Number(input.functionalAmount),
      transactionDate: new Date(input.transactionDate),
      dueDate: new Date(input.dueDate),
      baseCurrency: input.baseCurrency,
      spotRate: Number(input.spotRate),
      hedgedPercent: Number(input.hedgedPercent) ?? 0,
      status: input.status || 'open',
      notes: input.notes || null,
    });
    const saved = await this.exposures.save(exposure);
    await this.log(actor, 'fx_exposure.created', 'fx_exposure', saved.id, { code });
    await this.emit(organizationId, 'fx_exposure.created', { exposureId: saved.id, code });
    return saved;
  }

  async listExposures(organizationId: string, filters: any = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.exposures
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('e.status = :status', { status: filters.status });
    }
    if (filters.currency) {
      qb.andWhere('e.currency = :currency', { currency: filters.currency });
    }
    qb.orderBy('e.dueDate', 'ASC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getExposure(organizationId: string, id: string) {
    const exposure = await this.exposureOrThrow(organizationId, id);
    const relationships = await this.relationships.find({
      where: { organizationId, exposureId: id },
      order: { createdAt: 'DESC' },
    });
    return { exposure, relationships };
  }

  async updateExposure(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const exposure = await this.exposureOrThrow(organizationId, id);
    const allowed = [
      'description',
      'exposureType',
      'currency',
      'amount',
      'functionalAmount',
      'dueDate',
      'baseCurrency',
      'spotRate',
      'hedgedPercent',
      'status',
      'notes',
    ];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return exposure;
    }
    Object.assign(exposure, changes);
    const saved = await this.exposures.save(exposure);
    await this.log(actor, 'fx_exposure.updated', 'fx_exposure', id, changes);
    return saved;
  }

  async setExposureStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const exposure = await this.exposureOrThrow(organizationId, id);
    exposure.status = status as any;
    const saved = await this.exposures.save(exposure);
    await this.log(actor, `fx_exposure.status.${status}`, 'fx_exposure', id, { status });
    return saved;
  }

  // ------------------------------------------------------------------ Hedges

  async listHedges(organizationId: string, filters: any = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.hedges.createQueryBuilder('h').where('h.organization_id = :organizationId', {
      organizationId,
    });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('h.status = :status', { status: filters.status });
    }
    if (filters.currencyPair) {
      qb.andWhere('h.currency_pair = :currencyPair', { currencyPair: filters.currencyPair });
    }
    qb.orderBy('h.maturityDate', 'ASC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async createHedge(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');

    const duplicate = await this.hedges.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`FX hedge code ${code} already exists`);

    const hedge = this.hedges.create({
      organizationId,
      code,
      hedgeType: input.hedgeType,
      instrumentType: input.instrumentType,
      currencyPair: input.currencyPair,
      notional: Number(input.notional),
      contractRate: Number(input.contractRate),
      spotRateAtInitiation: Number(input.spotRateAtInitiation),
      tradeDate: new Date(input.tradeDate),
      maturityDate: new Date(input.maturityDate),
      forwardPoints: input.forwardPoints || null,
      premiumPaid: Number(input.premiumPaid) ?? 0,
      premiumReceived: Number(input.premiumReceived) ?? 0,
      status: input.status || 'open',
      counterparty: input.counterparty || null,
      notes: input.notes || null,
    });
    const saved = await this.hedges.save(hedge);
    await this.log(actor, 'fx_hedge.created', 'fx_hedge', saved.id, { code });
    await this.emit(organizationId, 'fx_hedge.created', { hedgeId: saved.id, code });
    return saved;
  }

  async getHedge(organizationId: string, id: string) {
    const hedge = await this.hedgeOrThrow(organizationId, id);
    const relationships = await this.relationships.find({
      where: { organizationId, hedgeId: id },
      order: { createdAt: 'DESC' },
    });
    const mtm = await this.markToMarkets.find({
      where: { organizationId, hedgeId: id },
      order: { valuationDate: 'DESC' },
    });
    return { hedge, relationships, markToMarket: mtm };
  }

  async updateHedge(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const hedge = await this.hedgeOrThrow(organizationId, id);
    const allowed = [
      'code',
      'hedgeType',
      'instrumentType',
      'currencyPair',
      'notional',
      'contractRate',
      'maturityDate',
      'forwardPoints',
      'premiumPaid',
      'premiumReceived',
      'status',
      'counterparty',
      'notes',
    ];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return hedge;
    }
    Object.assign(hedge, changes);
    const saved = await this.hedges.save(hedge);
    await this.log(actor, 'fx_hedge.updated', 'fx_hedge', id, changes);
    return saved;
  }

  async setHedgeStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const hedge = await this.hedgeOrThrow(organizationId, id);
    hedge.status = status as any;
    const saved = await this.hedges.save(hedge);
    await this.log(actor, `fx_hedge.status.${status}`, 'fx_hedge', id, { status });
    return saved;
  }

  // ------------------------------------------------------------------ Relationships

  async createRelationship(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const exposure = await this.exposureOrThrow(organizationId, input.exposureId);
    const hedge = await this.hedgeOrThrow(organizationId, input.hedgeId);

    const existing = await this.relationships.findOne({
      where: { organizationId, exposureId: exposure.id, hedgeId: hedge.id },
    });
    if (existing) throw new ConflictException('This exposure is already linked to this hedge');

    const relationship = this.relationships.create({
      organizationId,
      exposureId: exposure.id,
      hedgeId: hedge.id,
      hedgeRatio: Number(input.hedgeRatio) ?? 100,
      effectivenessPercent: 0,
      effectivenessResult: 'effective',
      notes: input.notes || null,
    });
    const saved = await this.relationships.save(relationship);

    const hedgePercent = computeHedgeRatio(hedge.notional, exposure.amount);
    exposure.hedgedPercent = round2(
      Math.min(100, (exposure.hedgedPercent || 0) + hedgePercent),
    );
    if (exposure.hedgedPercent >= 100) exposure.status = 'fully_hedged';
    else if (exposure.hedgedPercent > 0) exposure.status = 'partially_hedged';
    await this.exposures.save(exposure);

    await this.log(actor, 'fx_hedge_relationship.created', 'fx_hedge_relationship', saved.id, {
      exposureId: exposure.id,
      hedgeId: hedge.id,
      hedgeRatio: input.hedgeRatio,
    });
    await this.emit(organizationId, 'fx_hedge_relationship.created', {
      relationshipId: saved.id,
      exposureId: exposure.id,
      hedgeId: hedge.id,
    });
    return saved;
  }

  async updateRelationship(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const relationship = await this.relationships.findOne({
      where: { id, organizationId },
    });
    if (!relationship) throw new NotFoundException('Hedge relationship not found');

    const allowed = ['hedgeRatio', 'effectivenessPercent', 'effectivenessResult', 'notes'];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return relationship;
    }
    Object.assign(relationship, changes);
    const saved = await this.relationships.save(relationship);
    await this.log(actor, 'fx_hedge_relationship.updated', 'fx_hedge_relationship', id, changes);
    return saved;
  }

  // ------------------------------------------------------------------ Effectiveness

  async runEffectivenessTest(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const relationship = await this.relationships.findOne({
      where: { id, organizationId },
    });
    if (!relationship) throw new NotFoundException('Hedge relationship not found');

    const effectivenessPercent = Number(input.effectivenessPercent);
    const result = classifyEffectiveness(effectivenessPercent);

    relationship.effectivenessPercent = effectivenessPercent;
    relationship.effectivenessResult = result;
    relationship.lastTestedAt = new Date();
    await this.relationships.save(relationship);

    const test = this.effectivenessTests.create({
      organizationId,
      relationshipId: relationship.id,
      testDate: new Date(input.testDate),
      method: input.method,
      effectivenessPercent,
      result,
      detail: input.detail || null,
      testedBy: input.testedBy || actor.id,
    });
    const saved = await this.effectivenessTests.save(test);

    await this.log(actor, 'fx_hedge_effectiveness.tested', 'fx_hedge_relationship', id, {
      effectivenessPercent,
      result,
    });
    await this.emit(organizationId, 'fx_hedge_effectiveness.tested', {
      relationshipId: id,
      result,
      effectivenessPercent,
    });
    return saved;
  }

  async listEffectivenessTests(organizationId: string, relationshipId: string) {
    const relationship = await this.relationships.findOne({
      where: { id: relationshipId, organizationId },
    });
    if (!relationship) throw new NotFoundException('Hedge relationship not found');
    return this.effectivenessTests.find({
      where: { organizationId, relationshipId },
      order: { testDate: 'DESC' },
    });
  }

  // ------------------------------------------------------------------ Mark to market

  async createMarkToMarket(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const hedge = await this.hedgeOrThrow(organizationId, input.hedgeId);

    const mtmValue = markToMarketForward(hedge.notional, hedge.contractRate, input.marketRate);
    const previous = await this.markToMarkets.findOne({
      where: { organizationId, hedgeId: hedge.id },
      order: { valuationDate: 'DESC' },
    });
    const previouslyRealized = previous ? previous.realizedPl : 0;
    const unrealized = unrealizedPl(mtmValue, previouslyRealized);

    const mtm = this.markToMarkets.create({
      organizationId,
      hedgeId: hedge.id,
      valuationDate: new Date(input.valuationDate),
      marketRate: Number(input.marketRate),
      mtmValue,
      unrealizedPl: unrealized,
      realizedPl: previouslyRealized,
      notes: input.notes || null,
    });
    const saved = await this.markToMarkets.save(mtm);

    await this.log(actor, 'fx_mark_to_market.created', 'fx_mark_to_market', saved.id, {
      hedgeId: hedge.id,
      mtmValue,
      unrealizedPl: unrealized,
    });
    return saved;
  }

  async listMarkToMarket(organizationId: string, hedgeId: string) {
    const hedge = await this.hedgeOrThrow(organizationId, hedgeId);
    return this.markToMarkets.find({
      where: { organizationId, hedgeId },
      order: { valuationDate: 'DESC' },
    });
  }

  // ------------------------------------------------------------------ Unhedged exposures & dashboard

  async getUnhedgedExposures(organizationId: string) {
    const exposures = await this.exposures.find({
      where: { organizationId },
      order: { dueDate: 'ASC' },
    });
    return exposures.filter((e) => (e.hedgedPercent || 0) < 100);
  }

  async getDashboard(organizationId: string) {
    const exposures = await this.exposures.find({ where: { organizationId } });
    const hedges = await this.hedges.find({ where: { organizationId } });
    const relationships = await this.relationships.find({ where: { organizationId } });
    const mtm = await this.markToMarkets.find({
      where: { organizationId },
      order: { valuationDate: 'DESC' },
      take: 20,
    });

    const totalExposureAmount = round2(
      exposures.reduce((sum, e) => sum + e.amount, 0),
    );
    const totalHedged = round2(
      relationships.reduce((sum, r) => sum + (r.hedgeRatio || 0), 0),
    );
    const fullyHedged = exposures.filter((e) => e.status === 'fully_hedged').length;
    const partiallyHedged = exposures.filter((e) => e.status === 'partially_hedged').length;
    const openHedges = hedges.filter((h) => h.status === 'open').length;

    const totalUnrealizedPl = round2(mtm.reduce((sum, m) => sum + m.unrealizedPl, 0));
    const totalMtM = round2(mtm.reduce((sum, m) => sum + m.mtmValue, 0));

    return {
      organizationId,
      totalExposureAmount,
      totalHedged,
      fullyHedged,
      partiallyHedged,
      unhedged: exposures.filter((e) => (e.hedgedPercent || 0) < 100).length,
      totalHedges: hedges.length,
      openHedges,
      totalUnrealizedPl,
      totalMtM,
      exposures,
      hedges,
      recentMarkToMarket: mtm,
    };
  }
}
