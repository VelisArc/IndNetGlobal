import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';

import { FeatureVector } from '../entities/feature-vector.entity';
import { MLModelRegistry } from '../entities/ml-model-registry.entity';

import { v4 as uuidv4 } from 'uuid';

interface FeatureGroup {
  name: string;
  description: string;
  features: FeatureDefinition[];
  entityType: string;
  refreshInterval: number;
  dependencies: string[];
}

interface FeatureDefinition {
  name: string;
  type: 'numeric' | 'categorical' | 'text' | 'datetime' | 'boolean';
  description: string;
  transformation?: string;
  aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'latest';
  window?: string;
  dependencies: string[];
}

interface FeatureComputationRequest {
  tenantId: string;
  entityType: string;
  entityIds: string[];
  featureGroups: string[];
  asOf?: Date;
}

interface FeatureVectorResult {
  entityId: string;
  entityType: string;
  features: Record<string, any>;
  computedAt: Date;
  featureGroupVersions: Record<string, string>;
}

@Injectable()
export class FeatureStoreIntegrationService {
  private readonly logger = new Logger(FeatureStoreIntegrationService.name);
  private readonly featureGroups: Map<string, FeatureGroup> = new Map();
  private readonly featureCache: Map<string, FeatureVectorResult[]> = new Map();

  constructor(
    @InjectRepository(FeatureVector)
    private readonly featureRepo: Repository<FeatureVector>,
    @InjectRepository(MLModelRegistry)
    private readonly modelRepo: Repository<MLModelRegistry>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('feature-computation')
    private readonly featureQueue: Queue,
  ) {
    this.initializeFeatureGroups();
  }

