import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource } from 'typeorm';
import {
  PricingRule,
  PricingStrategy,
  PriceRuleStatus,
  PriceChangeType,
} from './entities/dynamic-pricing-engine.entity';
import { PriceRecommendation } from './entities/dynamic-pricing-engine.entity';
import { PriceCompetitorSnapshot } from './entities/dynamic-pricing-engine.entity';
import { PriceChangeLog } from './entities/dynamic-pricing-engine.entity';
import {
  requireFields,
  requireString,
  requireNumber,
  requireEnum,
  requireBoolean,
  parsePagination,
} from '../utils/validation.util';
import { AuditService } from '../audit/audit.service';

interface Actor {
  id: string;
  organization_id: string;
}

@Injectable()
export class DynamicPricingService {
  private readonly logger = new Logger(DynamicPricingService.name);

  constructor(
    @InjectRepository(PricingRule)
    private readonly ruleRepo: Repository<PricingRule>,
    @InjectRepository(PriceRecommendation)
    private readonly recommendationRepo: Repository<PriceRecommendation>,
    @InjectRepository(PriceCompetitorSnapshot)
    private readonly competitorRepo: Repository<PriceCompetitorSnapshot>,
    @InjectRepository(PriceChangeLog)
    private readonly changeLogRepo: Repository<PriceChangeLog>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  // ========================================================================
  // Pricing Rules
  // ========================================================================

  async listRules(
    orgId: string,
    filters: { strategy?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.strategy) where.strategy = filters.strategy;
    if (filters.status) where.status = filters.status;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );

    const [rules, total] = await this.ruleRepo.findAndCount({
      where,
      order: { priority: 'DESC', created_at: 'DESC' },
      skip,
      take,
    });

    return {
      data: rules.map((r) => this.serializeRule(r)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  async createRule(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['rule_name', 'strategy', 'change_type', 'change_value']);

    const ruleName = requireString(body.rule_name, 'rule_name', {
      min: 3,
      max: 150,
    });
    const strategy = requireEnum(
      body.strategy,
      'strategy',
      Object.values(PricingStrategy),
    );
    const status = requireEnum(
      body.status || PriceRuleStatus.DRAFT,
      'status',
      Object.values(PriceRuleStatus),
    );
    const changeType = requireEnum(
      body.change_type,
      'change_type',
      Object.values(PriceChangeType),
    );
    const changeValue = requireNumber(body.change_value, 'change_value', {
      min: 0,
    });
    const minPrice = requireNumber(body.min_price, 'min_price', { min: 0 }) || null;
    const maxPrice = requireNumber(body.max_price, 'max_price', { min: 0 }) || null;
    const targetMargin = requireNumber(
      body.target_margin_percent,
      'target_margin_percent',
      { min: 0, max: 100 },
    ) || null;
    const priority = requireNumber(body.priority, 'priority', { min: 0 }) || 0;
    const effectiveFrom = body.effective_from
      ? new Date(body.effective_from)
      : new Date();
    const effectiveTo = body.effective_to ? new Date(body.effective_to) : null;

    if (minPrice && maxPrice && maxPrice < minPrice) {
      throw new BadRequestException('max_price must be >= min_price');
    }

    const existing = await this.ruleRepo.findOne({
      where: { organization_id: orgId, rule_name: ruleName },
    });
    if (existing) {
      throw new BadRequestException(
        `A pricing rule named "${ruleName}" already exists`,
      );
    }

    const rule = this.ruleRepo.create({
      organization_id: orgId,
      rule_name: ruleName,
      description: requireString(body.description, 'description') || null,
      strategy,
      status,
      product_scope: body.product_scope || null,
      customer_scope: body.customer_scope || null,
      change_type: changeType,
      change_value: changeValue,
      min_price: minPrice,
      max_price: maxPrice,
      target_margin_percent: targetMargin,
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
      priority,
      conditions: body.conditions || null,
      created_by: actor.id || null,
    });
    const saved = await this.ruleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pricing.rule_created',
      resource_type: 'pricing_rule',
      resource_id: saved.id,
      metadata: {
        rule_name: saved.rule_name,
        strategy: saved.strategy,
        change_type: saved.change_type,
        change_value: saved.change_value,
      },
    });

    return this.serializeRule(saved);
  }

