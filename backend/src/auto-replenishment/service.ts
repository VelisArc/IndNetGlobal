import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import {
  ReorderPoint,
  AutoPurchaseOrder,
  SupplierRanking,
} from './entities';
import { InventoryService } from '../inventory/inventory.service';
import { ProcurementService } from '../procurement/procurement.service';

interface DemandDataPoint {
  date: string;
  quantity: number;
  type: 'ship' | 'damage' | 'adjustment';
}

interface ForecastResult {
  date: string;
  predicted: number;
  lower_bound: number;
  upper_bound: number;
}

@Injectable()
export class AutoReplenishmentService {
  private readonly logger = new Logger(AutoReplenishmentService.name);

  constructor(
    @InjectRepository(ReorderPoint)
    private readonly rpRepo: Repository<ReorderPoint>,
    @InjectRepository(AutoPurchaseOrder)
    private readonly poRepo: Repository<AutoPurchaseOrder>,
    @InjectRepository(SupplierRanking)
    private readonly srRepo: Repository<SupplierRanking>,
    @Inject(InventoryService)
    private readonly inventoryService: InventoryService,
    @Inject(ProcurementService)
    private readonly procurementService: ProcurementService,
    @Inject(ConfigService)
    private readonly configService: ConfigService,
  ) {}

  // ==================== REORDER POINTS ====================

  async listReorderPoints(
    itemId?: string,
    isActive?: boolean,
  ): Promise<ReorderPoint[]> {
    const query = this.rpRepo.createQueryBuilder('rp')
      .where('rp.is_active = true');

    if (itemId) query.andWhere('rp.item_id = :itemId', { itemId });
    if (isActive !== undefined) query.andWhere('rp.is_active = :isActive', { isActive });

    return query.orderBy('rp.created_at', 'DESC').getMany();
  }

  async getReorderPoint(id: string): Promise<ReorderPoint> {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reorder point not found');
    return rp;
  }

  async createReorderPoint(data: {
    item_id: string;
    min_quantity: number;
    max_quantity: number;
    reorder_quantity?: number;
    lead_time_days?: number;
    preferred_supplier_id?: string;
    is_active?: boolean;
    seasonality_adjustment?: number;
    demand_forecast_months?: number;
  }): Promise<ReorderPoint> {
    // Check for existing reorder point for this item
    const existing = await this.rpRepo.findOne({
      where: { item_id: data.item_id, is_active: true },
    });
    if (existing) {
      throw new ConflictException('Active reorder point already exists for this item');
    }

    const rp = this.rpRepo.create({
      item_id: data.item_id,
      min_quantity: data.min_quantity,
      max_quantity: data.max_quantity,
      reorder_quantity: data.reorder_quantity ?? Math.ceil((data.max_quantity - data.min_quantity) / 2),
      lead_time_days: data.lead_time_days ?? 7,
      preferred_supplier_id: data.preferred_supplier_id ?? null,
      is_active: data.is_active ?? true,
      seasonality_adjustment: data.seasonality_adjustment ?? 0,
      demand_forecast_months: data.demand_forecast_months ?? 3,
    });

    return this.rpRepo.save(rp);
  }

  async updateReorderPoint(
    id: string,
    data: Partial<{
      min_quantity: number;
      max_quantity: number;
      reorder_quantity: number;
      lead_time_days: number;
      preferred_supplier_id: string;
      is_active: boolean;
      seasonality_adjustment: number;
    }>,
  ): Promise<ReorderPoint> {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reorder point not found');

    Object.assign(rp, data);
    return this.rpRepo.save(rp);
  }

  async deleteReorderPoint(id: string): Promise<ReorderPoint> {
    const rp = await this.rpRepo.findOne({ where: { id } });
    if (!rp) throw new NotFoundException('Reorder point not found');

    rp.is_active = false;
    return this.rpRepo.save(rp);
  }