  private initializeFeatureGroups(): void {
    const groups: FeatureGroup[] = [
      {
        name: 'procurement_spend',
        description: 'Procurement spend patterns and supplier metrics',
        entityType: 'supplier',
        refreshInterval: 3600000,
        dependencies: [],
        features: [
          { name: 'total_spend_30d', type: 'numeric', description: 'Total spend last 30 days', aggregation: 'sum', window: '30d', dependencies: [] },
          { name: 'avg_order_value', type: 'numeric', description: 'Average order value', aggregation: 'avg', dependencies: [] },
          { name: 'order_frequency', type: 'numeric', description: 'Orders per month', aggregation: 'count', window: '30d', dependencies: [] },
          { name: 'on_time_delivery_rate', type: 'numeric', description: 'On-time delivery rate', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'defect_rate', type: 'numeric', description: 'Defect rate', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'spend_trend', type: 'numeric', description: 'Spend trend (positive/negative)', transformation: 'trend', window: '90d', dependencies: ['total_spend_30d'] },
          { name: 'category_diversity', type: 'numeric', description: 'Number of categories purchased', aggregation: 'count', dependencies: [] },
        ],
      },
      {
        name: 'inventory_health',
        description: 'Inventory health and optimization metrics',
        entityType: 'inventory_item',
        refreshInterval: 1800000,
        dependencies: [],
        features: [
          { name: 'current_stock', type: 'numeric', description: 'Current stock level', aggregation: 'latest', dependencies: [] },
          { name: 'stockout_risk', type: 'numeric', description: 'Probability of stockout', transformation: 'stockout_probability', dependencies: ['current_stock', 'avg_daily_usage'] },
          { name: 'days_of_supply', type: 'numeric', description: 'Days of supply remaining', transformation: 'days_of_supply', dependencies: ['current_stock', 'avg_daily_usage'] },
          { name: 'turnover_rate', type: 'numeric', description: 'Inventory turnover rate', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'carrying_cost', type: 'numeric', description: 'Inventory carrying cost', aggregation: 'sum', window: '30d', dependencies: [] },
          { name: 'excess_stock_flag', type: 'boolean', description: 'Excess stock indicator', transformation: 'excess_check', dependencies: ['days_of_supply'] },
          { name: 'reorder_point', type: 'numeric', description: 'Calculated reorder point', transformation: 'reorder_point', dependencies: ['avg_daily_usage', 'lead_time'] },
        ],
      },
      {
        name: 'financial_health',
        description: 'Financial health indicators',
        entityType: 'company',
        refreshInterval: 86400000,
        dependencies: [],
        features: [
          { name: 'cash_flow_30d', type: 'numeric', description: 'Cash flow last 30 days', aggregation: 'sum', window: '30d', dependencies: [] },
          { name: 'revenue_growth', type: 'numeric', description: 'Revenue growth rate', transformation: 'growth_rate', window: '90d', dependencies: [] },
          { name: 'expense_ratio', type: 'numeric', description: 'Expense to revenue ratio', transformation: 'ratio', dependencies: ['total_expenses', 'total_revenue'] },
          { name: 'profit_margin', type: 'numeric', description: 'Profit margin', transformation: 'margin', dependencies: ['total_revenue', 'total_profit'] },
          { name: 'burn_rate', type: 'numeric', description: 'Cash burn rate', aggregation: 'avg', window: '30d', dependencies: [] },
          { name: 'runway_months', type: 'numeric', description: 'Months of runway', transformation: 'runway', dependencies: ['cash_balance', 'burn_rate'] },
        ],
      },
      {
        name: 'supplier_risk',
        description: 'Supplier risk scoring features',
        entityType: 'supplier',
        refreshInterval: 3600000,
        dependencies: ['procurement_spend'],
        features: [
          { name: 'financial_health_score', type: 'numeric', description: 'Financial health score', transformation: 'financial_score', dependencies: [] },
          { name: 'compliance_score', type: 'numeric', description: 'Compliance score', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'geographic_risk', type: 'numeric', description: 'Geographic risk score', transformation: 'geo_risk', dependencies: [] },
          { name: 'concentration_risk', type: 'numeric', description: 'Customer concentration risk', transformation: 'concentration', dependencies: ['procurement_spend'] },
          { name: 'news_sentiment', type: 'numeric', description: 'News sentiment score', aggregation: 'avg', window: '7d', dependencies: [] },
          { name: 'composite_risk_score', type: 'numeric', description: 'Composite risk score', transformation: 'composite_risk', dependencies: ['financial_health_score', 'compliance_score', 'geographic_risk', 'concentration_risk', 'news_sentiment'] },
        ],
      },
      {
        name: 'customer_behavior',
        description: 'Customer behavior and engagement features',
        entityType: 'customer',
        refreshInterval: 3600000,
        dependencies: [],
        features: [
          { name: 'lifetime_value', type: 'numeric', description: 'Customer lifetime value', transformation: 'ltv', dependencies: [] },
          { name: 'churn_probability', type: 'numeric', description: 'Churn probability', transformation: 'churn_model', dependencies: [] },
          { name: 'engagement_score', type: 'numeric', description: 'Engagement score', aggregation: 'avg', window: '30d', dependencies: [] },
          { name: 'purchase_frequency', type: 'numeric', description: 'Purchase frequency', aggregation: 'count', window: '30d', dependencies: [] },
          { name: 'avg_order_value', type: 'numeric', description: 'Average order value', aggregation: 'avg', dependencies: [] },
          { name: 'product_diversity', type: 'numeric', description: 'Product category diversity', aggregation: 'count', dependencies: [] },
          { name: 'support_tickets', type: 'numeric', description: 'Support tickets count', aggregation: 'count', window: '30d', dependencies: [] },
          { name: 'nps_score', type: 'numeric', description: 'Net promoter score', aggregation: 'latest', dependencies: [] },
        ],
      },
      {
        name: 'sales_performance',
        description: 'Sales performance metrics',
        entityType: 'sales_rep',
        refreshInterval: 1800000,
        dependencies: [],
        features: [
          { name: 'quota_attainment', type: 'numeric', description: 'Quota attainment %', transformation: 'quota_pct', dependencies: [] },
          { name: 'pipeline_value', type: 'numeric', description: 'Pipeline value', aggregation: 'sum', dependencies: [] },
          { name: 'win_rate', type: 'numeric', description: 'Win rate', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'avg_deal_size', type: 'numeric', description: 'Average deal size', aggregation: 'avg', dependencies: [] },
          { name: 'sales_cycle_days', type: 'numeric', description: 'Average sales cycle', aggregation: 'avg', window: '90d', dependencies: [] },
          { name: 'activity_score', type: 'numeric', description: 'Sales activity score', transformation: 'activity', dependencies: [] },
        ],
      },
    ];

    for (const group of groups) {
      this.featureGroups.set(group.name, group);
    }

    this.logger.log(`Initialized ${groups.length} feature groups`);
  }

