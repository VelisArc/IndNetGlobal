import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { AnomalyDetectionCoordinatorService } from '../../intelligence-hub/services/anomaly-detection-coordinator.service';
import { PredictiveIntelligenceService, ForecastRequest } from './predictive-intelligence.service';
import { ForecastEntity, ForecastHorizon, ForecastType } from '../entities/forecast.entity';
import { PredictiveModelEntity, PredictiveModelType } from '../entities/predictive-model.entity';
import { AnomalyAlertEntity } from '../../intelligence-hub/entities/anomaly-alert.entity';

interface AnomalyForecastConfig {
  organization_id: string;
  modules?: string[];
  entity_types?: string[];
  horizon: ForecastHorizon;
  include_seasonal_patterns: boolean;
  include_correlation_patterns: boolean;
  include_ml_predictions: boolean;
  confidence_level: number;
}

export interface AnomalyForecastResult {
  module: string;
  entity_type: string;
  forecast: Array<{
    date: Date;
    anomaly_probability: number;
    expected_count: number;
    severity_distribution: { critical: number; high: number; medium: number; low: number };
    top_anomaly_types: string[];
  }>;
  current_anomaly_rate: number;
  predicted_anomaly_rate: number;
  trend: 'increasing' | 'decreasing' | 'stable' | 'cyclical';
  high_risk_periods: Array<{ start: Date; end: Date; reason: string }>;
  preventive_actions: string[];
}

interface AnomalyPattern {
  module: string;
  entity_type: string;
  anomaly_type: string;
  frequency: number;
  seasonality: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'none';
  peak_periods: Array<{ start: Date; end: Date }>;
  correlation_with: Array<{ factor: string; correlation: number }>;
  leading_indicators: string[];
}

@Injectable()
export class AnomalyForecastingService {
  private readonly logger = new Logger(AnomalyForecastingService.name);

