import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ModelEntity, ModelStatus } from '../entities/model.entity';
import { ModelVersionEntity } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType, MetricAggregation } from '../entities/model-metrics.entity';
import { ModelLineageEntity } from '../entities/model-lineage.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { ModelRegistryEventEmitter } from '../events/model-registry.events';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface MonitoringConfig {
  model_id: string;
  deployment_id?: string;
  metrics: MonitoringMetricConfig[];
  alerts: AlertConfig[];
  sampling_rate: number; // 0-1
  retention_days: number;
}

export interface MonitoringMetricConfig {
  name: string;
  type: MetricType;
  query: string; // PromQL or similar
  aggregation: MetricAggregation;
  interval_seconds: number;
  dimensions?: string[];
}

export interface AlertConfig {
  id: string;
  name: string;
  metric_name: string;
  condition: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'anomaly';
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  evaluation_window_minutes: number;
  min_samples: number;
  notification_channels: string[];
  cooldown_minutes: number;
  enabled: boolean;
}

export interface Alert {
  id: string;
  config_id: string;
  model_id: string;
  deployment_id?: string;
  metric_name: string;
  current_value: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  status: 'firing' | 'resolved' | 'acknowledged';
  started_at: Date;
  resolved_at?: Date;
  acknowledged_at?: Date;
  acknowledged_by?: string;
  message: string;
  metadata: Record<string, any>;
}

export interface DriftReport {
  model_id: string;
  deployment_id: string;
  feature_drift: FeatureDrift[];
  prediction_drift: PredictionDrift;
  concept_drift: ConceptDrift;
  overall_drift_score: number;
  drift_detected: boolean;
  generated_at: Date;
}

export interface FeatureDrift {
  feature_name: string;
  drift_type: 'distribution' | 'statistical' | 'missing_values';
  psi_value: number;
  ks_value: number;
  wasserstein_distance: number;
  severity: 'none' | 'low' | 'medium' | 'high';
  baseline_stats: Record<string, number>;
  current_stats: Record<string, number>;
  recommendation: string;
}

export interface PredictionDrift {
  psi_value: number;
  ks_value: number;
  severity: 'none' | 'low' | 'medium' | 'high';
  baseline_distribution: number[];
  current_distribution: number[];
  recommendation: string;
}

export interface ConceptDrift {
  detected: boolean;
  confidence: number;
  method: string;
  performance_degradation: number;
  recommendation: string;
}

export interface ModelHealthReport {
  model_id: string;
  deployment_id?: string;
  overall_health: 'healthy' | 'degraded' | 'unhealthy' | 'critical';
  health_score: number; // 0-100
  checks: HealthCheck[];
  alerts: Alert[];
  drift_report?: DriftReport;
  performance_summary: PerformanceSummary;
  resource_usage: ResourceUsage;
  generated_at: Date;
}

export interface HealthCheck {
  name: string;
  category: 'performance' | 'availability' | 'data_quality' | 'drift' | 'resource' | 'security';
  status: 'pass' | 'warn' | 'fail';
  score: number;
  message: string;
  details: Record<string, any>;
}

export interface PerformanceSummary {
  avg_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  throughput_rps: number;
  error_rate: number;
  accuracy: number;
  availability: number;
}

export interface ResourceUsage {
  cpu_usage_percent: number;
  memory_usage_percent: number;
  gpu_usage_percent: number;
  network_io_mbps: number;
  disk_io_mbps: number;
  cost_per_hour: number;
}

export interface AnomalyDetectionConfig {
  model_id: string;
  deployment_id?: string;
  metrics: string[];
  sensitivity: 'low' | 'medium' | 'high';
  min_training_samples: number;
  retrain_interval_hours: number;
}

export interface AnomalyResult {
  timestamp: Date;
  metric_name: string;
  expected_value: number;
  actual_value: number;
  anomaly_score: number;
  is_anomaly: boolean;
  severity: 'low' | 'medium' | 'high';
  explanation: string;
}

