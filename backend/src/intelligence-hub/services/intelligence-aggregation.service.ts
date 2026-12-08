import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { AdvancedAnalyticsService } from '../../advanced-analytics/advanced-analytics.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { ControlTowerService as SupplyChainControlTowerService } from '../../supply-chain-control-tower/services/control-tower.service';
import { RiskRadarService } from '../../risk-radar/risk-radar.service';
import { CrossModuleIntelligenceService } from '../../cross-module-intelligence/services/cross-module-intelligence.service';
import { BiService as BusinessIntelligenceService } from '../../business-intelligence/bi.service';
import { FinancialAnalyticsService } from '../../financial-analytics/financial-analytics.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { CustomerHealthScoringService } from '../../customer-health-scoring/customer-health-scoring.service';
import { OperationalCockpitService } from '../../operational-cockpit/operational-cockpit.service';
import { IntelligenceHubEntity, IntelligenceModuleType, IntelligenceStatus } from '../entities/intelligence-hub.entity';
import { InsightEntity } from '../entities/insight.entity';
import { ExecutiveBriefingEntity } from '../entities/executive-briefing.entity';
import { AnomalyAlertEntity } from '../entities/anomaly-alert.entity';

export interface AggregatedIntelligence {
  organization_id: string;
  timestamp: Date;
  executive_summary: string;
  module_health: Record<string, ModuleHealth>;
  cross_module_insights: CrossModuleInsight[];
  kpi_dashboard: KPIDashboard;
  risk_landscape: RiskLandscape;
  opportunities: Opportunity[];
  alerts_summary: AlertsSummary;
  trends: TrendAnalysis[];
}

interface ModuleHealth {
  module: string;
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  health_score: number;
  key_metrics: Record<string, { value: number; trend: 'up' | 'down' | 'stable'; status: 'good' | 'warning' | 'critical' }>;
  active_insights: number;
  active_anomalies: number;
  last_updated: Date;
}

interface CrossModuleInsight {
  type: 'correlation' | 'tradeoff' | 'synergy' | 'risk_cascade';
  modules: string[];
  description: string;
  impact: 'high' | 'medium' | 'low';
  confidence: number;
  recommendation: string;
}

interface KPIDashboard {
  financial: Record<string, KPIValue>;
  operational: Record<string, KPIValue>;
  supply_chain: Record<string, KPIValue>;
  customer: Record<string, KPIValue>;
  sustainability: Record<string, KPIValue>;
}

interface KPIValue {
  current: number;
  target: number;
  previous: number;
  trend: 'improving' | 'stable' | 'declining';
  status: 'on_track' | 'at_risk' | 'off_track';
  unit: string;
}

interface RiskLandscape {
  overall_risk_score: number;
  top_risks: Array<{ id: string; title: string; category: string; score: number; trend: string; mitigation: string }>;
  risk_by_category: Record<string, number>;
  emerging_risks: string[];
}

interface Opportunity {
  id: string;
  title: string;
  description: string;
  estimated_value: number;
  confidence: number;
  timeline: string;
  modules: string[];
  status: 'identified' | 'validated' | 'in_progress' | 'captured';
}

interface AlertsSummary {
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
  top_alert_modules: string[];
}

interface TrendAnalysis {
  metric: string;
  module: string;
  direction: 'improving' | 'stable' | 'declining';
  magnitude: number;
  confidence: number;
  forecast: 'continue' | 'accelerate' | 'reverse';
}

@Injectable()
export class IntelligenceAggregationService {
  private readonly logger = new Logger(IntelligenceAggregationService.name);
  private cache: Map<string, { data: AggregatedIntelligence; expires: Date }> = new Map();
  private readonly CACHE_TTL_MS = 15 * 60 * 1000;

