import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveIntelligenceService } from './predictive-intelligence.service';
import { ForecastAccuracyEntity, AccuracyPeriod } from '../entities/forecast-accuracy.entity';
import { ModelPerformanceEntity, PerformancePeriod, DriftStatus } from '../entities/model-performance.entity';
import { ForecastEntity, ForecastStatus } from '../entities/forecast.entity';
import { PredictiveModelEntity, ModelStatus } from '../entities/predictive-model.entity';

export interface AccuracyReport {
  model_id: string;
  period: { start: Date; end: Date };
  overall_metrics: {
    mae: number;
    mse: number;
    rmse: number;
    mape: number;
    smape: number;
    mase: number;
    r2: number;
    bias: number;
    tracking_signal: number;
    directional_accuracy: number;
    within_confidence: number;
  };
  horizon_breakdown: Record<string, { mae: number; mape: number; rmse: number; count: number }>;
  segment_breakdown: Record<string, { mae: number; mape: number; count: number; bias: number }>;
  trend_analysis: { improving: boolean; trend_strength: number; consecutive_periods: number };
  alerts: Array<{ type: string; message: string; severity: 'info' | 'warning' | 'critical' }>;
}

export interface ModelHealthReport {
  model_id: string;
  period: { start: Date; end: Date };
  performance_metrics: {
    total_predictions: number;
    success_rate: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    throughput: number;
    error_rate: number;
    timeout_rate: number;
    cost_per_prediction: number;
  };
  drift_analysis: {
    status: DriftStatus;
    data_drift_score: number;
    concept_drift_score: number;
    prediction_drift_score: number;
    top_drifting_features: Array<{ feature: string; drift_score: number }>;
  };
  retrain_recommendation: { recommended: boolean; reason: string; urgency: 'low' | 'medium' | 'high' };
  resource_utilization: { cpu_avg: number; memory_avg: number; gpu_avg: number; cost: number };
}

@Injectable()
export class ForecastAccuracyService {
  private readonly logger = new Logger(ForecastAccuracyService.name);

  constructor(
    @InjectRepository(ForecastAccuracyEntity)
    private readonly accuracyRepo: Repository<ForecastAccuracyEntity>,
    @InjectRepository(ModelPerformanceEntity)
    private readonly performanceRepo: Repository<ModelPerformanceEntity>,
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateAccuracyReport(modelId: string, period: { start: Date; end: Date }): Promise<AccuracyReport> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new Error('Model not found');

    const accuracies = await this.accuracyRepo.find({
      where: {
        model_id: modelId,
        period_start: Between(period.start, period.end),
      },
      order: { period_start: 'ASC' },
    });

    if (accuracies.length === 0) {
      return this.generateEmptyReport(modelId, period);
    }

    const overallMetrics = this.calculateOverallMetrics(accuracies);
    const horizonBreakdown = this.calculateHorizonBreakdown(accuracies);
    const segmentBreakdown = this.calculateSegmentBreakdown(accuracies);
    const trendAnalysis = this.analyzeTrend(accuracies);
    const alerts = this.generateAlerts(overallMetrics, trendAnalysis, model);

    return {
      model_id: modelId,
      period,
      overall_metrics: overallMetrics,
      horizon_breakdown: horizonBreakdown,
      segment_breakdown: segmentBreakdown,
      trend_analysis: trendAnalysis,
      alerts,
    };
  }

