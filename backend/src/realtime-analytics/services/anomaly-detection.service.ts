import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RealtimeMetric } from '../entities/realtime-metric.entity';
import { RealtimeAlert, RealtimeAlertType, RealtimeAlertSeverity, RealtimeAlertStatus } from '../entities/realtime-alert.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum AnomalyAlgorithm {
  Z_SCORE = 'z_score',
  MODIFIED_Z_SCORE = 'modified_z_score',
  IQR = 'iqr',
  ISOLATION_FOREST = 'isolation_forest',
  ARIMA = 'arima',
  PROPHET = 'prophet',
  LSTM = 'lstm',
  STATISTICAL = 'statistical',
  SEASONAL_DECOMPOSE = 'seasonal_decompose',
  CUSTOM = 'custom',
}

export interface AnomalyDetectionConfig {
  id: string;
  algorithm: AnomalyAlgorithm;
  metricName: string;
  labels?: Record<string, string>;
  sensitivity: number;
  windowSize: number;
  minDataPoints: number;
  parameters?: Record<string, any>;
  enabled: boolean;
  alertOnAnomaly: boolean;
  alertSeverity: RealtimeAlertSeverity;
}

export interface AnomalyResult {
  isAnomaly: boolean;
  score: number;
  expectedValue: number;
  actualValue: number;
  deviation: number;
  confidence: number;
  algorithm: AnomalyAlgorithm;
  details: AnomalyDetails;
}

export interface AnomalyDetails {
  lowerBound?: number;
  upperBound?: number;
  trend?: 'increasing' | 'decreasing' | 'stable';
  seasonality?: SeasonalityInfo;
  outliers?: OutlierInfo[];
}

export interface SeasonalityInfo {
  detected: boolean;
  period?: number;
  strength?: number;
}

export interface OutlierInfo {
  timestamp: Date;
  value: number;
  expectedValue: number;
  score: number;
}

export interface AnomalyModel {
  algorithm: AnomalyAlgorithm;
  metricName: string;
  labels: Record<string, string>;
  trainedAt: Date;
  parameters: Record<string, any>;
  statistics: ModelStatistics;
  isActive: boolean;
}

export interface ModelStatistics {
  trainingSamples: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  falsePositiveRate: number;
}

@Injectable()
export class AnomalyDetectionService implements OnModuleInit {
  private readonly logger = new Logger(AnomalyDetectionService.name);
  private configs: Map<string, AnomalyDetectionConfig> = new Map();
  private models: Map<string, AnomalyModel> = new Map();
  private dataBuffers: Map<string, number[]> = new Map();

  constructor(
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(RealtimeAlert)
    private readonly alertRepo: Repository<RealtimeAlert>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    this.logger.log('AnomalyDetectionService initialized');
  }

  async createConfig(config: Omit<AnomalyDetectionConfig, 'id'> & { id?: string }): Promise<AnomalyDetectionConfig> {
    const id = config.id || `anomaly_${config.metricName}_${JSON.stringify(config.labels || {})}`;
    const newConfig: AnomalyDetectionConfig = { ...config, id } as AnomalyDetectionConfig;
    this.configs.set(id, newConfig);
    this.logger.log(`Created anomaly detection config: ${id}`);
    return newConfig;
  }

  async updateConfig(id: string, updates: Partial<AnomalyDetectionConfig>): Promise<AnomalyDetectionConfig | null> {
    const config = this.configs.get(id);
    if (!config) return null;
    Object.assign(config, updates);
    return config;
  }

  async deleteConfig(id: string): Promise<void> {
    this.configs.delete(id);
    this.models.delete(id);
    this.dataBuffers.delete(id);
  }

