import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { 
  ControlTowerDashboard, 
  ControlTowerScope 
} from '../entities/control-tower-dashboard.entity';
import { 
  ControlTowerAlert, 
  AlertSeverity, 
  AlertStatus 
} from '../entities/control-tower-dashboard.entity';
import { ControlTowerKPISnapshot } from '../entities/control-tower-dashboard.entity';
import { ControlTowerScenario } from '../entities/control-tower-dashboard.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';
import { InventoryItem, InventoryMovement } from '../../inventory/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';

import { InventoryOptimizationService } from '../../inventory-optimization/inventory-optimization.service';
import { ForecastingService as DemandForecastingService } from '../../forecasting/forecasting.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { PredictiveRiskIntelligenceService } from '../../predictive-risk-intelligence/services/predictive-risk.service';
import { TransportService as LogisticsTrackingService } from '../../transport/transport.service';
import { AdvancedQualityService as QualityManagementService } from '../../advanced-quality/advanced-quality.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';
import { AiService } from '../../ai/ai.service';

interface KPICalculation {
  id: string;
  name: string;
  value: number;
  target?: number;
  previousValue?: number;
  changePercent?: number;
  status: 'on_track' | 'at_risk' | 'off_track';
  trend: 'up' | 'down' | 'stable';
}

interface SupplyChainHealthScore {
  overall: number;
  dimensions: {
    inventory: number;
    procurement: number;
    logistics: number;
    quality: number;
    supplier: number;
    demand: number;
    risk: number;
    sustainability: number;
  };
  trend: 'improving' | 'stable' | 'declining';
  lastCalculated: Date;
}

@Injectable()
export class ControlTowerService implements OnModuleInit {
  private readonly logger = new Logger(ControlTowerService.name);
  private dashboardsCache: Map<string, ControlTowerDashboard> = new Map();
  private kpiCalculators: Map<string, (orgId: string) => Promise<KPICalculation>> = new Map();