  async generateModelHealthReport(modelId: string, period: { start: Date; end: Date }): Promise<ModelHealthReport> {
    const model = await this.modelRepo.findOne({ where: { id: modelId } });
    if (!model) throw new Error('Model not found');

    const performances = await this.performanceRepo.find({
      where: {
        model_id: modelId,
        period_start: Between(period.start, period.end),
      },
      order: { period_start: 'ASC' },
    });

    const latestPerformance = performances[performances.length - 1];
    const driftStatus = latestPerformance?.drift_status || DriftStatus.STABLE;

    return {
      model_id: modelId,
      period,
      performance_metrics: {
        total_predictions: performances.reduce((sum, p) => sum + p.total_predictions, 0),
        success_rate: performances.length > 0
          ? performances.reduce((sum, p) => sum + p.successful_predictions, 0) / performances.reduce((sum, p) => sum + p.total_predictions, 0)
          : 0,
        avg_latency_ms: performances.length > 0
          ? performances.reduce((sum, p) => sum + (p.avg_latency_ms || 0), 0) / performances.length
          : 0,
        p95_latency_ms: latestPerformance?.p95_latency_ms || 0,
        throughput: latestPerformance?.throughput_per_second || 0,
        error_rate: latestPerformance?.error_rate || 0,
        timeout_rate: latestPerformance?.timeout_rate || 0,
        cost_per_prediction: latestPerformance?.cost_per_prediction || 0,
      },
      drift_analysis: {
        status: driftStatus,
        data_drift_score: latestPerformance?.data_drift_score || 0,
        concept_drift_score: latestPerformance?.concept_drift_score || 0,
        prediction_drift_score: latestPerformance?.prediction_drift_score || 0,
        top_drifting_features: this.getTopDriftingFeatures(latestPerformance?.feature_drift_details || {}),
      },
      retrain_recommendation: this.getRetrainRecommendation(model, driftStatus, performances),
      resource_utilization: {
        cpu_avg: latestPerformance?.resource_usage?.cpu_avg || 0,
        memory_avg: latestPerformance?.resource_usage?.memory_avg || 0,
        gpu_avg: latestPerformance?.resource_usage?.gpu_avg || 0,
        cost: performances.reduce((sum, p) => sum + (p.total_cost || 0), 0),
      },
    };
  }

  private generateEmptyReport(modelId: string, period: { start: Date; end: Date }): AccuracyReport {
    return {
      model_id: modelId,
      period,
      overall_metrics: {
        mae: 0, mse: 0, rmse: 0, mape: 0, smape: 0, mase: 0, r2: 0, bias: 0, tracking_signal: 0, directional_accuracy: 0, within_confidence: 0,
      },
      horizon_breakdown: {},
      segment_breakdown: {},
      trend_analysis: { improving: false, trend_strength: 0, consecutive_periods: 0 },
      alerts: [{ type: 'no_data', message: 'No accuracy data available for this period', severity: 'info' }],
    };
  }

  private calculateOverallMetrics(accuracies: ForecastAccuracyEntity[]): AccuracyReport['overall_metrics'] {
    const weightedSum = (field: keyof ForecastAccuracyEntity) =>
      accuracies.reduce((sum, a) => sum + (Number(a[field]) || 0) * a.total_forecasts, 0);
    const totalForecasts = accuracies.reduce((sum, a) => sum + a.total_forecasts, 0);

    return {
      mae: totalForecasts > 0 ? weightedSum('mae') / totalForecasts : 0,
      mse: totalForecasts > 0 ? weightedSum('mse') / totalForecasts : 0,
      rmse: totalForecasts > 0 ? weightedSum('rmse') / totalForecasts : 0,
      mape: totalForecasts > 0 ? weightedSum('mape') / totalForecasts : 0,
      smape: totalForecasts > 0 ? weightedSum('smape') / totalForecasts : 0,
      mase: totalForecasts > 0 ? weightedSum('mase') / totalForecasts : 0,
      r2: totalForecasts > 0 ? weightedSum('r2') / totalForecasts : 0,
      bias: totalForecasts > 0 ? weightedSum('bias') / totalForecasts : 0,
      tracking_signal: totalForecasts > 0 ? weightedSum('tracking_signal') / totalForecasts : 0,
      directional_accuracy: totalForecasts > 0 ? weightedSum('directional_accuracy_pct') / totalForecasts : 0,
      within_confidence: totalForecasts > 0 ? weightedSum('within_confidence_interval_pct') / totalForecasts : 0,
    };
  }

