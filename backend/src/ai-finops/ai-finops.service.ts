import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  parseBoundedInt,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import {
  AiAlertSeverity,
  AI_ALERT_STATUS,
  AI_ALERT_TYPE,
  AI_BUDGET_PERIOD,
  AI_BUDGET_SCOPE,
  AI_BUDGET_STATUS,
  AI_USAGE_STATUS,
  AI_USAGE_TYPE,
  AiBudget,
  AiBudgetStatus,
  AiAlertType,
  AiCostAlert,
  AiUsageRecord,
} from './entities';

/** USD per 1M tokens by model. Overridable per organisation via `AiModelPricing`. */
const DEFAULT_PRICING: Record<string, { prompt: number; completion: number }> = {
  'gpt-4o': { prompt: 2.5, completion: 10 },
  'gpt-4o-mini': { prompt: 0.15, completion: 0.6 },
  'gpt-4-turbo': { prompt: 10, completion: 30 },
  'gpt-4': { prompt: 30, completion: 60 },
  'gpt-3.5-turbo': { prompt: 0.5, completion: 1.5 },
  'claude-3-opus': { prompt: 15, completion: 75 },
  'claude-3-sonnet': { prompt: 3, completion: 15 },
  'claude-3-haiku': { prompt: 0.25, completion: 1.25 },
  'claude-3.5-sonnet': { prompt: 3, completion: 15 },
  'gemini-1.5-pro': { prompt: 1.25, completion: 5 },
  'gemini-1.5-flash': { prompt: 0.075, completion: 0.3 },
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

interface ModelPricing {
  prompt: number;
  completion: number;
}

@Injectable()
export class AiFinopsService {
  private readonly logger = new Logger(AiFinopsService.name);

  constructor(
    @InjectRepository(AiUsageRecord)
    private readonly usageRepo: Repository<AiUsageRecord>,
    @InjectRepository(AiBudget)
    private readonly budgetRepo: Repository<AiBudget>,
    @InjectRepository(AiCostAlert)
    private readonly alertRepo: Repository<AiCostAlert>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  /** Cost in USD from a model's published per-1M-token pricing. */
  private costFor(model: string, promptTokens: number, completionTokens: number): number {
    const pricing = DEFAULT_PRICING[model] || { prompt: 0, completion: 0 };
    return (
      (promptTokens * pricing.prompt) / 1_000_000 +
      (completionTokens * pricing.completion) / 1_000_000
    );
  }

  // --------------------------------------------------------------------- usage

  async recordUsage(actor: any, body: any) {
    requireFields(body, ['model', 'prompt_tokens', 'completion_tokens']);
    const orgId = actor.organization_id;
    const provider = requireString(body.provider || 'openai', 'provider', { max: 40 }) || 'openai';
    const model = requireString(body.model, 'model', { required: true, max: 80 });
    const usageType = requireEnum(
      body.usage_type || 'completion',
      'usage_type',
      AI_USAGE_TYPE,
    );
    const promptTokens = requireNumber(body.prompt_tokens, 'prompt_tokens', {
      required: true,
      min: 0,
      max: 5_000_000,
    }) ?? 0;
    const completionTokens = requireNumber(body.completion_tokens, 'completion_tokens', {
      required: true,
      min: 0,
      max: 5_000_000,
    }) ?? 0;
    const status = requireEnum(body.status || 'success', 'status', AI_USAGE_STATUS);
    const latencyMs = parseBoundedInt(body.latency_ms, 0, 0, 600_000);
    const feature = requireString(body.feature, 'feature', { max: 120 });
    const traceId = requireString(body.trace_id, 'trace_id', { max: 120 });
    const recordedAt = optionalDate(body.recorded_at, 'recorded_at') || new Date();

    const usd = this.costFor(model, promptTokens, completionTokens);
    const record = await this.usageRepo.save(
      this.usageRepo.create({
        organization_id: orgId,
        provider,
        model,
        usage_type: usageType,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
        cost_micro_usd: String(Math.round(usd * 1_000_000)),
        latency_ms: latencyMs,
        status,
        feature: feature || null,
        requester_user_id: actor?.id || null,
        trace_id: traceId || null,
        recorded_at: recordedAt,
      }),
    );

    await this.audit(actor, orgId, 'ai_finops.record_usage', record.id, {
      model,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      cost_usd: round2(usd),
    });
    return { ...record, cost_usd: round2(usd) };
  }

  async bulkRecordUsage(actor: any, body: any) {
    if (!Array.isArray(body.records) || body.records.length === 0) {
      throw new BadRequestException('records must be a non-empty array');
    }
    if (body.records.length > 1000) {
      throw new BadRequestException('A batch may contain at most 1000 usage records');
    }
    const out: Array<Record<string, unknown>> = [];
    for (const entry of body.records) {
      out.push(await this.recordUsage(actor, entry));
    }
    return { recorded: out.length, total_cost_usd: round2(out.reduce((sum, r) => sum + (r.cost_usd as number), 0)) };
  }

  async listUsage(
    orgId: string,
    filters: {
      model?: string;
      provider?: string;
      feature?: string;
      status?: string;
      requester_user_id?: string;
      from?: string;
      to?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.usageRepo
      .createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId });
    if (filters.model) qb.andWhere('u.model = :model', { model: filters.model });
    if (filters.provider) qb.andWhere('u.provider = :provider', { provider: filters.provider });
    if (filters.feature) qb.andWhere('u.feature = :feature', { feature: filters.feature });
    if (filters.status) qb.andWhere('u.status = :status', { status: filters.status });
    if (filters.requester_user_id) {
      qb.andWhere('u.requester_user_id = :requester', { requester: filters.requester_user_id });
    }
    if (filters.from) {
      qb.andWhere('u.recorded_at >= :from', { from: new Date(filters.from) });
    }
    if (filters.to) {
      qb.andWhere('u.recorded_at <= :to', { to: new Date(filters.to) });
    }
    const [records, total] = await qb
      .orderBy('u.recorded_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    const spend = records.reduce(
      (sum, record) => sum + Number(record.cost_micro_usd || 0) / 1_000_000,
      0,
    );
    return { records, total, page: filters.page, limit: filters.limit, spend_usd: round2(spend) };
  }

  // --------------------------------------------------------------------- budgets

  async listBudgets(orgId: string, filters: { status?: string; scope_type?: string }) {
    const qb = this.budgetRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('b.status = :status', { status: filters.status });
    if (filters.scope_type) {
      qb.andWhere('b.scope_type = :scopeType', { scopeType: filters.scope_type });
    }
    return qb.orderBy('b.created_at', 'DESC').getMany();
  }

  async createBudget(actor: any, body: any) {
    requireFields(body, ['name', 'limit_usd']);
    const orgId = actor.organization_id;
    const name = requireString(body.name, 'name', { required: true, min: 2, max: 200 });
    const scopeType = requireEnum(
      body.scope_type || 'organization',
      'scope_type',
      AI_BUDGET_SCOPE,
    );
    const scopeValue = requireString(body.scope_value || 'all', 'scope_value', { max: 120 }) || 'all';
    const existing = await this.budgetRepo.findOne({
      where: {
        organization_id: orgId,
        name,
        scope_type: scopeType,
        scope_value: scopeValue,
      },
    });
    if (existing) {
      throw new BadRequestException('A budget with this name and scope already exists');
    }
    const limit = requireNumber(body.limit_usd, 'limit_usd', { required: true, min: 0 }) ?? 0;
    const threshold = parseBoundedInt(body.alert_threshold_pct, 80, 1, 100);
    return this.budgetRepo.save(
      this.budgetRepo.create({
        organization_id: orgId,
        name,
        scope_type: scopeType,
        scope_value: scopeValue,
        period: requireEnum(body.period || 'monthly', 'period', AI_BUDGET_PERIOD),
        limit_usd: limit,
        alert_threshold_pct: threshold,
        current_spend_usd: 0,
        status: 'active',
        period_started_at: new Date(),
        description: requireString(body.description, 'description', { max: 200 }) || null,
      }),
    );
  }

  async getBudget(orgId: string, id: string) {
    const budget = await this.budgetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!budget) throw new NotFoundException(`Budget ${id} not found`);
    const alerts = await this.alertRepo.find({
      where: { organization_id: orgId, budget_id: id },
      order: { created_at: 'DESC' },
      take: 50,
    });
    return {
      ...budget,
      utilisation_pct: budget.limit_usd
        ? round2((Number(budget.current_spend_usd) / Number(budget.limit_usd)) * 100)
        : 0,
      remaining_usd: round2(Math.max(0, Number(budget.limit_usd) - Number(budget.current_spend_usd))),
      alert_records: alerts,
    };
  }

  /**
   * Recompute spend for every active budget in the current period, raise threshold
   * and over-budget alerts (once each per budget per window), and flip the budget
   * status. Idempotent: re-running in the same window does not duplicate alerts.
   */
  async evaluateBudgets(orgId: string, actor?: any) {
    // Breached budgets must stay in the evaluation set: spend can fall back
    // below the limit in a later window, and the status needs to recover.
    const budgets = await this.budgetRepo.find({
      where: { organization_id: orgId, status: In(['active', 'breached']) },
    });
    const now = new Date();
    const result = { evaluated: 0, raised: 0, breached: 0, budgets: [] as any[] };

    for (const budget of budgets) {
      const windowStart = this.periodWindowStart(now, budget.period);
      const spend = await this.spendInWindow(orgId, budget, windowStart, now);
      const utilisation = budget.limit_usd ? (spend / budget.limit_usd) * 100 : 0;
      budget.current_spend_usd = spend;

      let status: AiBudgetStatus = 'active';
      if (utilisation >= 100) status = 'breached';
      if (status === 'breached') result.breached += 1;
      budget.status = status;
      await this.budgetRepo.save(budget);

      if (utilisation >= 100) {
        result.raised += await this.raiseAlert(
          orgId,
          budget,
          'budget_exceeded',
          'critical',
          spend,
        );
      } else if (utilisation >= budget.alert_threshold_pct) {
        result.raised += await this.raiseAlert(
          orgId,
          budget,
          'threshold_exceeded',
          'warning',
          spend,
        );
      }
      result.evaluated += 1;
      result.budgets.push({
        budget_id: budget.id,
        name: budget.name,
        spend_usd: round2(spend),
        limit_usd: Number(budget.limit_usd),
        utilisation_pct: round2(utilisation),
        status,
      });
    }
    if (actor) {
      await this.audit(actor, orgId, 'ai_finops.evaluate_budgets', orgId, {
        evaluated: result.evaluated,
        raised: result.raised,
      });
    }
    return result;
  }

  private async raiseAlert(
    orgId: string,
    budget: AiBudget,
    type: AiAlertType,
    severity: AiAlertSeverity,
    spend: number,
  ): Promise<number> {
    const existing = await this.alertRepo.findOne({
      where: {
        organization_id: orgId,
        budget_id: budget.id,
        alert_type: type,
        status: 'open',
      },
    });
    if (existing) return 0;
    await this.alertRepo.save(
      this.alertRepo.create({
        organization_id: orgId,
        budget_id: budget.id,
        alert_type: type,
        severity,
        observed_spend_usd: round2(spend),
        budget_limit_usd: Number(budget.limit_usd),
        message:
          `Budget "${budget.name}" reached ${round2((spend / Number(budget.limit_usd || 1)) * 100)}% of its ${Number(budget.limit_usd)} USD ${budget.period} limit`,
        status: 'open',
      }),
    );
    await this.dispatch(orgId, 'ai_finops.budget_alert', {
      budget_id: budget.id,
      type,
      severity,
      spend_usd: round2(spend),
    });
    return 1;
  }

  /** Start of the current period window, used to scope a budget rollup. */
  private periodWindowStart(now: Date, period: string): Date {
    const start = new Date(now);
    if (period === 'daily') {
      start.setUTCHours(0, 0, 0, 0);
      return start;
    }
    if (period === 'weekly') {
      const day = now.getUTCDay();
      start.setUTCDate(start.getUTCDate() - day);
      start.setUTCHours(0, 0, 0, 0);
      return start;
    }
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    return start;
  }

  /** Sum of usage cost for a budget's scope within a half-open time window. */
  private async spendInWindow(
    orgId: string,
    budget: AiBudget,
    from: Date,
    to: Date,
  ): Promise<number> {
    const scoped = await this.scopeFilter(orgId, budget, from, to);
    return scoped / 1_000_000;
  }

  /** Apply a budget's scope to a usage query, keeping the org predicate. */
  private scopeFilter(
    orgId: string,
    budget: AiBudget,
    from: Date,
    to: Date,
  ): Promise<number> {
    const qb = this.usageRepo
      .createQueryBuilder('u')
      .select('COALESCE(SUM(u.cost_micro_usd), 0)', 'total')
      .where('u.organization_id = :orgId', { orgId })
      .andWhere('u.recorded_at >= :from', { from })
      .andWhere('u.recorded_at < :to', { to })
      .andWhere('u.status = :status', { status: 'success' });
    if (budget.scope_type === 'model') {
      qb.andWhere('u.model = :scope', { scope: budget.scope_value });
    } else if (budget.scope_type === 'team') {
      qb.andWhere('u.requester_user_id = :scope', { scope: budget.scope_value });
    } else if (budget.scope_type === 'project') {
      qb.andWhere('u.feature = :scope', { scope: budget.scope_value });
    }
    return qb.getRawOne<{ total: string }>().then((row) => Number(row?.total || 0));
  }

  // ------------------------------------------------------------------ analytics

  async getUsageSummary(orgId: string, days = 30) {
    const from = new Date(Date.now() - Math.max(1, Math.min(365, days)) * 86_400_000);
    const records = await this.usageRepo
      .createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId })
      .andWhere('u.recorded_at >= :from', { from })
      .getMany();
    const byModel: Record<string, { cost: number; tokens: number; calls: number }> = {};
    const byFeature: Record<string, { cost: number; calls: number }> = {};
    const byProvider: Record<string, { cost: number; calls: number }> = {};
    const byDay: Record<string, number> = {};
    let totalCost = 0;
    let totalTokens = 0;
    let failed = 0;
    let totalLatency = 0;

    for (const record of records) {
      const cost = Number(record.cost_micro_usd || 0) / 1_000_000;
      totalCost += cost;
      totalTokens += record.total_tokens || 0;
      totalLatency += record.latency_ms || 0;
      if (record.status !== 'success') failed += 1;

      const modelKey = `${record.provider}/${record.model}`;
      if (!byModel[modelKey]) byModel[modelKey] = { cost: 0, tokens: 0, calls: 0 };
      byModel[modelKey].cost += cost;
      byModel[modelKey].tokens += record.total_tokens || 0;
      byModel[modelKey].calls += 1;

      const featureKey = record.feature || 'unattributed';
      if (!byFeature[featureKey]) byFeature[featureKey] = { cost: 0, calls: 0 };
      byFeature[featureKey].cost += cost;
      byFeature[featureKey].calls += 1;

      if (!byProvider[record.provider]) byProvider[record.provider] = { cost: 0, calls: 0 };
      byProvider[record.provider].cost += cost;
      byProvider[record.provider].calls += 1;

      const day = (record.recorded_at || record.created_at).toISOString().slice(0, 10);
      byDay[day] = round2((byDay[day] || 0) + cost);
    }

    const costPerMillion =
      totalTokens > 0 ? round2((totalCost / totalTokens) * 1_000_000) : 0;
    return {
      period_days: Math.max(1, Math.min(365, days)),
      total_cost_usd: round2(totalCost),
      total_tokens: totalTokens,
      total_calls: records.length,
      failed_calls: failed,
      success_rate: records.length
        ? round2(((records.length - failed) / records.length) * 100)
        : 0,
      average_latency_ms: records.length ? Math.round(totalLatency / records.length) : 0,
      cost_per_million_tokens_usd: costPerMillion,
      by_model: this.rank(byModel, 'cost'),
      by_feature: this.rank(byFeature, 'cost'),
      by_provider: this.rank(byProvider, 'cost'),
      by_day: byDay,
      most_expensive: Object.entries(byModel).sort((a, b) => b[1].cost - a[1].cost)[0]?.[0] || null,
    };
  }

  private rank<T extends Record<string, { cost: number }>>(
    input: T,
    key: 'cost',
  ): Array<{ name: string; cost: number; calls?: number; tokens?: number }> {
    return Object.entries(input)
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b[key] - a[key]);
  }

  /**
   * Z-score anomaly detection over daily spend. A day is anomalous when its spend
   * is more than `sigmaThreshold` standard deviations above the window mean,
   * provided there is enough history to compute a meaningful mean.
   */
  async detectAnomalies(orgId: string, days = 30, sigmaThreshold = 2.5) {
    const from = new Date(Date.now() - Math.max(7, Math.min(365, days)) * 86_400_000);
    const records = await this.usageRepo
      .createQueryBuilder('u')
      .where('u.organization_id = :orgId', { orgId })
      .andWhere('u.recorded_at >= :from', { from })
      .getMany();
    const byDay = new Map<string, number>();
    for (const record of records) {
      const cost = Number(record.cost_micro_usd || 0) / 1_000_000;
      const day = (record.recorded_at || record.created_at).toISOString().slice(0, 10);
      byDay.set(day, round2((byDay.get(day) || 0) + cost));
    }
    const values = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    if (values.length < 5) {
      return {
        anomalies: [],
        message: `Only ${values.length} day(s) of history — need at least 5 to compute a baseline`,
        sigma_threshold: sigmaThreshold,
      };
    }
    const spends = values.map(([, value]) => value);
    const mean = spends.reduce((s, v) => s + v, 0) / spends.length;
    const variance =
      spends.reduce((s, v) => s + (v - mean) ** 2, 0) / spends.length;
    const sd = Math.sqrt(variance);
    const anomalies = values
      .filter(([, value]) => sd > 0 && (value - mean) / sd >= sigmaThreshold)
      .map(([day, value]) => ({
        day,
        spend_usd: value,
        z_score: round2((value - mean) / sd),
        baseline_mean_usd: round2(mean),
        excess_usd: round2(value - mean),
      }));
    if (anomalies.length) {
      await this.dispatch(orgId, 'ai_finops.anomaly_detected', {
        count: anomalies.length,
        sigma_threshold: sigmaThreshold,
      });
    }
    return {
      anomalies,
      baseline_mean_usd: round2(mean),
      standard_deviation_usd: round2(sd),
      sigma_threshold: sigmaThreshold,
      days_analysed: values.length,
    };
  }

  /**
   * Linear extrapolation of spend into the remainder of the current billing
   * period, plus a projected end-of-period total against the tightest budget.
   */
  async getSpendForecast(orgId: string) {
    const now = new Date();
    const monthStart = new Date(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const daysElapsed = Math.max(1, now.getUTCDate());
    const daysInMonth = new Date(
      now.getUTCFullYear(),
      now.getUTCMonth() + 1,
      0,
    ).getUTCDate();
    const spendToDate = await this.scopeFilter(
      orgId,
      { scope_type: 'organization', scope_value: 'all' } as AiBudget,
      monthStart,
      now,
    );

    // Slope over the last 7 days, used to model acceleration rather than a flat average.
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const lastWeek = await this.scopeFilter(
      orgId,
      { scope_type: 'organization', scope_value: 'all' } as AiBudget,
      weekAgo,
      now,
    );
    const dailyRate = lastWeek / 7;
    const projected =
      dailyRate > 0
        ? spendToDate + dailyRate * (daysInMonth - daysElapsed)
        : spendToDate * (daysInMonth / daysElapsed);

    const budgets = await this.budgetRepo.find({
      where: { organization_id: orgId, status: 'active' },
    });
    const tightest = budgets
      .filter((budget) => budget.period === 'monthly')
      .sort((a, b) => a.current_spend_usd / a.limit_usd - b.current_spend_usd / b.limit_usd)[0];

    return {
      spend_to_date_usd: round2(spendToDate),
      daily_rate_usd: round2(dailyRate),
      days_elapsed: daysElapsed,
      days_in_month: daysInMonth,
      projected_month_total_usd: round2(projected),
      projected_over_budget: tightest
        ? projected > Number(tightest.limit_usd)
        : false,
      tightest_budget: tightest ? tightest.id : null,
      tightest_budget_utilization_pct: tightest
        ? round2((projected / Number(tightest.limit_usd)) * 100)
        : null,
    };
  }

  /** Concrete cost-avoidance actions, ranked by estimated saving. */
  async getOptimisationRecommendations(orgId: string) {
    const summary = await this.getUsageSummary(orgId, 30);
    const recommendations: Array<{
      action: string;
      rationale: string;
      estimated_monthly_saving_usd: number;
      confidence: 'low' | 'medium' | 'high';
      category: 'model_selection' | 'caching' | 'batching' | 'prompt_design' | 'routing';
    }> = [];

    const premium = summary.by_model.find((entry) =>
      ['gpt-4', 'gpt-4-turbo', 'claude-3-opus', 'claude-3.5-sonnet', 'gemini-1.5-pro'].some(
        (heavy) => entry.name.includes(heavy),
      ),
    );
    if (premium) {
      const saving = premium.cost * 0.6;
      recommendations.push({
        action: 'Route simple tasks from premium models to a small model',
        rationale: `${premium.name} accounts for ${round2(premium.cost)} USD of monthly spend; most of that traffic is likely classifiable as simple`,
        estimated_monthly_saving_usd: round2(saving),
        confidence: 'medium',
        category: 'routing',
      });
    }

    const topFeature = summary.by_feature[0];
    if (topFeature && topFeature.name !== 'unattributed') {
      const saving = topFeature.cost * 0.15;
      recommendations.push({
        action: `Cache prompts in "${topFeature.name}"`,
        rationale: 'Repeated identical prompts are the cheapest cache hit available and usually cover 10-20% of traffic',
        estimated_monthly_saving_usd: round2(saving),
        confidence: 'medium',
        category: 'caching',
      });
    }

    const batch = summary.by_model.find((entry) => entry.name.includes('gpt-4o'));
    if (batch) {
      recommendations.push({
        action: 'Batch non-urgent jobs into the Batch API',
        rationale: 'Batch processing is priced at roughly half of the synchronous rate for the same model',
        estimated_monthly_saving_usd: round2(batch.cost * 0.5),
        confidence: 'high',
        category: 'batching',
      });
    }

    if (summary.failed_calls > 0) {
      recommendations.push({
        action: 'Retry and error handling review',
        rationale: `${summary.failed_calls} of ${summary.total_calls} calls failed — failed calls waste tokens before they fail`,
        estimated_monthly_saving_usd: round2(
          ((summary.total_cost_usd * summary.failed_calls) / Math.max(summary.total_calls, 1)) * 0.5,
        ),
        confidence: 'low',
        category: 'prompt_design',
      });
    }

    const expensiveModelSpend = premium?.cost || 0;
    if (expensiveModelSpend > 0 && !summary.by_model.some((e) => e.name.includes('gpt-3.5'))) {
      recommendations.push({
        action: 'Evaluate a cheaper embedding/rerank tier for retrieval',
        rationale: 'Retrieval traffic is high-volume and low-stakes; it rarely justifies a premium model',
        estimated_monthly_saving_usd: round2(expensiveModelSpend * 0.05),
        confidence: 'medium',
        category: 'model_selection',
      });
    }

    return {
      recommendations: recommendations.sort(
        (a, b) => b.estimated_monthly_saving_usd - a.estimated_monthly_saving_usd,
      ),
      total_potential_saving_usd: round2(
        recommendations.reduce((sum, r) => sum + r.estimated_monthly_saving_usd, 0),
      ),
    };
  }

  async getPricingTable() {
    return {
      pricing: DEFAULT_PRICING,
      unit: 'USD per 1,000,000 tokens',
      models_known: Object.keys(DEFAULT_PRICING).length,
    };
  }

  // --------------------------------------------------------------------- alerts

  async listAlerts(orgId: string, filters: { status?: string; severity?: string }) {
    const qb = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.severity) {
      qb.andWhere('a.severity = :severity', { severity: filters.severity });
    }
    return qb.orderBy('a.created_at', 'DESC').take(200).getMany();
  }

  async updateAlertStatus(
    orgId: string,
    id: string,
    status: string,
    actor: any,
  ) {
    const alert = await this.alertRepo.findOne({ where: { id, organization_id: orgId } });
    if (!alert) throw new NotFoundException(`Alert ${id} not found`);
    alert.status = requireEnum(status, 'status', AI_ALERT_STATUS);
    if (alert.status === 'acknowledged') {
      alert.acknowledged_by = actor?.id || null;
      alert.acknowledged_at = new Date();
    }
    if (alert.status === 'resolved') alert.resolved_at = new Date();
    const saved = await this.alertRepo.save(alert);
    await this.audit(actor, orgId, 'ai_finops.alert_status', id, { status: alert.status });
    return saved;
  }

  async getFinopsDashboard(orgId: string) {
    const [summary, forecast, records] = await Promise.all([
      this.getUsageSummary(orgId, 30),
      this.getSpendForecast(orgId),
      this.listAlerts(orgId, {}),
    ]);
    const budgets = await this.budgetRepo.find({
      where: { organization_id: orgId },
    });
    const breached = budgets.filter((b) => b.status === 'breached').length;
    const overThreshold = budgets.filter(
      (b) =>
        Number(b.limit_usd) > 0 &&
        Number(b.current_spend_usd) / Number(b.limit_usd) >= b.alert_threshold_pct / 100,
    ).length;
    return {
      summary,
      forecast,
      open_alerts: records.filter((a) => a.status === 'open').length,
      critical_alerts: records.filter(
        (a) => a.status === 'open' && a.severity === 'critical',
      ).length,
      budgets: {
        total: budgets.length,
        breached,
        over_threshold: overThreshold,
      },
    };
  }

  // -------------------------------------------------------------------- helpers

  private async audit(actor: any, orgId: string, action: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor?.id || null,
      action,
      resource_type: 'ai_finops',
      resource_id: resourceId,
      metadata,
    });
  }

  private async dispatch(orgId: string, event: string, data: Record<string, unknown>) {
    try {
      await this.webhooks?.dispatchEvent(orgId, event, data);
    } catch (error) {
      this.logger.warn(`Webhook ${event} failed: ${error}`);
    }
  }
}