@Injectable()
export class ModelMonitoringService {
  private readonly logger = new Logger(ModelMonitoringService.name);
  private readonly configs: Map<string, MonitoringConfig> = new Map();
  private readonly activeAlerts: Map<string, Alert> = new Map();
  private readonly anomalyModels: Map<string, any> = new Map();

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    @InjectRepository(ModelLineageEntity)
    private readonly lineageRepo: Repository<ModelLineageEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly registryEvents: ModelRegistryEventEmitter,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async configureMonitoring(config: MonitoringConfig): Promise<void> {
    this.configs.set(config.model_id, config);
    this.logger.log(`Monitoring configured for model ${config.model_id}`);
  }

  async getMonitoringConfig(modelId: string): Promise<MonitoringConfig | undefined> {
    return this.configs.get(modelId);
  }

  async recordMetric(
    modelId: string,
    deploymentId: string | undefined,
    metricName: string,
    value: number,
    timestamp: Date = new Date(),
    dimensions: Record<string, string> = {}
  ): Promise<void> {
    const config = this.configs.get(modelId);
    if (!config) return;

    const metricConfig = config.metrics.find(m => m.name === metricName);
    if (!metricConfig) return;

    // Store metric
    await this.metricsRepo.save(
      this.metricsRepo.create({
        model_id: modelId,
        deployment_id: deploymentId,
        metric_type: metricConfig.type,
        metric_name: metricName,
        value,
        aggregation: metricConfig.aggregation,
        dimensions,
        timestamp,
        metadata: { source: 'monitoring' },
      }),
    );

    // Check alerts
    await this.evaluateAlerts(modelId, deploymentId, metricName, value, timestamp, dimensions);

    // Check for anomalies
    await this.detectAnomalies(modelId, deploymentId, metricName, value, timestamp);
  }

  private async evaluateAlerts(
    modelId: string,
    deploymentId: string | undefined,
    metricName: string,
    value: number,
    timestamp: Date,
    dimensions: Record<string, string>
  ): Promise<void> {
    const config = this.configs.get(modelId);
    if (!config) return;

    for (const alertConfig of config.alerts) {
      if (!alertConfig.enabled || alertConfig.metric_name !== metricName) continue;

      // Check cooldown
      const existingAlert = this.activeAlerts.get(`${modelId}_${alertConfig.id}`);
      if (existingAlert && existingAlert.status === 'firing') {
        const cooldownMs = alertConfig.cooldown_minutes * 60 * 1000;
        if (timestamp.getTime() - existingAlert.started_at.getTime() < cooldownMs) {
          continue;
        }
      }

      // Evaluate condition
      let shouldFire = false;
      switch (alertConfig.condition) {
        case 'gt': shouldFire = value > alertConfig.threshold; break;
        case 'lt': shouldFire = value < alertConfig.threshold; break;
        case 'gte': shouldFire = value >= alertConfig.threshold; break;
        case 'lte': shouldFire = value <= alertConfig.threshold; break;
        case 'eq': shouldFire = value === alertConfig.threshold; break;
        case 'anomaly': shouldFire = await this.isAnomaly(modelId, metricName, value); break;
      }

      if (shouldFire) {
        await this.fireAlert(modelId, deploymentId, alertConfig, value, timestamp, dimensions);
      } else if (existingAlert && existingAlert.status === 'firing') {
        await this.resolveAlert(existingAlert.id, timestamp);
      }
    }
  }

  private async fireAlert(
    modelId: string,
    deploymentId: string | undefined,
    config: AlertConfig,
    value: number,
    timestamp: Date,
    dimensions: Record<string, string>
  ): Promise<void> {
    const alertId = `alert_${modelId}_${config.id}_${Date.now()}`;

    const alert: Alert = {
      id: alertId,
      config_id: config.id,
      model_id: modelId,
      deployment_id: deploymentId,
      metric_name: config.metric_name,
      current_value: value,
      threshold: config.threshold,
      severity: config.severity,
      status: 'firing',
      started_at: timestamp,
      message: `Alert: ${config.name} - ${config.metric_name} is ${value} (threshold: ${config.threshold})`,
      metadata: { dimensions, evaluation_window: config.evaluation_window_minutes },
    };

    this.activeAlerts.set(`${modelId}_${config.id}`, alert);

    // Emit event
    this.registryEvents.emitModelPerformanceAlert({
      modelId,
      deploymentId: deploymentId || '',
      organizationId: '', // Would get from model
      metricName: config.metric_name,
      currentValue: value,
      threshold: config.threshold,
      severity: config.severity,
    });

    // Send notifications
    await this.sendAlertNotifications(alert, config);

    this.logger.warn(`Alert fired: ${alert.message}`);
  }