  constructor(
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly anomalyCoordinator: AnomalyDetectionCoordinatorService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateAnomalyForecast(config: AnomalyForecastConfig): Promise<AnomalyForecastResult[]> {
    const results: AnomalyForecastResult[] = [];

    const modules = config.modules || ['procurement', 'inventory', 'supply_chain', 'finance', 'sales', 'operations'];
    const entityTypes = config.entity_types || ['transaction', 'record', 'process', 'asset'];

    for (const module of modules) {
      for (const entityType of entityTypes) {
        try {
          const forecast = await this.forecastAnomaliesForModule(config, module, entityType);
          if (forecast) results.push(forecast);
        } catch (error) {
          this.logger.warn(`Failed to forecast anomalies for ${module}/${entityType}: ${error.message}`);
        }
      }
    }

    return results;
  }

  private async forecastAnomaliesForModule(
    config: AnomalyForecastConfig,
    module: string,
    entityType: string,
  ): Promise<AnomalyForecastResult | null> {
    const horizonDays = this.getHorizonDays(config.horizon);

    const historicalAnomalies = await this.getHistoricalAnomalies(config.organization_id, module, entityType, 90);
    if (historicalAnomalies.length < 10) {
      this.logger.debug(`Insufficient anomaly history for ${module}/${entityType}`);
      return null;
    }

    const patterns = this.analyzeAnomalyPatterns(historicalAnomalies);
    const forecastData = this.generateAnomalyForecastData(patterns, horizonDays, config);

    return {
      module,
      entity_type: entityType,
      forecast: forecastData,
      current_anomaly_rate: this.calculateCurrentRate(historicalAnomalies),
      predicted_anomaly_rate: forecastData.reduce((sum, d) => sum + d.expected_count, 0) / horizonDays,
      trend: this.determineAnomalyTrend(patterns, forecastData),
      high_risk_periods: this.identifyHighRiskPeriods(patterns, forecastData),
      preventive_actions: this.generatePreventiveActions(patterns, forecastData),
    };
  }

  private async getHistoricalAnomalies(
    organizationId: string,
    module: string,
    entityType: string,
    days: number,
  ): Promise<AnomalyAlertEntity[]> {
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.anomalyRepo.find({
      where: {
        organization_id: organizationId,
        module,
        entity_type: entityType,
        detected_at: Between(startDate, new Date()),
      },
      order: { detected_at: 'ASC' },
    });
  }

  private analyzeAnomalyPatterns(anomalies: AnomalyAlertEntity[]): AnomalyPattern[] {
    const patternsMap = new Map<string, AnomalyPattern>();

    for (const anomaly of anomalies) {
      const key = `${anomaly.module}:${anomaly.entity_type}:${anomaly.anomaly_type}`;

      if (!patternsMap.has(key)) {
        patternsMap.set(key, {
          module: anomaly.module,
          entity_type: anomaly.entity_type,
          anomaly_type: anomaly.anomaly_type,
          frequency: 0,
          seasonality: 'none',
          peak_periods: [],
          correlation_with: [],
          leading_indicators: [],
        });
      }

      const pattern = patternsMap.get(key)!;
      pattern.frequency++;
    }

    for (const pattern of patternsMap.values()) {
      pattern.seasonality = this.detectSeasonality(anomalies.filter(a =>
        a.module === pattern.module &&
        a.entity_type === pattern.entity_type &&
        a.anomaly_type === pattern.anomaly_type
      ));
      pattern.peak_periods = this.identifyPeakPeriods(anomalies.filter(a =>
        a.module === pattern.module &&
        a.entity_type === pattern.entity_type &&
        a.anomaly_type === pattern.anomaly_type
      ));
    }

    return Array.from(patternsMap.values()).filter(p => p.frequency >= 3);
  }

  private detectSeasonality(anomalies: AnomalyAlertEntity[]): 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'none' {
    if (anomalies.length < 10) return 'none';

    const hourlyCounts = new Array(24).fill(0);
    const dailyCounts = new Array(7).fill(0);
    const monthlyCounts = new Array(12).fill(0);

    for (const anomaly of anomalies) {
      const date = new Date(anomaly.detected_at);
      hourlyCounts[date.getHours()]++;
      dailyCounts[date.getDay()]++;
      monthlyCounts[date.getMonth()]++;
    }

    const hourlyVariance = this.calculateVariance(hourlyCounts);
    const dailyVariance = this.calculateVariance(dailyCounts);
    const monthlyVariance = this.calculateVariance(monthlyCounts);

    const maxVariance = Math.max(hourlyVariance, dailyVariance, monthlyVariance);

    if (maxVariance === hourlyVariance && hourlyVariance > dailyVariance * 2) return 'daily';
    if (maxVariance === dailyVariance && dailyVariance > monthlyVariance * 2) return 'weekly';
    if (maxVariance === monthlyVariance) return 'monthly';

    return 'none';
  }

  private calculateVariance(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
  }

  private identifyPeakPeriods(anomalies: AnomalyAlertEntity[]): Array<{ start: Date; end: Date }> {
    if (anomalies.length < 5) return [];

    const dailyCounts = new Map<string, number>();
    for (const anomaly of anomalies) {
      const dateKey = new Date(anomaly.detected_at).toISOString().split('T')[0];
      dailyCounts.set(dateKey, (dailyCounts.get(dateKey) || 0) + 1);
    }

    const avgCount = Array.from(dailyCounts.values()).reduce((a, b) => a + b, 0) / dailyCounts.size;
    const threshold = avgCount * 2;

    const peaks: Array<{ start: Date; end: Date }> = [];
    let currentPeak: { start: Date; end: Date } | null = null;

    for (const [dateKey, count] of dailyCounts.entries()) {
      if (count >= threshold) {
        const date = new Date(dateKey);
        if (!currentPeak) {
          currentPeak = { start: date, end: date };
        } else {
          currentPeak.end = date;
        }
      } else if (currentPeak) {
        peaks.push(currentPeak);
        currentPeak = null;
      }
    }

    if (currentPeak) peaks.push(currentPeak);

    return peaks;
  }

  private generateAnomalyForecastData(
    patterns: AnomalyPattern[],
    horizonDays: number,
    config: AnomalyForecastConfig,
  ): Array<{
    date: Date;
    anomaly_probability: number;
    expected_count: number;
    severity_distribution: { critical: number; high: number; medium: number; low: number };
    top_anomaly_types: string[];
  }> {
    const forecast: Array<{
      date: Date;
      anomaly_probability: number;
      expected_count: number;
      severity_distribution: { critical: number; high: number; medium: number; low: number };
      top_anomaly_types: string[];
    }> = [];

    const startDate = new Date();

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dayOfWeek = date.getDay();
      const dayOfMonth = date.getDate();
      const month = date.getMonth();

      let totalProbability = 0;
      let totalExpected = 0;
      const severityDist = { critical: 0, high: 0, medium: 0, low: 0 };
      const typeCounts = new Map<string, number>();

      for (const pattern of patterns) {
        let dayMultiplier = 1;

        if (pattern.seasonality === 'daily') {
          dayMultiplier = this.getDailyMultiplier(pattern, date.getHours());
        } else if (pattern.seasonality === 'weekly') {
          dayMultiplier = this.getWeeklyMultiplier(pattern, dayOfWeek);
        } else if (pattern.seasonality === 'monthly') {
          dayMultiplier = this.getMonthlyMultiplier(pattern, dayOfMonth);
        }

        const baseRate = pattern.frequency / 90;
        const adjustedRate = baseRate * dayMultiplier;

        totalProbability += Math.min(1, adjustedRate * 10);
        totalExpected += adjustedRate;

        for (const peak of pattern.peak_periods) {
          if (date >= peak.start && date <= peak.end) {
            totalExpected *= 2;
            totalProbability = Math.min(1, totalProbability * 1.5);
          }
        }
      }

      const total = totalExpected;
      if (total > 0) {
        severityDist.critical = Math.round(total * 0.05);
        severityDist.high = Math.round(total * 0.15);
        severityDist.medium = Math.round(total * 0.4);
        severityDist.low = Math.round(total * 0.4);
      }

      const topTypes = Array.from(typeCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([type]) => type);

      forecast.push({
        date,
        anomaly_probability: Math.min(1, totalProbability),
        expected_count: Math.round(totalExpected * 100) / 100,
        severity_distribution: severityDist,
        top_anomaly_types: topTypes.length > 0 ? topTypes : patterns.slice(0, 3).map(p => p.anomaly_type),
      });
    }

    return forecast;
  }

