import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { PredictiveInsight } from '../entities/predictive-insight.entity';
import { MLModelRegistry } from '../entities/ml-model-registry.entity';
import { FeatureVector } from '../entities/feature-vector.entity';

import { v4 as uuidv4 } from 'uuid';

interface InsightGenerationConfig {
  tenantId: string;
  modules: string[];
  insightTypes: string[];
  timeHorizon: string;
  confidenceThreshold: number;
}

@Injectable()
export class PredictiveInsightService {
  private readonly logger = new Logger(PredictiveInsightService.name);

  constructor(
    @InjectRepository(PredictiveInsight)
    private readonly insightRepo: Repository<PredictiveInsight>,
    @InjectRepository(MLModelRegistry)
    private readonly modelRepo: Repository<MLModelRegistry>,
    @InjectRepository(FeatureVector)
    private readonly featureRepo: Repository<FeatureVector>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('insight-generation')
    private readonly insightQueue: Queue,
  ) {}

  async generateInsights(config: InsightGenerationConfig): Promise<any[]> {
    const insights = [];

    const models = await this.modelRepo.find({
      where: {
        tenantId: config.tenantId,
        status: 'trained',
        deploymentStatus: 'deployed',
        module: In(config.modules),
      },
    });

    for (const model of models) {
      if (!config.insightTypes.length || config.insightTypes.includes(model.modelType)) {
        const insight = await this.generateModelInsight(model, config);
        if (insight && insight.confidence >= config.confidenceThreshold) {
          insights.push(insight);
        }
      }
    }

    if (insights.length > 0) {
      await this.insightRepo.save(insights);
      await this.eventEmitter.emitAsync('insights.batch_generated', {
        tenantId: config.tenantId,
        count: insights.length,
        timestamp: new Date(),
      });
    }

    return insights;
  }

  private async generateModelInsight(model: MLModelRegistry, config: InsightGenerationConfig): Promise<PredictiveInsight | null> {
    try {
      const features = await this.getLatestFeatures(config.tenantId, model.modelId);
      if (!features.length) return null;

      const prediction = await this.runInference(model, features);
      if (!prediction) return null;

      return this.insightRepo.create({
        insightId: uuidv4(),
        tenantId: config.tenantId,
        modelId: model.modelId,
        title: `${model.name} - ${model.modelType} Prediction`,
        description: this.generateDescription(model, prediction),
        prediction,
        confidence: prediction.confidence || 0.85,
        impactScore: this.calculateImpactScore(model, prediction),
        timeHorizon: config.timeHorizon,
        module: model.module,
        recommendedActions: this.generateActions(model, prediction),
        metadata: {
          modelVersion: model.version,
          featuresUsed: features.length,
          featureNames: features.map(f => f.featureName),
        },
        createdAt: new Date(),
      });
    } catch (error) {
      this.logger.error(`Failed to generate insight for model ${model.modelId}:`, error);
      return null;
    }
  }

  private async getLatestFeatures(tenantId: string, modelId: string): Promise<FeatureVector[]> {
    return this.featureRepo.find({
      where: { tenantId, modelId },
      order: { computedAt: 'DESC' },
      take: 100,
    });
  }

  private async runInference(model: MLModelRegistry, features: FeatureVector[]): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 100));

    return {
      value: Math.random() * 100,
      unit: model.targetUnit,
      confidence: 0.8 + Math.random() * 0.15,
      percentile: Math.random(),
      scenario: 'base_case',
    };
  }

  private generateDescription(model: MLModelRegistry, prediction: any): string {
    return `${model.name} predicts ${prediction.value?.toFixed(2) || 'N/A'} ${model.targetUnit || ''} with ${(prediction.confidence * 100).toFixed(1)}% confidence for ${model.module} module.`;
  }

  private calculateImpactScore(model: MLModelRegistry, prediction: any): number {
    const baseImpact = 0.5;
    const confidenceBoost = prediction.confidence * 0.3;
    const moduleImpact = this.getModuleImpactMultiplier(model.module);
    return Math.min(1, baseImpact + confidenceBoost + moduleImpact);
  }

  private getModuleImpactMultiplier(module: string): number {
    const multipliers: Record<string, number> = {
      procurement: 0.15,
      inventory: 0.1,
      'financial-analytics': 0.2,
      'risk-radar': 0.25,
      'sales-order': 0.1,
      'supplier-intelligence': 0.15,
    };
    return multipliers[module] || 0.05;
  }

  private generateActions(model: MLModelRegistry, prediction: any): string[] {
    const actions = ['Monitor prediction accuracy', 'Validate against actual outcomes'];

    if (prediction.confidence > 0.9) {
      actions.push('High confidence - consider automated action');
    } else if (prediction.confidence > 0.7) {
      actions.push('Review before action');
    } else {
      actions.push('Low confidence - manual review required');
    }

    if (model.modelType === 'anomaly_detection') {
      actions.push('Investigate flagged anomalies');
    } else if (model.modelType === 'demand_forecasting') {
      actions.push('Adjust inventory/procurement plans');
    } else if (model.modelType === 'risk_scoring') {
      actions.push('Update risk mitigation strategies');
    }

    return actions;
  }

  async getInsights(tenantId: string, filters: any = {}): Promise<PredictiveInsight[]> {
    const where: any = { tenantId };

    if (filters.module) where.module = filters.module;
    if (filters.modelId) where.modelId = filters.modelId;
    if (filters.timeRange) where.createdAt = Between(filters.timeRange.start, filters.timeRange.end);
    if (filters.minConfidence) where.confidence = { $gte: filters.minConfidence };

    return this.insightRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: filters.limit || 100,
    });
  }

  async getInsightById(insightId: string): Promise<PredictiveInsight | null> {
    return this.insightRepo.findOne({ where: { insightId } });
  }

  async markInsightValidated(insightId: string, actualValue: number, validatedBy: string): Promise<void> {
    const insight = await this.insightRepo.findOne({ where: { insightId } });
    if (!insight) return;

    insight.metadata = {
      ...insight.metadata,
      validated: true,
      actualValue,
      validatedBy,
      validatedAt: new Date(),
      error: Math.abs((insight.prediction?.value || 0) - actualValue),
    };
    await this.insightRepo.save(insight);

    await this.eventEmitter.emitAsync('insight.validated', {
      insightId,
      actualValue,
      error: insight.metadata.error,
      timestamp: new Date(),
    });
  }

  async getInsightAccuracy(tenantId: string, modelId?: string, timeRange?: { start: Date; end: Date }): Promise<any> {
    const where: any = { tenantId };
    if (modelId) where.modelId = modelId;
    if (timeRange) where.createdAt = Between(timeRange.start, timeRange.end);

    const insights = await this.insightRepo.find({ where });

    const validated = insights.filter(i => i.metadata?.validated);
    if (!validated.length) return { accuracy: null, sampleSize: 0 };

    const errors = validated.map(i => i.metadata.error);
    const mape = errors.reduce((sum, e) => sum + e, 0) / errors.length / validated.reduce((sum, i) => sum + (i.prediction?.value || 1), 0) * 100;

    return {
      accuracy: 100 - mape,
      mape,
      sampleSize: validated.length,
      averageError: errors.reduce((a, b) => a + b, 0) / errors.length,
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scheduledInsightGeneration() {
    this.logger.debug('Running scheduled insight generation');
  }

  async queueInsightGeneration(tenantId: string, modules: string[]): Promise<void> {
    await this.insightQueue.add('generate-insights', {
      tenantId,
      modules,
      insightTypes: [],
      timeHorizon: '24h',
      confidenceThreshold: 0.7,
    });
  }
}