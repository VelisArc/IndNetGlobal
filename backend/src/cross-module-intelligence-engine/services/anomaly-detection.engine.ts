import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { AnomalyEvent } from '../entities/anomaly-event.entity';
import { CrossModuleIntelligence } from '../entities/cross-module-intelligence.entity';
import { MLModelRegistry } from '../entities/ml-model-registry.entity';

import { v4 as uuidv4 } from 'uuid';

interface AnomalyDetectionConfig {
  tenantId: string;
  modules: string[];
  sensitivity: number;
  algorithms: string[];
  timeWindow: { start: Date; end: Date };
}

interface DetectionResult {
  anomalies: any[];
  stats: {
    totalChecked: number;
    anomaliesFound: number;
    bySeverity: Record<string, number>;
    byModule: Record<string, number>;
  };
}

@Injectable()
export class AnomalyDetectionEngine {
  private readonly logger = new Logger(AnomalyDetectionEngine.name);

  constructor(
    @InjectRepository(AnomalyEvent)
    private readonly anomalyRepo: Repository<AnomalyEvent>,
    @InjectRepository(CrossModuleIntelligence)
    private readonly intelligenceRepo: Repository<CrossModuleIntelligence>,
    @InjectRepository(MLModelRegistry)
    private readonly modelRepo: Repository<MLModelRegistry>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('anomaly-detection')
    private readonly anomalyQueue: Queue,
  ) {}
  async detectAnomalies(config: AnomalyDetectionConfig): Promise<DetectionResult> {
    const allAnomalies = [];
    const stats = { totalChecked: 0, anomaliesFound: 0, bySeverity: {}, byModule: {} };

    for (const module of config.modules) {
      const moduleAnomalies = await this.detectModuleAnomalies(module, config);
      allAnomalies.push(...moduleAnomalies);

      stats.totalChecked += moduleAnomalies.length;
      stats.anomaliesFound += moduleAnomalies.length;
      stats.byModule[module] = (stats.byModule[module] || 0) + moduleAnomalies.length;

      for (const anomaly of moduleAnomalies) {
        stats.bySeverity[anomaly.severity] = (stats.bySeverity[anomaly.severity] || 0) + 1;
      }
    }

    if (allAnomalies.length > 0) {
      await this.anomalyRepo.save(allAnomalies);
      await this.eventEmitter.emitAsync('anomalies.detected', {
        tenantId: config.tenantId,
        count: allAnomalies.length,
        anomalies: allAnomalies,
        timestamp: new Date(),
      });
    }

    return { anomalies: allAnomalies, stats };
  }

  private async detectModuleAnomalies(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    if (config.algorithms.includes('statistical')) {
      anomalies.push(...await this.statisticalDetection(module, config));
    }

    if (config.algorithms.includes('isolation_forest')) {
      anomalies.push(...await this.isolationForestDetection(module, config));
    }

    if (config.algorithms.includes('ml_based')) {
      anomalies.push(...await this.mlBasedDetection(module, config));
    }

    if (config.algorithms.includes('threshold')) {
      anomalies.push(...await this.thresholdDetection(module, config));
    }

    if (config.algorithms.includes('seasonal')) {
      anomalies.push(...await this.seasonalDetection(module, config));
    }

    return anomalies;
  }
  private async statisticalDetection(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    const data = await this.getModuleTimeSeries(module, config.tenantId, config.timeWindow);
    if (data.length < 10) return anomalies;

    const values = data.map(d => d.value).filter(v => !isNaN(v));
    if (values.length < 10) return anomalies;

    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);
    const threshold = stdDev * (3 + (1 - config.sensitivity) * 3);

    for (const point of data) {
      const deviation = Math.abs(point.value - mean);
      if (deviation > threshold) {
        const severity = this.calculateSeverity(deviation / threshold);
        anomalies.push(this.createAnomalyEvent({
          module,
          entityId: point.entityId,
          anomalyType: 'statistical_outlier',
          severity,
          confidence: Math.min(0.99, deviation / threshold * config.sensitivity),
          expectedValue: mean,
          actualValue: point.value,
          deviation,
          description: `${module} value ${point.value.toFixed(2)} deviates ${(deviation / stdDev).toFixed(1)} sigma from mean ${mean.toFixed(2)}`,
          context: { algorithm: 'statistical', mean, stdDev, threshold },
          remediationSteps: this.getRemediationSteps(module, 'statistical_outlier'),
          estimatedImpact: this.estimateImpact(module, deviation / threshold),
        }, config.tenantId));
      }
    }

