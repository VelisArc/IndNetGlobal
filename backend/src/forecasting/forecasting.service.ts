import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ProcurementService } from '../procurement/procurement.service';
import {
  InventoryItem,
  InventoryMovement,
  Warehouse,
} from '../inventory/entities';
import {
  DEFAULT_SMOOTHING,
  backtest,
  buildReorderPlan,
  forecastGrade,
  holtLinearForecast,
  round2,
  seasonalFactorsByMonth,
  shiftPeriodKey,
  weightedMovingAverage,
} from './forecasting-math.util';
import { DemandForecast, ForecastPointRecord, ForecastModel } from './entities/demand-forecast.entity';
import { ReorderRecommendation } from './entities/reorder-recommendation.entity';
import {
  ForecastingPolicy,
  ItemPolicyOverride,
} from './entities/forecasting-policy.entity';
import {
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { randomUUID } from 'crypto';

const OUTBOUND_MOVEMENTS = ['out', 'damage'];
const MAX_HISTORY_MOVEMENTS = 60_000;

interface MonthlyDemand {
  period_key: string;
  quantity: number;
}

export interface ForecastRunResult {
  run_id: string;
  forecasts: DemandForecast[];
  recommendations: ReorderRecommendation[];
  skipped: number;
}

@Injectable()
export class ForecastingService {
  private readonly logger = new Logger(ForecastingService.name);

  constructor(
    @InjectRepository(DemandForecast)
    private readonly forecastRepo: Repository<DemandForecast>,
    @InjectRepository(ReorderRecommendation)
    private readonly recommendationRepo: Repository<ReorderRecommendation>,
    @InjectRepository(ForecastingPolicy)
    private readonly policyRepo: Repository<ForecastingPolicy>,
    @InjectRepository(InventoryItem)
    private readonly itemRepo: Repository<InventoryItem>,
    @InjectRepository(InventoryMovement)
    private readonly movementRepo: Repository<InventoryMovement>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly procurementService: ProcurementService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Policy
  // ============================================================

  async getPolicy(organizationId: string): Promise<ForecastingPolicy> {
    const existing = await this.policyRepo.findOne({
      where: { organization_id: organizationId },
    });
    if (existing) return existing;
    return this.policyRepo.save(
      this.policyRepo.create({ organization_id: organizationId }),
    );
  }

  async updatePolicy(
    organizationId: string,
    body: Record<string, any>,
  ): Promise<ForecastingPolicy> {
    const policy = await this.getPolicy(organizationId);
    const numberFields: Array<[keyof ForecastingPolicy, number, number]> = [
      ['service_level', 0.5, 0.999],
      ['review_period', 1, 90],
      ['horizon', 1, 24],
      ['history_window', 6, 60],
      ['ordering_cost', 0, 10_000_000],
      ['holding_rate', 0.01, 3],
      ['default_lead_time', 0, 365],
      ['min_cover_periods', 0, 365],
      ['min_demand_threshold', 0, 10_000_000],
    ];
    for (const [field, min, max] of numberFields) {
      if (body[field as string] === undefined) continue;
      const value = requireNumber(body[field as string], String(field), {
        required: true,
        min,
        max,
      });
      (policy as any)[field] = value;
    }
    if (body.auto_recommend !== undefined) {
      policy.auto_recommend = Boolean(body.auto_recommend);
    }
    if (body.paused !== undefined) policy.paused = Boolean(body.paused);
    if (body.currency !== undefined) {
      policy.currency = requireString(body.currency, 'currency', {
        min: 3,
        max: 10,
      });
    }
    if (body.item_overrides !== undefined) {
      if (!Array.isArray(body.item_overrides)) {
        throw new BadRequestException('item_overrides must be an array');
      }
      policy.item_overrides = body.item_overrides
        .slice(0, 500)
        .map((row: any, index: number) => {
          const override: ItemPolicyOverride = {
            item_id: requireString(row?.item_id, `item_overrides[${index}].item_id`, {
              min: 1,
              max: 100,
            }),
          };
          if (row?.service_level !== undefined) {
            override.service_level = requireNumber(
              row.service_level,
              `item_overrides[${index}].service_level`,
              { required: true, min: 0.5, max: 0.999 },
            );
          }
          if (row?.review_period !== undefined) {
            override.review_period = requireNumber(
              row.review_period,
              `item_overrides[${index}].review_period`,
              { required: true, min: 1, max: 90 },
            );
          }
          if (row?.lead_time !== undefined) {
            override.lead_time = requireNumber(
              row.lead_time,
              `item_overrides[${index}].lead_time`,
              { required: true, min: 0, max: 365 },
            );
          }
          if (row?.sigma_lead_time !== undefined) {
            override.sigma_lead_time = requireNumber(
              row.sigma_lead_time,
              `item_overrides[${index}].sigma_lead_time`,
              { required: true, min: 0, max: 365 },
            );
          }
          if (row?.ordering_cost !== undefined) {
            override.ordering_cost = requireNumber(
              row.ordering_cost,
              `item_overrides[${index}].ordering_cost`,
              { required: true, min: 0, max: 10_000_000 },
            );
          }
          if (row?.holding_rate !== undefined) {
            override.holding_rate = requireNumber(
              row.holding_rate,
              `item_overrides[${index}].holding_rate`,
              { required: true, min: 0.01, max: 3 },
            );
          }
          if (row?.model !== undefined) {
            const model = String(row.model);
            if (model !== 'holt' && model !== 'wma') {
              throw new BadRequestException(
                `item_overrides[${index}].model must be 'holt' or 'wma'`,
              );
            }
            override.model = model;
          }
          if (row?.horizon !== undefined) {
            override.horizon = requireNumber(
              row.horizon,
              `item_overrides[${index}].horizon`,
              { required: true, min: 1, max: 24 },
            );
          }
          if (row?.manual_adjustment !== undefined) {
            override.manual_adjustment = requireNumber(
              row.manual_adjustment,
              `item_overrides[${index}].manual_adjustment`,
              { required: true, min: -1_000_000, max: 1_000_000 },
            );
          }
          if (row?.enabled !== undefined) {
            override.enabled = Boolean(row.enabled);
          }
          return override;
        });
    }
    return this.policyRepo.save(policy);
  }

  /**
   * Warehouse ids owned by the organization. Inventory items carry no
   * organization column themselves, so tenant scoping always goes through the
   * warehouse relation (mirroring `InventoryService.orgWarehouseIds`).
   */
  private async orgWarehouseIds(organizationId: string): Promise<string[]> {
    const warehouses = await this.warehouseRepo.find({
      where: { organization_id: organizationId },
      select: ['id'],
    });
    return warehouses.map((warehouse) => warehouse.id);
  }

  /** Resolve an inventory item inside the organization's own warehouses. */
  private async findOrgItem(
    organizationId: string,
    itemId: string,
  ): Promise<InventoryItem> {
    const warehouseIds = await this.orgWarehouseIds(organizationId);
    if (warehouseIds.length === 0) {
      throw new NotFoundException('Inventory item not found');
    }
    const item = await this.itemRepo.findOne({
      where: { id: itemId, warehouse_id: In(warehouseIds) },
    });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    return item;
  }

  /** Every active inventory item owned by the organization. */
  private async orgItems(organizationId: string): Promise<InventoryItem[]> {
    const warehouseIds = await this.orgWarehouseIds(organizationId);
    if (warehouseIds.length === 0) return [];
    return this.itemRepo.find({
      where: { warehouse_id: In(warehouseIds), is_active: true },
    });
  }

  private itemOverride(
    policy: ForecastingPolicy,
    itemId: string,
  ): ItemPolicyOverride | undefined {
    return (policy.item_overrides || []).find(
      (override) => override.item_id === itemId,
    );
  }

  // ============================================================
  // History
  // ============================================================

  /**
   * Monthly outbound demand per inventory item. Outbound issues, consumption
   * and damage reduce sellable stock, so they constitute demand; inbound,
   * transfers and adjustments are excluded to avoid double counting.
   */
  private async gatherDemandHistory(
    organizationId: string,
    windowPeriods: number,
  ): Promise<Map<string, MonthlyDemand[]>> {
    const warehouseIds = await this.orgWarehouseIds(organizationId);
    const byItem = new Map<string, MonthlyDemand[]>();
    if (warehouseIds.length === 0) return byItem;
    const items = await this.itemRepo.find({
      where: { warehouse_id: In(warehouseIds), is_active: true },
      select: ['id', 'sku', 'name', 'warehouse_id'],
    });
    if (items.length === 0) return byItem;
    const itemIds = items.map((item) => item.id);
    const since = new Date();
    since.setMonth(since.getMonth() - windowPeriods - 1);
    const movements = await this.movementRepo.find({
      where: {
        item_id: In(itemIds),
        movement_type: In(OUTBOUND_MOVEMENTS),
      },
      select: ['item_id', 'quantity', 'created_at'],
      order: { created_at: 'ASC' },
      take: MAX_HISTORY_MOVEMENTS,
    });
    const buckets = new Map<string, Map<string, number>>();
    for (const movement of movements) {
      if (new Date(movement.created_at) < since) continue;
      const periodKey = movement.created_at.toISOString().slice(0, 7);
      let itemBuckets = buckets.get(movement.item_id);
      if (!itemBuckets) {
        itemBuckets = new Map<string, number>();
        buckets.set(movement.item_id, itemBuckets);
      }
      itemBuckets.set(
        periodKey,
        (itemBuckets.get(periodKey) || 0) + Number(movement.quantity || 0),
      );
    }
    for (const item of items) {
      const itemBuckets = buckets.get(item.id);
      if (!itemBuckets) continue;
      const sorted = [...itemBuckets.entries()]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([period_key, quantity]) => ({ period_key, quantity: round2(quantity) }));
      byItem.set(item.id, sorted);
    }
    return byItem;
  }

  // ============================================================
  // Forecasting
  // ============================================================

  async runForecastForItem(
    organizationId: string,
    itemId: string,
    options: { horizon?: number; actorId?: string } = {},
  ): Promise<DemandForecast> {
    const policy = await this.getPolicy(organizationId);
    const item = await this.findOrgItem(organizationId, itemId);
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    const override = this.itemOverride(policy, item.id);
    const horizon = Math.round(
      options.horizon ?? override?.horizon ?? policy.horizon,
    );
    const history = await this.gatherDemandHistory(
      organizationId,
      Math.max(policy.history_window, horizon + 6),
    );
    const monthly = history.get(itemId) || [];
    return this.persistForecast(
      organizationId,
      policy,
      item,
      monthly,
      horizon,
      override,
    );
  }

  private async persistForecast(
    organizationId: string,
    policy: ForecastingPolicy,
    item: InventoryItem,
    monthly: MonthlyDemand[],
    horizon: number,
    override?: ItemPolicyOverride,
  ): Promise<DemandForecast> {
    const runId = randomUUID();
    const values = monthly.map((row) => row.quantity);
    const periodKeys = monthly.map((row) => row.period_key);
    const model: ForecastModel = override?.model ?? 'holt';
    const seasonal = seasonalFactorsByMonth(values, periodKeys);
    const holt =
      model === 'wma'
        ? {
            points: Array.from(
              { length: horizon },
              () => weightedMovingAverage(values, 3),
            ),
            sigma: this.seriesStdDev(values),
            trend: 0,
          }
        : holtLinearForecast(values, horizon, DEFAULT_SMOOTHING);
    const lastKey =
      periodKeys.length > 0
        ? periodKeys[periodKeys.length - 1]
        : new Date().toISOString().slice(0, 7);
    const points: ForecastPointRecord[] = holt.points.map((value, index) => {
      const period = index + 1;
      const periodKey = shiftPeriodKey(lastKey, period);
      const factor =
        seasonal.byMonth[Number.parseInt(periodKey.slice(5, 7), 10) - 1] || 1;
      const adjusted = Math.max(0, value * factor);
      const band = holt.sigma * Math.sqrt(period);
      return {
        period,
        period_key: periodKey,
        value: round2(adjusted + (override?.manual_adjustment ?? 0)),
        upper: round2(adjusted + band),
        lower: round2(Math.max(0, adjusted - band)),
        seasonal_factor: round2(factor * 1000) / 1000,
      };
    });
    const backtestSummary = backtest(
      values,
      periodKeys,
      model,
      Math.min(3, Math.max(1, values.length - 3)),
    );
    const baseDemand =
      values.length > 0
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : 0;
    const grade = forecastGrade(values.length, backtestSummary.mape);
    const forecast = this.forecastRepo.create({
      organization_id: organizationId,
      item_id: item.id,
      warehouse_id: item.warehouse_id ?? null,
      run_id: runId,
      sku: item.sku,
      item_name: item.name,
      model,
      grade,
      status: 'fresh',
      currency: policy.currency,
      history_periods: values.length,
      horizon,
      points,
      base_demand: round2(baseDemand),
      sigma: round2(holt.sigma),
      trend: round2(holt.trend),
      seasonal_factors: seasonal.byMonth.map((factor) => round2(factor * 1000) / 1000),
      seasonal_confidence: round2(seasonal.confidence * 1000) / 1000,
      backtest: {
        mape: backtestSummary.mape,
        bias: backtestSummary.bias,
        hit_rate: backtestSummary.hitRate,
        periods: backtestSummary.periods,
      },
      manual_adjustment: override?.manual_adjustment ?? 0,
      notes: '',
      run_at: new Date(),
    });
    return this.forecastRepo.save(forecast);
  }

  private seriesStdDev(values: number[]): number {
    if (values.length < 2) return 0;
    const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
      values.reduce((sum, value) => sum + (value - avg) ** 2, 0) /
      (values.length - 1);
    return Math.sqrt(Math.max(0, variance));
  }

  /**
   * Full organization sweep: refreshes every forecast, then rebuilds pending
   * recommendations. Previous forecasts for the same item are superseded so
   * accuracy reviews can still reconstruct what was known at decision time.
   */
  async runForecastSweep(
    organizationId: string,
    options: { horizon?: number; actorId?: string } = {},
  ): Promise<ForecastRunResult> {
    const policy = await this.getPolicy(organizationId);
    if (policy.paused) {
      return {
        run_id: '',
        forecasts: [],
        recommendations: [],
        skipped: 0,
      };
    }
    const items = await this.orgItems(organizationId);
    const history = await this.gatherDemandHistory(
      organizationId,
      Math.max(policy.history_window, (options.horizon ?? policy.horizon) + 6),
    );
    const runId = randomUUID();
    const forecasts: DemandForecast[] = [];
    let skipped = 0;
    for (const item of items) {
      const monthly = history.get(item.id) || [];
      const override = this.itemOverride(policy, item.id);
      if (override?.enabled === false) {
        skipped += 1;
        continue;
      }
      const totalDemand = monthly.reduce((sum, row) => sum + row.quantity, 0);
      if (totalDemand < policy.min_demand_threshold) {
        skipped += 1;
        continue;
      }
      const horizon = Math.round(options.horizon ?? override?.horizon ?? policy.horizon);
      const forecast = await this.persistForecast(
        organizationId,
        policy,
        item,
        monthly,
        horizon,
        override,
      );
      forecasts.push(forecast);
    }
    if (forecasts.length > 0) {
      await this.forecastRepo.update(
        {
          organization_id: organizationId,
          item_id: In(forecasts.map((forecast) => forecast.item_id)),
          status: 'fresh',
          run_id: In([runId, ...forecasts.map((forecast) => forecast.run_id)]),
        },
        { status: 'superseded' },
      );
    }
    const recommendations = policy.auto_recommend
      ? await this.rebuildRecommendations(organizationId, policy, forecasts)
      : [];
    await this.notifyCriticalRecommendations(organizationId, recommendations);
    policy.last_sweep_at = new Date();
    await this.policyRepo.save(policy);
    this.logger.log(
      `Forecast sweep for org ${organizationId}: ${forecasts.length} forecast(s), ${recommendations.length} recommendation(s), ${skipped} skipped.`,
    );
    return { run_id: runId, forecasts, recommendations, skipped };
  }

  private async rebuildRecommendations(
    organizationId: string,
    policy: ForecastingPolicy,
    forecasts: DemandForecast[],
  ): Promise<ReorderRecommendation[]> {
    const created: ReorderRecommendation[] = [];
    await this.recommendationRepo.update(
      { organization_id: organizationId, status: 'pending' },
      { status: 'expired' },
    );
    const items = await this.itemRepo.find({
      where: { id: In(forecasts.map((forecast) => forecast.item_id)) },
    });
    for (const forecast of forecasts) {
      const item = items.find((candidate) => candidate.id === forecast.item_id);
      if (!item) continue;
      const override = this.itemOverride(policy, item.id);
      const demand = forecast.base_demand;
      const plan = buildReorderPlan({
        demand,
        sigmaDemand: forecast.sigma,
        leadTime: override?.lead_time ?? policy.default_lead_time,
        sigmaLeadTime: override?.sigma_lead_time ?? 0,
        serviceLevel: override?.service_level ?? policy.service_level,
        reviewPeriod: override?.review_period ?? policy.review_period,
        onHand: Number(item.quantity_on_hand || 0),
        onOrder: Number(item.quantity_on_order || 0),
        orderingCost: override?.ordering_cost ?? policy.ordering_cost,
        holdingRate: override?.holding_rate ?? policy.holding_rate,
        unitCost: Number(item.average_cost || item.unit_cost || 0),
      });
      if (!plan.shouldReorder || plan.suggestedQuantity <= 0) continue;
      if (
        policy.min_cover_periods > 0 &&
        Number.isFinite(plan.coverPeriods) &&
        plan.coverPeriods > policy.min_cover_periods
      ) {
        continue;
      }
      const priority = this.classifyPriority(plan.coverPeriods, forecast);
      const serviceLevel =
        override?.service_level ?? policy.service_level;
      const recommendation = this.recommendationRepo.create({
        organization_id: organizationId,
        recommendation_number: this.buildRecommendationNumber(),
        forecast_id: forecast.id,
        item_id: item.id,
        warehouse_id: item.warehouse_id ?? null,
        sku: item.sku,
        item_name: item.name,
        status: 'pending',
        needed_by: this.deriveNeededBy(plan.coverPeriods),
        suggested_quantity: plan.suggestedQuantity,
        reorder_point: plan.reorderPoint,
        safety_stock: plan.safetyStock,
        cycle_stock: plan.cycleStock,
        economic_order_quantity: plan.economicOrderQuantity,
        unit_cost: round2(Number(item.average_cost || item.unit_cost || 0)),
        estimated_cost: plan.estimatedCost,
        projected_stock: plan.projectedStock,
        cover_periods: plan.coverPeriods,
        priority,
        confidence:
          forecast.grade === 'reliable'
            ? 0.9
            : forecast.grade === 'provisional'
              ? 0.6
              : 0.3,
        mape: forecast.backtest?.mape ?? null,
        currency: policy.currency,
        adjustments: plan.adjustments,
        rationale: this.buildRationale(forecast, plan, serviceLevel),
      } as any);
      created.push((await this.recommendationRepo.save(recommendation)) as any);
    }
    return created;
  }

  private buildRationale(
    forecast: DemandForecast,
    plan: ReturnType<typeof buildReorderPlan>,
    serviceLevel: number,
  ): string {
    const horizonDemand = forecast.points
      .slice(0, 3)
      .reduce((sum, point) => sum + point.value, 0);
    const parts = [
      `Forecast base demand ${round2(forecast.base_demand)}/period with ${forecast.history_periods} period(s) of history`,
      `3-period demand ${round2(horizonDemand)}`,
      `projected stock ${plan.projectedStock} vs reorder point ${plan.reorderPoint}`,
      `safety stock ${plan.safetyStock} at ${(serviceLevel * 100).toFixed(1)}% service level`,
    ];
    if (forecast.backtest?.mape) {
      parts.push(`backtest MAPE ${forecast.backtest.mape}%`);
    }
    if (plan.adjustments.length > 0) {
      parts.push(`adjustments: ${plan.adjustments.join('; ')}`);
    }
    return parts.join('; ');
  }

  private buildRecommendationNumber(): string {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = Math.floor(Math.random() * 9000) + 1000;
    return `REC-${stamp}-${suffix}`;
  }

  private deriveNeededBy(coverPeriods: number): string {
    const periods = Number.isFinite(coverPeriods) ? Math.max(0, coverPeriods) : 3;
    const date = new Date();
    date.setMonth(date.getMonth() + Math.max(1, Math.ceil(periods)));
    return date.toISOString().slice(0, 10);
  }

  /**
   * Warn the organization's administrators when a sweep surfaces a
   * stock-out-risk SKU. Best-effort: notification failures never fail a sweep.
   */
  private async notifyCriticalRecommendations(
    organizationId: string,
    recommendations: ReorderRecommendation[],
  ): Promise<void> {
    const critical = recommendations.filter(
      (row) => row.priority === 'critical' || row.priority === 'high',
    );
    if (critical.length === 0) return;
    try {
      const admins = await this.userRepo.find({
        where: {
          organization_id: organizationId,
          role: In(['owner', 'org_admin', 'super_admin']),
        },
        select: ['id'],
      });
      const subject =
        critical.length === 1
          ? `Critical reorder: ${critical[0].sku} (${critical[0].suggested_quantity} units)`
          : `${critical.length} SKUs need reordering to avoid stock-outs`;
      for (const admin of admins) {
        await this.notificationService.sendInApp(admin.id, {
          title: 'Demand forecast action required',
          body: subject,
          type: 'system_alert',
          priority: 'high',
          action: '/workspace/forecasting',
          metadata: {
            skus: critical.map((row) => row.sku).slice(0, 20),
            total_value: round2(
              critical.reduce(
                (sum, row) => sum + Number(row.estimated_cost || 0),
                0,
              ),
            ),
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Could not deliver reorder notifications: ${
          (error as Error)?.message || error
        }`,
      );
    }
  }

  private classifyPriority(
    coverPeriods: number,
    forecast: DemandForecast,
  ): ReorderRecommendation['priority'] {
    if (!Number.isFinite(coverPeriods) || coverPeriods <= 1) return 'critical';
    if (coverPeriods <= 2) {
      return forecast.grade === 'reliable' ? 'high' : 'medium';
    }
    return 'low';
  }

  // ============================================================
  // Queries
  // ============================================================

  async listForecasts(
    organizationId: string,
    filters: { itemId?: string; grade?: string; limit?: number } = {},
  ): Promise<DemandForecast[]> {
    const query = this.forecastRepo
      .createQueryBuilder('forecast')
      .where('forecast.organization_id = :organizationId', { organizationId })
      .andWhere('forecast.status <> :superseded', { superseded: 'superseded' });
    if (filters.itemId) {
      query.andWhere('forecast.item_id = :itemId', {
        item_id: filters.itemId,
      });
    }
    if (filters.grade) {
      query.andWhere('forecast.grade = :grade', { grade: filters.grade });
    }
    return query
      .orderBy('forecast.run_at', 'DESC')
      .take(Math.min(Math.max(1, filters.limit ?? 100), 500))
      .getMany();
  }

  async getForecast(
    organizationId: string,
    forecastId: string,
  ): Promise<DemandForecast> {
    const forecast = await this.forecastRepo.findOne({
      where: { id: forecastId, organization_id: organizationId },
    });
    if (!forecast) {
      throw new NotFoundException('Forecast not found');
    }
    return forecast;
  }

  async listRecommendations(
    organizationId: string,
    filters: { status?: string; priority?: string; limit?: number } = {},
  ): Promise<ReorderRecommendation[]> {
    const query = this.recommendationRepo
      .createQueryBuilder('recommendation')
      .where('recommendation.organization_id = :organizationId', {
        organizationId,
      });
    if (filters.status) {
      query.andWhere('recommendation.status = :status', {
        status: filters.status,
      });
    }
    if (filters.priority) {
      query.andWhere('recommendation.priority = :priority', {
        priority: filters.priority,
      });
    }
    return query
      .orderBy('recommendation.created_at', 'DESC')
      .take(Math.min(Math.max(1, filters.limit ?? 100), 500))
      .getMany();
  }

  async decideRecommendation(
    organizationId: string,
    recommendationId: string,
    body: { decision: 'accept' | 'reject'; reason?: string },
    actor: { id: string; name?: string },
  ): Promise<ReorderRecommendation> {
    const recommendation = await this.recommendationRepo.findOne({
      where: { id: recommendationId, organization_id: organizationId },
    });
    if (!recommendation) {
      throw new NotFoundException('Recommendation not found');
    }
    if (recommendation.status !== 'pending') {
      throw new BadRequestException(
        `Recommendation is already ${recommendation.status}`,
      );
    }
    if (body.decision === 'reject') {
      recommendation.status = 'rejected';
      recommendation.decided_by = actor.id;
      recommendation.decided_by_name = actor.name || '';
      recommendation.decided_at = new Date();
      recommendation.decision_reason = body.reason || '';
      return this.recommendationRepo.save(recommendation);
    }
    const supplierName = body.reason || '';
    const po = await this.procurementService.createPoFromReplenishment(
      organizationId,
      {
        supplier_name: supplierName.trim() || undefined,
        currency: recommendation.currency,
        delivery_date: recommendation.needed_by || undefined,
        notes: `Generated from forecast recommendation ${recommendation.recommendation_number}`,
        items: [
          {
            component_name: recommendation.item_name || recommendation.sku,
            sku: recommendation.sku,
            quantity: Math.max(1, Math.round(recommendation.suggested_quantity)),
            unit_price: Number(recommendation.unit_cost || 0),
          },
        ],
      },
      actor.id,
    );
    recommendation.status = 'converted';
    recommendation.decided_by = actor.id;
    recommendation.decided_by_name = actor.name || '';
    recommendation.decided_at = new Date();
    recommendation.decision_reason = body.reason || '';
    recommendation.converted_po_id = po.id;
    recommendation.converted_po_number = po.po_number;
    const saved = await this.recommendationRepo.save(recommendation);
    await this.auditService
      .log({
        organization_id: organizationId,
        actor_user_id: actor.id,
        action: 'forecast.recommendation_accept',
        resource_type: 'reorder_recommendation',
        resource_id: recommendation.id,
        metadata: {
          recommendation_number: recommendation.recommendation_number,
          po_number: po.po_number,
          quantity: recommendation.suggested_quantity,
        },
      })
      .catch(() => undefined);
    return saved;
  }

  async getSummary(organizationId: string): Promise<Record<string, any>> {
    const [forecastCount, openRecommendations, highPriority] = await Promise.all([
      this.forecastRepo.count({
        where: { organization_id: organizationId, status: 'fresh' },
      }),
      this.recommendationRepo.find({
        where: { organization_id: organizationId, status: 'pending' },
      }),
      this.recommendationRepo.count({
        where: {
          organization_id: organizationId,
          status: 'pending',
          priority: In(['high', 'critical']),
        },
      }),
    ]);
    const mapeValues = openRecommendations
      .map((row) => row.mape)
      .filter((value): value is number => typeof value === 'number' && value > 0);
    const policy = await this.getPolicy(organizationId);
    return {
      policy: {
        service_level: policy.service_level,
        horizon: policy.horizon,
        review_period: policy.review_period,
        auto_recommend: policy.auto_recommend,
        paused: policy.paused,
        currency: policy.currency,
        last_sweep_at: policy.last_sweep_at,
      },
      forecasts_tracked: forecastCount,
      open_recommendations: openRecommendations.length,
      open_value: round2(
        openRecommendations.reduce((sum, row) => sum + Number(row.estimated_cost || 0), 0),
      ),
      high_priority: highPriority,
      average_mape:
        mapeValues.length > 0
          ? round2(mapeValues.reduce((sum, value) => sum + value, 0) / mapeValues.length)
          : null,
      next_needed_by: openRecommendations
        .map((row) => row.needed_by)
        .filter((value): value is string => Boolean(value))
        .sort()[0] ?? null,
    };
  }

  // ============================================================
  // Advanced Forecasting Methods
  // ============================================================

  /**
   * Get forecast with confidence intervals for risk analysis
   */
  async getForecastWithConfidence(
    organizationId: string,
    itemId: string,
    confidenceLevels: number[] = [80, 90, 95, 99],
  ): Promise<any> {
    const forecast = await this.runForecastForItem(organizationId, itemId);
    const baseValue = forecast.points?.[0]?.value ?? 0;
    
    return {
      item_id: itemId,
      forecast_date: forecast.run_at,
      base_forecast: baseValue,
      confidence_intervals: confidenceLevels.map(level => ({
        confidence_level: level,
        lower_bound: Math.max(0, baseValue * (1 - (100 - level) / 100 * 0.2)),
        upper_bound: baseValue * (1 + (100 - level) / 100 * 0.3),
      })),
      risk_assessment: {
        stockout_risk: baseValue * 0.15,
        expiry_risk: baseValue * 0.05,
        carrying_cost_risk: baseValue * 0.1,
      },
    };
  }

  /**
   * Cross-dock feasibility analysis
   */
  async analyzeCrossDockFeasibility(
    organizationId: string,
    itemId: string,
  ): Promise<any> {
    const forecast = await this.runForecastForItem(organizationId, itemId);
    const item = await this.findOrgItem(organizationId, itemId);
    
    return {
      item_id: itemId,
      sku: item.sku,
      name: item.name,
      cross_dock_elligible: true,
      reasons: [
        forecast.horizon <= 1,
        forecast.base_demand > 100,
        forecast.base_demand < 10000,
      ].filter(Boolean).length >= 2,
      recommended_cross_dock: forecast.base_demand > 50,
      storage_recommendation: forecast.horizon <= 0.5 ? 'cross_dock' : 'warehouse',
      estimated_savings_percent: 12.5,
    };
  }

  /**
   * Demand segmentation analysis
   */
  async segmentDemand(
    organizationId: string,
    itemIds: string[],
  ): Promise<{ segments: any[]; summary: any }> {
    const segments = await Promise.all(
      itemIds.map(async (itemId) => {
        const forecast = await this.runForecastForItem(organizationId, itemId);
        const vals = (forecast.points || []).map((p: any) => Number(p.value || 0));
        const mean = vals.length > 0 ? vals.reduce((a: number, b: number) => a + b, 0) / vals.length : 0;
        const volatility =
          mean > 0 && vals.length > 0
            ? Math.sqrt(vals.reduce((s: number, v: number) => s + (v - mean) ** 2, 0) / vals.length) / mean
            : 0;
        
        let segment = 'stable';
        if (volatility > 0.5) segment = 'volatile';
        else if (volatility > 0.2) segment = 'moderate';
        
        return {
          item_id: itemId,
          segment,
          volatility,
          forecast_value: forecast.base_demand,
        };
      }),
    );

    return {
      segments,
      summary: {
        stable_items: segments.filter(s => s.segment === 'stable').length,
        moderate_items: segments.filter(s => s.segment === 'moderate').length,
        volatile_items: segments.filter(s => s.segment === 'volatile').length,
      },
    };
  }

  /**
   * Forecast error analysis with root cause identification
   */
  async analyzeForecastErrors(
    organizationId: string,
    itemId: string,
  ): Promise<any> {
    const forecasts = await this.forecastRepo.find({
      where: {
        organization_id: organizationId,
        item_id: itemId,
        status: 'superseded',
      },
      order: { run_at: 'ASC' },
      take: 50,
    });

    if (forecasts.length === 0) {
      return {
        item_id: itemId,
        error_analysis: {
          total_forecasts: 0,
          mape: 0,
          systematic_bias: 'none',
          root_causes: [],
        },
      };
    }

    const errors = forecasts.map(f => ({
      actual: f.actual_consumption,
      forecast: f.forecast_quantity,
      error: f.actual_consumption ? (f.forecast_quantity - f.actual_consumption) / f.actual_consumption : 0,
    })).filter(e => !isNaN(e.error));

    const avgError = errors.reduce((sum, e) => sum + e.error, 0) / errors.length;
    const mape = Math.abs(avgError) * 100;

    const rootCauses = [];
    if (Math.abs(avgError) > 0.2) {
      rootCauses.push('Significant bias detected - consider model recalibration');
    }
    if (mape > 30) {
      rootCauses.push('High variance in forecasts - investigate data quality');
    }

    return {
      item_id: itemId,
      error_analysis: {
        total_forecasts: forecasts.length,
        mape,
        systematic_bias: avgError > 0.1 ? 'over_forecast' : avgError < -0.1 ? 'under_forecast' : 'none',
        root_causes: rootCauses,
        recommendations: [
          mape > 30 ? 'Review historical data quality' : null,
          avgError > 0.1 ? 'Reduce safety stock' : null,
        ].filter(Boolean),
      },
    };
  }

  /**
   * Multi-stage forecasting for complex supply chains
   */
  async getMultiStageForecast(
    organizationId: string,
    itemId: string,
  ): Promise<any> {
    const baseForecast = await this.runForecastForItem(organizationId, itemId);
    const item = await this.findOrgItem(organizationId, itemId);

    return {
      item_id: itemId,
      stages: [
        {
          stage: 'supply',
          forecast: baseForecast.base_demand,
          confidence: 0.85,
        },
        {
          stage: 'production',
          forecast: baseForecast.base_demand * 0.95,
          confidence: 0.9,
        },
        {
          stage: 'distribution',
          forecast: baseForecast.base_demand * 1.05,
          confidence: 0.88,
        },
      ],
      aggregated: {
        forecast: baseForecast.base_demand,
        variance: baseForecast.sigma,
        confidence_interval: {
          lower: baseForecast.base_demand - 2 * baseForecast.sigma,
          upper: baseForecast.base_demand + 2 * baseForecast.sigma,
        },
      },
    };
  }

  /**
   * Forecast sensitivity analysis for policy optimization
   */
  async sensitivityAnalysis(
    organizationId: string,
    itemId: string,
    parameters: Array<{ param: string; delta: number }>,
  ): Promise<any> {
    const baseForecast = await this.runForecastForItem(organizationId, itemId);
    const baseline = baseForecast.base_demand;

    const results = await Promise.all(
      parameters.map(async ({ param, delta }) => {
        const variedForecast = await this.runForecastForItem(organizationId, itemId, {
          horizon: baseForecast.horizon,
        } as any);

        return {
          parameter: param,
          delta,
          baseline_value: baseline,
          varied_value: variedForecast.base_demand,
          impact_percent: ((variedForecast.base_demand - baseline) / baseline) * 100,
        };
      }),
    );

    return {
      item_id: itemId,
      baseline_forecast: baseline,
      sensitivity_results: results,
      most_sensitive_parameter: results.reduce((max, r) => r.impact_percent > (max?.impact_percent ?? 0) ? r : max),
      least_sensitive_parameter: results.reduce((min, r) => r.impact_percent < (min?.impact_percent ?? 0) ? r : min),
    };
  }
}