  private getDailyMultiplier(pattern: AnomalyPattern, hour: number): number {
    if (pattern.peak_periods.length === 0) return 1;
    const peakHours = pattern.peak_periods.flatMap(p => {
      const hours: number[] = [];
      for (let h = p.start.getHours(); h <= p.end.getHours(); h++) hours.push(h);
      return hours;
    });
    return peakHours.includes(hour) ? 3 : 0.5;
  }

  private getWeeklyMultiplier(pattern: AnomalyPattern, dayOfWeek: number): number {
    if (pattern.peak_periods.length === 0) return 1;
    const peakDays = pattern.peak_periods.flatMap(p => {
      const days: number[] = [];
      let d = new Date(p.start);
      while (d <= p.end) {
        days.push(d.getDay());
        d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
      }
      return days;
    });
    return peakDays.includes(dayOfWeek) ? 2 : 0.7;
  }

  private getMonthlyMultiplier(pattern: AnomalyPattern, dayOfMonth: number): number {
    if (pattern.peak_periods.length === 0) return 1;
    const peakDays = pattern.peak_periods.flatMap(p => {
      const days: number[] = [];
      let d = new Date(p.start);
      while (d <= p.end) {
        days.push(d.getDate());
        d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
      }
      return days;
    });
    return peakDays.includes(dayOfMonth) ? 2 : 0.8;
  }

  private calculateCurrentRate(anomalies: AnomalyAlertEntity[]): number {
    if (anomalies.length === 0) return 0;
    const days = 90;
    return anomalies.length / days;
  }