  private async resolveAlert(alertKey: string, timestamp: Date): Promise<void> {
    const alert = this.activeAlerts.get(alertKey);
    if (!alert || alert.status !== 'firing') return;

    alert.status = 'resolved';
    alert.resolved_at = timestamp;
    this.activeAlerts.delete(alertKey);

    this.logger.log(`Alert resolved: ${alert.id}`);
  }

  private async sendAlertNotifications(alert: Alert, config: AlertConfig): Promise<void> {
    // In production, integrate with notification service
    for (const channel of config.notification_channels) {
      this.logger.log(`Sending alert to ${channel}: ${alert.message}`);
    }
  }

  async getActiveAlerts(modelId?: string): Promise<Alert[]> {
    let alerts = Array.from(this.activeAlerts.values()).filter(a => a.status === 'firing');
    if (modelId) {
      alerts = alerts.filter(a => a.model_id === modelId);
    }
    return alerts.sort((a, b) => b.started_at.getTime() - a.started_at.getTime());
  }

  async acknowledgeAlert(alertId: string, userId: string): Promise<void> {
    for (const [key, alert] of this.activeAlerts.entries()) {
      if (alert.id === alertId) {
        alert.status = 'acknowledged';
        alert.acknowledged_at = new Date();
        alert.acknowledged_by = userId;
        break;
      }
    }
  }

  // ==================== Drift Detection ====================

  async detectDataDrift(
    modelId: string,
    deploymentId: string,
    baselineVersionId: string,
    currentVersionId: string
  ): Promise<DriftReport> {
    const baselineVersion = await this.versionRepo.findOneOrFail({ where: { id: baselineVersionId } });
    const currentVersion = await this.versionRepo.findOneOrFail({ where: { id: currentVersionId } });

    // Get feature statistics from baseline
    const baselineStats = this.extractFeatureStats(baselineVersion);
    const currentStats = this.extractFeatureStats(currentVersion);

    const featureDrift: FeatureDrift[] = [];
    let maxPsi = 0;
    let maxKs = 0;

    for (const [feature, baseline] of Object.entries(baselineStats)) {
      const current = currentStats[feature];
      if (!current) continue;

      const psi = this.calculatePSI(baseline.distribution, current.distribution);
      const ks = this.calculateKS(baseline.distribution, current.distribution);
      const wasserstein = this.calculateWasserstein(baseline.distribution, current.distribution);

      maxPsi = Math.max(maxPsi, psi);
      maxKs = Math.max(maxKs, ks);

      let severity: FeatureDrift['severity'] = 'none';
      if (psi > 0.2 || ks > 0.05) severity = 'high';
      else if (psi > 0.1 || ks > 0.02) severity = 'medium';
      else if (psi > 0.05 || ks > 0.01) severity = 'low';

      featureDrift.push({
        feature_name: feature,
        drift_type: 'distribution',
        psi_value: psi,
        ks_value: ks,
        wasserstein_distance: wasserstein,
        severity,
        baseline_stats: baseline.stats,
        current_stats: current.stats,
        recommendation: severity !== 'none'
          ? `Feature ${feature} shows ${severity} drift. Consider retraining or feature engineering.`
          : 'No significant drift detected',
      });
    }

    // Prediction drift
    const predictionDrift = await this.calculatePredictionDrift(deploymentId, baselineVersionId);

    // Concept drift
    const conceptDrift = await this.detectConceptDrift(modelId, deploymentId, baselineVersionId);

    const overallDriftScore = Math.min(100, (maxPsi * 100 + maxKs * 500 + predictionDrift.psi_value * 100) / 3);
    const driftDetected = overallDriftScore > 30 || featureDrift.some(f => f.severity === 'high') || conceptDrift.detected;

    const report: DriftReport = {
      model_id: modelId,
      deployment_id: deploymentId,
      feature_drift: featureDrift,
      prediction_drift: predictionDrift,
      concept_drift: conceptDrift,
      overall_drift_score: Math.round(overallDriftScore),
      drift_detected: driftDetected,
      generated_at: new Date(),
    };

    if (driftDetected) {
      this.registryEvents.emitModelDriftDetected({
        modelId,
        versionId: currentVersionId,
        deploymentId,
        organizationId: '', // Would get from model
        driftType: 'data_drift',
        severity: overallDriftScore > 70 ? 'critical' : overallDriftScore > 50 ? 'high' : 'medium',
        metrics: { overall_score: overallDriftScore, max_psi: maxPsi, max_ks: maxKs },
      });
    }

    return report;
  }

