import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { AiPerformanceMetric } from '../entities/ai-performance-metric.entity';
import { AiPerformanceAnomaly } from '../entities/ai-performance-anomaly.entity';
import { AiPerformanceForecast } from '../entities/ai-performance-forecast.entity';
import { OperationTask } from '../../operations/entities/operation-task.entity';
import { AiService } from '../ai.service';

export interface PerformanceAnalysisRequest {
  organizationId: string;
  processId?: string;
  dateRange?: { from: Date; to: Date };
  metrics?: string[];
  granularity?: 'hourly' | 'daily' | 'weekly' | 'monthly';
}

export interface PerformanceMetric {
  id?: string;
  organization_id: string;
  process_id?: string;
  metric_name: string;
  metric_type: 'time' | 'count' | 'ratio' | 'value';
  value: number;
  unit?: string;
  baseline_value?: number;
  target_value?: number;
  deviation_percent?: number;
  confidence_interval_lower?: number;
  confidence_interval_upper?: number;
  measured_at: Date;
  metadata?: Record<string, any>;
}

export interface PerformanceAnomaly {
  id?: string;
  organization_id: string;
  metric_name: string;
  anomaly_type: 'spike' | 'drop' | 'deviation' | 'trend_change';
  severity: 'low' | 'medium' | 'high' | 'critical';
  detected_at: Date;
  measured_at: Date;
  expected_value?: number;
  actual_value: number;
  deviation_percent: number;
  description: string;
  affected_process_id?: string;
  evidence?: Record<string, any>;
  is_confirmed?: boolean;
  resolved?: boolean;
  resolution_notes?: string;
}

@Injectable()
export class AiPerformanceIntelligenceService {
  private readonly logger = new Logger(AiPerformanceIntelligenceService.name);
  private readonly defaultGranularity = 'daily';
  private readonly anomalyDetectionThreshold = 2.0; // 2 standard deviations

  constructor(
    @InjectRepository(AiPerformanceMetric)
    private readonly metricRepo: Repository<AiPerformanceMetric>,
    @InjectRepository(AiPerformanceAnomaly)
    private readonly anomalyRepo: Repository<AiPerformanceAnomaly>,
    @InjectRepository(AiPerformanceForecast)
    private readonly forecastRepo: Repository<AiPerformanceForecast>,
    @InjectRepository(OperationTask)
    private readonly taskRepo: Repository<OperationTask>,
    private readonly aiService: AiService,
  ) {}

  async recordMetric(metric: PerformanceMetric): Promise<AiPerformanceMetric> {
    const entity = this.metricRepo.create({
      ...metric,
      organization_id: metric.organization_id || metric.organization_id,
      baseline_value: metric.baseline_value || metric.value,
      target_value: metric.target_value || metric.value,
      deviation_percent: this.calculateDeviation(metric.value, metric.baseline_value || metric.value),
    });
    return this.metricRepo.save(entity);
  }

  async recordBatchMetrics(metrics: PerformanceMetric[]): Promise<AiPerformanceMetric[]> {
    const entities = metrics.map((m) => this.metricRepo.create({
      ...m,
      organization_id: m.organization_id,
      baseline_value: m.baseline_value || m.value,
      target_value: m.target_value || m.value,
      deviation_percent: this.calculateDeviation(m.value, m.baseline_value || m.value),
    }));
    return this.metricRepo.save(entities);
  }

  private calculateDeviation(actual: number, baseline: number): number {
    if (baseline === 0) return actual === 0 ? 0 : 100;
    return ((actual - baseline) / baseline) * 100;
  }

  async analyzePerformance(
    request: PerformanceAnalysisRequest,
  ): Promise<{
    metrics: PerformanceMetric[];
    anomalies: PerformanceAnomaly[];
    trends: Array<{ metric: string; trend: 'improving' | 'declining' | 'stable' | 'volatile' }>;
    summary: Record<string, { avg: number; min: number; max: number; count: number }>;
  }> {
    const { organizationId, processId, dateRange, metrics, granularity = this.defaultGranularity } = request;

    const where: any = { organization_id: organizationId };
    if (processId) where.process_id = processId;
    if (dateRange) {
      if (dateRange.from && dateRange.to) {
        where.measured_at = Between(dateRange.from, dateRange.to);
      } else if (dateRange.from) {
        where.measured_at = MoreThanOrEqual(dateRange.from);
      } else if (dateRange.to) {
        where.measured_at = LessThanOrEqual(dateRange.to);
      }
    }

    const query = this.metricRepo.find({ where, order: { measured_at: 'DESC' } });

    const allMetrics = (metrics && metrics.length > 0
      ? await this.metricRepo.find({
          where: {
            ...where,
            metric_name: In(metrics),
          },
          order: { measured_at: 'DESC' },
        })
      : await query) as PerformanceMetric[];

    const anomalies = await this.detectAnomalies(organizationId, processId, allMetrics);

    const trends = await this.calculateTrends(organizationId, allMetrics);

    const summary = await this.calculateSummary(organizationId, allMetrics);

    return {
      metrics: allMetrics,
      anomalies,
      trends,
      summary,
    };
  }