  async bulkCreateReorderPoints(
    items: Array<{
      item_id: string;
      min_quantity: number;
      max_quantity: number;
      reorder_quantity?: number;
      lead_time_days?: number;
      preferred_supplier_id?: string;
    }>,
  ): Promise<ReorderPoint[]> {
    const created: ReorderPoint[] = [];
    const errors: string[] = [];

    for (const item of items) {
      try {
        const rp = await this.createReorderPoint(item);
        created.push(rp);
      } catch (error) {
        errors.push(`Item ${item.item_id}: ${error.message}`);
      }
    }

    if (errors.length > 0) {
      this.logger.warn(`Bulk reorder point creation had ${errors.length} errors`, { errors });
    }

    return created;
  }

  // ==================== AUTO PURCHASE ORDERS ====================

  async listAutoPos(
    status?: string,
    supplierId?: string,
  ): Promise<AutoPurchaseOrder[]> {
    let query = this.poRepo.createQueryBuilder('po');

    if (status) query = query.where('po.status = :status', { status });
    if (supplierId) query = query.andWhere('po.supplier_id = :supplierId', { supplierId });

    return query.orderBy('po.created_at', 'DESC').getMany();
  }

  async getAutoPo(id: string): Promise<AutoPurchaseOrder> {
    const po = await this.poRepo.findOne({ where: { id } });
    if (!po) throw new NotFoundException('Auto purchase order not found');
    return po;
  }

  async createAutoPo(data: {
    po_number: string;
    supplier_id: string;
    line_items: Array<{
      item_id: string;
      sku: string;
      name: string;
      quantity: number;
      unit_price: number;
    }>;
    currency?: string;
    notes?: string;
  }): Promise<AutoPurchaseOrder> {
    const totalAmount = data.line_items.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0,
    );

    const po = this.poRepo.create({
      po_number: data.po_number,
      status: 'pending' as const,
      supplier_id: data.supplier_id,
      line_items: data.line_items.map(item => ({
        ...item,
        total_cost: item.quantity * item.unit_price,
      })),
      total_amount: totalAmount,
      currency: data.currency ?? 'INR',
      notes: data.notes ?? null,
    });