  private extractFeatureStats(version: ModelVersionEntity): Record<string, { distribution: number[]; stats: Record<string, number> }> {
    // In production, would extract from training data lineage
    // For now, return mock data based on training metrics
    const features = version.data_lineage?.feature_engineering || [];
    const stats: Record<string, { distribution: number[]; stats: Record<string, number> }> = {};

    for (const feature of features) {
      if (typeof feature === 'object' && feature.name) {
        stats[feature.name] = {
          distribution: this.generateMockDistribution(),
          stats: { mean: 0, std: 1, min: -3, max: 3, missing_rate: 0 },
        };
      }
    }

    return stats;
  }

  private generateMockDistribution(): number[] {
    // Generate a normal distribution
    const dist: number[] = [];
    for (let i = 0; i < 100; i++) {
      dist.push((Math.random() - 0.5) * 2);
    }
    return dist;
  }

  private calculatePSI(baseline: number[], current: number[]): number {
    // Population Stability Index
    const bins = 10;
    const baselineHist = this.histogram(baseline, bins);
    const currentHist = this.histogram(current, bins);

    let psi = 0;
    for (let i = 0; i < bins; i++) {
      const b = baselineHist[i] / baseline.length;
      const c = currentHist[i] / current.length;
      if (b > 0 && c > 0) {
        psi += (b - c) * Math.log(b / c);
      }
    }
    return psi;
  }

  private calculateKS(baseline: number[], current: number[]): number {
    // Kolmogorov-Smirnov test statistic
    const sortedBaseline = [...baseline].sort((a, b) => a - b);
    const sortedCurrent = [...current].sort((a, b) => a - b);

    let maxDiff = 0;
    const allValues = [...sortedBaseline, ...sortedCurrent].sort((a, b) => a - b);

    for (const value of allValues) {
      const cdfBaseline = sortedBaseline.filter(v => v <= value).length / sortedBaseline.length;
      const cdfCurrent = sortedCurrent.filter(v => v <= value).length / sortedCurrent.length;
      maxDiff = Math.max(maxDiff, Math.abs(cdfBaseline - cdfCurrent));
    }

    return maxDiff;
  }

  private calculateWasserstein(baseline: number[], current: number[]): number {
    // Simplified 1D Wasserstein distance
    const sortedBaseline = [...baseline].sort((a, b) => a - b);
    const sortedCurrent = [...current].sort((a, b) => a - b);

    let distance = 0;
    const n = Math.min(sortedBaseline.length, sortedCurrent.length);
    for (let i = 0; i < n; i++) {
      distance += Math.abs(sortedBaseline[i] - sortedCurrent[i]);
    }
    return distance / n;
  }

  private histogram(values: number[], bins: number): number[] {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;
    if (range === 0) return new Array(bins).fill(values.length);

    const hist = new Array(bins).fill(0);
    for (const v of values) {
      const bin = Math.min(bins - 1, Math.floor(((v - min) / range) * bins));
      hist[bin]++;
    }
    return hist;
  }