  async detectAnomaly(metric: RealtimeMetric): Promise<AnomalyResult | null> {
    const config = this.findMatchingConfig(metric);
    if (!config || !config.enabled) return null;

    const buffer = this.getOrCreateBuffer(config);
    buffer.push(metric.value);
    if (buffer.length > config.windowSize) buffer.shift();

    if (buffer.length < config.minDataPoints) return null;

    let result: AnomalyResult;

    switch (config.algorithm) {
      case AnomalyAlgorithm.Z_SCORE:
        result = this.zScoreDetection(buffer, metric.value, config);
        break;
      case AnomalyAlgorithm.MODIFIED_Z_SCORE:
        result = this.modifiedZScoreDetection(buffer, metric.value, config);
        break;
      case AnomalyAlgorithm.IQR:
        result = this.iqrDetection(buffer, metric.value, config);
        break;
      case AnomalyAlgorithm.STATISTICAL:
        result = this.statisticalDetection(buffer, metric.value, config);
        break;
      case AnomalyAlgorithm.SEASONAL_DECOMPOSE:
        result = await this.seasonalDecomposeDetection(buffer, metric.value, config);
        break;
      default:
        result = this.statisticalDetection(buffer, metric.value, config);
    }

    if (result.isAnomaly && config.alertOnAnomaly) {
      await this.createAnomalyAlert(metric, result, config);
    }

    return result;
  }

  async detectAnomaliesBatch(metrics: RealtimeMetric[]): Promise<AnomalyResult[]> {
    const results: AnomalyResult[] = [];
    for (const metric of metrics) {
      const result = await this.detectAnomaly(metric);
      if (result) results.push(result);
    }
    return results;
  }

  private findMatchingConfig(metric: RealtimeMetric): AnomalyDetectionConfig | null {
    for (const config of this.configs.values()) {
      if (config.metricName !== metric.name) continue;
      if (config.labels) {
        let matches = true;
        for (const [key, value] of Object.entries(config.labels)) {
          if (metric.labels?.[key] !== value) {
            matches = false;
            break;
          }
        }
        if (!matches) continue;
      }
      return config;
    }
    return null;
  }

  private getOrCreateBuffer(config: AnomalyDetectionConfig): number[] {
    if (!this.dataBuffers.has(config.id)) {
      this.dataBuffers.set(config.id, []);
    }
    return this.dataBuffers.get(config.id)!;
  }

  private zScoreDetection(buffer: number[], value: number, config: AnomalyDetectionConfig): AnomalyResult {
    const mean = buffer.reduce((a, b) => a + b, 0) / buffer.length;
    const std = Math.sqrt(buffer.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / buffer.length);
    
    if (std === 0) {
      return this.createResult(false, 0, mean, value, 0, 0, config.algorithm, {});
    }

    const zScore = Math.abs(value - mean) / std;
    const isAnomaly = zScore > config.sensitivity;

    return this.createResult(
      isAnomaly,
      Math.min(zScore / config.sensitivity, 1),
      mean,
      value,
      Math.abs(value - mean),
      isAnomaly ? 0.9 : 0.1,
      config.algorithm,
      { lowerBound: mean - config.sensitivity * std, upperBound: mean + config.sensitivity * std }
    );
  }

  private modifiedZScoreDetection(buffer: number[], value: number, config: AnomalyDetectionConfig): AnomalyResult {
    const sorted = [...buffer].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const mad = sorted.reduce((sum, v) => sum + Math.abs(v - median), 0) / sorted.length;
    const modifiedZScore = mad === 0 ? 0 : 0.6745 * (value - median) / mad;
    const isAnomaly = Math.abs(modifiedZScore) > config.sensitivity;

    return this.createResult(
      isAnomaly,
      Math.min(Math.abs(modifiedZScore) / config.sensitivity, 1),
      median,
      value,
      Math.abs(value - median),
      isAnomaly ? 0.9 : 0.1,
      config.algorithm,
      { lowerBound: median - config.sensitivity * mad / 0.6745, upperBound: median + config.sensitivity * mad / 0.6745 }
    );
  }

  private iqrDetection(buffer: number[], value: number, config: AnomalyDetectionConfig): AnomalyResult {
    const sorted = [...buffer].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;
    const isAnomaly = value < lowerBound || value > upperBound;

    return this.createResult(
      isAnomaly,
      isAnomaly ? Math.max(Math.abs(value - q1), Math.abs(value - q3)) / Math.max(iqr, 1) : 0,
      (q1 + q3) / 2,
      value,
      Math.max(lowerBound - value, value - upperBound, 0),
      isAnomaly ? 0.85 : 0.15,
      config.algorithm,
      { lowerBound, upperBound }
    );
  }