  constructor(
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(ExecutiveBriefingEntity)
    private readonly briefingRepo: Repository<ExecutiveBriefingEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly advancedAnalytics: AdvancedAnalyticsService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly controlTower: SupplyChainControlTowerService,
    private readonly riskRadar: RiskRadarService,
    private readonly crossModuleIntelligence: CrossModuleIntelligenceService,
    private readonly bi: BusinessIntelligenceService,
    private readonly financialAnalytics: FinancialAnalyticsService,
    private readonly spendAnalytics: SpendAnalyticsService,
    private readonly supplierIntelligence: SupplierIntelligenceService,
    private readonly customerHealth: CustomerHealthScoringService,
    private readonly operationalCockpit: OperationalCockpitService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getAggregatedIntelligence(
    organizationId: string,
    forceRefresh = false,
  ): Promise<AggregatedIntelligence> {
    const cacheKey = `intelligence:${organizationId}`;
    const cached = this.cache.get(cacheKey);

    if (!forceRefresh && cached && cached.expires > new Date()) {
      return cached.data;
    }

    const intelligence = await this.buildAggregatedIntelligence(organizationId);

    this.cache.set(cacheKey, {
      data: intelligence,
      expires: new Date(Date.now() + this.CACHE_TTL_MS),
    });

    this.eventEmitter.emit('intelligence.aggregated', { organization_id: organizationId, intelligence });
    return intelligence;
  }

  private async buildAggregatedIntelligence(organizationId: string): Promise<AggregatedIntelligence> {
    const [
      moduleHealth,
      crossModuleInsights,
      kpiDashboard,
      riskLandscape,
      opportunities,
      alertsSummary,
      trends,
    ] = await Promise.all([
      this.assessModuleHealth(organizationId),
      this.generateCrossModuleInsights(organizationId),
      this.buildKPIDashboard(organizationId),
      this.assessRiskLandscape(organizationId),
      this.identifyOpportunities(organizationId),
      this.summarizeAlerts(organizationId),
      this.analyzeTrends(organizationId),
    ]);

    const executiveSummary = this.generateExecutiveSummary({
      moduleHealth,
      crossModuleInsights,
      kpiDashboard,
      riskLandscape,
      opportunities,
      alertsSummary,
    });

    return {
      organization_id: organizationId,
      timestamp: new Date(),
      executive_summary: executiveSummary,
      module_health: moduleHealth,
      cross_module_insights: crossModuleInsights,
      kpi_dashboard: kpiDashboard,
      risk_landscape: riskLandscape,
      opportunities,
      alerts_summary: alertsSummary,
      trends,
    };
  }

  private async assessModuleHealth(organizationId: string): Promise<Record<string, ModuleHealth>> {
    const hubs = await this.hubRepo.find({ where: { organization_id: organizationId } });
    const health: Record<string, ModuleHealth> = {};
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    for (const hub of hubs) {
      const [insights, anomalies, metrics] = await Promise.all([
        this.insightRepo.count({
          where: { organization_id: organizationId, module_type: hub.module_type, status: In(['new', 'acknowledged']) },
        }),
        this.anomalyRepo.count({
          where: { organization_id: organizationId, module: hub.module_type, detected_at: Between(weekAgo, now) },
        }),
        this.fetchModuleMetrics(organizationId, hub.module_type),
      ]);

      const healthScore = this.calculateHealthScore(hub, insights, anomalies, metrics);
      const status = healthScore >= 80 ? 'healthy' : healthScore >= 60 ? 'warning' : healthScore >= 40 ? 'critical' : 'unknown';

      health[hub.module_type] = {
        module: hub.module_type,
        status,
        health_score: healthScore,
        key_metrics: this.formatKeyMetrics(metrics),
        active_insights: insights,
        active_anomalies: anomalies,
        last_updated: hub.last_processed_at || hub.updated_at,
      };
    }

    return health;
  }

  private async fetchModuleMetrics(
    organizationId: string,
    module: string,
  ): Promise<Record<string, number>> {
    try {
      // The advanced analytics platform exposes organization-level summary
      // counters plus KPI scorecards; combine them into a metric snapshot.
      const summary = await this.advancedAnalytics.getAnalyticsSummary(organizationId);
      const metrics: Record<string, number> = {
        dashboards: summary.dashboards,
        reports: summary.reports,
        kpis: summary.kpis,
      };
      const kpis = await this.advancedAnalytics.listKpis(organizationId);
      for (const kpi of kpis) {
        metrics[kpi.kpi_name] = Number(kpi.value) || 0;
      }
      return metrics;
    } catch {
      return {};
    }
  }

  private calculateHealthScore(
    hub: IntelligenceHubEntity,
    insights: number,
    anomalies: number,
    metrics: Record<string, number>,
  ): number {
    let score = 100;

    if (hub.status !== IntelligenceStatus.ACTIVE) score -= 30;
    if (hub.health_score < 100) score = Math.min(score, hub.health_score);

    const criticalInsights = insights > 10 ? 15 : insights > 5 ? 10 : insights > 0 ? 5 : 0;
    score -= criticalInsights;

    const anomalyPenalty = anomalies > 20 ? 25 : anomalies > 10 ? 15 : anomalies > 5 ? 10 : anomalies > 0 ? 5 : 0;
    score -= anomalyPenalty;

    return Math.max(0, Math.min(100, score));
  }

  private formatKeyMetrics(metrics: Record<string, number>): Record<string, { value: number; trend: 'up' | 'down' | 'stable'; status: 'good' | 'warning' | 'critical' }> {
    const result: Record<string, { value: number; trend: 'up' | 'down' | 'stable'; status: 'good' | 'warning' | 'critical' }> = {};
    for (const [key, value] of Object.entries(metrics)) {
      result[key] = { value, trend: 'stable', status: 'good' };
    }
    return result;
  }

  private async generateCrossModuleInsights(organizationId: string): Promise<CrossModuleInsight[]> {
    const insights: CrossModuleInsight[] = [];

    try {
      const recommendations = await this.crossModuleIntelligence.generateRecommendations(organizationId);
      for (const rec of recommendations) {
        insights.push({
          type: 'correlation',
          modules: [rec.type || 'cross_module'],
          description: `${rec.title}: ${rec.description}`,
          impact: rec.priority === 'high' ? 'high' : 'medium',
          confidence: 80,
          recommendation: rec.actions?.join('; ') || rec.description,
        });
      }
    } catch {
      // Correlation service might not be available
    }

    try {
      const tradeoffs = await this.identifyTradeoffs(organizationId);
      insights.push(...tradeoffs);
    } catch {}

    try {
      const synergies = await this.identifySynergies(organizationId);
      insights.push(...synergies);
    } catch {}

    try {
      const riskCascades = await this.identifyRiskCascades(organizationId);
      insights.push(...riskCascades);
    } catch {}

    return insights.sort((a, b) => b.confidence - a.confidence).slice(0, 20);
  }

  private async identifyTradeoffs(organizationId: string): Promise<CrossModuleInsight[]> {
    const tradeoffs: CrossModuleInsight[] = [];

    const [procurement, inventory] = await Promise.all([
      this.fetchModuleMetrics(organizationId, 'procurement'),
      this.fetchModuleMetrics(organizationId, 'inventory'),
    ]);

    if (procurement['po_cycle_time_days'] > 10 && inventory['stockout_rate'] > 3) {
      tradeoffs.push({
        type: 'tradeoff',
        modules: ['procurement', 'inventory'],
        description: 'Long procurement cycles (PO cycle time > 10 days) driving inventory stockouts (> 3%)',
        impact: 'high',
        confidence: 85,
        recommendation: 'Implement vendor-managed inventory for critical items and blanket POs to reduce cycle time',
      });
    }

    const [sales, supplyChain] = await Promise.all([
      this.fetchModuleMetrics(organizationId, 'sales'),
      this.fetchModuleMetrics(organizationId, 'supply_chain'),
    ]);

    if (sales['forecast_accuracy'] < 80 && supplyChain['lead_time_cv'] > 0.3) {
      tradeoffs.push({
        type: 'tradeoff',
        modules: ['sales', 'supply_chain'],
        description: 'Poor forecast accuracy combined with high lead time variability creating bullwhip effect',
        impact: 'high',
        confidence: 80,
        recommendation: 'Deploy demand sensing AI and collaborate with suppliers on forecast sharing',
      });
    }

    return tradeoffs;
  }

  private async identifySynergies(organizationId: string): Promise<CrossModuleInsight[]> {
    const synergies: CrossModuleInsight[] = [];

    const [procurement, sustainability] = await Promise.all([
      this.fetchModuleMetrics(organizationId, 'procurement'),
      this.fetchModuleMetrics(organizationId, 'sustainability'),
    ]);

    if (procurement['sustainable_spend_pct'] > 50 && sustainability['carbon_intensity'] < 50) {
      synergies.push({
        type: 'synergy',
        modules: ['procurement', 'sustainability'],
        description: 'High sustainable procurement spend correlating with low carbon intensity',
        impact: 'medium',
        confidence: 75,
        recommendation: 'Expand sustainable sourcing criteria to more categories and track scope 3 emissions reduction',
      });
    }

    return synergies;
  }

  private async identifyRiskCascades(organizationId: string): Promise<CrossModuleInsight[]> {
    const cascades: CrossModuleInsight[] = [];

    try {
      // The risk radar exposes a portfolio summary; derive cascade candidates
      // from its top risks and per-category distribution.
      const riskAssessment = await this.riskRadar.radarSummary(organizationId);
      for (const risk of riskAssessment.topRisks || []) {
        const score = Number(risk.composite_score) || 0;
        const categoryCount = Number(riskAssessment.byCategory?.[risk.category] || 0);
        if (score > 80 && categoryCount > 2) {
          cascades.push({
            type: 'risk_cascade',
            modules: ['risk', risk.category],
            description: `Risk "${risk.title}" (score: ${score}) cascading across ${categoryCount} risks in category ${risk.category}`,
            impact: score > 85 ? 'high' : 'medium',
            confidence: 75,
            recommendation: 'Implement cross-module risk mitigation program',
          });
        }
      }
    } catch {}

    return cascades;
  }

  private async buildKPIDashboard(organizationId: string): Promise<KPIDashboard> {
    const [financial, operational, supplyChain, customer, sustainability] = await Promise.all([
      this.getFinancialKPIs(organizationId),
      this.getOperationalKPIs(organizationId),
      this.getSupplyChainKPIs(organizationId),
      this.getCustomerKPIs(organizationId),
      this.getSustainabilityKPIs(organizationId),
    ]);

    return { financial, operational, supply_chain: supplyChain, customer, sustainability };
  }

  private async getFinancialKPIs(organizationId: string): Promise<Record<string, KPIValue>> {
    try {
      const dashboard = await this.financialAnalytics.getFinancialDashboard(organizationId);
      const entries = Object.entries(dashboard).filter(([, value]) => typeof value === 'number');
      return entries.reduce((acc, [key, value]) => {
        acc[key] = {
          current: value as number,
          target: value as number,
          previous: value as number,
          trend: 'stable',
          status: 'on_track',
          unit: '',
        };
        return acc;
      }, {} as Record<string, KPIValue>);
    } catch {
      return {};
    }
  }

  private async getOperationalKPIs(organizationId: string): Promise<Record<string, KPIValue>> {
    try {
      const overview = await this.operationalCockpit.getCockpitOverview(organizationId);
      return overview.kpis.reduce((acc, kpi) => {
        const value = Number(kpi.current_value) || 0;
        const target = Number(kpi.target_value) || value;
        acc[kpi.name] = {
          current: value,
          target,
          previous: value,
          trend: 'stable',
          status: 'on_track',
          unit: kpi.unit || '',
        };
        return acc;
      }, {} as Record<string, KPIValue>);
    } catch {
      return {};
    }
  }

  private async getSupplyChainKPIs(organizationId: string): Promise<Record<string, KPIValue>> {
    try {
      const dashboards = await this.controlTower.listDashboards(organizationId);
      if (!dashboards.length) return {};
      const calculations = await this.controlTower.calculateAllKPIs(dashboards[0]);
      return calculations.reduce((acc, calculation) => {
        const value = Number(calculation.value) || 0;
        acc[calculation.name] = {
          current: value,
          target: Number(calculation.target) || value,
          previous: value,
          trend: 'stable',
          status: calculation.status,
          unit: '',
        };
        return acc;
      }, {} as Record<string, KPIValue>);
    } catch {
      return {};
    }
  }

  private async getCustomerKPIs(organizationId: string): Promise<Record<string, KPIValue>> {
    try {
      const summary = await this.customerHealth.getHealthSummary(organizationId);
      return Object.entries(summary).reduce((acc, [key, value]) => {
        if (typeof value === 'number') {
          acc[key] = {
            current: value,
            target: value,
            previous: value,
            trend: 'stable',
            status: 'on_track',
            unit: '',
          };
        }
        return acc;
      }, {} as Record<string, KPIValue>);
    } catch {
      return {};
    }
  }

  private async getSustainabilityKPIs(organizationId: string): Promise<Record<string, KPIValue>> {
    try {
      const metrics = await this.fetchModuleMetrics(organizationId, 'sustainability');
      return Object.entries(metrics).reduce((acc, [key, value]) => {
        acc[key] = { current: value, target: value * 1.1, previous: value * 0.95, trend: 'improving', status: 'on_track', unit: '' };
        return acc;
      }, {} as Record<string, KPIValue>);
    } catch {
      return {};
    }
  }

  private async assessRiskLandscape(organizationId: string): Promise<RiskLandscape> {
    try {
      // The risk radar exposes a portfolio summary; derive the landscape from it.
      const assessment = await this.riskRadar.radarSummary(organizationId);
      return {
        overall_risk_score: Number(assessment.worstComposite) || 0,
        top_risks: (assessment.topRisks || []).slice(0, 10).map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          score: Number(r.composite_score) || 0,
          trend: 'stable',
          mitigation: 'TBD',
        })),
        risk_by_category: assessment.byCategory || {},
        emerging_risks: assessment.risingTrends || [],
      };
    } catch {
      return {
        overall_risk_score: 0,
        top_risks: [],
        risk_by_category: {},
        emerging_risks: [],
      };
    }
  }

  private async identifyOpportunities(organizationId: string): Promise<Opportunity[]> {
    const opportunities: Opportunity[] = [];

    try {
      const savings = await this.spendAnalytics.getSavingsPipeline(organizationId);
      const list = Array.isArray(savings) ? savings : (savings as any)?.initiatives || [];
      for (const s of list.slice(0, 5)) {
        opportunities.push({
          id: `savings-${s.id || s.category || 'spend'}`,
          title: `Spend optimization: ${s.title || s.category || 'Category'}`,
          description: s.description || 'Identified spend savings initiative',
          estimated_value: Number(s.targetSavings ?? s.estimated_savings ?? 0),
          confidence: Number(s.confidence ?? 0.75),
          timeline: s.targetDate ? String(s.targetDate) : '90d',
          modules: ['procurement', 'finance'],
          status: 'identified',
        });
      }
    } catch {}

    try {
      const marketIntel = await this.supplierIntelligence.getMarketIntelligence(organizationId, 'all');
      const list = Array.isArray(marketIntel) ? marketIntel : [];
      for (const s of list.slice(0, 5)) {
        opportunities.push({
          id: `supplier-${(s as any).id}`,
          title: (s as any).title || 'Supplier Optimization',
          description: (s as any).summary || (s as any).description || '',
          estimated_value: Number((s as any).estimatedImpact ?? (s as any).estimated_value ?? 25000),
          confidence: Number((s as any).confidence ?? 0.7),
          timeline: '90d',
          modules: ['procurement', 'supply_chain'],
          status: 'identified',
        });
      }
    } catch {}

    try {
      const expansionFn = (this.customerHealth as any).identifyExpansionOpportunities;
      const revenueOpps = typeof expansionFn === 'function'
        ? await expansionFn.call(this.customerHealth, organizationId)
        : [];
      for (const r of (revenueOpps || []).slice(0, 5)) {
        opportunities.push({
          id: `revenue-${r.customer_id}`,
          title: `Expansion: ${r.customer_name}`,
          description: r.description,
          estimated_value: r.estimated_value,
          confidence: r.confidence,
          timeline: r.timeline,
          modules: ['sales', 'customer_success'],
          status: 'identified',
        });
      }
    } catch {}

    return opportunities.sort((a, b) => b.estimated_value * b.confidence - a.estimated_value * a.confidence);
  }

  private async summarizeAlerts(organizationId: string): Promise<AlertsSummary> {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const anomalies = await this.anomalyRepo.find({
      where: { organization_id: organizationId, detected_at: Between(dayAgo, now) },
    });

    const bySeverity = anomalies.reduce((acc, a) => {
      acc[a.severity] = (acc[a.severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byModule = anomalies.reduce((acc, a) => {
      acc[a.module] = (acc[a.module] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      critical: bySeverity['critical'] || 0,
      high: bySeverity['high'] || 0,
      medium: bySeverity['medium'] || 0,
      low: bySeverity['low'] || 0,
      total: anomalies.length,
      top_alert_modules: Object.entries(byModule)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([m]) => m),
    };
  }

  private async analyzeTrends(organizationId: string): Promise<TrendAnalysis[]> {
    const trends: TrendAnalysis[] = [];

    const hubs = await this.hubRepo.find({ where: { organization_id: organizationId } });
    for (const hub of hubs) {
      try {
        const forecasts = await this.predictiveAnalytics.getDemandForecasts(organizationId, { limit: 5 });
        const list = Array.isArray(forecasts) ? forecasts : [];
        for (const f of list) {
          const direction = (f as any).trend === 'increasing' ? 'improving' : (f as any).trend === 'decreasing' ? 'declining' : 'stable';
          trends.push({
            metric: (f as any).productId || (f as any).category || 'demand',
            module: hub.module_type,
            direction,
            magnitude: Number((f as any).growthRate ?? 0),
            confidence: Number((f as any).confidence ?? 75),
            forecast: 'continue' as const,
          });
        }
      } catch {}
    }

    return trends.sort((a, b) => b.magnitude - a.magnitude).slice(0, 20);
  }

  private generateExecutiveSummary(data: {
    moduleHealth: Record<string, ModuleHealth>;
    crossModuleInsights: CrossModuleInsight[];
    kpiDashboard: KPIDashboard;
    riskLandscape: RiskLandscape;
    opportunities: Opportunity[];
    alertsSummary: AlertsSummary;
  }): string {
    const healthyModules = Object.values(data.moduleHealth).filter((m) => m.status === 'healthy').length;
    const totalModules = Object.keys(data.moduleHealth).length;
    const criticalRisks = data.riskLandscape.top_risks.filter((r) => r.score > 80).length;
    const highValueOpps = data.opportunities.filter((o) => o.estimated_value > 100000).length;

    let summary = `Enterprise Intelligence Summary: ${healthyModules}/${totalModules} modules healthy. `;
    summary += `${data.alertsSummary.critical + data.alertsSummary.high} critical/high alerts active. `;
    summary += `${criticalRisks} critical risks identified. `;
    summary += `${highValueOpps} high-value opportunities (>$100K) available. `;

    if (data.crossModuleInsights.length > 0) {
      const highImpact = data.crossModuleInsights.filter((i) => i.impact === 'high').length;
      summary += `${highImpact} high-impact cross-module insights require attention.`;
    }

    return summary;
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async refreshCache(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    for (const hub of hubs) {
      if (hub.organization_id !== 'system') {
        this.cache.delete(`intelligence:${hub.organization_id}`);
      }
    }
  }

  async invalidateCache(organizationId: string): Promise<void> {
    this.cache.delete(`intelligence:${organizationId}`);
  }
}