  private async calculatePredictionDrift(deploymentId: string, baselineVersionId: string): Promise<PredictionDrift> {
    // Get prediction distributions from metrics
    const baselineMetrics = await this.metricsRepo.find({
      where: {
        version_id: baselineVersionId,
        metric_type: MetricType.PERFORMANCE,
        metric_name: 'prediction_distribution',
      },
      order: { timestamp: 'DESC' },
      take: 1,
    });

    const currentMetrics = await this.metricsRepo.find({
      where: {
        deployment_id: deploymentId,
        metric_type: MetricType.PERFORMANCE,
        metric_name: 'prediction_distribution',
      },
      order: { timestamp: 'DESC' },
      take: 1,
    });

    const rawBaseline = baselineMetrics[0]?.metadata?.distribution;
    const rawCurrent = currentMetrics[0]?.metadata?.distribution;
    const baselineDist: number[] = Array.isArray(rawBaseline) ? rawBaseline : this.generateMockDistribution();
    const currentDist: number[] = Array.isArray(rawCurrent) ? rawCurrent : this.generateMockDistribution();

    const psi = this.calculatePSI(baselineDist, currentDist);
    const ks = this.calculateKS(baselineDist, currentDist);

    let severity: PredictionDrift['severity'] = 'none';
    if (psi > 0.2 || ks > 0.05) severity = 'high';
    else if (psi > 0.1 || ks > 0.02) severity = 'medium';
    else if (psi > 0.05 || ks > 0.01) severity = 'low';

    return {
      psi_value: psi,
      ks_value: ks,
      severity,
      baseline_distribution: baselineDist,
      current_distribution: currentDist,
      recommendation: severity !== 'none'
        ? `Prediction distribution drift detected (PSI=${psi.toFixed(3)}). Model may need recalibration.`
        : 'Prediction distribution stable',
    };
  }