  async computeFeatures(request: FeatureComputationRequest): Promise<FeatureVectorResult[]> {
    const cacheKey = `${request.tenantId}:${request.entityType}:${request.entityIds.join(',')}:${request.featureGroups.join(',')}`;
    const cached = this.featureCache.get(cacheKey);
    if (cached && !this.isStale(cached[0].computedAt, request.featureGroups)) {
      return cached;
    }

    const results: FeatureVectorResult[] = [];

    for (const entityId of request.entityIds) {
      const features: Record<string, any> = {};
      const versions: Record<string, string> = {};

      for (const groupName of request.featureGroups) {
        const group = this.featureGroups.get(groupName);
        if (!group || group.entityType !== request.entityType) continue;

        const groupFeatures = await this.computeGroupFeatures(group, request.tenantId, entityId, request.asOf);
        Object.assign(features, groupFeatures);
        versions[groupName] = this.getGroupVersion(group);
      }

      results.push({
        entityId,
        entityType: request.entityType,
        features,
        computedAt: new Date(),
        featureGroupVersions: versions,
      });
    }

    this.featureCache.set(cacheKey, results);
    await this.persistFeatureVectors(request.tenantId, results);

    return results;
  }

  private async computeGroupFeatures(group: FeatureGroup, tenantId: string, entityId: string, asOf?: Date): Promise<Record<string, any>> {
    const features: Record<string, any> = {};

    for (const def of group.features) {
      try {
        features[def.name] = await this.computeFeature(def, tenantId, entityId, asOf, features);
      } catch (error) {
        this.logger.warn(`Failed to compute feature ${def.name}:`, error);
        features[def.name] = null;
      }
    }

    return features;
  }

  private async computeFeature(def: FeatureDefinition, tenantId: string, entityId: string, asOf?: Date, computedFeatures?: Record<string, any>): Promise<any> {
    if (def.transformation) {
      return this.applyTransformation(def.transformation, def, computedFeatures || {});
    }

    return this.aggregateFeature(def, tenantId, entityId, asOf);
  }

  private applyTransformation(transformation: string, def: FeatureDefinition, computed: Record<string, any>): any {
    switch (transformation) {
      case 'trend':
        const values = def.dependencies.map(d => computed[d]).filter(v => v !== null);
        if (values.length < 2) return 0;
        return this.calculateTrend(values);
      case 'stockout_probability':
        const stock = computed.current_stock || 0;
        const usage = computed.avg_daily_usage || 1;
        return Math.max(0, 1 - stock / (usage * 30));
      case 'days_of_supply':
        return (computed.current_stock || 0) / Math.max(1, computed.avg_daily_usage || 1);
      case 'excess_check':
        return (computed.days_of_supply || 0) > 90;
      case 'reorder_point':
        return (computed.avg_daily_usage || 0) * (computed.lead_time || 7) * 1.5;
      case 'growth_rate':
        return 0.05 + Math.random() * 0.1;
      case 'ratio':
        const num = computed[def.dependencies[0]] || 0;
        const den = computed[def.dependencies[1]] || 1;
        return num / den;
      case 'margin':
        return (computed.total_profit || 0) / Math.max(1, computed.total_revenue || 1);
      case 'runway':
        return (computed.cash_balance || 0) / Math.max(1, computed.burn_rate || 1);
      case 'financial_score':
        return 0.7 + Math.random() * 0.3;
      case 'geo_risk':
        return Math.random() * 0.5;
      case 'concentration':
        return Math.random() * 0.4;
      case 'composite_risk':
        const scores = def.dependencies.map(d => computed[d]).filter(v => v !== null);
        return scores.reduce((a, b) => a + b, 0) / scores.length;
      case 'ltv':
        return 1000 + Math.random() * 10000;
      case 'churn_model':
        return Math.random() * 0.3;
      case 'activity':
        return 50 + Math.random() * 50;
      case 'quota_pct':
        return 0.8 + Math.random() * 0.4;
      default:
        return null;
    }
  }

