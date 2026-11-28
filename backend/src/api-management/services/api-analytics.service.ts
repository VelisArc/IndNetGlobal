import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiAnalytics } from '../entities/api-analytics.entity';
import { ApiUsage } from '../entities/api-usage.entity';
import { ApiProduct } from '../entities/api-product.entity';
import { ApiSubscription } from '../entities/api-subscription.entity';
import { ApiKey } from '../entities/api-key.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { ApiAnalyticsPeriod, ApiAnalyticsMetricType } from '../entities/api-analytics.entity';
import { ApiUsageStatus } from '../entities/api-usage.entity';

export interface AnalyticsQuery {
  apiProductId?: string;
  apiSubscriptionId?: string;
  apiKeyId?: string;
  metricTypes?: ApiAnalyticsMetricType[];
  periodType?: ApiAnalyticsPeriod;
  periodStart?: Date;
  periodEnd?: Date;
  dimensions?: Record<string, string>;
  limit?: number;
}

export interface RealtimeMetrics {
  requestsPerSecond: number;
  errorRate: number;
  avgResponseTimeMs: number;
  p95ResponseTimeMs: number;
  activeConnections: number;
  bandwidthMbps: number;
  topEndpoints: Array<{ endpoint: string; requests: number; avgLatency: number }>;
  topErrors: Array<{ error: string; count: number }>;
  geographicDistribution: Array<{ country: string; requests: number }>;
}

export interface TrendAnalysis {
  metricType: ApiAnalyticsMetricType;
  period: { start: Date; end: Date };
  dataPoints: Array<{ timestamp: Date; value: number }>;
  trend: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  changePercentage: number;
  forecast: Array<{ timestamp: Date; value: number; confidence: number }>;
  seasonality?: { detected: boolean; period: string; strength: number };
}

export interface AnomalyDetection {
  metricType: ApiAnalyticsMetricType;
  anomalies: Array<{
    timestamp: Date;
    value: number;
    expectedValue: number;
    deviation: number;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    possibleCauses: string[];
  }>;
  detectionMethod: 'statistical' | 'ml' | 'threshold' | 'seasonal';
}

export interface CustomReport {
  name: string;
  description: string;
  apiProductId?: string;
  metrics: ApiAnalyticsMetricType[];
  period: { start: Date; end: Date };
  periodType: ApiAnalyticsPeriod;
  dimensions?: string[];
  filters?: Record<string, any>;
  format: 'json' | 'csv' | 'xlsx' | 'pdf';
  schedule?: { frequency: 'daily' | 'weekly' | 'monthly'; recipients: string[] };
}

@Injectable()
export class ApiAnalyticsService {
  private readonly logger = new Logger(ApiAnalyticsService.name);

  constructor(
    @InjectRepository(ApiAnalytics)
    private readonly analyticsRepo: Repository<ApiAnalytics>,
    @InjectRepository(ApiUsage)
    private readonly usageRepo: Repository<ApiUsage>,
    @InjectRepository(ApiProduct)
    private readonly productRepo: Repository<ApiProduct>,
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async calculateMetrics(organizationId: string, periodType: ApiAnalyticsPeriod): Promise<void> {
    const now = new Date();
    let periodStart: Date;
    let periodEnd: Date;

    switch (periodType) {
      case ApiAnalyticsPeriod.REALTIME:
        periodStart = new Date(now.getTime() - 60 * 1000);
        periodEnd = now;
        break;
      case ApiAnalyticsPeriod.MINUTE:
        periodStart = new Date(now.getTime() - 60 * 1000);
        periodEnd = now;
        break;
      case ApiAnalyticsPeriod.HOUR:
        periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 0);
        periodEnd = new Date(periodStart.getTime() + 60 * 60 * 1000);
        break;
      case ApiAnalyticsPeriod.DAY:
        periodStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        periodEnd = new Date(periodStart.getTime() + 24 * 60 * 60 * 1000);
        break;
      case ApiAnalyticsPeriod.WEEK:
        const dayOfWeek = now.getDay();
        periodStart = new Date(now.getTime() - dayOfWeek * 24 * 60 * 60 * 1000);
        periodStart.setHours(0, 0, 0, 0);
        periodEnd = new Date(periodStart.getTime() + 7 * 24 * 60 * 60 * 1000);
        break;
      case ApiAnalyticsPeriod.MONTH:
        periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
        periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        break;
      default:
        periodStart = new Date(now.getTime() - 60 * 60 * 1000);
        periodEnd = now;
    }

    // Get all products for organization
    const products = await this.productRepo.find({ where: { organization_id: organizationId } });

    for (const product of products) {
      await this.calculateProductMetrics(organizationId, product.id, periodType, periodStart, periodEnd);
    }
  }