  private async detectConceptDrift(
    modelId: string,
    deploymentId: string,
    baselineVersionId: string
  ): Promise<ConceptDrift> {
    // Get performance metrics over time
    const baselineMetrics = await this.metricsRepo.find({
      where: {
        version_id: baselineVersionId,
        metric_type: In([MetricType.ACCURACY, MetricType.F1_SCORE, MetricType.AUC_ROC]),
      },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    const currentMetrics = await this.metricsRepo.find({
      where: {
        deployment_id: deploymentId,
        metric_type: In([MetricType.ACCURACY, MetricType.F1_SCORE, MetricType.AUC_ROC]),
      },
      order: { timestamp: 'DESC' },
      take: 10,
    });

    const baselineAcc = baselineMetrics.find(m => m.metric_name === 'accuracy')?.value || 0;
    const currentAcc = currentMetrics.find(m => m.metric_name === 'accuracy')?.value || 0;

    const performanceDegradation = baselineAcc - currentAcc;
    const detected = performanceDegradation > 0.05; // 5% degradation
    const confidence = Math.min(1, performanceDegradation * 10);

    return {
      detected,
      confidence,
      method: 'performance_monitoring',
      performance_degradation: performanceDegradation,
      recommendation: detected
        ? `Concept drift detected: accuracy dropped ${(performanceDegradation * 100).toFixed(1)}%. Retraining recommended.`
        : 'No concept drift detected',
    };
  }

  // ==================== Anomaly Detection ====================

  async configureAnomalyDetection(config: AnomalyDetectionConfig): Promise<void> {
    this.anomalyModels.set(config.model_id, {
      config,
      trained_at: new Date(),
      models: new Map<string, any>(),
    });
  }

  private async detectAnomalies(
    modelId: string,
    deploymentId: string | undefined,
    metricName: string,
    value: number,
    timestamp: Date
  ): Promise<void> {
    const anomalyConfig = this.anomalyModels.get(modelId);
    if (!anomalyConfig) return;

    if (!anomalyConfig.config.metrics.includes(metricName)) return;

    // Simple statistical anomaly detection (in production, use ML models)
    const recentMetrics = await this.metricsRepo.find({
      where: {
        model_id: modelId,
        deployment_id: deploymentId,
        metric_name: metricName,
        timestamp: Between(new Date(timestamp.getTime() - 24 * 60 * 60 * 1000), timestamp),
      },
      order: { timestamp: 'ASC' },
    });

    if (recentMetrics.length < anomalyConfig.config.min_training_samples) return;

    const values = recentMetrics.map(m => Number(m.value));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const std = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

    const zScore = std > 0 ? Math.abs((value - mean) / std) : 0;
    const sensitivityThreshold = { low: 3, medium: 2.5, high: 2 }[anomalyConfig.config.sensitivity];
    const isAnomaly = zScore > sensitivityThreshold;

    if (isAnomaly) {
      const severity = zScore > sensitivityThreshold * 1.5 ? 'high' : zScore > sensitivityThreshold * 1.2 ? 'medium' : 'low';
      const result: AnomalyResult = {
        timestamp,
        metric_name: metricName,
        expected_value: mean,
        actual_value: value,
        anomaly_score: zScore,
        is_anomaly: true,
        severity,
        explanation: `Value ${value.toFixed(3)} deviates ${zScore.toFixed(1)}σ from expected ${mean.toFixed(3)} (±${std.toFixed(3)})`,
      };

      this.logger.warn(`Anomaly detected: ${result.explanation}`);

      // Could emit event or create alert
    }
  }

  private async isAnomaly(modelId: string, metricName: string, value: number): Promise<boolean> {
    // Simplified - would use trained anomaly detection models
    return false;
  }

  // ==================== Health Checks ====================

  async getModelHealth(modelId: string, deploymentId?: string): Promise<ModelHealthReport> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId } });
    const deployment = deploymentId
      ? await this.deploymentRepo.findOneOrFail({ where: { id: deploymentId, model_id: modelId } })
      : await this.deploymentRepo.findOne({
          where: { model_id: modelId, status: DeploymentStatus.RUNNING },
          order: { deployed_at: 'DESC' },
        });

    const checks = await this.runHealthChecks(modelId, deployment?.id);
    const alerts = await this.getActiveAlerts(modelId);
    const driftReport = deployment ? await this.detectDataDrift(modelId, deployment.id, '', '') : undefined;
    const performanceSummary = await this.getPerformanceSummary(modelId, deployment?.id);
    const resourceUsage = await this.getResourceUsage(deployment?.id);

    const healthScore = this.calculateHealthScore(checks);
    let overallHealth: ModelHealthReport['overall_health'] = 'healthy';
    if (healthScore < 30) overallHealth = 'critical';
    else if (healthScore < 50) overallHealth = 'unhealthy';
    else if (healthScore < 70) overallHealth = 'degraded';

    return {
      model_id: modelId,
      deployment_id: deployment?.id,
      overall_health: overallHealth,
      health_score: healthScore,
      checks,
      alerts,
      drift_report: driftReport,
      performance_summary: performanceSummary,
      resource_usage: resourceUsage,
      generated_at: new Date(),
    };
  }

  private async runHealthChecks(modelId: string, deploymentId?: string): Promise<HealthCheck[]> {
    const checks: HealthCheck[] = [];

    // Performance checks
    const perfMetrics = await this.metricsRepo.find({
      where: { model_id: modelId, deployment_id: deploymentId },
      order: { timestamp: 'DESC' },
      take: 100,
    });

    // Latency check
    const latencyMetrics = perfMetrics.filter(m => m.metric_type === MetricType.LATENCY);
    if (latencyMetrics.length > 0) {
      const avgLatency = latencyMetrics.reduce((sum, m) => sum + Number(m.value), 0) / latencyMetrics.length;
      checks.push({
        name: 'latency',
        category: 'performance',
        status: avgLatency < 500 ? 'pass' : avgLatency < 2000 ? 'warn' : 'fail',
        score: Math.max(0, 100 - (avgLatency / 2000) * 100),
        message: `Average latency: ${avgLatency.toFixed(0)}ms`,
        details: { avg_latency_ms: avgLatency },
      });
    }

    // Error rate check
    const errorMetrics = perfMetrics.filter(m => m.metric_type === MetricType.ERROR_RATE);
    if (errorMetrics.length > 0) {
      const avgErrorRate = errorMetrics.reduce((sum, m) => sum + Number(m.value), 0) / errorMetrics.length;
      checks.push({
        name: 'error_rate',
        category: 'performance',
        status: avgErrorRate < 0.01 ? 'pass' : avgErrorRate < 0.05 ? 'warn' : 'fail',
        score: Math.max(0, 100 - avgErrorRate * 2000),
        message: `Error rate: ${(avgErrorRate * 100).toFixed(2)}%`,
        details: { error_rate: avgErrorRate },
      });
    }

    // Throughput check
    const throughputMetrics = perfMetrics.filter(m => m.metric_type === MetricType.THROUGHPUT);
    if (throughputMetrics.length > 0) {
      const avgThroughput = throughputMetrics.reduce((sum, m) => sum + Number(m.value), 0) / throughputMetrics.length;
      checks.push({
        name: 'throughput',
        category: 'performance',
        status: avgThroughput > 10 ? 'pass' : avgThroughput > 1 ? 'warn' : 'fail',
        score: Math.min(100, avgThroughput * 10),
        message: `Throughput: ${avgThroughput.toFixed(1)} RPS`,
        details: { throughput_rps: avgThroughput },
      });
    }

    // Availability check (based on deployment status)
    if (deploymentId) {
      const deployment = await this.deploymentRepo.findOne({ where: { id: deploymentId } });
      checks.push({
        name: 'availability',
        category: 'availability',
        status: deployment?.status === DeploymentStatus.RUNNING ? 'pass' : 'fail',
        score: deployment?.status === DeploymentStatus.RUNNING ? 100 : 0,
        message: `Deployment status: ${deployment?.status || 'unknown'}`,
        details: { deployment_status: deployment?.status },
      });
    }

    // Drift check
    const driftMetrics = perfMetrics.filter(m => m.metric_type === MetricType.DRIFT);
    if (driftMetrics.length > 0) {
      const latestDrift = driftMetrics[0];
      const psi = latestDrift.metadata?.psi_value || 0;
      checks.push({
        name: 'data_drift',
        category: 'drift',
        status: psi < 0.1 ? 'pass' : psi < 0.2 ? 'warn' : 'fail',
        score: Math.max(0, 100 - psi * 500),
        message: `Data drift PSI: ${psi.toFixed(3)}`,
        details: { psi_value: psi },
      });
    }

    // Resource checks
    if (deploymentId) {
      const resourceUsage = await this.getResourceUsage(deploymentId);
      checks.push({
        name: 'cpu_usage',
        category: 'resource',
        status: resourceUsage.cpu_usage_percent < 70 ? 'pass' : resourceUsage.cpu_usage_percent < 90 ? 'warn' : 'fail',
        score: Math.max(0, 100 - resourceUsage.cpu_usage_percent),
        message: `CPU usage: ${resourceUsage.cpu_usage_percent.toFixed(1)}%`,
        details: { cpu_percent: resourceUsage.cpu_usage_percent },
      });

      checks.push({
        name: 'memory_usage',
        category: 'resource',
        status: resourceUsage.memory_usage_percent < 70 ? 'pass' : resourceUsage.memory_usage_percent < 90 ? 'warn' : 'fail',
        score: Math.max(0, 100 - resourceUsage.memory_usage_percent),
        message: `Memory usage: ${resourceUsage.memory_usage_percent.toFixed(1)}%`,
        details: { memory_percent: resourceUsage.memory_usage_percent },
      });
    }

    return checks;
  }

  private calculateHealthScore(checks: HealthCheck[]): number {
    if (checks.length === 0) return 100;
    const weights = { performance: 0.3, availability: 0.25, drift: 0.2, resource: 0.15, data_quality: 0.05, security: 0.05 };
    let totalWeight = 0;
    let weightedSum = 0;

    for (const check of checks) {
      const weight = weights[check.category] || 0.1;
      weightedSum += check.score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 100;
  }

  private async getPerformanceSummary(modelId: string, deploymentId?: string): Promise<PerformanceSummary> {
    const metrics = await this.metricsRepo.find({
      where: { model_id: modelId, deployment_id: deploymentId },
      order: { timestamp: 'DESC' },
      take: 1000,
    });

    const latencyMetrics = metrics.filter(m => m.metric_type === MetricType.LATENCY);
    const latencies = latencyMetrics.map(m => Number(m.value)).sort((a, b) => a - b);

    const errorMetrics = metrics.filter(m => m.metric_type === MetricType.ERROR_RATE);
    const throughputMetrics = metrics.filter(m => m.metric_type === MetricType.THROUGHPUT);
    const accuracyMetrics = metrics.filter(m => m.metric_type === MetricType.ACCURACY);

    return {
      avg_latency_ms: latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0,
      p95_latency_ms: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.95)] : 0,
      p99_latency_ms: latencies.length > 0 ? latencies[Math.floor(latencies.length * 0.99)] : 0,
      throughput_rps: throughputMetrics.length > 0 ? throughputMetrics.reduce((a, b) => a + Number(b.value), 0) / throughputMetrics.length : 0,
      error_rate: errorMetrics.length > 0 ? errorMetrics.reduce((a, b) => a + Number(b.value), 0) / errorMetrics.length : 0,
      accuracy: accuracyMetrics.length > 0 ? accuracyMetrics.reduce((a, b) => a + Number(b.value), 0) / accuracyMetrics.length : 0,
      availability: 1 - (errorMetrics.length > 0 ? errorMetrics.reduce((a, b) => a + Number(b.value), 0) / errorMetrics.length : 0),
    };
  }

  private async getResourceUsage(deploymentId?: string): Promise<ResourceUsage> {
    if (!deploymentId) {
      return { cpu_usage_percent: 0, memory_usage_percent: 0, gpu_usage_percent: 0, network_io_mbps: 0, disk_io_mbps: 0, cost_per_hour: 0 };
    }

    // In production, would query Prometheus/cloud metrics
    // For now, return mock data
    return {
      cpu_usage_percent: Math.random() * 80 + 10,
      memory_usage_percent: Math.random() * 70 + 15,
      gpu_usage_percent: Math.random() * 90,
      network_io_mbps: Math.random() * 100,
      disk_io_mbps: Math.random() * 50,
      cost_per_hour: Math.random() * 5 + 0.5,
    };
  }

  // ==================== Scheduled Tasks ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runScheduledHealthChecks(): Promise<void> {
    this.logger.log('Running scheduled health checks');
    for (const [modelId, config] of this.configs.entries()) {
      try {
        await this.getModelHealth(modelId);
      } catch (error) {
        this.logger.error(`Health check failed for ${modelId}`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async runDriftDetection(): Promise<void> {
    this.logger.log('Running scheduled drift detection');
    for (const [modelId, config] of this.configs.entries()) {
      if (config.deployment_id) {
        try {
          // Would need baseline version - simplified
          await this.detectDataDrift(modelId, config.deployment_id, '', '');
        } catch (error) {
          this.logger.error(`Drift detection failed for ${modelId}`, error);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async cleanupOldMetrics(): Promise<void> {
    this.logger.log('Cleaning up old monitoring metrics');
    for (const [modelId, config] of this.configs.entries()) {
      const cutoff = new Date(Date.now() - config.retention_days * 24 * 60 * 60 * 1000);
      await this.metricsRepo
        .createQueryBuilder()
        .delete()
        .where('model_id = :modelId', { modelId })
        .andWhere('timestamp < :cutoff', { cutoff })
        .andWhere('aggregation = :aggregation', { aggregation: MetricAggregation.RAW })
        .execute();
    }
  }
}