  private determineAnomalyTrend(patterns: AnomalyPattern[], forecast: Array<{ expected_count: number }>): 'increasing' | 'decreasing' | 'stable' | 'cyclical' {
    const totalFrequency = patterns.reduce((sum, p) => sum + p.frequency, 0);
    const avgForecast = forecast.reduce((sum, d) => sum + d.expected_count, 0) / forecast.length;
    const historicalDaily = totalFrequency / 90;

    const change = (avgForecast - historicalDaily) / Math.max(historicalDaily, 0.01);

    const hasSeasonality = patterns.some(p => p.seasonality !== 'none');

    if (hasSeasonality && Math.abs(change) < 0.2) return 'cyclical';
    if (change > 0.2) return 'increasing';
    if (change < -0.2) return 'decreasing';
    return 'stable';
  }

  private identifyHighRiskPeriods(
    patterns: AnomalyPattern[],
    forecast: Array<{ date: Date; expected_count: number }>,
  ): Array<{ start: Date; end: Date; reason: string }> {
    const periods: Array<{ start: Date; end: Date; reason: string }> = [];

    for (const pattern of patterns) {
      for (const peak of pattern.peak_periods) {
        periods.push({
          start: peak.start,
          end: peak.end,
          reason: `Historical peak for ${pattern.anomaly_type} in ${pattern.module}`,
        });
      }
    }

    const highForecastDays = forecast
      .filter(d => d.expected_count > d.expected_count * 1.5)
      .map(d => d.date);

    if (highForecastDays.length > 0) {
      let currentStart = highForecastDays[0];
      let currentEnd = highForecastDays[0];

      for (let i = 1; i < highForecastDays.length; i++) {
        const diff = highForecastDays[i].getTime() - highForecastDays[i - 1].getTime();
        if (diff <= 2 * 24 * 60 * 60 * 1000) {
          currentEnd = highForecastDays[i];
        } else {
          periods.push({
            start: currentStart,
            end: currentEnd,
            reason: 'Elevated anomaly probability forecasted',
          });
          currentStart = highForecastDays[i];
          currentEnd = highForecastDays[i];
        }
      }

      periods.push({
        start: currentStart,
        end: currentEnd,
        reason: 'Elevated anomaly probability forecasted',
      });
    }

    return periods;
  }

  private generatePreventiveActions(patterns: AnomalyPattern[], forecast: Array<{ expected_count: number }>): string[] {
    const actions: string[] = [];

    const highRiskTypes = patterns.filter(p => p.frequency > 10).map(p => p.anomaly_type);
    if (highRiskTypes.length > 0) {
      actions.push(`Increase monitoring for: ${highRiskTypes.join(', ')}`);
    }

    const seasonalPatterns = patterns.filter(p => p.seasonality !== 'none');
    if (seasonalPatterns.length > 0) {
      actions.push(`Schedule proactive checks during known peak periods`);
    }

    const correlatedPatterns = patterns.filter(p => p.correlation_with.some(c => Math.abs(c.correlation) > 0.7));
    if (correlatedPatterns.length > 0) {
      actions.push(`Monitor leading indicators for correlated anomaly types`);
    }

    const maxExpected = Math.max(...forecast.map(d => d.expected_count));
    if (maxExpected > 5) {
      actions.push(`Pre-position incident response resources for high-risk days`);
    }

    actions.push('Review and update anomaly detection thresholds based on forecast');
    actions.push('Conduct tabletop exercises for predicted high-severity scenarios');

    return actions;
  }

  private getHorizonDays(horizon: ForecastHorizon): number {
    switch (horizon) {
      case ForecastHorizon.REAL_TIME: return 1;
      case ForecastHorizon.SHORT_TERM: return 7;
      case ForecastHorizon.MEDIUM_TERM: return 30;
      case ForecastHorizon.LONG_TERM: return 90;
      default: return 30;
    }
  }

  @Cron(CronExpression.EVERY_12_HOURS)
  async scheduledAnomalyForecast(): Promise<void> {
    this.logger.log('Running scheduled anomaly forecast');
  }
}