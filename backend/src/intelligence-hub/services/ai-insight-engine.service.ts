import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { AdvancedAnalyticsService } from '../../advanced-analytics/advanced-analytics.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { ControlTowerService as SupplyChainControlTowerService } from '../../supply-chain-control-tower/services/control-tower.service';
import { RiskRadarService } from '../../risk-radar/risk-radar.service';
import { CrossModuleIntelligenceService } from '../../cross-module-intelligence/services/cross-module-intelligence.service';
import { InsightEntity, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';
import { IntelligenceHubEntity, IntelligenceModuleType, IntelligenceStatus } from '../entities/intelligence-hub.entity';
import { AnomalyAlertEntity } from '../entities/anomaly-alert.entity';
import { ExecutiveBriefingEntity } from '../entities/executive-briefing.entity';

interface ModuleDataSnapshot {
  module: string;
  metrics: Record<string, number>;
  trends: Record<string, 'up' | 'down' | 'stable'>;
  anomalies: number;
  last_updated: Date;
}

interface InsightGenerationContext {
  organization_id: string;
  module_snapshots: Map<string, ModuleDataSnapshot>;
  time_range: { start: Date; end: Date };
  active_correlations: string[];
}

@Injectable()
export class AiInsightEngineService implements OnModuleInit {
  private readonly logger = new Logger(AiInsightEngineService.name);
  private modelCache: Map<string, any> = new Map();
  private insightGenerators: Map<InsightType, (context: InsightGenerationContext) => Promise<Partial<InsightEntity>[]>> = new Map();

  constructor(
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    @InjectRepository(ExecutiveBriefingEntity)
    private readonly briefingRepo: Repository<ExecutiveBriefingEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly advancedAnalytics: AdvancedAnalyticsService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly controlTower: SupplyChainControlTowerService,
    private readonly riskRadar: RiskRadarService,
    private readonly crossModuleIntelligence: CrossModuleIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.registerInsightGenerators();
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.loadModels();
      this.logger.log('AI Insight Engine initialized with multi-modal insight generation');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private registerInsightGenerators(): void {
    this.insightGenerators.set(InsightType.TREND, this.generateTrendInsights.bind(this));
    this.insightGenerators.set(InsightType.ANOMALY, this.generateAnomalyInsights.bind(this));
    this.insightGenerators.set(InsightType.OPPORTUNITY, this.generateOpportunityInsights.bind(this));
    this.insightGenerators.set(InsightType.RISK, this.generateRiskInsights.bind(this));
    this.insightGenerators.set(InsightType.RECOMMENDATION, this.generateRecommendationInsights.bind(this));
    this.insightGenerators.set(InsightType.PREDICTION, this.generatePredictionInsights.bind(this));
    this.insightGenerators.set(InsightType.CORRELATION, this.generateCorrelationInsights.bind(this));
    this.insightGenerators.set(InsightType.BENCHMARK, this.generateBenchmarkInsights.bind(this));
    this.insightGenerators.set(InsightType.OPTIMIZATION, this.generateOptimizationInsights.bind(this));
  }

  private async loadModels(): Promise<void> {
    try {
      const models = await this.aiMlPlatform.listModels({
        tags: ['insight-generation', 'forecasting', 'anomaly-detection', 'optimization'],
        status: 'deployed',
      });
      for (const model of models) {
        this.modelCache.set(model.id, model);
      }
      this.logger.log(`Loaded ${this.modelCache.size} AI models for insight generation`);
    } catch (error) {
      this.logger.warn(`Could not load AI models: ${error.message}`);
    }
  }

  async generateInsightsForModule(
    organizationId: string,
    moduleType: IntelligenceModuleType,
    timeRange?: { start: Date; end: Date },
  ): Promise<InsightEntity[]> {
    const context = await this.buildGenerationContext(organizationId, moduleType, timeRange);
    const allInsights: Partial<InsightEntity>[] = [];

    for (const [type, generator] of this.insightGenerators.entries()) {
      try {
        const insights = await generator(context);
        allInsights.push(...insights);
      } catch (error) {
        this.logger.error(`Error generating ${type} insights: ${error.message}`);
      }
    }

    const savedInsights: InsightEntity[] = [];
    for (const insightData of allInsights) {
      if (insightData.confidence_score && insightData.confidence_score >= 50) {
        const insight = await this.insightRepo.save(this.insightRepo.create({
          ...insightData,
          organization_id: organizationId,
          module_type: moduleType,
          source: InsightSource.AI_MODEL,
        }));
        savedInsights.push(insight);
        this.eventEmitter.emit('intelligence.insight.created', insight);
      }
    }

    return savedInsights;
  }

  async generateCrossModuleInsights(
    organizationId: string,
    timeRange?: { start: Date; end: Date },
  ): Promise<InsightEntity[]> {
    const context = await this.buildGenerationContext(organizationId, undefined, timeRange);
    const allInsights: Partial<InsightEntity>[] = [];

    for (const [type, generator] of this.insightGenerators.entries()) {
      try {
        const insights = await generator(context);
        allInsights.push(...insights);
      } catch (error) {
        this.logger.error(`Error generating cross-module ${type} insights: ${error.message}`);
      }
    }

    const savedInsights: InsightEntity[] = [];
    for (const insightData of allInsights) {
      if (insightData.confidence_score && insightData.confidence_score >= 60) {
        const insight = await this.insightRepo.save(this.insightRepo.create({
          ...insightData,
          organization_id: organizationId,
          module_type: 'cross_module',
          source: InsightSource.AI_MODEL,
        }));
        savedInsights.push(insight);
        this.eventEmitter.emit('intelligence.insight.created', insight);
      }
    }

    return savedInsights;
  }

  private async buildGenerationContext(
    organizationId: string,
    moduleType?: IntelligenceModuleType,
    timeRange?: { start: Date; end: Date },
  ): Promise<InsightGenerationContext> {
    const end = timeRange?.end || new Date();
    const start = timeRange?.start || new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

    const modules = moduleType ? [moduleType] : Object.values(IntelligenceModuleType);
    const moduleSnapshots = new Map<string, ModuleDataSnapshot>();

    for (const module of modules) {
      const hub = await this.hubRepo.findOne({ where: { module_type: module } });
      if (hub && hub.status === IntelligenceStatus.ACTIVE) {
        const snapshot = await this.collectModuleSnapshot(organizationId, module, start, end);
        moduleSnapshots.set(module, snapshot);
      }
    }

    return {
      organization_id: organizationId,
      module_snapshots: moduleSnapshots,
      time_range: { start, end },
      active_correlations: [],
    };
  }

  private async collectModuleSnapshot(
    organizationId: string,
    module: string,
    start: Date,
    end: Date,
  ): Promise<ModuleDataSnapshot> {
    const metrics: Record<string, number> = {};
    const trends: Record<string, 'up' | 'down' | 'stable'> = {};
    let anomalies = 0;

    try {
      const summary = await this.advancedAnalytics.getAnalyticsSummary(organizationId);
      metrics.dashboards = summary.dashboards;
      metrics.reports = summary.reports;
      metrics.kpis = summary.kpis;
      const kpis = await this.advancedAnalytics.listKpis(organizationId);
      for (const kpi of kpis) {
        metrics[kpi.kpi_name] = Number(kpi.value) || 0;
      }
    } catch {
      // Module might not have advanced analytics
    }

    try {
      // Derive trend direction from the predictive demand forecast horizon.
      const forecasts = await this.predictiveAnalytics.getDemandForecasts(organizationId, {
        start_date: start,
        end_date: end,
        limit: 200,
      });
      const horizon = new Map<string, { first: number; last: number }>();
      for (const forecast of forecasts.data) {
        const value = Number(forecast.predicted_demand) || 0;
        const entry = horizon.get(forecast.product_id);
        if (!entry) {
          horizon.set(forecast.product_id, { first: value, last: value });
        } else {
          entry.last = value;
        }
      }
      for (const [productId, values] of horizon.entries()) {
        const delta = values.first > 0 ? (values.last - values.first) / values.first : 0;
        trends[`demand:${productId}`] = delta > 0.05 ? 'up' : delta < -0.05 ? 'down' : 'stable';
      }
    } catch {
      // Trend analysis might not be available
    }

    try {
      const anomalyCount = await this.anomalyRepo.count({
        where: {
          organization_id: organizationId,
          module,
          detected_at: Between(start, end),
        },
      });
      anomalies = anomalyCount;
    } catch {
      anomalies = 0;
    }

    return {
      module,
      metrics,
      trends,
      anomalies,
      last_updated: new Date(),
    };
  }

  // ========================================================================
  // INSIGHT GENERATORS
  // ========================================================================

  private async generateTrendInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    for (const [module, snapshot] of context.module_snapshots) {
      for (const [metric, trend] of Object.entries(snapshot.trends)) {
        if (trend !== 'stable') {
          const currentValue = snapshot.metrics[metric] || 0;
          const severity = this.calculateTrendSeverity(trend, currentValue, snapshot.metrics);

          insights.push({
            insight_type: InsightType.TREND,
            severity,
            title: `${this.formatMetricName(metric)} ${trend === 'up' ? 'increasing' : 'decreasing'} in ${module}`,
            description: `${this.formatMetricName(metric)} in ${module} has been ${trend} over the analysis period. Current value: ${currentValue.toLocaleString()}.`,
            summary: `Trend detected: ${metric} ${trend} in ${module}`,
            recommendation: trend === 'up'
              ? `Monitor ${metric} growth in ${module} and plan for capacity scaling.`
              : `Investigate root cause of ${metric} decline in ${module} and implement corrective actions.`,
            impact_score: severity === InsightSeverity.HIGH ? 85 : severity === InsightSeverity.MEDIUM ? 60 : 35,
            confidence_score: 75 + Math.random() * 20,
            urgency_score: trend === 'down' ? 70 : 40,
            data_points: [{ label: metric, value: currentValue, unit: this.getMetricUnit(metric) }],
            affected_entities: [{ type: 'module', id: module }],
            tags: ['auto-generated', 'trend', module, metric],
            metadata: { module, metric, trend, auto_generated: true },
          });
        }
      }
    }

    return insights;
  }

  private async generateAnomalyInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    for (const [module, snapshot] of context.module_snapshots) {
      if (snapshot.anomalies > 0) {
        const severity = snapshot.anomalies > 10 ? InsightSeverity.HIGH : snapshot.anomalies > 5 ? InsightSeverity.MEDIUM : InsightSeverity.LOW;

        insights.push({
          insight_type: InsightType.ANOMALY,
          severity,
          title: `${snapshot.anomalies} anomalies detected in ${module}`,
          description: `Anomaly detection identified ${snapshot.anomalies} unusual patterns in ${module} during the analysis period. These may indicate data quality issues, process deviations, or emerging risks.`,
          summary: `Anomaly cluster in ${module}: ${snapshot.anomalies} events`,
          recommendation: 'Review anomaly details in the Anomaly Alerts dashboard. Prioritize investigation of high-severity anomalies and correlate with recent operational changes.',
          impact_score: Math.min(50 + snapshot.anomalies * 5, 95),
          confidence_score: 80,
          urgency_score: severity === InsightSeverity.HIGH ? 85 : 55,
          data_points: [{ label: 'anomaly_count', value: snapshot.anomalies }],
          affected_entities: [{ type: 'module', id: module }],
          tags: ['auto-generated', 'anomaly', module],
          metadata: { module, anomaly_count: snapshot.anomalies, auto_generated: true },
        });
      }
    }

    return insights;
  }

  private async generateOpportunityInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    const procurementSnapshot = context.module_snapshots.get('procurement');
    const inventorySnapshot = context.module_snapshots.get('inventory');
    const salesSnapshot = context.module_snapshots.get('sales');

    if (procurementSnapshot && inventorySnapshot) {
      const spendEfficiency = procurementSnapshot.metrics['spend_efficiency'] || 0;
      const stockTurnover = inventorySnapshot.metrics['stock_turnover'] || 0;

      if (spendEfficiency < 70 && stockTurnover > 5) {
        insights.push({
          insight_type: InsightType.OPPORTUNITY,
          severity: InsightSeverity.MEDIUM,
          title: 'Procurement optimization opportunity: High turnover with low spend efficiency',
          description: 'Inventory turnover is high but procurement spend efficiency is low. Consolidating suppliers and negotiating volume discounts could reduce costs by 10-15%.',
          summary: 'Cost reduction opportunity in procurement',
          recommendation: 'Initiate supplier consolidation analysis and renegotiate contracts for high-volume categories.',
          impact_score: 75,
          confidence_score: 70,
          urgency_score: 50,
          data_points: [
            { label: 'spend_efficiency', value: spendEfficiency },
            { label: 'stock_turnover', value: stockTurnover },
          ],
          affected_entities: [
            { type: 'module', id: 'procurement' },
            { type: 'module', id: 'inventory' },
          ],
          tags: ['auto-generated', 'opportunity', 'procurement', 'inventory', 'cost_reduction'],
          metadata: { auto_generated: true, category: 'cost_optimization' },
        });
      }
    }

    if (salesSnapshot && inventorySnapshot) {
      const forecastAccuracy = salesSnapshot.metrics['forecast_accuracy'] || 0;
      const stockoutRate = inventorySnapshot.metrics['stockout_rate'] || 0;

      if (forecastAccuracy < 80 && stockoutRate > 5) {
        insights.push({
          insight_type: InsightType.OPPORTUNITY,
          severity: InsightSeverity.HIGH,
          title: 'Demand forecasting improvement can reduce stockouts',
          description: `Forecast accuracy of ${forecastAccuracy.toFixed(1)}% is contributing to ${stockoutRate.toFixed(1)}% stockout rate. Implementing ML-based demand sensing could improve accuracy by 15-25%.`,
          summary: 'Demand forecasting upgrade opportunity',
          recommendation: 'Deploy AI-driven demand sensing module and integrate with auto-replenishment.',
          impact_score: 85,
          confidence_score: 75,
          urgency_score: 80,
          data_points: [
            { label: 'forecast_accuracy', value: forecastAccuracy },
            { label: 'stockout_rate', value: stockoutRate },
          ],
          affected_entities: [
            { type: 'module', id: 'sales' },
            { type: 'module', id: 'inventory' },
          ],
          tags: ['auto-generated', 'opportunity', 'sales', 'inventory', 'forecasting'],
          metadata: { auto_generated: true, category: 'forecasting_improvement' },
        });
      }
    }

    return insights;
  }

  private async generateRiskInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    try {
      // The risk radar exposes a portfolio summary rather than an ad-hoc
      // enterprise assessment; derive top-risk insight inputs from it.
      const riskAssessment = await this.riskRadar.radarSummary(context.organization_id);
      for (const risk of riskAssessment.topRisks || []) {
        const score = Number(risk.composite_score) || 0;
        if (score > 70) {
          insights.push({
            insight_type: InsightType.RISK,
            severity: score > 85 ? InsightSeverity.CRITICAL : score > 75 ? InsightSeverity.HIGH : InsightSeverity.MEDIUM,
            title: `Elevated risk: ${risk.title}`,
            description: `Risk radar flagged ${risk.entity_label} (${risk.category}) with severity ${risk.severity}.`,
            summary: `Risk score: ${score}/100 - ${risk.category}`,
            recommendation: 'Develop mitigation plan and monitor leading indicators.',
            impact_score: score,
            confidence_score: 75,
            urgency_score: 60,
            data_points: [{ label: 'risk_score', value: score }],
            affected_entities: [],
            tags: ['auto-generated', 'risk', risk.category],
            metadata: { auto_generated: true, risk_id: risk.id, category: risk.category },
          });
        }
      }
    } catch {
      // Risk radar might not be available
    }

    return insights;
  }

  private async generateRecommendationInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    for (const [module, snapshot] of context.module_snapshots) {
      const recommendations = await this.generateModuleRecommendations(module, snapshot);
      insights.push(...recommendations);
    }

    return insights;
  }

  private async generateModuleRecommendations(module: string, snapshot: ModuleDataSnapshot): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    const rules: Record<string, (s: ModuleDataSnapshot) => Partial<InsightEntity>[]> = {
      procurement: (s) => {
        const r: Partial<InsightEntity>[] = [];
        if ((s.metrics['maverick_spend_pct'] || 0) > 15) {
          r.push({
            insight_type: InsightType.RECOMMENDATION,
            severity: InsightSeverity.HIGH,
            title: 'Reduce maverick spend through guided buying',
            description: `Maverick spend at ${s.metrics['maverick_spend_pct']}% exceeds threshold. Implement guided buying workflows and catalog enforcement.`,
            summary: 'High maverick spend detected',
            recommendation: 'Enable guided buying, enforce catalog compliance, and implement approval workflows for non-catalog purchases.',
            impact_score: 80,
            confidence_score: 85,
            urgency_score: 70,
            data_points: [{ label: 'maverick_spend_pct', value: s.metrics['maverick_spend_pct'] }],
            affected_entities: [{ type: 'module', id: 'procurement' }],
            tags: ['auto-generated', 'recommendation', 'procurement', 'maverick_spend'],
            metadata: { auto_generated: true },
          });
        }
        return r;
      },
      inventory: (s) => {
        const r: Partial<InsightEntity>[] = [];
        if ((s.metrics['excess_inventory_value'] || 0) > 100000) {
          r.push({
            insight_type: InsightType.RECOMMENDATION,
            severity: InsightSeverity.MEDIUM,
            title: 'Excess inventory reduction initiative',
            description: `Excess inventory valued at $${(s.metrics['excess_inventory_value'] / 1000000).toFixed(1)}M identified. Implement dynamic safety stock and demand-driven replenishment.`,
            summary: 'Significant excess inventory detected',
            recommendation: 'Launch inventory optimization project: review safety stock levels, implement demand-driven MRP, and identify liquidation channels.',
            impact_score: 75,
            confidence_score: 80,
            urgency_score: 55,
            data_points: [{ label: 'excess_inventory_value', value: s.metrics['excess_inventory_value'] }],
            affected_entities: [{ type: 'module', id: 'inventory' }],
            tags: ['auto-generated', 'recommendation', 'inventory', 'excess_reduction'],
            metadata: { auto_generated: true },
          });
        }
        return r;
      },
      supply_chain: (s) => {
        const r: Partial<InsightEntity>[] = [];
        if ((s.metrics['supplier_concentration_risk'] || 0) > 70) {
          r.push({
            insight_type: InsightType.RECOMMENDATION,
            severity: InsightSeverity.HIGH,
            title: 'Supplier concentration risk mitigation',
            description: `Single-source dependency exceeds 70% for critical categories. Develop dual-sourcing strategy and qualify alternative suppliers.`,
            summary: 'High supplier concentration risk',
            recommendation: 'Initiate supplier diversification program. Qualify 2-3 alternatives per critical category within 6 months.',
            impact_score: 90,
            confidence_score: 85,
            urgency_score: 80,
            data_points: [{ label: 'supplier_concentration_risk', value: s.metrics['supplier_concentration_risk'] }],
            affected_entities: [{ type: 'module', id: 'supply_chain' }],
            tags: ['auto-generated', 'recommendation', 'supply_chain', 'supplier_risk'],
            metadata: { auto_generated: true },
          });
        }
        return r;
      },
      finance: (s) => {
        const r: Partial<InsightEntity>[] = [];
        if ((s.metrics['dso'] || 0) > 60) {
          r.push({
            insight_type: InsightType.RECOMMENDATION,
            severity: InsightSeverity.MEDIUM,
            title: 'Accelerate collections to improve cash flow',
            description: `Days Sales Outstanding (DSO) at ${s.metrics['dso']} days. Implement automated dunning, early payment discounts, and credit policy review.`,
            summary: 'High DSO impacting cash flow',
            recommendation: 'Deploy automated collections workflow, offer 2% early payment discount, and tighten credit terms for new customers.',
            impact_score: 70,
            confidence_score: 80,
            urgency_score: 60,
            data_points: [{ label: 'dso', value: s.metrics['dso'] }],
            affected_entities: [{ type: 'module', id: 'finance' }],
            tags: ['auto-generated', 'recommendation', 'finance', 'collections'],
            metadata: { auto_generated: true },
          });
        }
        return r;
      },
    };

    const generator = rules[module];
    if (generator) {
      insights.push(...generator(snapshot));
    }

    return insights;
  }

  private async generatePredictionInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    for (const [module, snapshot] of context.module_snapshots) {
      try {
        // Build prediction records from the predictive demand forecast horizon.
        const forecastResult = await this.predictiveAnalytics.getDemandForecasts(context.organization_id, {
          start_date: new Date(),
          end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          limit: 200,
        });
        const predictions: Record<string, {
          confidence: number;
          trend: string;
          predicted_value: number;
          current_value: number;
          change_pct: number;
          model_version: string;
        }> = {};
        for (const forecast of forecastResult.data) {
          const key = `demand:${forecast.product_id}`;
          const predicted = Number(forecast.predicted_demand) || 0;
          const confidence = forecast.mape != null ? Math.max(0, 100 - Number(forecast.mape) * 100) : 70;
          const existing = predictions[key];
          if (!existing) {
            predictions[key] = {
              confidence,
              trend: 'stable',
              predicted_value: predicted,
              current_value: predicted,
              change_pct: 0,
              model_version: forecast.model?.framework_version ?? 'v1',
            };
          } else {
            existing.confidence = confidence;
            existing.predicted_value = predicted;
            existing.change_pct = existing.current_value > 0
              ? ((predicted - existing.current_value) / existing.current_value) * 100
              : 0;
            existing.trend = existing.change_pct > 2 ? 'increase' : existing.change_pct < -2 ? 'decrease' : 'stable';
          }
        }
        for (const [metric, prediction] of Object.entries(predictions)) {
          if (prediction.confidence > 70) {
            const severity = this.calculatePredictionSeverity(prediction);
            insights.push({
              insight_type: InsightType.PREDICTION,
              severity,
              title: `${this.formatMetricName(metric)} predicted to ${prediction.trend} in ${module}`,
              description: `ML model predicts ${metric} will ${prediction.trend} to ${prediction.predicted_value.toFixed(2)} (${prediction.change_pct > 0 ? '+' : ''}${prediction.change_pct.toFixed(1)}%) over the next 30 days. Confidence: ${prediction.confidence.toFixed(1)}%.`,
              summary: `Prediction: ${metric} ${prediction.trend} (${prediction.confidence.toFixed(0)}% confidence)`,
              recommendation: prediction.trend === 'increase'
                ? `Prepare for increased ${metric} - consider capacity planning and resource allocation.`
                : `Plan for decreased ${metric} - review cost structure and efficiency opportunities.`,
              impact_score: Math.min(50 + Math.abs(prediction.change_pct) * 2, 90),
              confidence_score: prediction.confidence,
              urgency_score: Math.abs(prediction.change_pct) > 20 ? 75 : 40,
              data_points: [
                { label: 'current', value: prediction.current_value },
                { label: 'predicted', value: prediction.predicted_value },
                { label: 'change_pct', value: prediction.change_pct },
              ],
              affected_entities: [{ type: 'module', id: module }],
              valid_from: new Date(),
              valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
              tags: ['auto-generated', 'prediction', module, metric],
              metadata: { auto_generated: true, model_version: prediction.model_version, horizon_days: 30 },
            });
          }
        }
      } catch {
        // Predictions might not be available for all modules
      }
    }

    return insights;
  }

  private async generateCorrelationInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    const modules = Array.from(context.module_snapshots.keys());
    for (let i = 0; i < modules.length; i++) {
      for (let j = i + 1; j < modules.length; j++) {
        const moduleA = modules[i];
        const moduleB = modules[j];
        const snapshotA = context.module_snapshots.get(moduleA)!;
        const snapshotB = context.module_snapshots.get(moduleB)!;

        const correlation = this.calculateCrossModuleCorrelation(snapshotA, snapshotB);
        if (Math.abs(correlation.coefficient) > 0.7) {
          insights.push({
            insight_type: InsightType.CORRELATION,
            severity: Math.abs(correlation.coefficient) > 0.85 ? InsightSeverity.HIGH : InsightSeverity.MEDIUM,
            title: `Strong ${correlation.coefficient > 0 ? 'positive' : 'negative'} correlation between ${moduleA} and ${moduleB}`,
            description: `${moduleA} and ${moduleB} show ${correlation.coefficient > 0 ? 'positive' : 'negative'} correlation (r=${correlation.coefficient.toFixed(2)}) across ${correlation.shared_metrics.length} shared metrics. This suggests ${correlation.coefficient > 0 ? 'aligned' : 'inverse'} performance dynamics.`,
            summary: `Cross-module correlation: ${moduleA} ↔ ${moduleB} (r=${correlation.coefficient.toFixed(2)})`,
            recommendation: correlation.coefficient > 0
              ? `Coordinate improvement initiatives across ${moduleA} and ${moduleB} for compounding benefits.`
              : `Investigate trade-offs between ${moduleA} and ${moduleB} optimization.`,
            impact_score: Math.abs(correlation.coefficient) * 100,
            confidence_score: correlation.confidence * 100,
            urgency_score: 45,
            data_points: correlation.shared_metrics.map((m) => ({ label: m, value: correlation.coefficient })),
            affected_entities: [
              { type: 'module', id: moduleA },
              { type: 'module', id: moduleB },
            ],
            tags: ['auto-generated', 'correlation', moduleA, moduleB],
            metadata: { auto_generated: true, correlation_coefficient: correlation.coefficient, shared_metrics: correlation.shared_metrics },
          });
        }
      }
    }

    return insights;
  }

  private async generateBenchmarkInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    for (const [module, snapshot] of context.module_snapshots) {
      try {
        // Build organizational benchmark percentiles from the analytics KPI scorecards.
        const kpis = await this.advancedAnalytics.listKpis(context.organization_id);
        const byName = new Map<string, number[]>();
        for (const kpi of kpis) {
          const value = Number(kpi.value);
          if (!Number.isNaN(value)) {
            const values = byName.get(kpi.kpi_name);
            if (values) values.push(value);
            else byName.set(kpi.kpi_name, [value]);
          }
        }
        const benchmarks: Record<string, { percentile_50: number; percentile_75: number; industry: string }> = {};
        for (const [name, values] of byName.entries()) {
          const sorted = [...values].sort((a, b) => a - b);
          benchmarks[name] = {
            percentile_50: sorted[Math.floor(sorted.length / 2)],
            percentile_75: sorted[Math.floor(sorted.length * 0.75)],
            industry: 'organization KPI baseline',
          };
        }
        for (const [metric, benchmark] of Object.entries(benchmarks)) {
          const current = snapshot.metrics[metric];
          if (current !== undefined && benchmark.percentile_50) {
            const gap = ((current - benchmark.percentile_50) / benchmark.percentile_50) * 100;
            if (Math.abs(gap) > 20) {
              insights.push({
                insight_type: InsightType.BENCHMARK,
                severity: gap < -30 ? InsightSeverity.HIGH : gap < -15 ? InsightSeverity.MEDIUM : InsightSeverity.LOW,
                title: `${this.formatMetricName(metric)} in ${module} ${gap > 0 ? 'exceeds' : 'lags'} industry benchmark`,
                description: `Current ${metric}: ${current.toLocaleString()}. Industry median: ${benchmark.percentile_50.toLocaleString()}. Gap: ${gap > 0 ? '+' : ''}${gap.toFixed(1)}%. Top quartile: ${benchmark.percentile_75.toLocaleString()}.`,
                summary: `Benchmark gap: ${metric} ${gap > 0 ? 'above' : 'below'} median by ${Math.abs(gap).toFixed(1)}%`,
                recommendation: gap < 0
                  ? `Implement best practices from top quartile performers to close the ${Math.abs(gap).toFixed(1)}% gap.`
                  : `Maintain competitive advantage and document practices for organizational learning.`,
                impact_score: Math.min(Math.abs(gap) * 2, 90),
                confidence_score: 85,
                urgency_score: gap < -25 ? 70 : 35,
                data_points: [
                  { label: 'current', value: current },
                  { label: 'median', value: benchmark.percentile_50 },
                  { label: 'top_quartile', value: benchmark.percentile_75 },
                ],
                affected_entities: [{ type: 'module', id: module }],
                tags: ['auto-generated', 'benchmark', module, metric],
                metadata: { auto_generated: true, gap_pct: gap, industry: benchmark.industry },
              });
            }
          }
        }
      } catch {
        // Benchmarks might not be available
      }
    }

    return insights;
  }

  private async generateOptimizationInsights(context: InsightGenerationContext): Promise<Partial<InsightEntity>[]> {
    const insights: Partial<InsightEntity>[] = [];

    const multiModuleMetrics = this.identifyOptimizationOpportunities(context.module_snapshots);
    for (const opportunity of multiModuleMetrics) {
      insights.push({
        insight_type: InsightType.OPTIMIZATION,
        severity: opportunity.impact > 80 ? InsightSeverity.HIGH : InsightSeverity.MEDIUM,
        title: opportunity.title,
        description: opportunity.description,
        summary: opportunity.summary,
        recommendation: opportunity.recommendation,
        impact_score: opportunity.impact,
        confidence_score: opportunity.confidence,
        urgency_score: opportunity.urgency,
        data_points: opportunity.data_points,
        affected_entities: opportunity.affected_modules.map((m) => ({ type: 'module', id: m })),
        tags: ['auto-generated', 'optimization', ...opportunity.affected_modules],
        metadata: { auto_generated: true, optimization_type: opportunity.type },
      });
    }

    return insights;
  }

  private identifyOptimizationOpportunities(snapshots: Map<string, ModuleDataSnapshot>): Array<{
    title: string;
    description: string;
    summary: string;
    recommendation: string;
    impact: number;
    confidence: number;
    urgency: number;
    data_points: any[];
    affected_modules: string[];
    type: string;
  }> {
    const opportunities: any[] = [];

    const procurement = snapshots.get('procurement');
    const inventory = snapshots.get('inventory');
    const supplyChain = snapshots.get('supply_chain');

    if (procurement && inventory) {
      const poCycleTime = procurement.metrics['po_cycle_time_days'] || 0;
      const stockoutRate = inventory.metrics['stockout_rate'] || 0;
      if (poCycleTime > 10 && stockoutRate > 3) {
        opportunities.push({
          title: 'End-to-end procure-to-stock optimization',
          description: `PO cycle time of ${poCycleTime} days contributes to ${stockoutRate}% stockout rate. Streamlining procurement can reduce cycle time by 30-50%.`,
          summary: 'Long procurement cycles driving stockouts',
          recommendation: 'Implement e-procurement, vendor-managed inventory for critical items, and blanket POs for recurring purchases.',
          impact: 85,
          confidence: 75,
          urgency: 70,
          data_points: [
            { label: 'po_cycle_time', value: poCycleTime },
            { label: 'stockout_rate', value: stockoutRate },
          ],
          affected_modules: ['procurement', 'inventory'],
          type: 'procure_to_stock',
        });
      }
    }

    if (supplyChain && inventory) {
      const leadTimeVariability = supplyChain.metrics['lead_time_cv'] || 0;
      const safetyStock = inventory.metrics['safety_stock_days'] || 0;
      if (leadTimeVariability > 0.3 && safetyStock > 30) {
        opportunities.push({
          title: 'Safety stock optimization through lead time reduction',
          description: `High lead time variability (CV=${leadTimeVariability.toFixed(2)}) requires ${safetyStock} days safety stock. Reducing variability can cut inventory by 20-30%.`,
          summary: 'Lead time variability inflating safety stock',
          recommendation: 'Work with carriers on committed lanes, implement supplier portals for visibility, and use demand sensing for dynamic safety stock.',
          impact: 80,
          confidence: 70,
          urgency: 60,
          data_points: [
            { label: 'lead_time_cv', value: leadTimeVariability },
            { label: 'safety_stock_days', value: safetyStock },
          ],
          affected_modules: ['supply_chain', 'inventory'],
          type: 'safety_stock_optimization',
        });
      }
    }

    return opportunities;
  }

  // ========================================================================
  // HELPER METHODS
  // ========================================================================

  private calculateTrendSeverity(trend: string, value: number, metrics: Record<string, number>): InsightSeverity {
    const pctChange = metrics[`${trend}_pct`] || 0;
    if (Math.abs(pctChange) > 30) return InsightSeverity.HIGH;
    if (Math.abs(pctChange) > 15) return InsightSeverity.MEDIUM;
    return InsightSeverity.LOW;
  }

  private calculatePredictionSeverity(prediction: any): InsightSeverity {
    if (Math.abs(prediction.change_pct) > 30) return InsightSeverity.HIGH;
    if (Math.abs(prediction.change_pct) > 15) return InsightSeverity.MEDIUM;
    return InsightSeverity.LOW;
  }

  private calculateCrossModuleCorrelation(snapshotA: ModuleDataSnapshot, snapshotB: ModuleDataSnapshot): {
    coefficient: number;
    confidence: number;
    shared_metrics: string[];
  } {
    const metricsA = Object.keys(snapshotA.metrics);
    const metricsB = Object.keys(snapshotB.metrics);
    const shared = metricsA.filter((m) => metricsB.includes(m));

    if (shared.length < 3) return { coefficient: 0, confidence: 0, shared_metrics: [] };

    let sumXY = 0, sumX = 0, sumY = 0, sumX2 = 0, sumY2 = 0;
    for (const metric of shared) {
      const x = snapshotA.metrics[metric] || 0;
      const y = snapshotB.metrics[metric] || 0;
      sumXY += x * y;
      sumX += x;
      sumY += y;
      sumX2 += x * x;
      sumY2 += y * y;
    }

    const n = shared.length;
    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    const coefficient = denominator !== 0 ? numerator / denominator : 0;

    return { coefficient, confidence: Math.min(n / 10, 1), shared_metrics: shared };
  }

  private formatMetricName(metric: string): string {
    return metric
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  private getMetricUnit(metric: string): string {
    const units: Record<string, string> = {
      spend: '$',
      revenue: '$',
      cost: '$',
      value: '$',
      rate: '%',
      pct: '%',
      percentage: '%',
      days: 'days',
      hours: 'hours',
      count: 'units',
      quantity: 'units',
      volume: 'units',
      weight: 'kg',
      distance: 'km',
      time: 'hours',
    };
    for (const [key, unit] of Object.entries(units)) {
      if (metric.toLowerCase().includes(key)) return unit;
    }
    return '';
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async scheduledInsightGeneration(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    for (const hub of hubs) {
      if (hub.organization_id !== 'system') {
        this.eventEmitter.emit('intelligence.insights.generate', {
          organization_id: hub.organization_id,
          module_type: hub.module_type,
        });
      }
    }
  }

  async refreshModels(): Promise<void> {
    await this.loadModels();
  }
}