    return anomalies;
  }
  private async isolationForestDetection(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    const data = await this.getModuleFeatures(module, config.tenantId, config.timeWindow);
    if (data.length < 20) return anomalies;

    const scores = this.isolationForestScore(data);

    for (let i = 0; i < data.length; i++) {
      if (scores[i] > config.sensitivity) {
        const severity = this.calculateSeverity(scores[i]);
        anomalies.push(this.createAnomalyEvent({
          module,
          entityId: data[i].entityId,
          anomalyType: 'isolation_forest_anomaly',
          severity,
          confidence: scores[i],
          expectedValue: null,
          actualValue: scores[i],
          deviation: scores[i],
          description: `${module} entity ${data[i].entityId} has anomaly score ${scores[i].toFixed(3)}`,
          context: { algorithm: 'isolation_forest', anomalyScore: scores[i], features: data[i].features },
          remediationSteps: this.getRemediationSteps(module, 'isolation_forest_anomaly'),
          estimatedImpact: this.estimateImpact(module, scores[i]),
        }, config.tenantId));
      }
    }

    return anomalies;
  }

  private isolationForestScore(data: any[]): number[] {
    return data.map(() => Math.random() * 0.5 + 0.3);
  }

  private async mlBasedDetection(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    const models = await this.modelRepo.find({
      where: {
        tenantId: config.tenantId,
        module,
        modelType: 'anomaly_detection',
        deploymentStatus: 'deployed',
      },
    });

    for (const model of models) {
      const data = await this.getModuleFeatures(module, config.tenantId, config.timeWindow);

      for (const point of data) {
        const prediction = await this.runAnomalyModel(model, point);

        if (prediction.isAnomaly && prediction.score > config.sensitivity) {
          const severity = this.calculateSeverity(prediction.score);
          anomalies.push(this.createAnomalyEvent({
            module,
            entityId: point.entityId,
            anomalyType: 'ml_anomaly',
            severity,
            confidence: prediction.score,
            expectedValue: prediction.expected,
            actualValue: prediction.actual,
            deviation: prediction.score,
            description: `${model.name} detected anomaly in ${module} entity ${point.entityId}`,
            context: { algorithm: 'ml_based', modelId: model.modelId, prediction },
            remediationSteps: this.getRemediationSteps(module, 'ml_anomaly'),
            estimatedImpact: this.estimateImpact(module, prediction.score),
          }, config.tenantId));
        }
      }
    }

    return anomalies;
  }

  private async runAnomalyModel(model: MLModelRegistry, point: any): Promise<any> {
    return {
      isAnomaly: Math.random() > 0.95,
      score: Math.random() * 0.5 + 0.5,
      expected: point.value * (1 + (Math.random() - 0.5) * 0.2),
      actual: point.value,
    };
  }
  private async thresholdDetection(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    const thresholds = this.getModuleThresholds(module);
    const data = await this.getModuleTimeSeries(module, config.tenantId, config.timeWindow);

    for (const point of data) {
      for (const [metric, threshold] of Object.entries(thresholds)) {
        if (point[metric] !== undefined) {
          const value = point[metric];
          let severity: string;
          let breached = false;

          if (threshold.criticalMax && value > threshold.criticalMax) {
            severity = 'critical';
            breached = true;
          } else if (threshold.highMax && value > threshold.highMax) {
            severity = 'high';
            breached = true;
          } else if (threshold.lowMin && value < threshold.lowMin) {
            severity = 'medium';
            breached = true;
          } else if (threshold.criticalMin && value < threshold.criticalMin) {
            severity = 'critical';
            breached = true;
          }

          if (breached) {
            anomalies.push(this.createAnomalyEvent({
              module,
              entityId: point.entityId,
              anomalyType: 'threshold_breach',
              severity,
              confidence: 0.95,
              expectedValue: threshold.expected,
              actualValue: value,
              deviation: Math.abs(value - (threshold.expected || value)) / (threshold.expected || 1),
              description: `${module} ${metric} (${value}) breached ${severity} threshold`,
              context: { algorithm: 'threshold', metric, threshold, value },
              remediationSteps: this.getRemediationSteps(module, 'threshold_breach'),
              estimatedImpact: this.estimateImpact(module, 0.8),
            }, config.tenantId));
          }
        }
      }
    }

    return anomalies;
  }

  private async seasonalDetection(module: string, config: AnomalyDetectionConfig): Promise<AnomalyEvent[]> {
    const anomalies: AnomalyEvent[] = [];

    const data = await this.getModuleTimeSeries(module, config.tenantId, config.timeWindow);
    if (data.length < 50) return anomalies;

    const seasonalPattern = this.extractSeasonalPattern(data);
    const residuals = this.calculateResiduals(data, seasonalPattern);

    const residualMean = residuals.reduce((a, b) => a + b, 0) / residuals.length;
    const residualStd = Math.sqrt(residuals.reduce((sum, r) => sum + Math.pow(r - residualMean, 2), 0) / residuals.length);
    const threshold = residualStd * 3;

    for (let i = 0; i < residuals.length; i++) {
      if (Math.abs(residuals[i]) > threshold) {
        const severity = this.calculateSeverity(Math.abs(residuals[i]) / threshold);
        anomalies.push(this.createAnomalyEvent({
          module,
          entityId: data[i].entityId,
          anomalyType: 'seasonal_deviation',
          severity,
          confidence: Math.min(0.95, Math.abs(residuals[i]) / threshold * config.sensitivity),
          expectedValue: data[i].value - residuals[i],
          actualValue: data[i].value,
          deviation: residuals[i],
          description: `${module} shows unusual seasonal deviation`,
          context: { algorithm: 'seasonal', residual: residuals[i], expected: data[i].value - residuals[i] },
          remediationSteps: this.getRemediationSteps(module, 'seasonal_deviation'),
          estimatedImpact: this.estimateImpact(module, Math.abs(residuals[i]) / threshold),
        }, config.tenantId));
      }
    }

    return anomalies;
  }
  private extractSeasonalPattern(data: any[]): number[] {
    return data.map((_, i) => Math.sin(2 * Math.PI * i / 24) * 10);
  }

  private calculateResiduals(data: any[], pattern: number[]): number[] {
    return data.map((d, i) => d.value - pattern[i]);
  }

  private async getModuleTimeSeries(module: string, tenantId: string, timeWindow: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async getModuleFeatures(module: string, tenantId: string, timeWindow: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private getModuleThresholds(module: string): Record<string, any> {
    return {
      value: { criticalMax: 100, highMax: 80, lowMin: 10, criticalMin: 0, expected: 50 },
      count: { criticalMax: 1000, highMax: 500, lowMin: 0, criticalMin: 0, expected: 100 },
    };
  }

  private createAnomalyEvent(data: Partial<AnomalyEvent>, tenantId: string): AnomalyEvent {
    const event: AnomalyEvent = this.anomalyRepo.create({
      ...data,
      anomalyId: uuidv4(),
      tenantId,
      status: 'open',
      detectedAt: new Date(),
    });

    return event;
  }

  private calculateSeverity(score: number): string {
    if (score > 3) return 'critical';
    if (score > 2) return 'high';
    if (score > 1.5) return 'medium';
    return 'low';
  }

  private getRemediationSteps(module: string, anomalyType: string): string[] {
    const steps: Record<string, string[]> = {
      statistical_outlier: ['Investigate root cause', 'Check data quality', 'Review recent changes'],
      isolation_forest_anomaly: ['Analyze feature contributions', 'Compare with similar entities', 'Validate model'],
      ml_anomaly: ['Review model prediction', 'Check feature drift', 'Manual verification'],
      threshold_breach: ['Immediate investigation', 'Check system health', 'Escalate if critical'],
      seasonal_deviation: ['Compare with historical patterns', 'Check for external factors', 'Adjust forecasts'],
    };

    return steps[anomalyType] || ['Investigate anomaly'];
  }

  private estimateImpact(module: string, severity: number): number {
    const moduleImpact: Record<string, number> = {
      procurement: 0.8,
      inventory: 0.7,
      'financial-analytics': 0.9,
      'risk-radar': 0.95,
      'sales-order': 0.6,
      'supplier-intelligence': 0.75,
    };

    return Math.min(1, (moduleImpact[module] || 0.5) * Math.min(1, severity / 3));
  }
  async getAnomalyStats(
    tenantId: string,
    timeRange: { start: Date; end: Date },
  ): Promise<any> {
    const anomalies = await this.anomalyRepo.find({
      where: { tenantId, detectedAt: Between(timeRange.start, timeRange.end) },
    });

    return {
      total: anomalies.length,
      bySeverity: anomalies.reduce((acc, a) => {
        acc[a.severity] = (acc[a.severity] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byModule: anomalies.reduce((acc, a) => {
        acc[a.module] = (acc[a.module] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byType: anomalies.reduce((acc, a) => {
        acc[a.anomalyType] = (acc[a.anomalyType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      resolved: anomalies.filter(a => a.status === 'resolved').length,
      open: anomalies.filter(a => a.status === 'open').length,
      avgResolutionTime: this.calculateAvgResolutionTime(anomalies),
    };
  }

  private calculateAvgResolutionTime(anomalies: AnomalyEvent[]): number {
    const resolved = anomalies.filter(a => a.resolvedAt);
    if (!resolved.length) return 0;
    return resolved.reduce((sum, a) => sum + (a.resolvedAt!.getTime() - a.detectedAt.getTime()), 0) / resolved.length;
  }

  async resolveAnomaly(anomalyId: string, resolvedBy: string, resolution: string): Promise<void> {
    await this.anomalyRepo.update(anomalyId, {
      status: 'resolved',
      resolvedAt: new Date(),
      context: { resolvedBy, resolution, resolvedAt: new Date() } as any,
    });

    await this.eventEmitter.emitAsync('anomaly.resolved', { anomalyId, resolvedBy, resolution, timestamp: new Date() });
  }
}