  private async calculateProductMetrics(
    organizationId: string,
    productId: string,
    periodType: ApiAnalyticsPeriod,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<void> {
    const usage = await this.usageRepo.find({
      where: {
        organization_id: organizationId,
        api_product_id: productId,
        timestamp: Between(periodStart, periodEnd),
      },
    });

    if (usage.length === 0) return;

    // Calculate all metrics
    const metrics = this.computeMetrics(usage);

    // Save each metric
    for (const [metricType, value] of Object.entries(metrics)) {
      const existing = await this.analyticsRepo.findOne({
        where: {
          organization_id: organizationId,
          api_product_id: productId,
          metric_type: metricType as ApiAnalyticsMetricType,
          period_type: periodType,
          period_start: periodStart,
        },
      });

      const previousValue = existing?.value || 0;
      const changePercentage = previousValue > 0 ? ((value - previousValue) / previousValue) * 100 : 0;

      const analytics = this.analyticsRepo.create({
        organization_id: organizationId,
        api_product_id: productId,
        period_type: periodType,
        period_start: periodStart,
        period_end: periodEnd,
        metric_type: metricType as ApiAnalyticsMetricType,
        value,
        previous_value: previousValue,
        change_percentage: changePercentage,
        calculated_at: new Date(),
      });

      await this.analyticsRepo.save(analytics);
    }
  }

  private computeMetrics(usage: ApiUsage[]): Record<string, number> {
    const total = usage.length;
    const successful = usage.filter(u => u.status === ApiUsageStatus.SUCCESS).length;
    const errors = usage.filter(u => u.status === ApiUsageStatus.ERROR).length;
    const rateLimited = usage.filter(u => u.status === ApiUsageStatus.RATE_LIMITED).length;
    const timeouts = usage.filter(u => u.status === ApiUsageStatus.TIMEOUT).length;
    const clientErrors = usage.filter(u => u.status_code >= 400 && u.status_code < 500).length;
    const serverErrors = usage.filter(u => u.status_code >= 500).length;

    const responseTimes = usage.filter(u => u.response_time_ms !== null).map(u => u.response_time_ms!);
    const sortedTimes = [...responseTimes].sort((a, b) => a - b);

    const avgResponseTime = responseTimes.length > 0
      ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
      : 0;

    const p50 = sortedTimes[Math.floor(sortedTimes.length * 0.5)] || 0;
    const p95 = sortedTimes[Math.floor(sortedTimes.length * 0.95)] || 0;
    const p99 = sortedTimes[Math.floor(sortedTimes.length * 0.99)] || 0;

    const durationMs = 60 * 60 * 1000; // Assume 1 hour window
    const throughput = total / (durationMs / 1000);

    const bandwidthIn = usage.reduce((sum, u) => sum + (u.request_size_bytes || 0), 0);
    const bandwidthOut = usage.reduce((sum, u) => sum + (u.response_size_bytes || 0), 0);

    const uniqueClients = new Set(usage.map(u => u.client_ip)).size;
    const uniqueEndpoints = new Set(usage.map(u => u.endpoint || u.path)).size;

    return {
      [ApiAnalyticsMetricType.REQUESTS]: total,
      [ApiAnalyticsMetricType.ERRORS]: errors,
      [ApiAnalyticsMetricType.ERROR_RATE]: total > 0 ? errors / total : 0,
      [ApiAnalyticsMetricType.CLIENT_ERRORS]: clientErrors,
      [ApiAnalyticsMetricType.SERVER_ERRORS]: serverErrors,
      [ApiAnalyticsMetricType.TIMEOUTS]: timeouts,
      [ApiAnalyticsMetricType.RATE_LIMITED]: rateLimited,
      [ApiAnalyticsMetricType.AVG_RESPONSE_TIME]: avgResponseTime,
      [ApiAnalyticsMetricType.P50_RESPONSE_TIME]: p50,
      [ApiAnalyticsMetricType.P95_RESPONSE_TIME]: p95,
      [ApiAnalyticsMetricType.P99_RESPONSE_TIME]: p99,
      [ApiAnalyticsMetricType.THROUGHPUT]: throughput,
      [ApiAnalyticsMetricType.BANDWIDTH_IN]: bandwidthIn,
      [ApiAnalyticsMetricType.BANDWIDTH_OUT]: bandwidthOut,
      [ApiAnalyticsMetricType.UNIQUE_CLIENTS]: uniqueClients,
      [ApiAnalyticsMetricType.UNIQUE_ENDPOINTS]: uniqueEndpoints,
      [ApiAnalyticsMetricType.AVAILABILITY]: total > 0 ? (successful / total) * 100 : 100,
    };
  }

  async getAnalytics(organizationId: string, query: AnalyticsQuery = {}): Promise<ApiAnalytics[]> {
    const qb = this.analyticsRepo.createQueryBuilder('analytics')
      .where('analytics.organization_id = :organizationId', { organizationId });

    if (query.apiProductId) qb.andWhere('analytics.api_product_id = :apiProductId', { apiProductId: query.apiProductId });
    if (query.metricTypes?.length) qb.andWhere('analytics.metric_type IN (:...metricTypes)', { metricTypes: query.metricTypes });
    if (query.periodType) qb.andWhere('analytics.period_type = :periodType', { periodType: query.periodType });
    if (query.periodStart) qb.andWhere('analytics.period_start >= :periodStart', { periodStart: query.periodStart });
    if (query.periodEnd) qb.andWhere('analytics.period_end <= :periodEnd', { periodEnd: query.periodEnd });

    const requestedLimit = Number(query.limit ?? 100);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(500, Math.max(1, Math.trunc(requestedLimit)))
      : 100;
    qb.orderBy('analytics.period_start', 'DESC').take(limit);
    const rows = await qb.getMany();

    if (!query.dimensions || Object.keys(query.dimensions).length === 0) return rows;
    return rows.filter((row) =>
      Object.entries(query.dimensions!).every(([key, value]) => row.dimensions?.[key] === value),
    );
  }

  async getRealtimeMetrics(organizationId: string, apiProductId?: string): Promise<RealtimeMetrics> {
    const since = new Date(Date.now() - 60 * 1000); // Last minute
    const query = this.usageRepo.createQueryBuilder('usage')
      .where('usage.organization_id = :organizationId', { organizationId })
      .andWhere('usage.timestamp >= :since', { since });

    if (apiProductId) {
      query.andWhere('usage.api_product_id = :apiProductId', { apiProductId });
    }

    const usage = await query.getMany();

    const total = usage.length;
    const errors = usage.filter(u => u.status === ApiUsageStatus.ERROR).length;
    const errorRate = total > 0 ? errors / total : 0;

    const responseTimes = usage.filter(u => u.response_time_ms !== null).map(u => u.response_time_ms!);
    const sortedTimes = [...responseTimes].sort((a, b) => a - b);

    const avgResponseTime = responseTimes.length > 0
      ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
      : 0;
    const p95 = sortedTimes[Math.floor(sortedTimes.length * 0.95)] || 0;

    // Endpoint breakdown
    const endpointCounts = new Map<string, { count: number; totalLatency: number }>();
    for (const u of usage) {
      const key = u.endpoint || u.path;
      const existing = endpointCounts.get(key) || { count: 0, totalLatency: 0 };
      existing.count++;
      if (u.response_time_ms) existing.totalLatency += u.response_time_ms;
      endpointCounts.set(key, existing);
    }

    const topEndpoints = Array.from(endpointCounts.entries())
      .map(([endpoint, data]) => ({
        endpoint,
        requests: data.count,
        avgLatency: data.count > 0 ? data.totalLatency / data.count : 0,
      }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 10);

    // Error breakdown
    const errorCounts = new Map<string, number>();
    for (const u of usage.filter(u => u.status === ApiUsageStatus.ERROR)) {
      const key = `${u.status_code}: ${u.error_message || 'Unknown'}`;
      errorCounts.set(key, (errorCounts.get(key) || 0) + 1);
    }

    const topErrors = Array.from(errorCounts.entries())
      .map(([error, count]) => ({ error, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Geographic distribution
    const geoCounts = new Map<string, number>();
    for (const u of usage) {
      if (u.country) {
        geoCounts.set(u.country, (geoCounts.get(u.country) || 0) + 1);
      }
    }

    const geographicDistribution = Array.from(geoCounts.entries())
      .map(([country, requests]) => ({ country, requests }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 10);

    return {
      requestsPerSecond: total / 60,
      errorRate,
      avgResponseTimeMs: avgResponseTime,
      p95ResponseTimeMs: p95,
      activeConnections: 0, // Would come from gateway
      bandwidthMbps: 0,
      topEndpoints,
      topErrors,
      geographicDistribution,
    };
  }

  async analyzeTrend(
    organizationId: string,
    metricType: ApiAnalyticsMetricType,
    period: { start: Date; end: Date },
    apiProductId?: string,
  ): Promise<TrendAnalysis> {
    const qb = this.analyticsRepo.createQueryBuilder('analytics')
      .where('analytics.organization_id = :organizationId', { organizationId })
      .andWhere('analytics.metric_type = :metricType', { metricType })
      .andWhere('analytics.period_start >= :start', { start: period.start })
      .andWhere('analytics.period_end <= :end', { end: period.end })
      .orderBy('analytics.period_start', 'ASC');

    if (apiProductId) {
      qb.andWhere('analytics.api_product_id = :apiProductId', { apiProductId });
    }

    const data = await qb.getMany();

    const dataPoints = data.map(d => ({
      timestamp: d.period_start,
      value: Number(d.value),
    }));

    if (dataPoints.length < 2) {
      return {
        metricType,
        period,
        dataPoints,
        trend: 'stable',
        changePercentage: 0,
        forecast: [],
      };
    }

    // Simple linear regression for trend
    const n = dataPoints.length;
    const x = dataPoints.map((_, i) => i);
    const y = dataPoints.map(p => p.value);

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((a, b, i) => a + b * y[i], 0);
    const sumX2 = x.reduce((a, b) => a + b * b, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const firstValue = y[0];
    const lastValue = y[n - 1];
    const changePercentage = firstValue !== 0 ? ((lastValue - firstValue) / firstValue) * 100 : 0;

    let trend: TrendAnalysis['trend'] = 'stable';
    if (Math.abs(slope) < 0.01 * Math.abs(intercept)) {
      trend = 'stable';
    } else if (slope > 0) {
      // Check volatility
      const residuals = y.map((val, i) => val - (slope * x[i] + intercept));
      const variance = residuals.reduce((a, b) => a + b * b, 0) / n;
      if (variance > Math.abs(intercept) * 0.1) {
        trend = 'volatile';
      } else {
        trend = 'increasing';
      }
    } else {
      const residuals = y.map((val, i) => val - (slope * x[i] + intercept));
      const variance = residuals.reduce((a, b) => a + b * b, 0) / n;
      if (variance > Math.abs(intercept) * 0.1) {
        trend = 'volatile';
      } else {
        trend = 'decreasing';
      }
    }

    // Simple forecast (extend linear trend)
    const forecast: TrendAnalysis['forecast'] = [];
    for (let i = 1; i <= 5; i++) {
      const predictedValue = slope * (n + i - 1) + intercept;
      forecast.push({
        timestamp: new Date(period.end.getTime() + i * 24 * 60 * 60 * 1000),
        value: Math.max(0, predictedValue),
        confidence: Math.max(0.5, 1 - i * 0.1),
      });
    }

    // Detect seasonality (simplified)
    let seasonality: TrendAnalysis['seasonality'] = undefined;
    if (dataPoints.length >= 14) {
      // Check for weekly pattern
      const weeklyPattern = this.detectWeeklyPattern(dataPoints);
      if (weeklyPattern.detected) {
        seasonality = { detected: true, period: 'weekly', strength: weeklyPattern.strength };
      }
    }

    return {
      metricType,
      period,
      dataPoints,
      trend,
      changePercentage,
      forecast,
      seasonality,
    };
  }

  private detectWeeklyPattern(dataPoints: Array<{ timestamp: Date; value: number }>): { detected: boolean; strength: number } {
    // Group by day of week
    const byDay = new Map<number, number[]>();
    for (const dp of dataPoints) {
      const day = dp.timestamp.getDay();
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day)!.push(dp.value);
    }

    // Calculate variance within days vs between days
    const dayMeans = new Map<number, number>();
    for (const [day, values] of byDay) {
      dayMeans.set(day, values.reduce((a, b) => a + b, 0) / values.length);
    }

    const overallMean = Array.from(dayMeans.values()).reduce((a, b) => a + b, 0) / 7;
    const betweenVariance = Array.from(dayMeans.values()).reduce((sum, mean) => sum + (mean - overallMean) ** 2, 0) / 7;

    const withinVariance = Array.from(byDay.values()).reduce((sum, values) => {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return sum + values.reduce((s, v) => s + (v - mean) ** 2, 0);
    }, 0) / dataPoints.length;

    const fStatistic = withinVariance > 0 ? betweenVariance / withinVariance : 0;
    const detected = fStatistic > 4; // F-statistic threshold
    const strength = Math.min(1, fStatistic / 10);

    return { detected, strength };
  }

  async detectAnomalies(
    organizationId: string,
    metricType: ApiAnalyticsMetricType,
    period: { start: Date; end: Date },
    apiProductId?: string,
    method: 'statistical' | 'threshold' = 'statistical',
  ): Promise<AnomalyDetection> {
    const qb = this.analyticsRepo.createQueryBuilder('analytics')
      .where('analytics.organization_id = :organizationId', { organizationId })
      .andWhere('analytics.metric_type = :metricType', { metricType })
      .andWhere('analytics.period_start >= :start', { start: period.start })
      .andWhere('analytics.period_end <= :end', { end: period.end })
      .orderBy('analytics.period_start', 'ASC');

    if (apiProductId) {
      qb.andWhere('analytics.api_product_id = :apiProductId', { apiProductId });
    }

    const data = await qb.getMany();

    if (data.length < 10) {
      return { metricType, anomalies: [], detectionMethod: method };
    }

    const values = data.map(d => Number(d.value));
    const timestamps = data.map(d => d.period_start);

    const anomalies: AnomalyDetection['anomalies'] = [];

    if (method === 'statistical') {
      // Z-score based anomaly detection
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const std = Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);

      for (let i = 0; i < values.length; i++) {
        const zScore = std > 0 ? Math.abs((values[i] - mean) / std) : 0;
        if (zScore > 3) { // 3 sigma
          anomalies.push({
            timestamp: timestamps[i],
            value: values[i],
            expectedValue: mean,
            deviation: zScore,
            severity: zScore > 5 ? 'critical' : zScore > 4 ? 'high' : 'medium',
            description: `Value ${values[i].toFixed(2)} deviates ${zScore.toFixed(1)}σ from mean ${mean.toFixed(2)}`,
            possibleCauses: ['Traffic spike', 'System issue', 'External event', 'Configuration change'],
          });
        }
      }
    } else {
      // Threshold-based
      const thresholds = this.getThresholds(metricType);
      for (let i = 0; i < values.length; i++) {
        if (thresholds.max && values[i] > thresholds.max) {
          anomalies.push({
            timestamp: timestamps[i],
            value: values[i],
            expectedValue: thresholds.max,
            deviation: (values[i] - thresholds.max) / thresholds.max,
            severity: 'high',
            description: `Value ${values[i].toFixed(2)} exceeds threshold ${thresholds.max}`,
            possibleCauses: ['Capacity exceeded', 'Attack', 'Bug'],
          });
        }
        if (thresholds.min && values[i] < thresholds.min) {
          anomalies.push({
            timestamp: timestamps[i],
            value: values[i],
            expectedValue: thresholds.min,
            deviation: (thresholds.min - values[i]) / thresholds.min,
            severity: 'medium',
            description: `Value ${values[i].toFixed(2)} below threshold ${thresholds.min}`,
            possibleCauses: ['Service degradation', 'Outage', 'Configuration error'],
          });
        }
      }
    }

    return { metricType, anomalies, detectionMethod: method };
  }

  private getThresholds(metricType: ApiAnalyticsMetricType): { min?: number; max?: number } {
    const thresholds: Partial<Record<ApiAnalyticsMetricType, { min?: number; max?: number }>> = {
      [ApiAnalyticsMetricType.ERROR_RATE]: { max: 0.05 },
      [ApiAnalyticsMetricType.AVG_RESPONSE_TIME]: { max: 2000 },
      [ApiAnalyticsMetricType.P95_RESPONSE_TIME]: { max: 5000 },
      [ApiAnalyticsMetricType.P99_RESPONSE_TIME]: { max: 10000 },
      [ApiAnalyticsMetricType.AVAILABILITY]: { min: 99.5 },
      [ApiAnalyticsMetricType.THROUGHPUT]: { min: 1 },
      [ApiAnalyticsMetricType.REQUESTS]: { min: 0 },
      [ApiAnalyticsMetricType.ERRORS]: { max: 100 },
      [ApiAnalyticsMetricType.TIMEOUTS]: { max: 10 },
      [ApiAnalyticsMetricType.RATE_LIMITED]: { max: 50 },
      [ApiAnalyticsMetricType.CLIENT_ERRORS]: { max: 1000 },
      [ApiAnalyticsMetricType.SERVER_ERRORS]: { max: 50 },
    };
    return thresholds[metricType] || {};
  }

  async generateCustomReport(
    organizationId: string,
    report: CustomReport,
  ): Promise<{ content: string; filename: string; mimeType: string }> {
    if (!report.name?.trim()) throw new BadRequestException('Report name is required');
    if (!Array.isArray(report.metrics) || report.metrics.length === 0) {
      throw new BadRequestException('Select at least one report metric');
    }
    if (!['json', 'csv'].includes(report.format)) {
      throw new BadRequestException('Report format must be json or csv');
    }

    const data = await this.queryMetrics(organizationId, {
      apiProductId: report.apiProductId,
      metricTypes: report.metrics,
      periodType: report.periodType,
      periodStart: report.period.start,
      periodEnd: report.period.end,
    });

    let content: string;
    let filename: string;
    let mimeType: string;

    switch (report.format) {
      case 'csv':
        content = this.toCsv(data);
        filename = `${report.name.trim().replace(/[^a-zA-Z0-9._-]+/g, '_')}_${Date.now()}.csv`;
        mimeType = 'text/csv';
        break;
      case 'json':
      default:
        content = JSON.stringify(data, null, 2);
        filename = `${report.name.trim().replace(/[^a-zA-Z0-9._-]+/g, '_')}_${Date.now()}.json`;
        mimeType = 'application/json';
        break;
    }

    return { content, filename, mimeType };
  }

  private async queryMetrics(organizationId: string, query: {
    apiProductId?: string;
    metricTypes?: ApiAnalyticsMetricType[];
    periodType?: ApiAnalyticsPeriod;
    periodStart?: Date;
    periodEnd?: Date;
  }): Promise<ApiAnalytics[]> {
    const qb = this.analyticsRepo.createQueryBuilder('analytics')
      .where('analytics.organization_id = :organizationId', { organizationId });

    if (query.apiProductId) {
      qb.andWhere('analytics.api_product_id = :apiProductId', { apiProductId: query.apiProductId });
    }

    if (query.metricTypes?.length) {
      qb.andWhere('analytics.metric_type IN (:...metricTypes)', { metricTypes: query.metricTypes });
    }
    if (query.periodType) {
      qb.andWhere('analytics.period_type = :periodType', { periodType: query.periodType });
    }
    if (query.periodStart) {
      qb.andWhere('analytics.period_start >= :periodStart', { periodStart: query.periodStart });
    }
    if (query.periodEnd) {
      qb.andWhere('analytics.period_end <= :periodEnd', { periodEnd: query.periodEnd });
    }

    qb.orderBy('analytics.period_start', 'ASC');
    return qb.getMany();
  }

  private toCsv(data: ApiAnalytics[]): string {
    if (data.length === 0) return '';

    const headers = ['period_start', 'period_end', 'metric_type', 'value', 'previous_value', 'change_percentage'];
    const rows = data.map(d => [
      d.period_start.toISOString(),
      d.period_end.toISOString(),
      d.metric_type,
      d.value.toString(),
      d.previous_value?.toString() || '',
      d.change_percentage?.toString() || '',
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  async getTopMetrics(organizationId: string, period: { start: Date; end: Date }, limit: number = 10): Promise<Array<{
    metricType: ApiAnalyticsMetricType;
    apiProductId?: string;
    value: number;
    change: number;
  }>> {
    const metrics = await this.analyticsRepo.find({
      where: {
        organization_id: organizationId,
        period_start: MoreThanOrEqual(period.start),
        period_end: LessThanOrEqual(period.end),
      },
      order: { value: 'DESC' },
      take: limit,
    });

    return metrics.map(m => ({
      metricType: m.metric_type,
      apiProductId: m.api_product_id,
      value: Number(m.value),
      change: Number(m.change_percentage || 0),
    }));
  }
}