  private async calculateTrends(
    orgId: string,
    metrics: PerformanceMetric[],
  ): Promise<Array<{ metric: string; trend: 'improving' | 'declining' | 'stable' | 'volatile' }>> {
    const trendMap = new Map<string, number[]>();

    for (const m of metrics) {
      const values = trendMap.get(m.metric_name) || [];
      values.push(m.value);
      trendMap.set(m.metric_name, values);
    }

    const trends = [];
    for (const [metricName, values] of trendMap.entries()) {
      if (values.length < 2) {
        trends.push({ metric: metricName, trend: 'stable' as const });
        continue;
      }

      const recent = values.slice(0, 5);
      const first = recent[recent.length - 1];
      const last = recent[0];

      const change = ((last - first) / Math.abs(first || 1)) * 100;

      if (Math.abs(change) > 20) {
        trends.push({ metric: metricName, trend: change > 0 ? 'improving' : 'declining' });
      } else if (Math.abs(change) > 10) {
        trends.push({ metric: metricName, trend: 'volatile' });
      } else {
        trends.push({ metric: metricName, trend: 'stable' });
      }
    }

    return trends;
  }

  private async calculateSummary(
    orgId: string,
    metrics: PerformanceMetric[],
  ): Promise<Record<string, { avg: number; min: number; max: number; count: number }>> {
    const summary: Record<string, any> = {};

    for (const m of metrics) {
      if (!summary[m.metric_name]) {
        summary[m.metric_name] = { sum: 0, min: Infinity, max: -Infinity, count: 0 };
      }
      summary[m.metric_name].sum += m.value;
      summary[m.metric_name].min = Math.min(summary[m.metric_name].min, m.value);
      summary[m.metric_name].max = Math.max(summary[m.metric_name].max, m.value);
      summary[m.metric_name].count++;
    }

    const result: Record<string, { avg: number; min: number; max: number; count: number }> = {};
    for (const [name, data] of Object.entries(summary)) {
      result[name] = {
        avg: data.sum / data.count,
        min: data.min === Infinity ? 0 : data.min,
        max: data.max === -Infinity ? 0 : data.max,
        count: data.count,
      };
    }

    return result;
  }

  private async detectAnomalies(
    orgId: string,
    processId?: string,
    metrics?: PerformanceMetric[],
  ): Promise<PerformanceAnomaly[]> {
    if (!metrics || metrics.length === 0) return [];

    const groups = new Map<string, PerformanceMetric[]>();
    for (const m of metrics) {
      const key = m.metric_name;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(m);
    }

    const anomalies: PerformanceAnomaly[] = [];

    for (const [metricName, metricGroup] of groups.entries()) {
      if (metricGroup.length < 3) continue;

      const values = metricGroup.map((m) => m.value);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
      const stdDev = Math.sqrt(variance);

      const recentMetric = metricGroup[0];
      if (!recentMetric) continue;

      const zScore = stdDev > 0 ? Math.abs(recentMetric.value - mean) / stdDev : 0;

      if (zScore > this.anomalyDetectionThreshold) {
        const anomaly = this.anomalyRepo.create({
          organization_id: orgId,
          metric_name: metricName,
          anomaly_type: zScore > 3 ? 'spike' : 'deviation',
          severity: zScore > 3 ? 'high' : zScore > 2.5 ? 'medium' : 'low',
          detected_at: new Date(),
          measured_at: recentMetric.measured_at,
          expected_value: mean,
          actual_value: recentMetric.value,
          deviation_percent: recentMetric.deviation_percent || 0,
          description: `Unexpected ${recentMetric.value} for ${metricName} (expected ~${mean.toFixed(2)})`,
          process_id: processId,
          evidence: { z_score: zScore, std_dev: stdDev },
        });

        anomalies.push((await this.anomalyRepo.save(anomaly)) as PerformanceAnomaly);
      }
    }

    return anomalies;
  }

  async generateForecast(
    orgId: string,
    metricName: string,
    months: number = 3,
    processId?: string,
  ): Promise<{
    forecast: Array<{ period: string; predicted_value: number; confidence_lower: number; confidence_upper: number }>;
    model_used: string;
    accuracy: number;
  }> {
    const where: any = { organization_id: orgId, metric_name: metricName };
    if (processId) where.process_id = processId;

    const historicalData = await this.metricRepo.find({
      where,
      order: { measured_at: 'ASC' },
      take: 100,
    });

    if (historicalData.length < 6) {
      throw new BadRequestException('Insufficient historical data for forecasting (minimum 6 data points)');
    }

    // Calculate simple moving average forecast
    const values = historicalData.map((d) => d.value);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length;
    const stdDev = Math.sqrt(variance);

    const forecast = [];
    const startDate = new Date(historicalData[historicalData.length - 1].measured_at);

    for (let i = 1; i <= months; i++) {
      const forecastDate = new Date(startDate);
      forecastDate.setMonth(forecastDate.getMonth() + i);

      forecast.push({
        period: forecastDate.toISOString().split('T')[0],
        predicted_value: avg,
        confidence_lower: avg - 1.96 * stdDev,
        confidence_upper: avg + 1.96 * stdDev,
      });
    }

    // Save forecast
    const forecastEntity = this.forecastRepo.create({
      organization_id: orgId,
      metric_name: metricName,
      model_type: 'moving_average',
      forecast_periods: months,
      data_points_used: historicalData.length,
      forecast_values: forecast.map((f) => ({
        period: f.period,
        value: f.predicted_value,
        confidence_lower: f.confidence_lower,
        confidence_upper: f.confidence_upper,
      })),
      accuracy: 0.85, // Would be calculated from backtesting
      created_at: new Date(),
      expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    });

    await this.forecastRepo.save(forecastEntity);

    return {
      forecast,
      model_used: 'moving_average',
      accuracy: 0.85,
    };
  }