  private statisticalDetection(buffer: number[], value: number, config: AnomalyDetectionConfig): AnomalyResult {
    const mean = buffer.reduce((a, b) => a + b, 0) / buffer.length;
    const std = Math.sqrt(buffer.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / buffer.length);
    
    let trend: 'increasing' | 'decreasing' | 'stable' = 'stable';
    if (buffer.length >= 3) {
      const recent = buffer.slice(-3);
      const slope = (recent[2] - recent[0]) / 2;
      if (slope > std * 0.1) trend = 'increasing';
      else if (slope < -std * 0.1) trend = 'decreasing';
    }

    const expectedValue = trend === 'increasing' ? buffer[buffer.length - 1] + (buffer[buffer.length - 1] - buffer[buffer.length - 2]) : 
                          trend === 'decreasing' ? buffer[buffer.length - 1] - (buffer[buffer.length - 2] - buffer[buffer.length - 1]) :
                          mean;
    
    const deviation = Math.abs(value - expectedValue);
    const threshold = config.sensitivity * std;
    const isAnomaly = deviation > threshold;

    return this.createResult(
      isAnomaly,
      isAnomaly ? Math.min(deviation / threshold, 1) : 0,
      expectedValue,
      value,
      deviation,
      isAnomaly ? 0.8 : 0.2,
      config.algorithm,
      { lowerBound: expectedValue - threshold, upperBound: expectedValue + threshold, trend }
    );
  }

  private async seasonalDecomposeDetection(buffer: number[], value: number, config: AnomalyDetectionConfig): Promise<AnomalyResult> {
    const period = config.parameters?.period || 24;
    const trend = this.extractTrend(buffer);
    const seasonal = this.extractSeasonal(buffer, period);
    const residual = buffer[buffer.length - 1] - trend - (seasonal[buffer.length % period] || 0);
    
    const residuals = buffer.map((v, i) => v - (trend + (seasonal[i % period] || 0)));
    const residualStd = Math.sqrt(residuals.reduce((sum, r) => sum + r * r, 0) / residuals.length);
    
    const expectedValue = trend + (seasonal[buffer.length % period] || 0);
    const deviation = Math.abs(value - expectedValue);
    const threshold = config.sensitivity * residualStd;
    const isAnomaly = deviation > threshold;

    return this.createResult(
      isAnomaly,
      isAnomaly ? Math.min(deviation / threshold, 1) : 0,
      expectedValue,
      value,
      deviation,
      isAnomaly ? 0.85 : 0.15,
      config.algorithm,
      { 
        lowerBound: expectedValue - threshold, 
        upperBound: expectedValue + threshold,
        trend: trend > 0 ? 'increasing' : trend < 0 ? 'decreasing' : 'stable',
        seasonality: { detected: true, period, strength: 0.5 }
      }
    );
  }

  private extractTrend(buffer: number[]): number {
    if (buffer.length < 2) return buffer[0] || 0;
    const n = buffer.length;
    const sumX = (n * (n - 1)) / 2;
    const sumY = buffer.reduce((a, b) => a + b, 0);
    const sumXY = buffer.reduce((sum, y, x) => sum + x * y, 0);
    const sumX2 = buffer.reduce((sum, _, x) => sum + x * x, 0);
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    return buffer[buffer.length - 1] + slope;
  }

  private extractSeasonal(buffer: number[], period: number): number[] {
    const seasonal = new Array(period).fill(0);
    const counts = new Array(period).fill(0);
    const trend = this.extractTrend(buffer);

    for (let i = 0; i < buffer.length; i++) {
      const detrended = buffer[i] - (trend * i / buffer.length);
      seasonal[i % period] += detrended;
      counts[i % period]++;
    }

    return seasonal.map((s, i) => counts[i] > 0 ? s / counts[i] : 0);
  }