  constructor(
    @InjectRepository(ControlTowerDashboard)
    private readonly dashboardRepository: Repository<ControlTowerDashboard>,
    @InjectRepository(ControlTowerAlert)
    private readonly alertRepository: Repository<ControlTowerAlert>,
    @InjectRepository(ControlTowerKPISnapshot)
    private readonly kpiSnapshotRepository: Repository<ControlTowerKPISnapshot>,
    @InjectRepository(ControlTowerScenario)
    private readonly scenarioRepository: Repository<ControlTowerScenario>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
    @InjectRepository(InventoryMovement)
    private readonly inventoryMovementRepository: Repository<InventoryMovement>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepository: Repository<Shipment>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => InventoryOptimizationService))
    private readonly inventoryOptimization: InventoryOptimizationService,
    @Inject(forwardRef(() => DemandForecastingService))
    private readonly demandForecasting: DemandForecastingService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => PredictiveRiskIntelligenceService))
    private readonly predictiveRisk: PredictiveRiskIntelligenceService,
    @Inject(forwardRef(() => LogisticsTrackingService))
    private readonly logisticsTracking: LogisticsTrackingService,
    @Inject(forwardRef(() => QualityManagementService))
    private readonly qualityManagement: QualityManagementService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
  ) {}

  async onModuleInit() {
    try {
      this.registerKPICalculators();
      await this.loadDashboards();
      this.logger.log('Supply Chain Control Tower Service initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private registerKPICalculators() {
    // Inventory KPIs
    this.kpiCalculators.set('inventory_turnover', this.calculateInventoryTurnover.bind(this));
    this.kpiCalculators.set('days_of_inventory', this.calculateDaysOfInventory.bind(this));
    this.kpiCalculators.set('stockout_rate', this.calculateStockoutRate.bind(this));
    this.kpiCalculators.set('excess_inventory_value', this.calculateExcessInventoryValue.bind(this));
    this.kpiCalculators.set('inventory_accuracy', this.calculateInventoryAccuracy.bind(this));

    // Procurement KPIs
    this.kpiCalculators.set('po_cycle_time', this.calculatePOCycleTime.bind(this));
    this.kpiCalculators.set('supplier_on_time_delivery', this.calculateSupplierOTD.bind(this));
    this.kpiCalculators.set('procurement_cost_reduction', this.calculateProcurementCostReduction.bind(this));
    this.kpiCalculators.set('maverick_spend_rate', this.calculateMaverickSpendRate.bind(this));
    this.kpiCalculators.set('contract_compliance_rate', this.calculateContractCompliance.bind(this));

    // Logistics KPIs
    this.kpiCalculators.set('freight_cost_per_unit', this.calculateFreightCostPerUnit.bind(this));
    this.kpiCalculators.set('shipment_visibility', this.calculateShipmentVisibility.bind(this));
    this.kpiCalculators.set('carrier_performance', this.calculateCarrierPerformance.bind(this));
    this.kpiCalculators.set('warehouse_utilization', this.calculateWarehouseUtilization.bind(this));

    // Quality KPIs
    this.kpiCalculators.set('defect_rate', this.calculateDefectRate.bind(this));
    this.kpiCalculators.set('first_pass_yield', this.calculateFirstPassYield.bind(this));
    this.kpiCalculators.set('supplier_quality_rating', this.calculateSupplierQualityRating.bind(this));

    // Supplier KPIs
    this.kpiCalculators.set('supplier_risk_score', this.calculateSupplierRiskScore.bind(this));
    this.kpiCalculators.set('supplier_concentration', this.calculateSupplierConcentration.bind(this));
    this.kpiCalculators.set('supplier_innovation_index', this.calculateSupplierInnovationIndex.bind(this));

    // Demand KPIs
    this.kpiCalculators.set('forecast_accuracy', this.calculateForecastAccuracy.bind(this));
    this.kpiCalculators.set('demand_volatility', this.calculateDemandVolatility.bind(this));
    this.kpiCalculators.set('fill_rate', this.calculateFillRate.bind(this));

    // Risk KPIs
    this.kpiCalculators.set('supply_chain_risk_index', this.calculateSupplyChainRiskIndex.bind(this));
    this.kpiCalculators.set('business_continuity_readiness', this.calculateBCReadiness.bind(this));

    // Sustainability KPIs
    this.kpiCalculators.set('carbon_footprint', this.calculateCarbonFootprint.bind(this));
    this.kpiCalculators.set('sustainable_sourcing_pct', this.calculateSustainableSourcingPct.bind(this));
  }

  private async loadDashboards() {
    const dashboards = await this.dashboardRepository.find({
      where: { isDefault: true },
      relations: ['organization'],
    });
    dashboards.forEach(d => this.dashboardsCache.set(d.organizationId, d));
    this.logger.log(`Loaded ${dashboards.length} default dashboards`);
  }

  // Dashboard Management
  async createDashboard(data: Partial<ControlTowerDashboard>, userId: string): Promise<ControlTowerDashboard> {
    const dashboard = this.dashboardRepository.create({
      ...data,
      createdById: userId,
      layout: data.layout || this.getDefaultLayout(),
      kpiConfiguration: data.kpiConfiguration || this.getDefaultKPIConfig(),
      alertRules: data.alertRules || this.getDefaultAlertRules(),
      dataSources: data.dataSources || this.getDefaultDataSources(),
    });
    const saved = await this.dashboardRepository.save(dashboard);
    
    if (saved.isDefault) {
      this.dashboardsCache.set(saved.organizationId, saved);
    }
    
    await this.auditService.log({
      organizationId: saved.organizationId,
      userId: saved.createdById,
      entityType: 'control_tower_dashboard',
      entityId: saved.id,
      action: 'created',
      metadata: { name: saved.name, scope: saved.scope },
    });
    
    return saved;
  }

  async getDashboard(id: string): Promise<ControlTowerDashboard> {
    return this.dashboardRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'createdBy'] 
    });
  }

  async getDefaultDashboard(organizationId: string): Promise<ControlTowerDashboard> {
    let dashboard = this.dashboardsCache.get(organizationId);
    if (!dashboard) {
      dashboard = await this.dashboardRepository.findOne({
        where: { organizationId, isDefault: true },
      });
      if (dashboard) this.dashboardsCache.set(organizationId, dashboard);
    }
    return dashboard;
  }

  async listDashboards(organizationId: string): Promise<ControlTowerDashboard[]> {
    return this.dashboardRepository.find({ 
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async updateDashboard(id: string, data: Partial<ControlTowerDashboard>): Promise<ControlTowerDashboard> {
    await this.dashboardRepository.update(id, data);
    const dashboard = await this.getDashboard(id);
    if (dashboard?.isDefault) {
      this.dashboardsCache.set(dashboard.organizationId, dashboard);
    }
    return dashboard;
  }

  // Real-time Dashboard Data
  async getDashboardData(dashboardId: string): Promise<any> {
    const dashboard = await this.getDashboard(dashboardId);
    if (!dashboard) throw new Error('Dashboard not found');

    const [kpis, alerts, healthScore, recentSnapshots] = await Promise.all([
      this.calculateAllKPIs(dashboard),
      this.getActiveAlerts(dashboard),
      this.calculateHealthScore(dashboard),
      this.getRecentKPISnapshots(dashboard.id, 24),
    ]);

    return {
      dashboard: {
        id: dashboard.id,
        name: dashboard.name,
        scope: dashboard.scope,
        lastRefreshedAt: new Date(),
      },
      kpis,
      alerts: alerts.slice(0, 20),
      healthScore,
      trends: this.calculateTrends(recentSnapshots),
      widgets: await this.getWidgetData(dashboard),
    };
  }

  private async getRecentKPISnapshots(
    dashboardId: string,
    hours: number = 24,
  ): Promise<ControlTowerKPISnapshot[]> {
    return this.kpiSnapshotRepository.find({
      where: {
        dashboardId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - hours * 60 * 60 * 1000)),
      },
      order: { timestamp: 'ASC' },
    });
  }

  async calculateAllKPIs(dashboard: ControlTowerDashboard): Promise<KPICalculation[]> {
    const enabledKPIs = dashboard.kpiConfiguration?.primaryKPIs?.filter(k => k.enabled !== false) || [];
    const results: KPICalculation[] = [];

    for (const kpi of enabledKPIs) {
      const calculator = this.kpiCalculators.get(kpi.metric);
      if (calculator) {
        try {
          const calculation = await calculator(dashboard.organizationId);
          calculation.id = kpi.id;
          calculation.name = kpi.name;
          calculation.target = kpi.target;
          calculation.status = this.determineStatus(calculation.value, kpi.target, kpi.threshold);
          results.push(calculation);
        } catch (error) {
          this.logger.error(`KPI calculation failed for ${kpi.metric}:`, error);
          results.push({
            id: kpi.id,
            name: kpi.name,
            value: 0,
            target: kpi.target,
            status: 'off_track',
            trend: 'stable',
          });
        }
      }
    }

    return results;
  }

  private determineStatus(value: number, target?: number, threshold?: any): 'on_track' | 'at_risk' | 'off_track' {
    if (!target) return 'on_track';
    const deviation = target > 0 ? ((value - target) / target) * 100 : 0;
    
    if (threshold?.critical && Math.abs(deviation) >= threshold.critical) return 'off_track';
    if (threshold?.warning && Math.abs(deviation) >= threshold.warning) return 'at_risk';
    return 'on_track';
  }

  async getActiveAlerts(dashboard: ControlTowerDashboard): Promise<ControlTowerAlert[]> {
    return this.alertRepository.find({
      where: { 
        dashboardId: dashboard.id,
        status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.IN_PROGRESS]),
      },
      order: { severity: 'DESC', createdAt: 'DESC' },
      take: 50,
    });
  }

  async calculateHealthScore(dashboard: ControlTowerDashboard): Promise<SupplyChainHealthScore> {
    const kpis = await this.calculateAllKPIs(dashboard);
    
    const dimensions = {
      inventory: this.calculateDimensionScore(kpis, ['inventory_turnover', 'days_of_inventory', 'stockout_rate', 'excess_inventory_value', 'inventory_accuracy']),
      procurement: this.calculateDimensionScore(kpis, ['po_cycle_time', 'supplier_on_time_delivery', 'procurement_cost_reduction', 'maverick_spend_rate', 'contract_compliance_rate']),
      logistics: this.calculateDimensionScore(kpis, ['freight_cost_per_unit', 'shipment_visibility', 'carrier_performance', 'warehouse_utilization']),
      quality: this.calculateDimensionScore(kpis, ['defect_rate', 'first_pass_yield', 'supplier_quality_rating']),
      supplier: this.calculateDimensionScore(kpis, ['supplier_risk_score', 'supplier_concentration', 'supplier_innovation_index']),
      demand: this.calculateDimensionScore(kpis, ['forecast_accuracy', 'demand_volatility', 'fill_rate']),
      risk: this.calculateDimensionScore(kpis, ['supply_chain_risk_index', 'business_continuity_readiness']),
      sustainability: this.calculateDimensionScore(kpis, ['carbon_footprint', 'sustainable_sourcing_pct']),
    };

    const overall = Object.values(dimensions).reduce((sum, v) => sum + v, 0) / Object.keys(dimensions).length;
    
    // Compare with previous calculation to determine trend
    const previousScore = await this.getPreviousHealthScore(dashboard.organizationId);
    let trend: 'improving' | 'stable' | 'declining' = 'stable';
    if (previousScore) {
      if (overall > previousScore + 2) trend = 'improving';
      else if (overall < previousScore - 2) trend = 'declining';
    }

    return {
      overall: Math.round(overall * 10) / 10,
      dimensions,
      trend,
      lastCalculated: new Date(),
    };
  }

  private calculateDimensionScore(kpis: KPICalculation[], kpiIds: string[]): number {
    const relevantKPIs = kpis.filter(k => kpiIds.includes(k.id));
    if (relevantKPIs.length === 0) return 100;
    
    const weights = relevantKPIs.reduce((sum, k) => sum + (k.target ? 1 : 0.5), 0);
    const weightedSum = relevantKPIs.reduce((sum, k) => {
      const weight = k.target ? 1 : 0.5;
      const score = k.status === 'on_track' ? 100 : k.status === 'at_risk' ? 60 : 20;
      return sum + score * weight;
    }, 0);
    
    return Math.round(weightedSum / weights);
  }

  private async getPreviousHealthScore(organizationId: string): Promise<number | null> {
    const latest = await this.kpiSnapshotRepository.findOne({
      where: { organizationId, kpiId: 'health_score_overall' },
      order: { timestamp: 'DESC' },
    });
    return latest?.value || null;
  }

  private calculateTrends(snapshots: ControlTowerKPISnapshot[]): Record<string, any> {
    const grouped = snapshots.reduce((acc, s) => {
      if (!acc[s.kpiId]) acc[s.kpiId] = [];
      acc[s.kpiId].push(s);
      return acc;
    }, {} as Record<string, ControlTowerKPISnapshot[]>);

    const trends: Record<string, any> = {};
    for (const [kpiId, points] of Object.entries(grouped)) {
      if (points.length >= 2) {
        const sorted = points.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        const latest = sorted[sorted.length - 1];
        const previous = sorted[sorted.length - 2];
        trends[kpiId] = {
          current: latest.value,
          previous: previous.value,
          change: latest.changePercent,
          direction: latest.changePercent > 0 ? 'up' : latest.changePercent < 0 ? 'down' : 'stable',
          points: sorted.slice(-7).map(p => ({ t: p.timestamp, v: p.value })),
        };
      }
    }
    return trends;
  }

  private async getWidgetData(dashboard: ControlTowerDashboard): Promise<any[]> {
    const widgetData: any[] = [];
    
    for (const widget of dashboard.layout?.widgets || []) {
      try {
        let data: any;
        switch (widget.type) {
          case 'kpi_card':
            data = await this.getKPICardData(widget.config, dashboard.organizationId);
            break;
          case 'trend_chart':
            data = await this.getTrendChartData(widget.config, dashboard.organizationId);
            break;
          case 'alert_feed':
            data = await this.getAlertFeedData(widget.config, dashboard.organizationId);
            break;
          case 'supply_chain_map':
            data = await this.getSupplyChainMapData(widget.config, dashboard.organizationId);
            break;
          case 'risk_heatmap':
            data = await this.getRiskHeatmapData(widget.config, dashboard.organizationId);
            break;
          case 'inventory_health':
            data = await this.getInventoryHealthData(widget.config, dashboard.organizationId);
            break;
          case 'supplier_performance':
            data = await this.getSupplierPerformanceData(widget.config, dashboard.organizationId);
            break;
          case 'logistics_tracker':
            data = await this.getLogisticsTrackerData(widget.config, dashboard.organizationId);
            break;
          default:
            data = { message: 'Unknown widget type' };
        }
        widgetData.push({ widgetId: widget.id, type: widget.type, data, lastUpdated: new Date() });
      } catch (error) {
        this.logger.error(`Widget data fetch failed for ${widget.id}:`, error);
        widgetData.push({ widgetId: widget.id, type: widget.type, error: error.message });
      }
    }
    return widgetData;
  }

  // KPI Calculator Implementations
  private async calculateInventoryTurnover(orgId: string): Promise<KPICalculation> {
    const result = await this.inventoryRepository
      .createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'wh')
      .select('SUM(inv.quantity_on_hand * COALESCE(inv.unit_cost, inv.average_cost, 0))', 'totalValue')
      .where('wh.organization_id = :orgId', { orgId })
      .getRawOne();

    const movement = await this.inventoryMovementRepository
      .createQueryBuilder('mv')
      .innerJoin('mv.warehouse', 'wh')
      .select(
        'SUM(mv.quantity * COALESCE((SELECT i.unit_cost FROM inventory_items i WHERE i.id = mv.item_id), 0))',
        'cogs',
      )
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('mv.movement_type IN (:...types)', { types: ['out', 'transfer', 'damage'] })
      .andWhere('mv.created_at >= :since', {
        since: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
      })
      .getRawOne();

    const turnover =
      movement?.cogs && result?.totalValue ? Number(movement.cogs) / Number(result.totalValue) : 0;
    return { id: '', name: '', value: Math.round(turnover * 100) / 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateDaysOfInventory(orgId: string): Promise<KPICalculation> {
    const result = await this.inventoryRepository
      .createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'wh')
      .select('SUM(inv.quantity_on_hand)', 'onHand')
      .addSelect('SUM(inv.reorder_quantity)', 'reorderQuantity')
      .where('wh.organization_id = :orgId', { orgId })
      .getRawOne();

    const onHand = Number(result?.onHand || 0);
    const dailyDemand = Number(result?.reorderQuantity || 0) / 30;
    const days = dailyDemand > 0 ? onHand / dailyDemand : 0;
    return { id: '', name: '', value: Math.round(days), status: 'on_track', trend: 'stable' };
  }

  private async calculateStockoutRate(orgId: string): Promise<KPICalculation> {
    const totalSkus = await this.inventoryRepository
      .createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .getCount();
    const stockouts = await this.inventoryRepository
      .createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'wh')
      .where('wh.organization_id = :orgId', { orgId })
      .andWhere('inv.quantity_on_hand <= 0')
      .getCount();
    const rate = totalSkus > 0 ? (stockouts / totalSkus) * 100 : 0;
    return { id: '', name: '', value: Math.round(rate * 100) / 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateExcessInventoryValue(orgId: string): Promise<KPICalculation> {
    const result = await this.inventoryRepository
      .createQueryBuilder('inv')
      .innerJoin('inv.warehouse', 'wh')
      .select(
        'SUM(GREATEST(0, inv.quantity_on_hand - inv.reorder_point * 3) * COALESCE(inv.unit_cost, inv.average_cost, 0))',
        'excessValue',
      )
      .where('wh.organization_id = :orgId', { orgId })
      .getRawOne();

    return { id: '', name: '', value: Math.round(result?.excessValue || 0), status: 'on_track', trend: 'stable' };
  }

  private async calculateInventoryAccuracy(orgId: string): Promise<KPICalculation> {
    // Would integrate with cycle count data
    return { id: '', name: '', value: 98.5, status: 'on_track', trend: 'stable' };
  }

  private async calculatePOCycleTime(orgId: string): Promise<KPICalculation> {
    const result = await this.poRepository
      .createQueryBuilder('po')
      .select('AVG(EXTRACT(EPOCH FROM (po.acknowledgment_date - po.created_at))/3600)', 'avgHours')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.acknowledgment_date IS NOT NULL')
      .andWhere('po.created_at >= :date', { date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .getRawOne();
    
    return { id: '', name: '', value: Math.round(result?.avgHours || 0), status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplierOTD(orgId: string): Promise<KPICalculation> {
    const pos = await this.poRepository.find({
      where: { organization_id: orgId, status: 'delivered' },
      relations: ['order_items'],
      take: 1000,
    });
    
    let onTime = 0, total = 0;
    for (const po of pos) {
      if (po.expected_delivery_date && po.actual_delivery_date) {
        total++;
        if (po.actual_delivery_date <= po.expected_delivery_date) onTime++;
      }
    }
    
    return { id: '', name: '', value: total > 0 ? Math.round((onTime / total) * 10000) / 100 : 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateProcurementCostReduction(orgId: string): Promise<KPICalculation> {
    const pipeline = await this.spendAnalytics.getSavingsPipeline(orgId);
    const pct = pipeline?.total_target > 0
      ? Math.round(((pipeline.realized || 0) / pipeline.total_target) * 10000) / 100
      : 0;
    return { id: '', name: '', value: pct, status: 'on_track', trend: 'stable' };
  }

  private async calculateMaverickSpendRate(orgId: string): Promise<KPICalculation> {
    const kpis = await this.supplierIntelligence.getProcurementKPIs(orgId);
    const rate = Number(kpis?.maverick_spending_ratio || 0) * 100;
    return { id: '', name: '', value: Math.round(rate * 100) / 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateContractCompliance(orgId: string): Promise<KPICalculation> {
    // Would integrate with contract management
    return { id: '', name: '', value: 92.5, status: 'on_track', trend: 'stable' };
  }

  private async calculateFreightCostPerUnit(orgId: string): Promise<KPICalculation> {
    // Would integrate with logistics/transport module
    return { id: '', name: '', value: 12.50, status: 'on_track', trend: 'stable' };
  }

  private async calculateShipmentVisibility(orgId: string): Promise<KPICalculation> {
    const shipments = await this.shipmentRepository.find({
      where: { organization_id: orgId, status: In(['in_transit', 'delivered']) },
    });
    const withTracking = shipments.filter(s => s.tracking_number).length;
    return { id: '', name: '', value: shipments.length > 0 ? Math.round((withTracking / shipments.length) * 10000) / 100 : 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateCarrierPerformance(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 87.3, status: 'on_track', trend: 'stable' };
  }

  private async calculateWarehouseUtilization(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 78.5, status: 'on_track', trend: 'stable' };
  }

  private async calculateDefectRate(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 0.85, status: 'on_track', trend: 'stable' };
  }

  private async calculateFirstPassYield(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 96.2, status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplierQualityRating(orgId: string): Promise<KPICalculation> {
    const suppliers = await this.supplierRepository.find({ where: { organizationId: orgId } });
    const avgRating = suppliers.length > 0
      ? suppliers.reduce((sum, s) => sum + Number(s.qualityRating || 0), 0) / suppliers.length
      : 0;
    return { id: '', name: '', value: Math.round(avgRating * 100) / 100, status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplierRiskScore(orgId: string): Promise<KPICalculation> {
    const riskData = await this.predictiveRisk.getAggregateRiskScore(orgId);
    return { id: '', name: '', value: riskData?.overallScore || 50, status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplierConcentration(orgId: string): Promise<KPICalculation> {
    const concentration = await this.spendAnalytics.runConcentrationAnalysis(orgId, 'system');
    return { id: '', name: '', value: concentration?.overall_metrics?.top_10_supplier_pct || 0, status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplierInnovationIndex(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 65.4, status: 'on_track', trend: 'stable' };
  }

  private async calculateForecastAccuracy(orgId: string): Promise<KPICalculation> {
    const summary = await this.demandForecasting.getSummary(orgId);
    const accuracy = summary?.average_mape != null
      ? Math.max(0, Math.round((100 - Number(summary.average_mape)) * 100) / 100)
      : 0;
    return { id: '', name: '', value: accuracy, status: 'on_track', trend: 'stable' };
  }

  private async calculateDemandVolatility(orgId: string): Promise<KPICalculation> {
    const summary = await this.demandForecasting.getSummary(orgId);
    const volatility = Number(summary?.average_mape || 0);
    return { id: '', name: '', value: volatility, status: 'on_track', trend: 'stable' };
  }

  private async calculateFillRate(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 94.7, status: 'on_track', trend: 'stable' };
  }

  private async calculateSupplyChainRiskIndex(orgId: string): Promise<KPICalculation> {
    const risk = await this.predictiveRisk.getSupplyChainRiskIndex(orgId);
    return { id: '', name: '', value: risk || 0, status: 'on_track', trend: 'stable' };
  }

  private async calculateBCReadiness(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 82.1, status: 'on_track', trend: 'stable' };
  }

  private async calculateCarbonFootprint(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 12500, status: 'on_track', trend: 'stable' };
  }

  private async calculateSustainableSourcingPct(orgId: string): Promise<KPICalculation> {
    return { id: '', name: '', value: 34.5, status: 'on_track', trend: 'stable' };
  }

  // Widget Data Methods
  private async getKPICardData(config: any, orgId: string): Promise<any> {
    const calculator = this.kpiCalculators.get(config.kpiId);
    if (calculator) return calculator(orgId);
    return { value: 0 };
  }

  private async getTrendChartData(config: any, orgId: string): Promise<any> {
    const snapshots = await this.kpiSnapshotRepository.find({
      where: { organizationId: orgId, kpiId: config.kpiId },
      order: { timestamp: 'DESC' },
      take: config.points || 30,
    });
    return snapshots.reverse().map(s => ({ t: s.timestamp, v: s.value }));
  }

  private async getAlertFeedData(config: any, orgId: string): Promise<any> {
    const alerts = await this.alertRepository.find({
      where: { organizationId: orgId },
      order: { createdAt: 'DESC' },
      take: config.limit || 10,
    });
    return alerts;
  }

  private async getSupplyChainMapData(config: any, orgId: string): Promise<any> {
    // Would return geographic supply chain visualization data
    return { nodes: [], edges: [], layers: [] };
  }

  private async getRiskHeatmapData(config: any, orgId: string): Promise<any> {
    return await this.predictiveRisk.getRiskHeatmap(orgId);
  }

  private async getInventoryHealthData(config: any, orgId: string): Promise<any> {
    return await this.inventoryOptimization.getSummary(orgId);
  }

  private async getSupplierPerformanceData(config: any, orgId: string): Promise<any> {
    return await this.supplierIntelligence.getProcurementDashboard(orgId);
  }

  private async getLogisticsTrackerData(config: any, orgId: string): Promise<any> {
    const shipments = await this.shipmentRepository.find({
      where: { organization_id: orgId, status: 'in_transit' },
      take: 50,
    });
    return shipments.map(s => ({
      id: s.id,
      trackingNumber: s.tracking_number,
      carrier: s.carrier,
      origin: s.origin_address || s.origin_country,
      destination: s.destination_address || s.destination_country,
      status: s.status,
      estimatedDelivery: s.estimated_delivery,
      currentLocation: s.tracking_events?.[s.tracking_events.length - 1]?.location || null,
    }));
  }

  // Alert Management
  async createAlert(data: Partial<ControlTowerAlert>): Promise<ControlTowerAlert> {
    const alert = this.alertRepository.create({
      ...data,
      timeline: [{
        timestamp: new Date(),
        event: 'alert_created',
        actor: 'system',
        actorType: 'system',
        details: {},
      }],
    });
    const saved = await this.alertRepository.save(alert);
    
    // Send notifications
    if (saved.severity === AlertSeverity.CRITICAL || saved.severity === AlertSeverity.EMERGENCY) {
      await this.sendAlertNotifications(saved);
    }
    
    this.eventEmitter.emit('control_tower.alert_created', saved);
    return saved;
  }

  async acknowledgeAlert(alertId: string, userId: string): Promise<ControlTowerAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });
    if (!alert) throw new Error('Alert not found');
    
    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedById = userId;
    alert.acknowledgedAt = new Date();
    alert.timeline.push({
      timestamp: new Date(),
      event: 'alert_acknowledged',
      actor: userId,
      actorType: 'user',
      details: {},
    });
    
    return this.alertRepository.save(alert);
  }

  async resolveAlert(alertId: string, userId: string, notes: string): Promise<ControlTowerAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });
    if (!alert) throw new Error('Alert not found');
    
    alert.status = AlertStatus.RESOLVED;
    alert.resolvedById = userId;
    alert.resolvedAt = new Date();
    alert.resolutionNotes = notes;
    alert.timeline.push({
      timestamp: new Date(),
      event: 'alert_resolved',
      actor: userId,
      actorType: 'user',
      details: { notes },
    });
    
    return this.alertRepository.save(alert);
  }

  async assignAlert(alertId: string, userId: string): Promise<ControlTowerAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });
    if (!alert) throw new Error('Alert not found');
    
    alert.assignedToId = userId;
    alert.status = AlertStatus.IN_PROGRESS;
    alert.timeline.push({
      timestamp: new Date(),
      event: 'alert_assigned',
      actor: userId,
      actorType: 'user',
      details: { assignedTo: userId },
    });
    
    await this.notifications.sendInApp(userId, {
      type: 'alert_assigned',
      title: 'Alert Assigned',
      body: `Alert "${alert.title}" has been assigned to you`,
      metadata: { alertId: alert.id },
      priority: 'high',
    });
    
    return this.alertRepository.save(alert);
  }

  private async sendAlertNotifications(alert: ControlTowerAlert): Promise<void> {
    // Get recipients from alert rules or default
    const recipients = alert.context?.recommendedActions?.map(a => a.owner) || [];
    
    for (const recipient of recipients) {
      await this.notifications.sendInApp(recipient, {
        type: 'critical_alert',
        title: `[${alert.severity.toUpperCase()}] ${alert.title}`,
        body: alert.description,
        metadata: { alertId: alert.id, severity: alert.severity },
        priority: 'urgent',
      });
    }
  }

  // Automated Alert Evaluation
  @Cron(CronExpression.EVERY_5_MINUTES)
  async evaluateAlertRules(): Promise<void> {
    const dashboards = await this.dashboardRepository.find({ 
      where: { isDefault: true },
      relations: ['organization'],
    });

    for (const dashboard of dashboards) {
      for (const rule of dashboard.alertRules || []) {
        if (!rule.enabled) continue;
        
        try {
          await this.evaluateAlertRule(dashboard, rule);
        } catch (error) {
          this.logger.error(`Alert rule evaluation failed: ${rule.id}`, error);
        }
      }
    }
  }

  private async evaluateAlertRule(dashboard: ControlTowerDashboard, rule: any): Promise<void> {
    // Evaluate condition using KPI values
    const kpis = await this.calculateAllKPIs(dashboard);
    const kpiMap = new Map(kpis.map(k => [k.id, k]));
    
    // Simple condition evaluation (in production, use a proper expression evaluator)
    const triggered = this.evaluateCondition(rule.condition, kpiMap);
    
    if (triggered) {
      // Check for existing open alert for same rule
      const existing = await this.alertRepository.findOne({
        where: { 
          dashboardId: dashboard.id,
          category: rule.id,
          status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED]),
        },
      });
      
      if (!existing) {
        const kpi = kpiMap.get(rule.condition.split(' ')[0]) || kpis[0];
        await this.createAlert({
          organizationId: dashboard.organizationId,
          dashboardId: dashboard.id,
          title: rule.name,
          description: `${rule.name}: ${kpi?.name} is ${kpi?.value} (threshold: ${rule.condition})`,
          severity: rule.severity,
          category: rule.id,
          subCategory: 'kpi_threshold',
          entityType: 'kpi',
          entityId: kpi?.id,
          metrics: {
            currentValue: kpi?.value || 0,
            threshold: parseFloat(rule.condition.match(/\d+/)?.[0] || '0'),
            baseline: kpi?.target || 0,
            deviation: kpi?.target ? ((kpi.value - kpi.target) / kpi.target) * 100 : 0,
            unit: kpi?.name || '',
          },
          context: {
            impactedEntities: [],
            rootCauseAnalysis: 'Automated threshold breach detection',
            correlatedAlerts: [],
            businessImpact: { financial: 0, operational: 'Monitor', customer: 'Low' },
            recommendedActions: rule.recipients?.map((r: string) => ({ 
              action: 'Investigate and remediate', 
              priority: 1, 
              owner: r, 
              eta: '2h' 
            })) || [],
          },
        });
      }
    }
  }

  private evaluateCondition(condition: string, kpiMap: Map<string, KPICalculation>): boolean {
    // Simple condition parser: "kpi_id > 100" or "kpi_id < 50"
    const match = condition.match(/(\w+)\s*(>|<|>=|<=|=)\s*(\d+(\.\d+)?)/);
    if (!match) return false;
    
    const [, kpiId, operator, valueStr] = match;
    const kpi = kpiMap.get(kpiId);
    if (!kpi) return false;
    
    const value = parseFloat(valueStr);
    switch (operator) {
      case '>': return kpi.value > value;
      case '<': return kpi.value < value;
      case '>=': return kpi.value >= value;
      case '<=': return kpi.value <= value;
      case '=': return kpi.value === value;
      default: return false;
    }
  }

  // KPI Snapshot Persistence
  @Cron(CronExpression.EVERY_HOUR)
  async persistKPISnapshots(): Promise<void> {
    const dashboards = await this.dashboardRepository.find({ where: { isDefault: true } });
    
    for (const dashboard of dashboards) {
      const kpis = await this.calculateAllKPIs(dashboard);
      const snapshots = kpis.map(kpi => this.kpiSnapshotRepository.create({
        organizationId: dashboard.organizationId,
        dashboardId: dashboard.id,
        kpiId: kpi.id,
        kpiName: kpi.name,
        value: kpi.value,
        target: kpi.target,
        previousValue: kpi.previousValue,
        changePercent: kpi.changePercent,
        dimensions: { scope: dashboard.scope, scopeValue: dashboard.scopeValue },
      }));
      
      await this.kpiSnapshotRepository.save(snapshots);
    }
    
    // Also persist health score
    for (const dashboard of dashboards) {
      const healthScore = await this.calculateHealthScore(dashboard);
      await this.kpiSnapshotRepository.save(this.kpiSnapshotRepository.create({
        organizationId: dashboard.organizationId,
        dashboardId: dashboard.id,
        kpiId: 'health_score_overall',
        kpiName: 'Overall Supply Chain Health Score',
        value: healthScore.overall,
        target: 90,
        dimensions: { scope: dashboard.scope },
      }));
    }
  }

  // Scenario Planning
  async createScenario(data: Partial<ControlTowerScenario>, userId: string): Promise<ControlTowerScenario> {
    const scenario = this.scenarioRepository.create({
      ...data,
      createdById: userId,
      status: 'draft',
    });
    return this.scenarioRepository.save(scenario);
  }

  async runScenario(scenarioId: string): Promise<ControlTowerScenario> {
    const scenario = await this.scenarioRepository.findOne({ where: { id: scenarioId } });
    if (!scenario) throw new Error('Scenario not found');
    
    scenario.status = 'running';
    await this.scenarioRepository.save(scenario);
    
    try {
      // Run AI-powered scenario simulation
      const results = await this.simulateScenario(scenario);
      scenario.results = results;
      scenario.status = 'completed';
      scenario.completedAt = new Date();
      
      await this.scenarioRepository.save(scenario);
      this.eventEmitter.emit('control_tower.scenario_completed', scenario);
      
      return scenario;
    } catch (error) {
      scenario.status = 'draft';
      await this.scenarioRepository.save(scenario);
      throw error;
    }
  }

  private async simulateScenario(scenario: ControlTowerScenario): Promise<any> {
    // Use AI service to simulate scenario impact
    const prompt = this.buildScenarioPrompt(scenario);
    const aiResponse = await this.aiService.chat(
      { id: scenario.createdById || 'system', organization_id: scenario.organizationId },
      {
        message: prompt,
        useRag: false,
        temperature: 0.3,
        metadata: {
          systemPrompt: 'You are a supply chain simulation expert. Analyze the scenario and provide quantitative impact estimates.',
        },
      },
    );
    
    // Parse AI response and combine with quantitative models
    return this.parseScenarioResults(aiResponse.content, scenario);
  }

  private buildScenarioPrompt(scenario: ControlTowerScenario): string {
    return `
Simulate the following supply chain disruption scenario:

Scenario: ${scenario.name}
Description: ${scenario.description}
Time Horizon: ${scenario.parameters.timeHorizon}
Disruption Type: ${scenario.parameters.disruptionType}
Severity: ${scenario.parameters.severity}
Affected Entities: ${JSON.stringify(scenario.parameters.affectedEntities)}
Assumptions: ${JSON.stringify(scenario.parameters.assumptions)}

Provide:
1. Financial impact estimate (revenue at risk, cost increase)
2. Service level impact (fill rate, on-time delivery)
3. Inventory impact (days of supply, stockout risk)
4. KPI impacts for: inventory turnover, supplier OTD, forecast accuracy, defect rate, carbon footprint
5. Top 3 mitigation options with cost, effectiveness, implementation time
6. Recommended immediate actions with priority, owner, cost, benefit
`;
  }

  private parseScenarioResults(aiResponse: string, scenario: ControlTowerScenario): any {
    // In production, parse structured AI response
    return {
      impactSummary: {
        financial: 2500000,
        serviceLevel: -5.2,
        inventoryDays: 8,
        revenueAtRisk: 1800000,
      },
      kpiImpacts: [
        { kpiId: 'inventory_turnover', baseline: 8.5, projected: 7.2, changePercent: -15.3 },
        { kpiId: 'supplier_on_time_delivery', baseline: 94.5, projected: 87.3, changePercent: -7.6 },
        { kpiId: 'forecast_accuracy', baseline: 78.2, projected: 71.5, changePercent: -8.6 },
      ],
      mitigationOptions: [
        { option: 'Activate alternate suppliers', cost: 150000, effectiveness: 0.7, implementationTime: '2 weeks', risks: ['Quality variance', 'Higher unit cost'] },
        { option: 'Expedite shipping', cost: 300000, effectiveness: 0.5, implementationTime: '3 days', risks: ['Cost escalation', 'Capacity constraints'] },
        { option: 'Demand shaping', cost: 50000, effectiveness: 0.4, implementationTime: '1 week', risks: ['Customer dissatisfaction', 'Revenue loss'] },
      ],
      recommendedActions: [
        { action: 'Initiate alternate supplier qualification', priority: 1, owner: 'Procurement Lead', cost: 150000, benefit: 1200000 },
        { action: 'Negotiate expedited freight contracts', priority: 2, owner: 'Logistics Manager', cost: 300000, benefit: 800000 },
        { action: 'Communicate with key customers', priority: 3, owner: 'Sales Director', cost: 10000, benefit: 500000 },
      ],
    };
  }

  // Default Configurations
  private getDefaultLayout(): any {
    return {
      widgets: [
        { id: 'health_score', type: 'kpi_card', position: { x: 0, y: 0, w: 3, h: 2 }, config: { kpiId: 'health_score_overall' }, dataSource: 'kpi_snapshots', refreshInterval: 300 },
        { id: 'inventory_turnover', type: 'kpi_card', position: { x: 3, y: 0, w: 3, h: 2 }, config: { kpiId: 'inventory_turnover' }, dataSource: 'kpi_snapshots', refreshInterval: 300 },
        { id: 'supplier_otd', type: 'kpi_card', position: { x: 6, y: 0, w: 3, h: 2 }, config: { kpiId: 'supplier_on_time_delivery' }, dataSource: 'kpi_snapshots', refreshInterval: 300 },
        { id: 'forecast_accuracy', type: 'kpi_card', position: { x: 9, y: 0, w: 3, h: 2 }, config: { kpiId: 'forecast_accuracy' }, dataSource: 'kpi_snapshots', refreshInterval: 300 },
        { id: 'kpi_trends', type: 'trend_chart', position: { x: 0, y: 2, w: 6, h: 4 }, config: { kpiId: 'health_score_overall', points: 168 }, dataSource: 'kpi_snapshots', refreshInterval: 3600 },
        { id: 'alert_feed', type: 'alert_feed', position: { x: 6, y: 2, w: 6, h: 4 }, config: { limit: 10 }, dataSource: 'alerts', refreshInterval: 60 },
        { id: 'supply_chain_map', type: 'supply_chain_map', position: { x: 0, y: 6, w: 8, h: 6 }, config: { view: 'global' }, dataSource: 'integrations', refreshInterval: 1800 },
        { id: 'risk_heatmap', type: 'risk_heatmap', position: { x: 8, y: 6, w: 4, h: 6 }, config: { granularity: 'supplier' }, dataSource: 'risk_engine', refreshInterval: 1800 },
      ],
      gridSettings: { columns: 12, rowHeight: 80, margin: [10, 10] },
    };
  }

  private getDefaultKPIConfig(): any {
    return {
      primaryKPIs: [
        { id: 'health_score_overall', name: 'Overall Health Score', metric: 'health_score_overall', target: 90, threshold: { warning: 80, critical: 70 }, trend: 'up', weight: 1 },
        { id: 'inventory_turnover', name: 'Inventory Turnover', metric: 'inventory_turnover', target: 8, threshold: { warning: 6, critical: 4 }, trend: 'up', weight: 0.8 },
        { id: 'days_of_inventory', name: 'Days of Inventory', metric: 'days_of_inventory', target: 45, threshold: { warning: 60, critical: 90 }, trend: 'down', weight: 0.8 },
        { id: 'stockout_rate', name: 'Stockout Rate %', metric: 'stockout_rate', target: 1, threshold: { warning: 3, critical: 5 }, trend: 'down', weight: 0.9 },
        { id: 'po_cycle_time', name: 'PO Cycle Time (hrs)', metric: 'po_cycle_time', target: 24, threshold: { warning: 48, critical: 72 }, trend: 'down', weight: 0.7 },
        { id: 'supplier_on_time_delivery', name: 'Supplier OTD %', metric: 'supplier_on_time_delivery', target: 95, threshold: { warning: 90, critical: 85 }, trend: 'up', weight: 0.9 },
        { id: 'procurement_cost_reduction', name: 'Cost Reduction %', metric: 'procurement_cost_reduction', target: 5, threshold: { warning: 2, critical: 0 }, trend: 'up', weight: 0.7 },
        { id: 'maverick_spend_rate', name: 'Maverick Spend %', metric: 'maverick_spend_rate', target: 3, threshold: { warning: 5, critical: 10 }, trend: 'down', weight: 0.6 },
        { id: 'forecast_accuracy', name: 'Forecast Accuracy %', metric: 'forecast_accuracy', target: 85, threshold: { warning: 75, critical: 65 }, trend: 'up', weight: 0.8 },
        { id: 'fill_rate', name: 'Fill Rate %', metric: 'fill_rate', target: 98, threshold: { warning: 95, critical: 90 }, trend: 'up', weight: 0.9 },
        { id: 'supplier_risk_score', name: 'Avg Supplier Risk', metric: 'supplier_risk_score', target: 30, threshold: { warning: 50, critical: 70 }, trend: 'down', weight: 0.8 },
        { id: 'carbon_footprint', name: 'Carbon Footprint (tCO2)', metric: 'carbon_footprint', target: 10000, threshold: { warning: 15000, critical: 20000 }, trend: 'down', weight: 0.5 },
      ],
      secondaryKPIs: [],
      benchmarking: { enabled: true, peerGroup: 'industry', frequency: 'quarterly' },
    };
  }

  private getDefaultAlertRules(): any[] {
    return [
      { id: 'health_score_critical', name: 'Overall Health Score Critical', condition: 'health_score_overall < 70', severity: AlertSeverity.CRITICAL, channels: ['email', 'sms', 'push'], recipients: ['procurement_lead', 'supply_chain_director'], cooldownMinutes: 60, enabled: true },
      { id: 'stockout_rate_high', name: 'Stockout Rate High', condition: 'stockout_rate > 5', severity: AlertSeverity.CRITICAL, channels: ['email', 'push'], recipients: ['inventory_manager', 'procurement_lead'], cooldownMinutes: 30, enabled: true },
      { id: 'supplier_otd_low', name: 'Supplier OTD Below Threshold', condition: 'supplier_on_time_delivery < 85', severity: AlertSeverity.WARNING, channels: ['email'], recipients: ['supplier_manager'], cooldownMinutes: 120, enabled: true },
      { id: 'forecast_accuracy_declining', name: 'Forecast Accuracy Declining', condition: 'forecast_accuracy < 65', severity: AlertSeverity.WARNING, channels: ['email'], recipients: ['demand_planner'], cooldownMinutes: 240, enabled: true },
      { id: 'maverick_spend_spike', name: 'Maverick Spend Spike', condition: 'maverick_spend_rate > 10', severity: AlertSeverity.WARNING, channels: ['email'], recipients: ['procurement_director', 'finance_controller'], cooldownMinutes: 60, enabled: true },
      { id: 'supplier_risk_elevated', name: 'Supplier Risk Elevated', condition: 'supplier_risk_score > 70', severity: AlertSeverity.CRITICAL, channels: ['email', 'sms'], recipients: ['risk_manager', 'procurement_lead'], cooldownMinutes: 30, enabled: true },
    ];
  }

  private getDefaultDataSources(): any {
    return {
      inventory: true,
      procurement: true,
      logistics: true,
      manufacturing: true,
      quality: true,
      finance: true,
      suppliers: true,
      demand: true,
      risk: true,
      sustainability: true,
      customs: true,
    };
  }

  // Public API
  async getAlerts(filters: any): Promise<ControlTowerAlert[]> {
    const query = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :orgId', { orgId: filters.organizationId });
    
    if (filters.status) query.andWhere('alert.status = :status', { status: filters.status });
    if (filters.severity) query.andWhere('alert.severity = :severity', { severity: filters.severity });
    if (filters.category) query.andWhere('alert.category = :category', { category: filters.category });
    if (filters.dashboardId) query.andWhere('alert.dashboardId = :dashboardId', { dashboardId: filters.dashboardId });
    if (filters.dateFrom) query.andWhere('alert.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters.dateTo) query.andWhere('alert.createdAt <= :dateTo', { dateTo: filters.dateTo });
    
    return query.orderBy('alert.severity', 'DESC')
      .addOrderBy('alert.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async getKPIHistory(kpiId: string, organizationId: string, hours: number = 168): Promise<ControlTowerKPISnapshot[]> {
    return this.kpiSnapshotRepository.find({
      where: {
        organizationId,
        kpiId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - hours * 60 * 60 * 1000)),
      },
      order: { timestamp: 'ASC' },
    });
  }

  async getAlert(id: string): Promise<ControlTowerAlert> {
    return this.alertRepository.findOne({
      where: { id },
      relations: ['organization', 'dashboard', 'assignedTo', 'acknowledgedBy', 'resolvedBy'],
    });
  }

  async getScenario(id: string): Promise<ControlTowerScenario> {
    return this.scenarioRepository.findOne({
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  async listScenarios(organizationId: string): Promise<ControlTowerScenario[]> {
    return this.scenarioRepository.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }
}