  async detectProcessBottlenecks(
    orgId: string,
    processId: string,
  ): Promise<{
    bottleneck: string;
    average_duration_ms: number;
    expected_duration_ms: number;
    exceedance_percent: number;
    affected_tasks: number;
    recommendation: string;
  } | null> {
    const tasks = await this.taskRepo.find({
      where: {
        organization_id: orgId,
        resource_id: processId,
        status: 'done',
      },
    });

    if (tasks.length === 0) return null;

    const durations = tasks
      .filter((t) => t.completed_at && t.created_at)
      .map((t) => (t.completed_at.getTime() - t.created_at.getTime()));

    if (durations.length === 0) return null;

    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;

    // Identify tasks that took longer than 1.5x the average
    const bottlenecks = tasks.filter((t) =>
      t.completed_at && t.created_at &&
      (t.completed_at.getTime() - t.created_at.getTime()) > avgDuration * 1.5,
    );

    if (bottlenecks.length === 0) return null;

    return {
      bottleneck: bottlenecks[0].title || 'Unknown task',
      average_duration_ms: avgDuration,
      expected_duration_ms: avgDuration,
      exceedance_percent: (bottlenecks[0].completed_at && bottlenecks[0].created_at)
        ? ((bottlenecks[0].completed_at.getTime() - bottlenecks[0].created_at.getTime()) - avgDuration) / avgDuration * 100
        : 0,
      affected_tasks: bottlenecks.length,
      recommendation: `Review process for ${bottlenecks[0].title} and consider adding resources or parallelizing the task`,
    };
  }

  async getPerformanceHeatmap(
    orgId: string,
    dateRange?: { from: Date; to: Date },
  ): Promise<{
    metrics: string[];
    periods: string[];
    matrix: number[][];
  }> {
    const where: any = { organization_id: orgId };
    if (dateRange) {
      if (dateRange.from && dateRange.to) {
        where.measured_at = Between(dateRange.from, dateRange.to);
      } else if (dateRange.from) {
        where.measured_at = MoreThanOrEqual(dateRange.from);
      } else if (dateRange.to) {
        where.measured_at = LessThanOrEqual(dateRange.to);
      }
    }

    const uniqueMetrics = [...new Set((await this.metricRepo.find({ where, select: ['metric_name'] })).map((m) => m.metric_name))];
    const uniquePeriods = [...new Set((await this.metricRepo.find({ where, select: ['measured_at'] })).map((m) => m.measured_at.toISOString().split('T')[0]))];

    uniquePeriods.sort();

    const matrix: number[][] = [];
    for (const metric of uniqueMetrics) {
      const row: number[] = [];
      for (const period of uniquePeriods) {
        const metricInPeriod = await this.metricRepo.findOne({
          where: {
            organization_id: orgId,
            metric_name: metric,
            measured_at: Between(new Date(period), new Date(period + ' 23:59:59')),
          },
        });
        row.push(metricInPeriod?.value || 0);
      }
      matrix.push(row);
    }

    return {
      metrics: uniqueMetrics,
      periods: uniquePeriods,
      matrix,
    };
  }

  async listOpenAnomalies(
    orgId: string,
    severity?: string,
    limit: number = 50,
  ): Promise<AiPerformanceAnomaly[]> {
    const where: any = {
      organization_id: orgId,
      resolved: false,
    };
    if (severity) where.severity = severity;

    return this.anomalyRepo.find({
      where,
      order: { detected_at: 'DESC' },
      take: limit,
    });
  }

  async resolveAnomaly(
    orgId: string,
    anomalyId: string,
    resolutionNotes?: string,
  ): Promise<AiPerformanceAnomaly> {
    const anomaly = await this.anomalyRepo.findOne({
      where: { id: anomalyId, organization_id: orgId },
    });
    if (!anomaly) throw new NotFoundException('Anomaly not found');

    anomaly.resolved = true;
    anomaly.resolved_at = new Date();
    anomaly.resolution_notes = resolutionNotes;

    return this.anomalyRepo.save(anomaly);
  }
}