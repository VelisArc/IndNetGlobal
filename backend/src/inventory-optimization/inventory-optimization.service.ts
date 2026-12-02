import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  InventoryItem,
  InventoryMovement,
  Warehouse,
} from '../inventory/entities';
import {
  WarehouseLocation,
  WarehouseZone,
} from '../warehouse-management/entities';
import {
  InventoryOptimizationPolicy,
  ReorderRecommendation,
  StockoutRisk,
  EoqCalculation,
  INVENTORY_POLICY_TYPE,
  SAFETY_STOCK_METHOD,
  REORDER_STATUS,
} from './entities/index';

type Actor = { id?: string; user_id?: string; organization_id: string };

/** Real on-hand position for a SKU inside a tenant, resolved from the inventory ledger. */
interface StockPosition {
  on_hand: number;
  available: number;
  reserved: number;
  on_order: number;
  unit_cost: number;
  warehouse_id: string | null;
  daily_demand_rate: number;
  /** Number of days the demand rate was observed over. */
  demand_window_days: number;
}

@Injectable()
export class InventoryOptimizationService {
  constructor(
    @InjectRepository(InventoryOptimizationPolicy)
    private readonly policies: Repository<InventoryOptimizationPolicy>,
    @InjectRepository(ReorderRecommendation)
    private readonly recommendations: Repository<ReorderRecommendation>,
    @InjectRepository(StockoutRisk)
    private readonly risks: Repository<StockoutRisk>,
    @InjectRepository(EoqCalculation)
    private readonly eoq: Repository<EoqCalculation>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(orgId: string, topic: string, data: Record<string, unknown>): void {
    try {
      this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch {
      // Event delivery must never roll back an inventory operation.
    }
  }

  private async nextNumber(
    prefix: string,
    orgId: string,
    repo: Repository<any>,
    field: string,
  ): Promise<string> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const stamp = `${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}`;
    let sequence = (await repo.count({ where: { organization_id: orgId } })) + 1;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const number = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      const existing = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${field} = :number`, { number })
        .getOne();
      if (!existing) return number;
      sequence += 1;
    }
    throw new BadRequestException('Unable to allocate a unique document number');
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private providedUuid(value: unknown, field: string): boolean {
    if (value === undefined || value === null || value === '') return false;
    try {
      optionalUuid(value, field);
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------
  // Real stock resolution (tenant-scoped)
  // ---------------------------------------------------------------------

  /**
   * Resolve the warehouse that owns a warehouse-location, scoped to the tenant.
   * Returns null when the location does not belong to the organisation.
   */
  private async resolveLocationScope(
    orgId: string,
    locationId: string | null,
  ): Promise<{ warehouse_id: string; zone_code: string | null } | null> {
    if (!locationId) return null;
    const locationRepo = this.dataSource.getRepository(WarehouseLocation);
    const location = await locationRepo.findOne({
      where: { id: locationId },
      relations: { warehouse: true, zone: true },
    });
    if (!location) return null;
    const warehouse = location.warehouse;
    if (!warehouse || warehouse.organization_id !== orgId) return null;
    const zone = location.zone as WarehouseZone | undefined;
    return {
      warehouse_id: location.warehouse_id,
      zone_code: zone?.code ?? null,
    };
  }

  /**
   * Compute the real stock position for a SKU inside an organisation.
   *
   * Reads `inventory_items` (scoped through the owning warehouse) for on-hand /
   * available / reserved / on-order quantities and derives a daily demand rate
   * from actual outbound `inventory_movements` over the trailing window.
   */
  private async resolveStockPosition(
    orgId: string,
    sku: string,
    locationId: string | null,
    demandWindowDays = 30,
  ): Promise<StockPosition> {
    const itemRepo = this.dataSource.getRepository(InventoryItem);
    const warehouseRepo = this.dataSource.getRepository(Warehouse);
    const movementRepo = this.dataSource.getRepository(InventoryMovement);

    const scope = await this.resolveLocationScope(orgId, locationId);

    const qb = itemRepo
      .createQueryBuilder('item')
      .innerJoin(Warehouse, 'wh', 'wh.id = item.warehouse_id')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('item.sku = :sku', { sku })
      .andWhere('item.is_active = :active', { active: true });

    if (scope) {
      qb.andWhere('item.warehouse_id = :warehouseId', {
        warehouseId: scope.warehouse_id,
      });
      if (scope.zone_code) {
        qb.andWhere('(item.location_zone IS NULL OR item.location_zone = :zoneCode)', {
          zoneCode: scope.zone_code,
        });
      }
    }

    const items = await qb.getMany();

    let onHand = 0;
    let available = 0;
    let reserved = 0;
    let onOrder = 0;
    let weightedCost = 0;
    let weightedQty = 0;

    for (const item of items) {
      const qty = Number(item.quantity_on_hand ?? 0);
      onHand += qty;
      available += Number(item.quantity_available ?? 0);
      reserved += Number(item.quantity_reserved ?? 0);
      onOrder += Number(item.quantity_on_order ?? 0);
      const cost = Number(item.average_cost ?? item.unit_cost ?? 0);
      if (cost > 0 && qty > 0) {
        weightedCost += cost * qty;
        weightedQty += qty;
      }
    }

    // Derive demand from the movement ledger (outbound only).
    const since = new Date(Date.now() - demandWindowDays * 86_400_000);
    const movementQb = movementRepo
      .createQueryBuilder('mv')
      .innerJoin(Warehouse, 'wh', 'wh.id = mv.warehouse_id')
      .innerJoin(InventoryItem, 'item', 'item.id = mv.item_id')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('item.sku = :sku', { sku })
      .andWhere('mv.movement_type = :type', { type: 'out' })
      .andWhere('mv.created_at >= :since', { since });

    if (scope) {
      movementQb.andWhere('mv.warehouse_id = :warehouseId', {
        warehouseId: scope.warehouse_id,
      });
    }

    const movements = await movementQb.getMany();
    const outboundQty = movements.reduce(
      (sum, mv) => sum + Math.abs(Number(mv.quantity ?? 0)),
      0,
    );
    const observedDays = Math.max(
      1,
      Math.min(
        demandWindowDays,
        movements.length
          ? Math.ceil(
              (Date.now() -
                Math.min(...movements.map((mv) => new Date(mv.created_at).getTime()))) /
                86_400_000,
            )
          : demandWindowDays,
      ),
    );
    const dailyDemandRate = this.round2(outboundQty / observedDays);

    return {
      on_hand: this.round2(onHand),
      available: this.round2(available),
      reserved: this.round2(reserved),
      on_order: this.round2(onOrder),
      unit_cost: weightedQty > 0 ? this.round2(weightedCost / weightedQty) : 0,
      warehouse_id: scope?.warehouse_id ?? null,
      daily_demand_rate: dailyDemandRate,
      demand_window_days: observedDays,
    };
  }

  // ---------------------------------------------------------------------
  // Inventory policies
  // ---------------------------------------------------------------------

  async createPolicy(actor: Actor, body: any): Promise<InventoryOptimizationPolicy> {
    requireFields(body, ['sku', 'policy_type']);
    const existing = await this.policies.findOne({
      where: {
        organization_id: actor.organization_id,
        sku: body.sku,
        location_id: body.location_id || null,
      },
    });
    if (existing) throw new BadRequestException('A policy already exists for this SKU and location');

    const policy = this.policies.create({
      organization_id: actor.organization_id,
      sku: requireString(body.sku, 'sku', { required: true, max: 100 }),
      location_id: this.providedUuid(body.location_id, 'location_id') ? body.location_id : null,
      location_code: requireString(body.location_code ?? '', 'location_code', { max: 100 }),
      policy_type: requireEnum(body.policy_type, 'policy_type', INVENTORY_POLICY_TYPE),
      safety_stock_method: requireEnum(body.safety_stock_method ?? 'service_level', 'safety_stock_method', SAFETY_STOCK_METHOD),
      safety_stock_qty: this.round2(requireNumber(body.safety_stock_qty ?? 0, 'safety_stock_qty', { min: 0 })),
      reorder_point: this.round2(requireNumber(body.reorder_point ?? 0, 'reorder_point', { min: 0 })),
      reorder_quantity: this.round2(requireNumber(body.reorder_quantity ?? 0, 'reorder_quantity', { min: 0 })),
      max_stock_qty: this.round2(requireNumber(body.max_stock_qty ?? 0, 'max_stock_qty', { min: 0 })),
      review_period_days: requireNumber(body.review_period_days ?? 30, 'review_period_days', { min: 1, max: 365 }) ?? 30,
      lead_time_days: requireNumber(body.lead_time_days ?? 7, 'lead_time_days', { min: 1, max: 365 }) ?? 7,
      service_level: this.round2(requireNumber(body.service_level ?? 95, 'service_level', { min: 50, max: 99.99 })),
      demand_forecast: Array.isArray(body.demand_forecast) ? body.demand_forecast : [],
      last_calculated: new Date(),
      next_review_due: body.next_review_due ? new Date(body.next_review_due) : null,
      notes: requireString(body.notes ?? '', 'notes', { max: 2000 }),
      created_by: actor.id || actor.user_id || null,
    });
    const saved = await this.policies.save(policy);
    await this.writeAudit(actor, 'inv.policy.created', 'inv_policy', saved.id, {
      sku: saved.sku,
      policy_type: saved.policy_type,
    });
    this.emit(actor.organization_id, 'inv.policy.created', { id: saved.id, sku: saved.sku });
    return saved;
  }

  async listPolicies(orgId: string, filters: {
    sku?: string;
    policy_type?: string;
    location_id?: string;
  } = {}): Promise<InventoryOptimizationPolicy[]> {
    const qb = this.policies.createQueryBuilder('pol').where('pol.organization_id = :orgId', { orgId });
    if (filters.sku) qb.andWhere('pol.sku = :sku', { sku: filters.sku });
    if (filters.policy_type) qb.andWhere('pol.policy_type = :policyType', { policyType: filters.policy_type });
    if (filters.location_id) qb.andWhere('pol.location_id = :locationId', { locationId: filters.location_id });
    return qb.orderBy('pol.sku', 'ASC').addOrderBy('pol.location_code', 'ASC').getMany();
  }

  async getPolicy(orgId: string, id: string): Promise<InventoryOptimizationPolicy> {
    const policy = await this.policies.findOne({ where: { id, organization_id: orgId } });
    if (!policy) throw new NotFoundException('Inventory policy not found');
    return policy;
  }

  async updatePolicy(actor: Actor, id: string, body: any): Promise<InventoryOptimizationPolicy> {
    const policy = await this.getPolicy(actor.organization_id, id);
    const allowed: Array<keyof InventoryOptimizationPolicy> = [
      'safety_stock_qty', 'reorder_point', 'reorder_quantity', 'max_stock_qty',
      'review_period_days', 'lead_time_days', 'service_level', 'safety_stock_method',
      'policy_type', 'notes', 'next_review_due',
    ];
    for (const key of allowed) {
      if (body?.[key] === undefined) continue;
      (policy as any)[key] = body[key];
    }
    if (body.next_review_due) policy.next_review_due = new Date(body.next_review_due);
    const saved = await this.policies.save(policy);
    await this.writeAudit(actor, 'inv.policy.updated', 'inv_policy', saved.id, {});
    this.emit(actor.organization_id, 'inv.policy.updated', { id: saved.id });
    return saved;
  }

  async calculateSafetyStock(
    actor: Actor,
    sku: string,
    locationId: string | null,
    body: any,
  ): Promise<{
    safety_stock_qty: number;
    reorder_point: number;
    method: string;
    calculation: Record<string, unknown>;
  }> {
    const method = requireEnum(body.method ?? 'service_level', 'method', SAFETY_STOCK_METHOD);
    const avgDailyDemand = requireNumber(body.avg_daily_demand ?? 0, 'avg_daily_demand', { min: 0 });
    const demandStdDev = requireNumber(body.demand_std_dev ?? 0, 'demand_std_dev', { min: 0 });
    const leadTimeDays = requireNumber(body.lead_time_days ?? 7, 'lead_time_days', { min: 1 });
    const leadTimeStdDev = requireNumber(body.lead_time_std_dev ?? 0, 'lead_time_std_dev', { min: 0 });
    const serviceLevel = requireNumber(body.service_level ?? 95, 'service_level', { min: 50, max: 99.99 });

    // Z-score for service level (approximation for common values)
    const zScore = serviceLevel >= 99 ? 2.33 : serviceLevel >= 95 ? 1.65 : serviceLevel >= 90 ? 1.28 : 1.0;

    let safetyStockQty: number;
    let calculation: Record<string, unknown> = {};

    switch (method) {
      case 'fixed':
        safetyStockQty = this.round2(requireNumber(body.fixed_qty ?? 0, 'fixed_qty', { min: 0 }));
        calculation = { method: 'fixed', fixed_qty: safetyStockQty };
        break;
      case 'percentage_of_demand': {
        const pct = requireNumber(body.percentage ?? 20, 'percentage', { min: 0, max: 100 });
        safetyStockQty = this.round2(avgDailyDemand * leadTimeDays * (pct / 100));
        calculation = { method: 'percentage_of_demand', percentage: pct, avg_daily_demand: avgDailyDemand, lead_time_days: leadTimeDays };
        break;
      }
      case 'service_level': {
        // Safety stock = Z * sigma_demand * sqrt(lead_time)
        safetyStockQty = this.round2(zScore * demandStdDev * Math.sqrt(leadTimeDays));
        calculation = { method: 'service_level', z_score: zScore, demand_std_dev: demandStdDev, lead_time_days: leadTimeDays };
        break;
      }
      case 'demand_variability': {
        // Safety stock = Z * sqrt(lead_time * sigma_demand^2)
        safetyStockQty = this.round2(zScore * Math.sqrt(leadTimeDays * Math.pow(demandStdDev, 2)));
        calculation = { method: 'demand_variability', z_score: zScore, demand_std_dev: demandStdDev, lead_time_days: leadTimeDays };
        break;
      }
      case 'lead_time_variability': {
        // Safety stock = Z * avg_demand * sigma_lead_time
        safetyStockQty = this.round2(zScore * avgDailyDemand * leadTimeStdDev);
        calculation = { method: 'lead_time_variability', z_score: zScore, avg_daily_demand: avgDailyDemand, lead_time_std_dev: leadTimeStdDev };
        break;
      }
      case 'combined': {
        // Safety stock = Z * sqrt(lead_time * sigma_demand^2 + avg_demand^2 * sigma_lead_time^2)
        const variance = leadTimeDays * Math.pow(demandStdDev, 2) + Math.pow(avgDailyDemand, 2) * Math.pow(leadTimeStdDev, 2);
        safetyStockQty = this.round2(zScore * Math.sqrt(variance));
        calculation = { method: 'combined', z_score: zScore, variance };
        break;
      }
    }

    const reorderPoint = this.round2(avgDailyDemand * leadTimeDays + safetyStockQty);

    return { safety_stock_qty: safetyStockQty, reorder_point: reorderPoint, method, calculation };
  }

  async calculateEoq(
    actor: Actor,
    sku: string,
    locationId: string | null,
    body: any,
  ): Promise<{
    eoq_quantity: number;
    total_annual_cost: number;
    orders_per_year: number;
    time_between_orders_days: number;
    calculation: Record<string, unknown>;
  }> {
    const annualDemand = requireNumber(body.annual_demand, 'annual_demand', { required: true, min: 0 });
    const orderingCost = requireNumber(body.ordering_cost, 'ordering_cost', { required: true, min: 0 });
    const holdingCost = requireNumber(body.holding_cost_per_unit, 'holding_cost_per_unit', { required: true, min: 0 });
    const unitCost = requireNumber(body.unit_cost ?? 0, 'unit_cost', { min: 0 });

    // EOQ = sqrt(2 * D * S / H)
    const eoqQty = this.round2(Math.sqrt((2 * annualDemand * orderingCost) / holdingCost));
    const totalAnnualCost = this.round2(
      (annualDemand / eoqQty) * orderingCost + (eoqQty / 2) * holdingCost + annualDemand * unitCost,
    );
    const ordersPerYear = Math.round(annualDemand / eoqQty);
    const timeBetweenOrders = ordersPerYear > 0 ? Math.round(365 / ordersPerYear) : 365;

    const calculation = {
      method: 'eoq',
      annual_demand: annualDemand,
      ordering_cost: orderingCost,
      holding_cost_per_unit: holdingCost,
      unit_cost: unitCost,
      formula: 'sqrt(2 * D * S / H)',
    };

    // Save EOQ calculation
    const existing = await this.eoq.findOne({
      where: { organization_id: actor.organization_id, sku, location_id: locationId || null },
    });
    if (existing) {
      existing.annual_demand = annualDemand;
      existing.ordering_cost = orderingCost;
      existing.holding_cost_per_unit = holdingCost;
      existing.unit_cost = unitCost;
      existing.eoq_quantity = eoqQty;
      existing.total_annual_cost = totalAnnualCost;
      existing.number_of_orders_per_year = ordersPerYear;
      existing.time_between_orders_days = timeBetweenOrders;
      existing.last_calculated = new Date();
      await this.eoq.save(existing);
    } else {
      await this.eoq.save(
        this.eoq.create({
          organization_id: actor.organization_id,
          sku,
          location_id: locationId || null,
          location_code: requireString(body.location_code ?? '', 'location_code', { max: 100 }),
          annual_demand: annualDemand,
          ordering_cost: orderingCost,
          holding_cost_per_unit: holdingCost,
          unit_cost: unitCost,
          eoq_quantity: eoqQty,
          total_annual_cost: totalAnnualCost,
          number_of_orders_per_year: ordersPerYear,
          time_between_orders_days: timeBetweenOrders,
          last_calculated: new Date(),
        }),
      );
    }

    return {
      eoq_quantity: eoqQty,
      total_annual_cost: totalAnnualCost,
      orders_per_year: ordersPerYear,
      time_between_orders_days: timeBetweenOrders,
      calculation,
    };
  }

  async generateReorderRecommendations(orgId: string): Promise<{
    generated: number;
    recommendations: ReorderRecommendation[];
  }> {
    const allPolicies = await this.policies.find({ where: { organization_id: orgId } });
    const recommendations: ReorderRecommendation[] = [];

    for (const policy of allPolicies) {
      const stock = await this.resolveStockPosition(
        orgId,
        policy.sku,
        policy.location_id || null,
      );
      const currentStock = stock.available;
      const reorderPoint = Number(policy.reorder_point);

      if (currentStock <= reorderPoint) {
        const shortage = reorderPoint - currentStock;
        const recommendedQty = Math.max(Number(policy.reorder_quantity), shortage);
        const priority = currentStock === 0 ? 'critical' : currentStock < reorderPoint * 0.5 ? 'high' : currentStock < reorderPoint * 0.8 ? 'medium' : 'low';
        const reason = currentStock === 0
          ? 'Stock depleted - immediate reorder required'
          : `Stock below reorder point (${currentStock} <= ${reorderPoint})`;

        const rec = this.recommendations.create({
          organization_id: orgId,
          reorder_number: await this.nextNumber('ROR', orgId, this.recommendations, 'reorder_number'),
          sku: policy.sku,
          location_id: policy.location_id || null,
          location_code: policy.location_code,
          current_stock: currentStock,
          reorder_point: reorderPoint,
          recommended_qty: recommendedQty,
          estimated_cost: this.round2(recommendedQty * stock.unit_cost),
          priority,
          reason,
          supplier_id: null,
          supplier_name: '',
          lead_time_days: policy.lead_time_days,
          status: 'draft',
          created_by: null,
          notes: stock.unit_cost > 0
            ? `On hand ${stock.on_hand}, reserved ${stock.reserved}, on order ${stock.on_order}.`
            : `On hand ${stock.on_hand}, reserved ${stock.reserved}, on order ${stock.on_order}. Unit cost unavailable - estimated cost is zero.`,
        });
        recommendations.push(await this.recommendations.save(rec));
      }
    }

    await this.writeAudit(
      { id: null, organization_id: orgId } as Actor,
      'inv.reorder.recommendations_generated',
      'inv_reorder',
      orgId,
      { generated: recommendations.length },
    );
    this.emit(orgId, 'inv.reorder.recommendations_generated', { generated: recommendations.length });

    return { generated: recommendations.length, recommendations };
  }

  async listRecommendations(orgId: string, filters: {
    status?: string;
    priority?: string;
    sku?: string;
  } = {}): Promise<ReorderRecommendation[]> {
    const qb = this.recommendations.createQueryBuilder('rec').where('rec.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('rec.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('rec.priority = :priority', { priority: filters.priority });
    if (filters.sku) qb.andWhere('rec.sku = :sku', { sku: filters.sku });
    return qb.orderBy('rec.created_at', 'DESC').getMany();
  }

  async approveRecommendation(actor: Actor, id: string): Promise<ReorderRecommendation> {
    const rec = await this.recommendations.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!rec) throw new NotFoundException('Reorder recommendation not found');
    if (rec.status !== 'draft' && rec.status !== 'recommended') throw new BadRequestException('Only draft or recommended recommendations can be approved');
    rec.status = 'approved';
    rec.approved_by = actor.id || actor.user_id || null;
    rec.approved_at = new Date();
    const saved = await this.recommendations.save(rec);
    await this.writeAudit(actor, 'inv.reorder.approved', 'inv_reorder', saved.id, {});
    this.emit(actor.organization_id, 'inv.reorder.approved', { id: saved.id });
    return saved;
  }

  async calculateStockoutRisks(orgId: string): Promise<{
    identified: number;
    risks: StockoutRisk[];
  }> {
    const policies = await this.policies.find({ where: { organization_id: orgId } });
    const risks: StockoutRisk[] = [];

    for (const policy of policies) {
      const stock = await this.resolveStockPosition(
        orgId,
        policy.sku,
        policy.location_id || null,
      );
      const currentStock = stock.available;
      const dailyDemand = stock.daily_demand_rate;
      const daysUntilStockout = dailyDemand > 0 ? Math.floor(Number(currentStock) / dailyDemand) : 999;

      let riskLevel = 'low';
      let action = 'No action required';
      if (daysUntilStockout <= 0) {
        riskLevel = 'critical';
        action = 'Immediate reorder required - stockout imminent';
      } else if (daysUntilStockout <= 7) {
        riskLevel = 'high';
        action = 'Expedite reorder - stockout within 7 days';
      } else if (daysUntilStockout <= 30) {
        riskLevel = 'medium';
        action = 'Schedule reorder - stockout within 30 days';
      }

      const risk = this.risks.create({
        organization_id: orgId,
        sku: policy.sku,
        location_id: policy.location_id || null,
        location_code: policy.location_code,
        current_stock: currentStock,
        daily_demand_rate: dailyDemand,
        estimated_stockout_date: daysUntilStockout > 0 && daysUntilStockout < 999 ? new Date(Date.now() + daysUntilStockout * 86_400_000) : null,
        days_until_stockout: daysUntilStockout,
        risk_level: riskLevel,
        recommended_action: action,
      });
      risks.push(await this.risks.save(risk));
    }

    await this.writeAudit(
      { id: null, organization_id: orgId } as Actor,
      'inv.stockout.risks_calculated',
      'inv_stockout',
      orgId,
      { identified: risks.length },
    );
    this.emit(orgId, 'inv.stockout.risks_calculated', { identified: risks.length });

    return { identified: risks.length, risks };
  }

  async getSummary(orgId: string): Promise<Record<string, unknown>> {
    const [policies, recommendations, risks] = await Promise.all([
      this.policies.find({ where: { organization_id: orgId } }),
      this.recommendations.find({ where: { organization_id: orgId } }),
      this.risks.find({ where: { organization_id: orgId } }),
    ]);

    const criticalRisks = risks.filter((r) => r.risk_level === 'critical').length;
    const highRisks = risks.filter((r) => r.risk_level === 'high').length;
    const pendingRecommendations = recommendations.filter((r) => r.status === 'draft').length;
    const approvedRecommendations = recommendations.filter((r) => r.status === 'approved').length;

    return {
      total_policies: policies.length,
      policies_by_type: policies.reduce<Record<string, number>>((acc, p) => {
        acc[p.policy_type] = (acc[p.policy_type] || 0) + 1;
        return acc;
      }, {}),
      total_recommendations: recommendations.length,
      pending_recommendations: pendingRecommendations,
      approved_recommendations: approvedRecommendations,
      total_stockout_risks: risks.length,
      critical_stockout_risks: criticalRisks,
      high_stockout_risks: highRisks,
      estimated_reorder_value: this.round2(
        recommendations.reduce((sum, r) => sum + Number(r.estimated_cost), 0),
      ),
    };
  }
}