  private calculateHorizonBreakdown(accuracies: ForecastAccuracyEntity[]): Record<string, { mae: number; mape: number; rmse: number; count: number }> {
    const breakdown: Record<string, { mae: number; mape: number; rmse: number; count: number }> = {};

    for (const accuracy of accuracies) {
      for (const [horizon, metrics] of Object.entries(accuracy.horizon_accuracy)) {
        if (!breakdown[horizon]) breakdown[horizon] = { mae: 0, mape: 0, rmse: 0, count: 0 };
        breakdown[horizon].mae += metrics.mae;
        breakdown[horizon].mape += metrics.mape;
        breakdown[horizon].rmse += metrics.rmse;
        breakdown[horizon].count++;
      }
    }

    for (const horizon of Object.keys(breakdown)) {
      const b = breakdown[horizon];
      b.mae /= b.count;
      b.mape /= b.count;
      b.rmse /= b.count;
    }

    return breakdown;
  }

  private calculateSegmentBreakdown(accuracies: ForecastAccuracyEntity[]): Record<string, { mae: number; mape: number; count: number; bias: number }> {
    const breakdown: Record<string, { mae: number; mape: number; count: number; bias: number }> = {};

    for (const accuracy of accuracies) {
      for (const [segment, metrics] of Object.entries(accuracy.segment_accuracy)) {
        if (!breakdown[segment]) breakdown[segment] = { mae: 0, mape: 0, count: 0, bias: 0 };
        breakdown[segment].mae += metrics.mae;
        breakdown[segment].mape += metrics.mape;
        breakdown[segment].bias += accuracy.bias || 0;
        breakdown[segment].count += metrics.count;
      }
    }

    for (const segment of Object.keys(breakdown)) {
      const b = breakdown[segment];
      b.mae /= b.count;
      b.mape /= b.count;
      b.bias /= b.count;
    }

    return breakdown;
  }

  private analyzeTrend(accuracies: ForecastAccuracyEntity[]): { improving: boolean; trend_strength: number; consecutive_periods: number } {
    if (accuracies.length < 3) return { improving: false, trend_strength: 0, consecutive_periods: 0 };

    const mapeValues = accuracies.map(a => a.mape || 0);
    let improving = 0, degrading = 0;

    for (let i = 1; i < mapeValues.length; i++) {
      if (mapeValues[i] < mapeValues[i - 1]) improving++;
      else if (mapeValues[i] > mapeValues[i - 1]) degrading++;
    }

    const trendStrength = Math.abs(improving - degrading) / (mapeValues.length - 1);
    const isImproving = improving > degrading;

    let consecutive = 1;
    for (let i = mapeValues.length - 1; i > 0; i--) {
      if ((mapeValues[i] < mapeValues[i - 1]) === isImproving) consecutive++;
      else break;
    }

    return { improving: isImproving, trend_strength: trendStrength, consecutive_periods: consecutive };
  }

  private generateAlerts(metrics: AccuracyReport['overall_metrics'], trend: AccuracyReport['trend_analysis'], model: PredictiveModelEntity): AccuracyReport['alerts'] {
    const alerts: AccuracyReport['alerts'] = [];

    if (metrics.mape > 30) {
      alerts.push({ type: 'high_mape', message: `MAPE (${metrics.mape.toFixed(1)}%) exceeds 30% threshold`, severity: 'critical' });
    } else if (metrics.mape > 20) {
      alerts.push({ type: 'elevated_mape', message: `MAPE (${metrics.mape.toFixed(1)}%) exceeds 20% threshold`, severity: 'warning' });
    }

    if (metrics.bias > metrics.mae) {
      alerts.push({ type: 'systematic_bias', message: 'Forecast shows systematic bias exceeding MAE', severity: 'warning' });
    }

    if (Math.abs(metrics.tracking_signal) > 4) {
      alerts.push({ type: 'tracking_signal', message: `Tracking signal (${metrics.tracking_signal.toFixed(1)}) exceeds ±4 threshold`, severity: 'critical' });
    }

    if (!trend.improving && trend.consecutive_periods >= 3) {
      alerts.push({ type: 'degrading_accuracy', message: `Accuracy degrading for ${trend.consecutive_periods} consecutive periods`, severity: 'warning' });
    }

    if (metrics.directional_accuracy < 50) {
      alerts.push({ type: 'poor_direction', message: `Directional accuracy (${metrics.directional_accuracy.toFixed(1)}%) below random chance`, severity: 'critical' });
    }

    if (metrics.within_confidence < 80) {
      alerts.push({ type: 'confidence_calibration', message: `Only ${metrics.within_confidence.toFixed(1)}% of actuals within confidence interval`, severity: 'warning' });
    }

    return alerts;
  }