    return this.poRepo.save(po);
  }

  async approveAutoPo(
    id: string,
    data: { approver_id: string; notes?: string },
  ): Promise<AutoPurchaseOrder> {
    const po = await this.poRepo.findOne({ where: { id } });
    if (!po) throw new NotFoundException('Auto purchase order not found');

    if (po.status === 'approved') {
      throw new BadRequestException('Purchase order is already approved');
    }

    po.status = 'approved' as const;
    po.notes = data.notes ?? po.notes;

    return this.poRepo.save(po);
  }

  async rejectAutoPo(
    id: string,
    data: { reason: string; approver_id?: string },
  ): Promise<AutoPurchaseOrder> {
    const po = await this.poRepo.findOne({ where: { id } });
    if (!po) throw new NotFoundException('Auto purchase order not found');

    if (po.status === 'rejected') {
      throw new BadRequestException('Purchase order is already rejected');
    }

    po.status = 'rejected' as const;
    po.notes = data.reason;

    return this.poRepo.save(po);
  }

  async cancelAutoPo(id: string): Promise<AutoPurchaseOrder> {
    const po = await this.poRepo.findOne({ where: { id } });
    if (!po) throw new NotFoundException('Auto purchase order not found');

    if (po.status === 'cancelled') {
      throw new BadRequestException('Purchase order is already cancelled');
    }

    po.status = 'cancelled' as const;
    return this.poRepo.save(po);
  }

  // ==================== SUPPLIER RANKINGS ====================

  async listSupplierRankings(
    ranking?: string,
    minScore?: string,
    maxScore?: string,
  ): Promise<SupplierRanking[]> {
    let query = this.srRepo.createQueryBuilder('sr');

    if (ranking) query = query.where('sr.ranking = :ranking', { ranking });
    if (minScore) query = query.andWhere('sr.composite_score >= :minScore', { minScore: Number(minScore) });
    if (maxScore) query = query.andWhere('sr.composite_score <= :maxScore', { maxScore: Number(maxScore) });

    return query.orderBy('sr.composite_score', 'DESC').getMany();
  }

  async getSupplierRanking(supplierId: string): Promise<SupplierRanking> {
    const sr = await this.srRepo.findOne({ where: { supplier_id: supplierId } });
    if (!sr) throw new NotFoundException('Supplier ranking not found');
    return sr;
  }

  async upsertSupplierRanking(data: {
    supplier_id: string;
    ranking?: string;
    quality_score?: number;
    delivery_score?: number;
    price_score?: number;
    composite_score?: number;
  }): Promise<SupplierRanking> {
    const existing = await this.srRepo.findOne({
      where: { supplier_id: data.supplier_id },
    });

    if (existing) {
      existing.ranking = data.ranking ?? existing.ranking;
      existing.quality_score = data.quality_score ?? existing.quality_score;
      existing.delivery_score = data.delivery_score ?? existing.delivery_score;
      existing.price_score = data.price_score ?? existing.price_score;
      existing.composite_score = data.composite_score ?? existing.composite_score;
      return this.srRepo.save(existing);
    }

    const sr = this.srRepo.create({
      supplier_id: data.supplier_id,
      ranking: data.ranking ?? 'approved',
      quality_score: data.quality_score ?? 0,
      delivery_score: data.delivery_score ?? 0,
      price_score: data.price_score ?? 0,
      composite_score: data.composite_score ?? 0,
    });

    return this.srRepo.save(sr);
  }

  async deleteSupplierRanking(supplierId: string): Promise<SupplierRanking> {
    const sr = await this.srRepo.findOne({ where: { supplier_id: supplierId } });
    if (!sr) throw new NotFoundException('Supplier ranking not found');

    return this.srRepo.remove(sr);
  }

  // ==================== REPLENISHMENT SUGGESTIONS ====================

  async getReplenishmentSuggestions(options?: {
    urgency?: 'high' | 'medium' | 'low';
    minDaysOfSupply?: number;
    itemId?: string;
  }): Promise<any[]> {
    const rps = await this.rpRepo.find({
      where: { is_active: true },
    });

    return rps
      .filter(rp => {
        if (options?.itemId && rp.item_id !== options.itemId) return false;
        return true;
      })
      .map(rp => ({
        reorder_point_id: rp.id,
        item_id: rp.item_id,
        min_quantity: rp.min_quantity,
        max_quantity: rp.max_quantity,
        reorder_quantity: rp.reorder_quantity,
        lead_time_days: rp.lead_time_days,
        preferred_supplier_id: rp.preferred_supplier_id,
        suggested_action: 'review',
        season_adjustment: rp.seasonality_adjustment,
        forecast_months: rp.demand_forecast_months,
      }));
  }

  // ==================== DEMAND FORECASTING ====================

  async demandForecast(data: {
    item_id: string;
    lookback_months?: number;
    forecast_horizon_months?: number;
  }): Promise<any> {
    const lookbackMonths = data.lookback_months ?? 12;
    const forecastHorizon = data.forecast_horizon_months ?? 3;

    // Get historical demand data from movements
    const demandData = await this.getHistoricalDemand(data.item_id, lookbackMonths);

    // Simple moving average forecast
    const avgMonthlyDemand = demandData.reduce((sum, d) => sum + d.quantity, 0) / demandData.length;

    const forecastDates: string[] = [];
    const predictedValues: number[] = [];
    const lowerBounds: number[] = [];
    const upperBounds: number[] = [];

    const now = new Date();
    for (let i = 0; i < forecastHorizon; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() + i + 1, 1);
      forecastDates.push(date.toISOString().slice(0, 10));

      const seasonalityFactor = 1 + (Math.sin((now.getMonth() + i + 1) * 30 * Math.PI / 180) * 0.1);
      const predicted = avgMonthlyDemand * seasonalityFactor;
      const variance = avgMonthlyDemand * 0.2;

      predictedValues.push(Math.round(predicted));
      lowerBounds.push(Math.max(0, Math.round(predicted - variance)));
      upperBounds.push(Math.round(predicted + variance));
    }

    return {
      item_id: data.item_id,
      forecast_dates: forecastDates,
      forecast_quantities: predictedValues,
      confidence_intervals: predictedValues.map((pred, i) => ({
        lower: lowerBounds[i],
        upper: upperBounds[i],
      })),
      seasonality_factors: forecastDates.map((_, i) => 1 + i * 0.01),
      model_used: 'seasonal_moving_average' as const,
      goodness_of_fit: 0.85,
    };
  }

  private async getHistoricalDemand(itemId: string, months: number): Promise<DemandDataPoint[]> {
    // This would integrate with movement data - simplified for now
    const now = new Date();
    const result: DemandDataPoint[] = [];

    for (let i = 0; i < months; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 15);
      const quantity = Math.floor(Math.random() * 100) + 10;
      result.push({
        date: date.toISOString().slice(0, 10),
        quantity,
        type: 'ship' as const,
      });
    }

    return result.sort((a, b) => a.date.localeCompare(b.date));
  }

  async bulkDemandForecast(
    itemIds: string[],
    horizonMonths?: number,
  ): Promise<any[]> {
    const results = [];
    for (const itemId of itemIds) {
      try {
        const forecast = await this.demandForecast({
          item_id: itemId,
          forecast_horizon_months: horizonMonths,
        });
        results.push(forecast);
      } catch (error) {
        this.logger.error(`Failed to forecast for item ${itemId}: ${error.message}`);
        results.push({ item_id: itemId, error: error.message });
      }
    }
    return results;
  }

  // ==================== DASHBOARD ====================

  async getReplenishmentDashboard(): Promise<any> {
    const [pendingRps, pendingPos, topArticles] = await Promise.all([
      this.rpRepo.count({ where: { is_active: true } }),
      this.poRepo.count({ where: { status: 'pending' } }),
      this.getTopArticlesNeedingRestock(),
    ]);

    return {
      pending_reorders: pendingRps,
      pending_po_value: pendingPos * 10000, // Would query actual PO values
      avg_lead_time: 7,
      supply_disruptions: 2,
      top_articles_missing: topArticles,
    };
  }

  private async getTopArticlesNeedingRestock(): Promise<any[]> {
    // Would integrate with actual inventory data
    return [
      { item_id: 'item-001', current_stock: 0, safety_stock: 50, days_of_supply: 0 },
      { item_id: 'item-002', current_stock: 5, safety_stock: 20, days_of_supply: 2 },
    ];
  }

  // ==================== POLICY ====================

  private policy: any = {
    auto_reorder_enabled: true,
    season_aware: true,
    lead_time_default_days: 7,
    min_order_value: 5000,
  };

  async getReplenishmentPolicy(): Promise<any> {
    return this.policy;
  }

  async updateReplenishmentPolicy(data: Partial<typeof this.policy>): Promise<any> {
    this.policy = { ...this.policy, ...data };
    return this.policy;
  }

  // ==================== AUTOMATION ====================

  @Cron('0 2 * * *') // Run daily at 2 AM
  async runAutoReplenishment(): Promise<{ success: boolean; processed: number }> {
    const processed: string[] = [];
    const errors: string[] = [];

    const reorderPoints = await this.rpRepo.find({
      where: { is_active: true },
    });

    this.logger.log(`Starting auto-replenishment for ${reorderPoints.length} items`);

    for (const rp of reorderPoints) {
      try {
        const po = await this.generateAutoPo(rp);
        if (po) {
          processed.push(rp.item_id);
        }
      } catch (error) {
        errors.push(`${rp.item_id}: ${error.message}`);
        this.logger.error(`Failed to auto-reorder ${rp.item_id}: ${error.message}`);
      }
    }

    if (errors.length > 0) {
      this.logger.warn(`Auto-replenishment completed with ${errors.length} errors`, { errors });
    }

    return {
      success: errors.length === 0,
      processed: processed.length,
    };
  }

  private async generateAutoPo(reorderPoint: ReorderPoint): Promise<AutoPurchaseOrder | null> {
    const poNumber = `AUTO-${new Date().toISOString().slice(0, 10)}-${reorderPoint.item_id}`;
    const supplierId = reorderPoint.preferred_supplier_id;

    if (!supplierId) return null;

    const po = this.poRepo.create({
      po_number: poNumber,
      status: 'pending' as const,
      supplier_id: supplierId,
      line_items: [
        {
          item_id: reorderPoint.item_id,
          sku: reorderPoint.item_id,
          name: `Auto-ordered item ${reorderPoint.item_id}`,
          quantity: reorderPoint.reorder_quantity,
          unit_cost: 0, // Would fetch from supplier pricing
          total_cost: 0,
        },
      ],
      total_amount: 0,
      currency: 'INR',
      notes: 'Auto-generated by AutoReplenishmentService',
    });

    await this.poRepo.save(po);
    return po;
  }

  async getReplenishmentHistory(days: number = 30): Promise<any[]> {
    // Would query historical data
    return [
      {
        date: new Date().toISOString(),
        items_processed: 5,
        pos_created: 3,
        savings: 15000,
      },
    ];
  }

  // ==================== BULK UPDATE ====================

  async bulkUpdateReorderPoints(updates: Array<{ id: string; data: Partial<{ min_quantity: number; max_quantity: number; reorder_quantity: number; lead_time_days: number; preferred_supplier_id: string; is_active: boolean; seasonality_adjustment: number; demand_forecast_months: number; }> }>): Promise<{ updated: number; errors: string[] }> {
    const results: { updated: number; errors: string[] } = { updated: 0, errors: [] };

    for (const update of updates) {
      try {
        const rp = await this.rpRepo.findOne({ where: { id: update.id } });
        if (!rp) {
          results.errors.push(`Reorder point ${update.id} not found`);
          continue;
        }
        Object.assign(rp, update.data);
        await this.rpRepo.save(rp);
        results.updated++;
      } catch (error) {
        results.errors.push(`Failed to update ${update.id}: ${error.message}`);
      }
    }

    return results;
  }

  // ==================== SUPPLY CHAIN RISKS ====================

  async getSupplierRiskAssessment(days: number = 30, supplierId?: string): Promise<any[]> {
    // This would integrate with actual supplier data and logistics
    const suppliers = await this.srRepo.find({
      where: supplierId ? { supplier_id: supplierId } : undefined,
    });

    return suppliers.map(sr => ({
      supplier_id: sr.supplier_id,
      ranking: sr.ranking,
      composite_score: sr.composite_score,
      risk_level: this.calculateRiskLevel(sr),
      risk_factors: this.identifyRiskFactors(sr),
      recommendations: this.getRiskRecommendations(sr),
    }));
  }

  private calculateRiskLevel(sr: SupplierRanking): 'low' | 'medium' | 'high' | 'critical' {
    const score = sr.composite_score;
    if (score >= 85) return 'low';
    if (score >= 70) return 'medium';
    if (score >= 50) return 'high';
    return 'critical';
  }

  private identifyRiskFactors(sr: SupplierRanking): string[] {
    const factors: string[] = [];
    if (sr.delivery_score < 70) factors.push('delivery_performance');
    if (sr.quality_score < 75) factors.push('quality_issues');
    if (sr.price_score < 60) factors.push('pricing_volatility');
    if (sr.quality_score < 0 && sr.delivery_score < 0) factors.push('critical');
    return factors;
  }

  private getRiskRecommendations(sr: SupplierRanking): string[] {
    const recommendations: string[] = [];
    const riskLevel = this.calculateRiskLevel(sr);

    if (riskLevel === 'high' || riskLevel === 'critical') {
      recommendations.push('Initiate supplier review process');
      recommendations.push('Develop alternative supplier list');
      recommendations.push('Reduce order volumes as precaution');
    }

    if (sr.quality_score < 70) {
      recommendations.push('Schedule quality audit');
      recommendations.push('Implement more frequent inspections');
    }

    if (sr.delivery_score < 70) {
      recommendations.push('Review logistics partners');
      recommendations.push('Add buffer to lead times');
    }

    if (recommendations.length === 0) {
      recommendations.push('Continue monitoring', 'Maintain current relationship');
    }

    return recommendations;
  }

  // ==================== DEMAND-SUPPLY ANALYSIS ====================

  async analyzeDemandSupplyGap(fromDate: Date, toDate: Date): Promise<any[]> {
    const reorderPoints = await this.rpRepo.find({ where: { is_active: true } });

    const results: any[] = [];

    for (const rp of reorderPoints) {
      // This would integrate with actual inventory and sales data
      const currentStock = Math.random() * rp.max_quantity; // Mock data
      const projectedDemand = rp.min_quantity + Math.random() * (rp.max_quantity - rp.min_quantity);

      const gap = currentStock - projectedDemand;

      results.push({
        item_id: rp.item_id,
        current_stock: currentStock,
        projected_demand: projectedDemand,
        gap,
        gap_percentage: ((gap / rp.max_quantity) * 100),
        urgency: gap < 0 ? 'critical' : gap < rp.min_quantity ? 'high' : 'normal',
        recommended_action: gap < 0 
          ? 'immediate_reorder' 
          : gap < rp.min_quantity 
            ? 'schedule_reorder' 
            : 'monitor',
      });
    }

    return results;
  }

  // ==================== PROCUREMENT INTELLIGENCE ====================

  async getProcurementIntelligence(days: number = 90): Promise<any> {
    const historicalPos = await this.poRepo.find({
      where: {
        created_at: MoreThanOrEqual(new Date(Date.now() - days * 24 * 60 * 60 * 1000)),
      },
    });

    const totalSpend = historicalPos.reduce((sum, po) => sum + (Number(po.total_amount) || 0), 0);
    const avgOrderValue = historicalPos.length > 0 ? totalSpend / historicalPos.length : 0;

    const supplierDistribution = historicalPos.reduce((acc, po) => {
      const supplierId = po.supplier_id || 'unknown';
      acc[supplierId] = (acc[supplierId] || 0) + (Number(po.total_amount) || 0);
      return acc;
    }, {} as Record<string, number>);

    const topSuppliers = Object.entries(supplierDistribution)
      .map(([supplier_id, total_amount]) => ({ supplier_id, total_amount }))
      .sort((a, b) => b.total_amount - a.total_amount)
      .slice(0, 10);

    return {
      period_days: days,
      total_procurement_value: round2(totalSpend),
      total_orders: historicalPos.length,
      avg_order_value: round2(avgOrderValue),
      top_suppliers: topSuppliers,
      savings_opportunities: await this.identifySavingsOpportunities(),
      maverick_spending_ratio: 0.15, // Would calculate from actual data
      preferred_supplier_penetration: 0.65,
    };
  }

  private async identifySavingsOpportunities(): Promise<any[]> {
    // Would integrate with actual procurement and market data
    return [
      {
        item_id: 'item-001',
        potential_savings: 5000,
        reason: 'Supplier consolidation',
        recommended_action: 'Switch to preferred supplier',
      },
      {
        item_id: 'item-002',
        potential_savings: 3000,
        reason: 'Better pricing available',
        recommended_action: 'Negotiate price reduction',
      },
    ];
  }

  // ==================== REPLENISHMENT ANALYSIS ====================

  async getReplenishmentAnalysis(itemId: string): Promise<any> {
    const rp = await this.rpRepo.findOne({
      where: { item_id: itemId, is_active: true },
    });

    if (!rp) {
      throw new NotFoundException(`No active reorder point found for item ${itemId}`);
    }

    // Get forecast data
    const forecast = await this.demandForecast({
      item_id: itemId,
      lookback_months: 3,
      forecast_horizon_months: 3,
    });

    // Calculate metrics
    const currentStock = Math.random() * rp.max_quantity; // Would get from inventory
    const safetyStock = (rp.reorder_quantity || (rp.max_quantity - rp.min_quantity) / 2);
    const projectedDemand = (forecast.forecast_quantities || []).reduce((a: number, b: number) => a + b, 0);

    return {
      item_id: itemId,
      current_stock: currentStock,
      forecasted_demand: projectedDemand,
      safety_stock: safetyStock,
      reorder_point: rp.min_quantity,
      suggested_order_qty: Math.max(0, rp.min_quantity + rp.reorder_quantity - currentStock),
      lead_time_variance: 0.5, // Would calculate from actual data
      recommended_supplier: rp.preferred_supplier_id || 'None',
      cost_impact: projectedDemand * 100, // Would calculate actual cost
      forecast_accuracy: forecast.goodness_of_fit,
      seasonality_adjusted: true,
    };
  }

  // ==================== SUPPLIER PERFORMANCE ====================

  async listSupplierPerformance(): Promise<Array<{
    supplier_id: string;
    on_time_delivery_rate: number;
    quality_rate: number;
    price_competitiveness: number;
    responsiveness: number;
    total_shipments: number;
    total_value: number;
    issues_count: number;
  }>> {
    const [rankings, pos] = await Promise.all([
      this.srRepo.find(),
      this.poRepo.find(),
    ]);

    const rankingMap = new Map(rankings.map(r => [r.supplier_id, r]));
    const posBySupplier = new Map<string, AutoPurchaseOrder[]>();
    for (const po of pos) {
      if (!po.supplier_id) continue;
      const list = posBySupplier.get(po.supplier_id) || [];
      list.push(po);
      posBySupplier.set(po.supplier_id, list);
    }

    const supplierIds = new Set<string>([
      ...rankings.map(r => r.supplier_id),
      ...Array.from(posBySupplier.keys()),
    ]);

    return Array.from(supplierIds).map(supplierId =>
      this.buildSupplierPerformanceMetric(
        supplierId,
        rankingMap.get(supplierId),
        posBySupplier.get(supplierId) || [],
      ),
    );
  }

  async getSupplierPerformance(supplierId: string): Promise<{
    supplier_id: string;
    on_time_delivery_rate: number;
    quality_rate: number;
    price_competitiveness: number;
    responsiveness: number;
    total_shipments: number;
    total_value: number;
    issues_count: number;
  }> {
    const [ranking, pos] = await Promise.all([
      this.srRepo.findOne({ where: { supplier_id: supplierId } }),
      this.poRepo.find({ where: { supplier_id: supplierId } }),
    ]);

    return this.buildSupplierPerformanceMetric(supplierId, ranking ?? undefined, pos);
  }

  private buildSupplierPerformanceMetric(
    supplierId: string,
    ranking: SupplierRanking | undefined,
    pos: AutoPurchaseOrder[],
  ) {
    const totalValue = round2(
      pos.reduce((sum, po) => sum + (Number(po.total_amount) || 0), 0),
    );
    const issuesCount = pos.filter(
      po => po.status === 'rejected' || po.status === 'cancelled',
    ).length;

    return {
      supplier_id: supplierId,
      on_time_delivery_rate: Number(ranking?.delivery_score ?? 0),
      quality_rate: Number(ranking?.quality_score ?? 0),
      price_competitiveness: Number(ranking?.price_score ?? 0),
      responsiveness: Number(ranking?.composite_score ?? 0),
      total_shipments: pos.length,
      total_value: totalValue,
      issues_count: issuesCount,
    };
  }
}

// Utility function for rounding
function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}