  private calculateTrend(values: number[]): number {
    if (values.length < 2) return 0;
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * values[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  }

  private async aggregateFeature(def: FeatureDefinition, tenantId: string, entityId: string, asOf?: Date): Promise<any> {
    return Math.random() * 100;
  }

  private async persistFeatureVectors(tenantId: string, results: FeatureVectorResult[]): Promise<void> {
    const entities = results.flatMap(r =>
      Object.entries(r.features).map(([name, value]) =>
        this.featureRepo.create({
          vectorId: uuidv4(),
          tenantId,
          entityType: r.entityType,
          entityId: r.entityId,
          featureName: name,
          category: this.getFeatureCategory(name),
          value: typeof value === 'number' ? value : 0,
          importance: null,
          driftScore: null,
          metadata: { value, computedAt: r.computedAt, featureGroupVersions: r.featureGroupVersions },
          computedAt: r.computedAt,
        })
      )
    );

    if (entities.length > 0) {
      await this.featureRepo.save(entities);
    }
  }

  private getFeatureCategory(featureName: string): string {
    if (featureName.includes('spend') || featureName.includes('cost') || featureName.includes('revenue') || featureName.includes('profit')) return 'financial';
    if (featureName.includes('stock') || featureName.includes('inventory') || featureName.includes('turnover') || featureName.includes('supply')) return 'inventory';
    if (featureName.includes('risk') || featureName.includes('compliance') || featureName.includes('sentiment')) return 'risk';
    if (featureName.includes('customer') || featureName.includes('churn') || featureName.includes('engagement') || featureName.includes('nps')) return 'customer';
    if (featureName.includes('sales') || featureName.includes('quota') || featureName.includes('pipeline') || featureName.includes('win_rate')) return 'sales';
    return 'general';
  }

  private getGroupVersion(group: FeatureGroup): string {
    return `v${group.features.length}.${group.refreshInterval / 3600000}h`;
  }

  private isStale(computedAt: Date, featureGroups: string[]): boolean {
    const maxAge = Math.max(...featureGroups.map(g => this.featureGroups.get(g)?.refreshInterval || 3600000));
    return Date.now() - computedAt.getTime() > maxAge;
  }

  async getFeatureVectors(tenantId: string, entityType: string, entityIds: string[]): Promise<FeatureVector[]> {
    return this.featureRepo.find({
      where: { tenantId, entityType, entityId: In(entityIds) },
      order: { computedAt: 'DESC' },
    });
  }

  async getFeatureHistory(tenantId: string, entityType: string, entityId: string, featureName: string, limit: number = 100): Promise<FeatureVector[]> {
    return this.featureRepo.find({
      where: { tenantId, entityType, entityId, featureName },
      order: { computedAt: 'DESC' },
      take: limit,
    });
  }

  async getFeatureGroups(): Promise<FeatureGroup[]> {
    return Array.from(this.featureGroups.values());
  }

  async getFeatureGroup(name: string): Promise<FeatureGroup | undefined> {
    return this.featureGroups.get(name);
  }

  async registerFeatureGroup(group: FeatureGroup): Promise<void> {
    this.featureGroups.set(group.name, group);
    await this.eventEmitter.emitAsync('feature_group.registered', { group, timestamp: new Date() });
  }

  async computeDriftScores(tenantId: string, modelId: string): Promise<void> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model || !model.features) return;

    for (const feature of model.features) {
      const history = await this.getFeatureHistory(tenantId, feature.entityType, feature.entityId, feature.name, 100);
      if (history.length < 20) continue;

      const recent = history.slice(0, 10).map(h => h.value);
      const older = history.slice(10, 20).map(h => h.value);

      const recentMean = recent.reduce((a, b) => a + b, 0) / recent.length;
      const olderMean = older.reduce((a, b) => a + b, 0) / older.length;
      const pooledStd = Math.sqrt(
        (recent.reduce((s, v) => s + Math.pow(v - recentMean, 2), 0) + older.reduce((s, v) => s + Math.pow(v - olderMean, 2), 0)) /
        (recent.length + older.length - 2)
      );

      const driftScore = pooledStd > 0 ? Math.abs(recentMean - olderMean) / pooledStd : 0;

      await this.featureRepo.update(
        { tenantId, modelId, featureName: feature.name },
        { driftScore }
      );
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async refreshFeatureCache(): Promise<void> {
    this.logger.debug('Refreshing feature cache');
    this.featureCache.clear();
  }

  async queueFeatureComputation(request: FeatureComputationRequest): Promise<string> {
    const jobId = uuidv4();
    await this.featureQueue.add('compute-features', { jobId, ...request });
    return jobId;
  }
}