  private getTopDriftingFeatures(features: Record<string, number>): Array<{ feature: string; drift_score: number }> {
    return Object.entries(features)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([feature, drift_score]) => ({ feature, drift_score }));
  }

  private getRetrainRecommendation(model: PredictiveModelEntity, driftStatus: DriftStatus, performances: ModelPerformanceEntity[]): { recommended: boolean; reason: string; urgency: 'low' | 'medium' | 'high' } {
    if (driftStatus === DriftStatus.SEVERE_DRIFT) {
      return { recommended: true, reason: 'Severe model drift detected', urgency: 'high' };
    }

    if (driftStatus === DriftStatus.DRIFT_DETECTED) {
      return { recommended: true, reason: 'Model drift detected above threshold', urgency: 'medium' };
    }

    if (model.status === ModelStatus.NEEDS_RETRAIN) {
      return { recommended: true, reason: 'Model flagged for retraining', urgency: 'medium' };
    }

    const daysSinceTraining = model.last_trained_at
      ? (Date.now() - new Date(model.last_trained_at).getTime()) / (1000 * 60 * 60 * 24)
      : 999;

    if (daysSinceTraining > 90) {
      return { recommended: true, reason: `Model not retrained for ${Math.round(daysSinceTraining)} days`, urgency: 'low' };
    }

    const recentErrorRate = performances.slice(-3).reduce((sum, p) => sum + p.error_rate, 0) / Math.min(3, performances.length);
    if (recentErrorRate > 0.05) {
      return { recommended: true, reason: `Elevated error rate (${(recentErrorRate * 100).toFixed(1)}%)`, urgency: 'medium' };
    }

    return { recommended: false, reason: 'Model performance within acceptable bounds', urgency: 'low' };
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async scheduledAccuracyReports(): Promise<void> {
    const models = await this.modelRepo.find({ where: { status: In([ModelStatus.DEPLOYED, ModelStatus.TRAINED]) } });

    for (const model of models) {
      try {
        const period = {
          start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          end: new Date(),
        };

        const report = await this.generateAccuracyReport(model.id, period);

        if (report.alerts.some(a => a.severity === 'critical')) {
          this.eventEmitter.emit('predictive.accuracy.critical_alert', { model_id: model.id, report });
        }
      } catch (error) {
        this.logger.warn(`Accuracy report failed for ${model.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async scheduledHealthChecks(): Promise<void> {
    const models = await this.modelRepo.find({ where: { status: ModelStatus.DEPLOYED } });

    for (const model of models) {
      try {
        const period = {
          start: new Date(Date.now() - 6 * 60 * 60 * 1000),
          end: new Date(),
        };

        const health = await this.generateModelHealthReport(model.id, period);

        if (health.retrain_recommendation.recommended && health.retrain_recommendation.urgency === 'high') {
          this.eventEmitter.emit('predictive.model.retrain_urgent', { model_id: model.id, health });
        }

        if (health.drift_analysis.status !== DriftStatus.STABLE) {
          this.eventEmitter.emit('predictive.model.drift_detected', { model_id: model.id, drift: health.drift_analysis });
        }
      } catch (error) {
        this.logger.warn(`Health check failed for ${model.id}: ${error.message}`);
      }
    }
  }
}