  async getRule(orgId: string, id: string) {
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    return this.serializeRule(rule);
  }

  async toggleRule(orgId: string, id: string, status: string) {
    const newStatus = requireEnum(
      status,
      'status',
      Object.values(PriceRuleStatus),
    );
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    rule.status = newStatus;
    const saved = await this.ruleRepo.save(rule);
    return { id: saved.id, status: saved.status };
  }

  // ========================================================================
  // Recommendations Engine
  // ========================================================================

  async listRecommendations(
    orgId: string,
    filters: { product_id?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.product_id) where.product_id = filters.product_id;
    if (filters.status) where.status = filters.status;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );

    const [recs, total] = await this.recommendationRepo.findAndCount({
      where,
      order: { confidence_score: 'DESC', recommended_at: 'DESC' },
      skip,
      take,
    });

    return {
      data: recs.map((r) => this.serializeRecommendation(r)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  async generateRecommendations(actor: Actor, options: any = {}) {
    const orgId = actor.organization_id;
    const productId = options.product_id;
    const strategy = options.strategy;

    // Fetch active rules
    const where: any = { organization_id: orgId, status: PriceRuleStatus.ACTIVE };
    if (strategy) where.strategy = strategy;

    const rules = await this.ruleRepo.find({ where, order: { priority: 'DESC' } });
    if (rules.length === 0) {
      return {
        recommendations_generated: 0,
        recommendations: [],
        message: 'No active pricing rules found. Create a pricing rule first.',
        generated_at: new Date(),
      };
    }

    // Fetch latest competitor snapshots per product for market context
    const competitors = await this.competitorRepo.find({
      where: { organization_id: orgId },
      order: { captured_at: 'DESC' },
    });
    const competitorMap = new Map<string, PriceCompetitorSnapshot[]>();
    for (const c of competitors) {
      const arr = competitorMap.get(c.product_id) || [];
      arr.push(c);
      competitorMap.set(c.product_id, arr);
    }

    // Candidate products: from competitor snapshots + rules product_scope
    const candidateProductIds = new Set<string>();
    for (const c of competitors) candidateProductIds.add(c.product_id);
    for (const r of rules) {
      if (r.product_scope?.product_ids) {
        for (const pid of r.product_scope.product_ids) candidateProductIds.add(pid);
      }
    }
    if (productId) candidateProductIds.add(productId);

    const created: PriceRecommendation[] = [];
    const now = new Date();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    for (const pid of candidateProductIds) {
      // Use the most recent competitor price as market reference
      const comps = (competitorMap.get(pid) || []).slice(0, 5);
      const avgCompetitorPrice =
        comps.length > 0
          ? comps.reduce((sum, c) => sum + Number(c.price), 0) / comps.length
          : null;

      // Current price baseline: last competitor price or default 100
      const currentPrice = avgCompetitorPrice
        ? Math.round(avgCompetitorPrice * 100) / 100
        : 100;

      // Apply the highest-priority applicable rule
      let bestRule: PricingRule | null = null;
      for (const r of rules) {
        const scope = r.product_scope || {};
        const productIds = scope.product_ids || [];
        const categories = scope.categories || [];
        const applies =
          productIds.length === 0 &&
          categories.length === 0
            ? true
            : productIds.includes(pid) ||
              (categories.length > 0 && scope.category && categories.includes(scope.category));
        if (applies) {
          bestRule = r;
          break;
        }
      }

      if (!bestRule) continue;

      let recommendedPrice = currentPrice;
      let changeValue = 0;
      let changePercent = 0;

      if (bestRule.change_type === PriceChangeType.PERCENTAGE) {
        changeValue = Number(bestRule.change_value);
        changePercent = Math.round(changeValue);
        recommendedPrice = Math.round(
          currentPrice * (1 + changeValue / 100) * 100,
        ) / 100;
      } else if (bestRule.change_type === PriceChangeType.FIXED_AMOUNT) {
        changeValue = Number(bestRule.change_value);
        recommendedPrice = Math.round((currentPrice + changeValue) * 100) / 100;
        changePercent = currentPrice > 0 ? Math.round((changeValue / currentPrice) * 100) : 0;
      } else {
        recommendedPrice = Math.round(Number(bestRule.change_value) * 100) / 100;
        changeValue = recommendedPrice - currentPrice;
        changePercent = currentPrice > 0 ? Math.round((changeValue / currentPrice) * 100) : 0;
      }

      // Apply min/max clamps
      if (bestRule.min_price && recommendedPrice < Number(bestRule.min_price)) {
        recommendedPrice = Number(bestRule.min_price);
      }
      if (bestRule.max_price && recommendedPrice > Number(bestRule.max_price)) {
        recommendedPrice = Number(bestRule.max_price);
      }

      // Confidence based on competitor data availability and rule priority
      let confidence = 70;
      if (comps.length >= 3) confidence += 15;
      else if (comps.length >= 1) confidence += 8;
      confidence = Math.min(95, Math.max(40, confidence));

      const reasoning: Record<string, any> = {
        strategy: bestRule.strategy,
        rule_name: bestRule.rule_name,
        current_price: currentPrice,
        competitor_count: comps.length,
        average_competitor_price: avgCompetitorPrice,
        change_type: bestRule.change_type,
        change_value: changeValue,
        applied_clamps: {
          min_applied: bestRule.min_price && recommendedPrice <= Number(bestRule.min_price),
          max_applied: bestRule.max_price && recommendedPrice >= Number(bestRule.max_price),
        },
      };

      const marketData: Record<string, any> = {
        competitor_prices: comps.map((c) => ({ competitor: c.competitor_name, price: c.price, captured_at: c.captured_at })),
        average_competitor_price: avgCompetitorPrice,
        price_vs_market_percent: avgCompetitorPrice
          ? Math.round(((currentPrice - avgCompetitorPrice) / avgCompetitorPrice) * 100)
          : null,
      };

      const rec = this.recommendationRepo.create({
        organization_id: orgId,
        product_id: pid,
        product_name: `Product ${pid}`,
        product_category: (bestRule.product_scope as any)?.category || null,
        current_price: currentPrice,
        recommended_price: recommendedPrice,
        change_type: bestRule.change_type,
        change_value: changeValue,
        change_percent: changePercent,
        confidence_score: confidence,
        reasoning,
        market_data: marketData,
        status: 'pending',
        recommended_at: now,
        expires_at: expiresAt,
      });
      const saved = await this.recommendationRepo.save(rec);
      created.push(saved);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pricing.recommendations_generated',
      resource_type: 'pricing_rule',
      metadata: {
        products_evaluated: candidateProductIds.size,
        recommendations_generated: created.length,
        strategy,
      },
    });

    return {
      recommendations_generated: created.length,
      recommendations: created.map((r) => this.serializeRecommendation(r)),
      generated_at: now,
    };
  }

  async applyRecommendation(actor: Actor, id: string, approvedPrice?: number) {
    const orgId = actor.organization_id;
    const rec = await this.recommendationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!rec) throw new NotFoundException('Price recommendation not found');
    if (rec.status !== 'pending') {
      throw new BadRequestException(`Recommendation is already ${rec.status}`);
    }

    const newPrice = approvedPrice !== undefined
      ? requireNumber(approvedPrice, 'approved_price', { min: 0 })
      : rec.recommended_price;

    const oldPrice = rec.current_price;
    const changeType = rec.change_type;
    const changeValue = newPrice - oldPrice;
    const changePercent = oldPrice > 0 ? Math.round((changeValue / oldPrice) * 100) : 0;

    rec.status = 'applied';
    rec.applied_by = actor.id || null;
    rec.applied_at = new Date();
    await this.recommendationRepo.save(rec);

    const changeLog = this.changeLogRepo.create({
      organization_id: orgId,
      product_id: rec.product_id,
      old_price: oldPrice,
      new_price: newPrice,
      change_type: changeType,
      change_value: changeValue,
      change_percent: changePercent,
      reason: `Applied recommendation ${id}`,
      changed_by: actor.id || null,
    });
    await this.changeLogRepo.save(changeLog);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pricing.recommendation_applied',
      resource_type: 'price_recommendation',
      resource_id: rec.id,
      metadata: {
        product_id: rec.product_id,
        old_price: oldPrice,
        new_price: newPrice,
        change_percent: changePercent,
      },
    });

    return {
      id: rec.id,
      product_id: rec.product_id,
      old_price: oldPrice,
      new_price: newPrice,
      change_percent: changePercent,
      status: rec.status,
      applied_at: rec.applied_at,
    };
  }

  // ========================================================================
  // Competitor Snapshots
  // ========================================================================

  async listCompetitors(
    orgId: string,
    filters: { product_id?: string; competitor_name?: string } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.product_id) where.product_id = filters.product_id;
    if (filters.competitor_name) where.competitor_name = filters.competitor_name;

    const snapshots = await this.competitorRepo.find({
      where,
      order: { captured_at: 'DESC' },
      take: 500,
    });
    return snapshots.map((s) => this.serializeCompetitor(s));
  }

  async addCompetitorSnapshot(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['competitor_name', 'product_id', 'price']);

    const competitorName = requireString(body.competitor_name, 'competitor_name', {
      min: 2,
      max: 150,
    });
    const productId = requireString(body.product_id, 'product_id', { min: 1, max: 100 });
    const price = requireNumber(body.price, 'price', { min: 0 });
    const currency = requireString(body.currency, 'currency') || 'USD';
    const sourceUrl = requireString(body.source_url, 'source_url') || null;
    const productName = requireString(body.product_name, 'product_name') || null;

    const snapshot = this.competitorRepo.create({
      organization_id: orgId,
      competitor_name: competitorName,
      product_id: productId,
      product_name: productName,
      price,
      currency,
      source_url: sourceUrl,
      attributes: body.attributes || null,
    });
    const saved = await this.competitorRepo.save(snapshot);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pricing.competitor_snapshot_added',
      resource_type: 'price_competitor_snapshot',
      resource_id: saved.id,
      metadata: { competitor_name: saved.competitor_name, product_id: saved.product_id, price: saved.price },
    });

    return this.serializeCompetitor(saved);
  }

  // ========================================================================
  // Change Logs
  // ========================================================================

  async listChangeLogs(
    orgId: string,
    filters: { product_id?: string; page?: number; limit?: number } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.product_id) where.product_id = filters.product_id;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );

    const [logs, total] = await this.changeLogRepo.findAndCount({
      where,
      order: { changed_at: 'DESC' },
      skip,
      take,
    });

    return {
      data: logs.map((l) => this.serializeChangeLog(l)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  // ========================================================================
  // Dashboard
  // ========================================================================

  async getDashboard(orgId: string) {
    const [totalRules, activeRules, pendingRecs, appliedRecs, totalChanges, byStrategy, recentChanges] =
      await Promise.all([
        this.ruleRepo.count({ where: { organization_id: orgId } }),
        this.ruleRepo.count({
          where: { organization_id: orgId, status: PriceRuleStatus.ACTIVE },
        }),
        this.recommendationRepo.count({
          where: { organization_id: orgId, status: 'pending' },
        }),
        this.recommendationRepo.count({
          where: { organization_id: orgId, status: 'applied' },
        }),
        this.changeLogRepo.count({ where: { organization_id: orgId } }),
        this.strategyBreakdown(orgId),
        this.recentChanges(orgId),
      ]);

    return {
      total_rules: totalRules,
      active_rules: activeRules,
      pending_recommendations: pendingRecs,
      applied_recommendations: appliedRecs,
      total_price_changes: totalChanges,
      by_strategy: byStrategy,
      recent_changes: recentChanges,
      generated_at: new Date(),
    };
  }

  private async strategyBreakdown(orgId: string) {
    const rows = await this.ruleRepo.find({
      where: { organization_id: orgId },
      select: ['strategy', 'id', 'status'],
    });
    const breakdown: Record<string, { total: number; active: number }> = {};
    for (const r of rows) {
      if (!breakdown[r.strategy]) breakdown[r.strategy] = { total: 0, active: 0 };
      breakdown[r.strategy].total++;
      if (r.status === PriceRuleStatus.ACTIVE) breakdown[r.strategy].active++;
    }
    return breakdown;
  }

  private async recentChanges(orgId: string) {
    const rows = await this.changeLogRepo.find({
      where: { organization_id: orgId },
      order: { changed_at: 'DESC' },
      take: 10,
    });
    return rows.map((l) => ({
      id: l.id,
      product_id: l.product_id,
      old_price: Number(l.old_price),
      new_price: Number(l.new_price),
      change_percent: l.change_percent,
      changed_at: l.changed_at,
    }));
  }

  // ========================================================================
  // Serializers
  // ========================================================================

  private serializeRule(r: PricingRule) {
    return {
      id: r.id,
      rule_name: r.rule_name,
      description: r.description,
      strategy: r.strategy,
      status: r.status,
      product_scope: r.product_scope,
      customer_scope: r.customer_scope,
      change_type: r.change_type,
      change_value: Number(r.change_value),
      min_price: r.min_price ? Number(r.min_price) : null,
      max_price: r.max_price ? Number(r.max_price) : null,
      target_margin_percent: r.target_margin_percent ? Number(r.target_margin_percent) : null,
      effective_from: r.effective_from,
      effective_to: r.effective_to,
      priority: r.priority,
      conditions: r.conditions,
      created_by: r.created_by,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  }

  private serializeRecommendation(r: PriceRecommendation) {
    return {
      id: r.id,
      product_id: r.product_id,
      product_name: r.product_name,
      product_category: r.product_category,
      current_price: Number(r.current_price),
      recommended_price: Number(r.recommended_price),
      change_type: r.change_type,
      change_value: Number(r.change_value),
      change_percent: r.change_percent,
      confidence_score: Number(r.confidence_score),
      reasoning: r.reasoning,
      market_data: r.market_data,
      status: r.status,
      recommended_at: r.recommended_at,
      expires_at: r.expires_at,
      applied_by: r.applied_by,
      applied_at: r.applied_at,
      created_at: r.created_at,
    };
  }

  private serializeCompetitor(s: PriceCompetitorSnapshot) {
    return {
      id: s.id,
      competitor_name: s.competitor_name,
      product_id: s.product_id,
      product_name: s.product_name,
      price: Number(s.price),
      currency: s.currency,
      source_url: s.source_url,
      attributes: s.attributes,
      captured_at: s.captured_at,
    };
  }

  private serializeChangeLog(l: PriceChangeLog) {
    return {
      id: l.id,
      product_id: l.product_id,
      rule_id: l.rule_id,
      old_price: Number(l.old_price),
      new_price: Number(l.new_price),
      change_type: l.change_type,
      change_value: Number(l.change_value),
      change_percent: l.change_percent,
      reason: l.reason,
      changed_by: l.changed_by,
      changed_at: l.changed_at,
    };
  }
}
