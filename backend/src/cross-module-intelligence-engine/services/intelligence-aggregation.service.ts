import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { CrossModuleIntelligence } from '../entities/cross-module-intelligence.entity';
import { PredictiveInsight } from '../entities/predictive-insight.entity';
import { AnomalyEvent } from '../entities/anomaly-event.entity';
import { CorrelationRule } from '../entities/correlation-rule.entity';

interface AggregationConfig {
  tenantId: string;
  modules: string[];
  timeRange: { start: Date; end: Date };
  granularity: 'hourly' | 'daily' | 'weekly' | 'monthly';
  metrics: string[];
}

interface AggregatedResult {
  module: string;
  metric: string;
  granularity: string;
  timeBucket: Date;
  value: number;
  count: number;
  min: number;
  max: number;
  stdDev: number;
}

@Injectable()
export class IntelligenceAggregationService {
  private readonly logger = new Logger(IntelligenceAggregationService.name);

  constructor(
    @InjectRepository(CrossModuleIntelligence)
    private readonly intelligenceRepo: Repository<CrossModuleIntelligence>,
    @InjectRepository(PredictiveInsight)
    private readonly insightRepo: Repository<PredictiveInsight>,
    @InjectRepository(AnomalyEvent)
    private readonly anomalyRepo: Repository<AnomalyEvent>,
    @InjectRepository(CorrelationRule)
    private readonly correlationRuleRepo: Repository<CorrelationRule>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async aggregateModuleData(config: AggregationConfig): Promise<AggregatedResult[]> {
    const results: AggregatedResult[] = [];

    for (const module of config.modules) {
      for (const metric of config.metrics) {
        const aggregated = await this.aggregateMetric(config.tenantId, module, metric, config);
        results.push(...aggregated);
      }
    }

    await this.eventEmitter.emitAsync('aggregation.completed', {
      tenantId: config.tenantId,
      resultsCount: results.length,
      timestamp: new Date(),
    });

    return results;
  }

  private async aggregateMetric(
    tenantId: string,
    module: string,
    metric: string,
    config: AggregationConfig,
  ): Promise<AggregatedResult[]> {
    const bucketSize = this.getBucketSize(config.granularity);
    const buckets: Map<number, number[]> = new Map();

    const insights = await this.insightRepo.find({
      where: {
        tenantId,
        module,
        createdAt: Between(config.timeRange.start, config.timeRange.end),
      },
    });

    for (const insight of insights) {
      const bucketKey = Math.floor(insight.createdAt.getTime() / bucketSize) * bucketSize;
      const value = this.extractMetricValue(insight, metric);
      if (value !== null) {
        if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
        buckets.get(bucketKey)!.push(value);
      }
    }

    return Array.from(buckets.entries()).map(([bucketKey, values]) => ({
      module,
      metric,
      granularity: config.granularity,
      timeBucket: new Date(bucketKey),
      value: values.reduce((a, b) => a + b, 0) / values.length,
      count: values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      stdDev: this.calculateStdDev(values),
    }));
  }

  async aggregateCorrelations(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    const correlations = await this.intelligenceRepo.find({
      where: {
        tenantId,
        type: 'correlation',
        createdAt: Between(timeRange.start, timeRange.end),
      },
      order: { strength: 'DESC' },
    });

    return correlations.map(c => ({
      moduleA: c.moduleA,
      moduleB: c.moduleB,
      averageStrength: c.strength,
      count: 1,
      businessImpact: c.data?.businessImpact || 0,
    }));
  }

  async aggregateAnomalies(tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    const anomalies = await this.anomalyRepo.find({
      where: {
        tenantId,
        detectedAt: Between(timeRange.start, timeRange.end),
      },
    });

    const byModule: Record<string, any[]> = {};
    const bySeverity: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };

    for (const anomaly of anomalies) {
      if (!byModule[anomaly.module]) byModule[anomaly.module] = [];
      byModule[anomaly.module].push(anomaly);
      bySeverity[anomaly.severity]++;
    }

    return Object.entries(byModule).map(([module, moduleAnomalies]) => ({
      module,
      total: moduleAnomalies.length,
      bySeverity: {
        critical: moduleAnomalies.filter(a => a.severity === 'critical').length,
        high: moduleAnomalies.filter(a => a.severity === 'high').length,
        medium: moduleAnomalies.filter(a => a.severity === 'medium').length,
        low: moduleAnomalies.filter(a => a.severity === 'low').length,
      },
      averageConfidence: moduleAnomalies.reduce((sum, a) => sum + a.confidence, 0) / moduleAnomalies.length,
      resolved: moduleAnomalies.filter(a => a.status === 'resolved').length,
    }));
  }

  async getAggregatedDashboard(tenantId: string): Promise<any> {
    const now = new Date();
    const last24h = new Date(now.getTime() - 86400000);
    const last7d = new Date(now.getTime() - 604800000);

    const [insights24h, anomalies24h, correlations24h, insights7d, anomalies7d] = await Promise.all([
      this.insightRepo.count({ where: { tenantId, createdAt: Between(last24h, now) } }),
      this.anomalyRepo.count({ where: { tenantId, detectedAt: Between(last24h, now) } }),
      this.intelligenceRepo.count({ where: { tenantId, type: 'correlation', createdAt: Between(last24h, now) } }),
      this.insightRepo.count({ where: { tenantId, createdAt: Between(last7d, now) } }),
      this.anomalyRepo.count({ where: { tenantId, detectedAt: Between(last7d, now) } }),
    ]);

    const topCorrelations = await this.intelligenceRepo.find({
      where: { tenantId, type: 'correlation' },
      order: { strength: 'DESC' },
      take: 10,
    });

    const criticalAnomalies = await this.anomalyRepo.find({
      where: { tenantId, severity: 'critical', status: 'open' },
      order: { detectedAt: 'DESC' },
      take: 5,
    });

    return {
      tenantId,
      summary: {
        last24h: { insights: insights24h, anomalies: anomalies24h, correlations: correlations24h },
        last7d: { insights: insights7d, anomalies: anomalies7d },
      },
      topCorrelations: topCorrelations.map(c => ({
        modules: [c.moduleA, c.moduleB],
        strength: c.strength,
        businessImpact: c.data?.businessImpact,
      })),
      criticalAnomalies: criticalAnomalies.map(a => ({
        module: a.module,
        type: a.anomalyType,
        severity: a.severity,
        description: a.description,
        detectedAt: a.detectedAt,
      })),
      timestamp: now,
    };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async hourlyAggregation() {
    this.logger.debug('Running hourly aggregation');
    // This would be triggered per tenant in production
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async dailyAggregation() {
    this.logger.log('Running daily aggregation');
  }

  private getBucketSize(granularity: string): number {
    switch (granularity) {
      case 'hourly': return 3600000;
      case 'daily': return 86400000;
      case 'weekly': return 604800000;
      case 'monthly': return 2592000000;
      default: return 3600000;
    }
  }

  private extractMetricValue(insight: PredictiveInsight, metric: string): number | null {
    switch (metric) {
      case 'confidence': return insight.confidence;
      case 'impactScore': return insight.impactScore;
      case 'predictionValue': return insight.prediction?.value;
      default: return null;
    }
  }

  private calculateStdDev(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }
}