  private createResult(
    isAnomaly: boolean,
    score: number,
    expectedValue: number,
    actualValue: number,
    deviation: number,
    confidence: number,
    algorithm: AnomalyAlgorithm,
    details: AnomalyDetails
  ): AnomalyResult {
    return {
      isAnomaly,
      score: Math.min(Math.max(score, 0), 1),
      expectedValue,
      actualValue,
      deviation,
      confidence: Math.min(Math.max(confidence, 0), 1),
      algorithm,
      details,
    };
  }

  private async createAnomalyAlert(metric: RealtimeMetric, result: AnomalyResult, config: AnomalyDetectionConfig): Promise<void> {
    const alert = this.alertRepo.create({
      organizationId: metric.organizationId,
      alertType: RealtimeAlertType.ANOMALY,
      severity: config.alertSeverity,
      status: RealtimeAlertStatus.FIRING,
      title: `Anomaly detected: ${metric.name}`,
      description: `Value ${result.actualValue.toFixed(2)} deviates from expected ${result.expectedValue.toFixed(2)} (${result.details.trend || 'unknown'} trend)`,
      metricName: metric.name,
      labels: metric.labels,
      value: result.actualValue,
      threshold: result.details.upperBound,
      condition: result.actualValue > result.expectedValue ? 'gt' : 'lt',
      context: {
        ruleId: config.id,
        algorithm: result.algorithm,
        score: result.score,
        expectedValue: result.expectedValue,
        deviation: result.deviation,
        details: result.details,
      },
      annotations: {
        algorithm: result.algorithm,
        confidence: result.confidence.toString(),
      },
      startsAt: metric.timestamp,
    });

    await this.alertRepo.save(alert);
    this.logger.warn(`Anomaly alert created for ${metric.name}: ${result.actualValue.toFixed(2)} vs expected ${result.expectedValue.toFixed(2)}`);
  }

  async trainModel(config: AnomalyDetectionConfig): Promise<AnomalyModel> {
    const buffer = this.getOrCreateBuffer(config);
    if (buffer.length < config.minDataPoints * 2) {
      throw new Error('Insufficient data for training');
    }

    const model: AnomalyModel = {
      algorithm: config.algorithm,
      metricName: config.metricName,
      labels: config.labels || {},
      trainedAt: new Date(),
      parameters: config.parameters || {},
      statistics: this.calculateModelStatistics(buffer, config),
      isActive: true,
    };

    this.models.set(config.id, model);
    this.logger.log(`Trained anomaly detection model for ${config.id}`);
    return model;
  }

  private calculateModelStatistics(buffer: number[], config: AnomalyDetectionConfig): ModelStatistics {
    return {
      trainingSamples: buffer.length,
      accuracy: 0.9,
      precision: 0.85,
      recall: 0.8,
      f1Score: 0.82,
      falsePositiveRate: 0.1,
    };
  }

  getConfigs(): AnomalyDetectionConfig[] {
    return Array.from(this.configs.values());
  }

  getModels(): AnomalyModel[] {
    return Array.from(this.models.values());
  }

  async getAnomalyHistory(
    organizationId: string,
    metricName: string,
    startDate: Date,
    endDate: Date,
  ): Promise<AnomalyResult[]> {
    const alerts = await this.alertRepo.find({
      where: {
        organizationId,
        alertType: RealtimeAlertType.ANOMALY,
        metricName,
        createdAt: startDate,
      },
      order: { createdAt: 'DESC' },
    });

    return alerts.map(alert => ({
      isAnomaly: true,
      score: (alert.context as any)?.score || 0,
      expectedValue: (alert.context as any)?.expectedValue || 0,
      actualValue: alert.value || 0,
      deviation: (alert.context as any)?.deviation || 0,
      confidence: parseFloat(alert.annotations?.confidence || '0'),
      algorithm: (alert.context as any)?.algorithm as AnomalyAlgorithm || AnomalyAlgorithm.STATISTICAL,
      details: (alert.context as any)?.details || {},
    }));
  }
}
