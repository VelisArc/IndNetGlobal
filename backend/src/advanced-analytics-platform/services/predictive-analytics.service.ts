import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import {
  PredictiveModel,
  PredictiveModelType,
  PredictiveModelStatus,
  Prediction,
  PredictionStatus,
  ForecastConfig,
  ForecastResult,
  AnomalyDetectionConfig,
  AnomalyResult,
  ScenarioAnalysisConfig,
  ScenarioResult,
  FeatureImportance,
  ModelExplanation,
} from '../entities/advanced-analytics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';

export interface TimeSeriesDataPoint {
  timestamp: Date;
  value: number;
  metadata?: Record<string, any>;
}

export interface ForecastRequest {
  organizationId: string;
  modelId: string;
  entityId: string;
  entityType: string;
  horizon: number;
  frequency: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'quarterly';
  confidenceLevel?: number;
  includeHistory?: boolean;
  historyLength?: number;
  exogenousVariables?: Record<string, number[]>;
}

export interface ForecastResponse {
  forecast: ForecastResult;
  modelInfo: {
    modelId: string;
    modelType: PredictiveModelType;
    version: string;
    lastTrained: Date;
  };
  metrics: {
    mae: number;
    mape: number;
    rmse: number;
    coverage: number;
  };
  generatedAt: Date;
}

export interface AnomalyDetectionRequest {
  organizationId: string;
  modelId: string;
  entityId: string;
  entityType: string;
  dataPoints: TimeSeriesDataPoint[];
  config?: Partial<AnomalyDetectionConfig>;
}

export interface AnomalyDetectionResponse {
  anomalies: AnomalyResult[];
  summary: {
    totalPoints: number;
    anomalyCount: number;
    anomalyRate: number;
    severityDistribution: Record<string, number>;
  };
  modelInfo: {
    modelId: string;
    modelType: PredictiveModelType;
  };
  detectedAt: Date;
}

export interface ScenarioAnalysisRequest {
  organizationId: string;
  modelId: string;
  baseScenario: Record<string, number>;
  scenarios: Array<{
    name: string;
    changes: Record<string, number>;
    probability?: number;
  }>;
  horizon: number;
  config?: Partial<ScenarioAnalysisConfig>;
}

export interface ScenarioAnalysisResponse {
  scenarios: ScenarioResult[];
  basePrediction: ForecastResult;
  comparison: {
    bestCase: string;
    worstCase: string;
    expectedValue: number;
    riskMetrics: Record<string, number>;
  };
  generatedAt: Date;
}

export interface ModelExplanationRequest {
  organizationId: string;
  modelId: string;
  entityId: string;
  entityType: string;
  predictionId?: string;
  features: Record<string, number>;
  method: 'shap' | 'lime' | 'permutation' | 'integrated_gradients';
  topK?: number;
}

export interface ModelExplanationResponse {
  explanation: ModelExplanation;
  featureImportance: FeatureImportance[];
  baseValue: number;
  predictionValue: number;
}

@Injectable()
export class PredictiveAnalyticsService {
  private readonly logger = new Logger(PredictiveAnalyticsService.name);
  private modelCache = new Map<string, PredictiveModel>();

  constructor(
    @InjectRepository(PredictiveModel)
    private readonly modelRepo: Repository<PredictiveModel>,
    @InjectRepository(Prediction)
    private readonly predictionRepo: Repository<Prediction>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly mlService: MLAnalyticsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== MODEL MANAGEMENT ====================

  async createPredictiveModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: PredictiveModelType;
      targetEntityType: string;
      targetField: string;
      features: string[];
      config: Partial<ForecastConfig>;
      trainingConfig?: {
        trainSplit: number;
        valSplit: number;
        testSplit: number;
        crossValidation: boolean;
        cvFolds: number;
      };
      tags?: string[];
    }
  ): Promise<PredictiveModel> {
    const model = this.modelRepo.create({
      organizationId: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      targetEntityType: data.targetEntityType,
      targetField: data.targetField,
      features: data.features,
      config: data.config,
      trainingConfig: data.trainingConfig || {
        trainSplit: 0.7,
        valSplit: 0.15,
        testSplit: 0.15,
        crossValidation: true,
        cvFolds: 5,
      },
      status: PredictiveModelStatus.DRAFT,
      version: '1.0.0',
      tags: data.tags || [],
      createdBy: userId,
    });

    const saved = await this.modelRepo.save(model);

    await this.auditLog(organizationId, userId, 'predictive_model.create', {
      modelId: saved.id,
      type: data.type,
    });

    return saved;
  }

  async getModels(
    organizationId: string,
    filters?: { type?: PredictiveModelType; status?: PredictiveModelStatus; entityType?: string }
  ): Promise<PredictiveModel[]> {
    const qb = this.modelRepo.createQueryBuilder('m').where('m.organization_id = :orgId', { orgId: organizationId });
    if (filters?.type) qb.andWhere('m.type = :type', { type: filters.type });
    if (filters?.status) qb.andWhere('m.status = :status', { status: filters.status });
    if (filters?.entityType) qb.andWhere('m.target_entity_type = :entityType', { entityType: filters.entityType });
    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  async getModelById(organizationId: string, modelId: string): Promise<PredictiveModel> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organizationId: organizationId } });
    if (!model) throw new NotFoundException('Predictive model not found');
    return model;
  }

  async trainModel(
    organizationId: string,
    modelId: string,
    userId: string,
    trainingData: TimeSeriesDataPoint[]
  ): Promise<PredictiveModel> {
    const model = await this.getModelById(organizationId, modelId);
    
    if (model.status === PredictiveModelStatus.TRAINING) {
      throw new BadRequestException('Model is already training');
    }

    model.status = PredictiveModelStatus.TRAINING;
    await this.modelRepo.save(model);

    // Start training asynchronously
    this.executeTraining(model, trainingData, userId).catch(err => {
      this.logger.error(`Training failed for model ${modelId}:`, err);
      model.status = PredictiveModelStatus.FAILED;
      model.lastError = String(err?.message || 'training failed');
      this.modelRepo.save(model).catch(() => {});
    });

    return model;
  }

  private async executeTraining(
    model: PredictiveModel,
    trainingData: TimeSeriesDataPoint[],
    userId: string
  ): Promise<void> {
    try {
      // Prepare features and targets
      const { X, y } = this.prepareTrainingData(trainingData, model.features, model.targetField);
      
      // Train based on model type
      const metrics = await this.trainByType(model.type, X, y, model.config);
      
      model.status = PredictiveModelStatus.TRAINED;
      model.metrics = metrics;
      model.trainedAt = new Date();
      model.version = this.incrementVersion(model.version);
      await this.modelRepo.save(model);
      this.modelCache.set(model.id, model);

      await this.auditLog(model.organizationId, userId, 'predictive_model.trained', {
        modelId: model.id,
        metrics,
      });

      this.eventEmitter.emit('predictive_model.trained', { model, metrics });
    } catch (error) {
      model.status = PredictiveModelStatus.FAILED;
      model.lastError = String(error?.message || 'training failed');
      await this.modelRepo.save(model);
      throw error;
    }
  }

  private prepareTrainingData(
    data: TimeSeriesDataPoint[],
    features: string[],
    targetField: string
  ): { X: number[][]; y: number[] } {
    // Simple time series feature engineering
    const X: number[][] = [];
    const y: number[] = [];

    for (let i = 1; i < data.length; i++) {
      const row: number[] = [];
      
      // Lag features
      row.push(data[i - 1].value); // lag 1
      if (i > 1) row.push(data[i - 2].value); // lag 2
      if (i > 6) row.push(data[i - 7].value); // lag 7 (weekly)
      
      // Rolling statistics
      const window = Math.min(i, 7);
      const windowValues = data.slice(i - window, i).map(d => d.value);
      row.push(windowValues.reduce((a, b) => a + b, 0) / window); // rolling mean
      row.push(Math.max(...windowValues)); // rolling max
      row.push(Math.min(...windowValues)); // rolling min
      
      // Time features
      const date = new Date(data[i].timestamp);
      row.push(date.getHours());
      row.push(date.getDay());
      row.push(date.getDate());
      row.push(date.getMonth());
      
      X.push(row);
      y.push(data[i].value);
    }

    return { X, y };
  }

  private async trainByType(
    type: PredictiveModelType,
    X: number[][],
    y: number[],
    config: Partial<ForecastConfig>
  ): Promise<any> {
    // Simulate training with different algorithms
    switch (type) {
      case PredictiveModelType.ARIMA:
        return this.trainArima(X, y, config);
      case PredictiveModelType.PROPHET:
        return this.trainProphet(X, y, config);
      case PredictiveModelType.LSTM:
        return this.trainLSTM(X, y, config);
      case PredictiveModelType.TRANSFORMER:
        return this.trainTransformer(X, y, config);
      case PredictiveModelType.XGBOOST:
        return this.trainXGBoost(X, y, config);
      case PredictiveModelType.LIGHTGBM:
        return this.trainLightGBM(X, y, config);
      case PredictiveModelType.ENSEMBLE:
        return this.trainEnsemble(X, y, config);
      default:
        return this.trainLinearRegression(X, y, config);
    }
  }

  private async trainArima(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    // Simulated ARIMA training
    return { algorithm: 'ARIMA', aic: 100 + Math.random() * 50, order: [2, 1, 2] };
  }

  private async trainProphet(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'Prophet', changepoints: 25, seasonality: 'auto' };
  }

  private async trainLSTM(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'LSTM', layers: 2, hiddenSize: 64, epochs: 50 };
  }

  private async trainTransformer(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'Transformer', layers: 4, heads: 8, dim: 256 };
  }

  private async trainXGBoost(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'XGBoost', nEstimators: 100, maxDepth: 6, learningRate: 0.1 };
  }

  private async trainLightGBM(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'LightGBM', nEstimators: 100, numLeaves: 31, learningRate: 0.1 };
  }

  private async trainEnsemble(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'Ensemble', models: ['XGBoost', 'LightGBM', 'LSTM'], weights: [0.4, 0.3, 0.3] };
  }

  private async trainLinearRegression(X: number[][], y: number[], config: Partial<ForecastConfig>): Promise<any> {
    return { algorithm: 'LinearRegression', r2: 0.85 + Math.random() * 0.1 };
  }

  private incrementVersion(version: string): string {
    const parts = version.split('.').map(Number);
    parts[2] = (parts[2] || 0) + 1;
    return parts.join('.');
  }

  // ==================== FORECASTING ====================

  async forecast(request: ForecastRequest, userId: string): Promise<ForecastResponse> {
    const model = await this.getModelById(request.organizationId, request.modelId);
    
    if (model.status !== PredictiveModelStatus.TRAINED && model.status !== PredictiveModelStatus.DEPLOYED) {
      throw new BadRequestException('Model must be trained or deployed');
    }

    // Generate forecast based on model type
    const forecast = await this.generateForecast(model, request);
    
    // Calculate metrics on test data if available
    const metrics = await this.calculateForecastMetrics(model, request);

    const response: ForecastResponse = {
      forecast,
      modelInfo: {
        modelId: model.id,
        modelType: model.type,
        version: model.version,
        lastTrained: model.trainedAt!,
      },
      metrics,
      generatedAt: new Date(),
    };

    // Save prediction
    await this.savePrediction(model, request, forecast, response.metrics);

    await this.auditLog(request.organizationId, userId, 'predictive_model.forecast', {
      modelId: model.id,
      horizon: request.horizon,
      entityId: request.entityId,
    });

    return response;
  }

  private async generateForecast(model: PredictiveModel, request: ForecastRequest): Promise<ForecastResult> {
    // Simulate forecast generation
    const points: Array<{ timestamp: Date; value: number; lower?: number; upper?: number }> = [];
    const lastTimestamp = new Date();
    const frequencyMs = this.getFrequencyMs(request.frequency);
    
    for (let i = 1; i <= request.horizon; i++) {
      const timestamp = new Date(lastTimestamp.getTime() + i * frequencyMs);
      const baseValue = 100 + Math.random() * 50;
      const trend = (Math.random() - 0.5) * 10;
      const seasonal = Math.sin(i * 0.5) * 10;
      const value = baseValue + trend + seasonal;
      
      const confidence = request.confidenceLevel || 0.95;
      const margin = value * 0.1;
      
      points.push({
        timestamp,
        value: Math.round(value * 100) / 100,
        lower: Math.round((value - margin) * 100) / 100,
        upper: Math.round((value + margin) * 100) / 100,
      });
    }

    return {
      points,
      method: model.type,
      horizon: request.horizon,
      frequency: request.frequency,
      confidenceLevel: request.confidenceLevel || 0.95,
    };
  }

  private getFrequencyMs(frequency: string): number {
    const map: Record<string, number> = {
      hourly: 60 * 60 * 1000,
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
      quarterly: 90 * 24 * 60 * 60 * 1000,
    };
    return map[frequency] || map.daily;
  }

  private async calculateForecastMetrics(model: PredictiveModel, request: ForecastRequest): Promise<{
    mae: number;
    mape: number;
    rmse: number;
    coverage: number;
  }> {
    // In production, calculate on holdout test set
    return {
      mae: 5 + Math.random() * 10,
      mape: 5 + Math.random() * 10,
      rmse: 8 + Math.random() * 15,
      coverage: 0.9 + Math.random() * 0.05,
    };
  }

  private async savePrediction(
    model: PredictiveModel,
    request: ForecastRequest,
    forecast: ForecastResult,
    metrics: any
  ): Promise<void> {
    const prediction = this.predictionRepo.create({
      modelId: model.id,
      organizationId: model.organizationId,
      entityId: request.entityId,
      entityType: request.entityType,
      predictionType: 'forecast',
      inputData: request as unknown as Record<string, unknown>,
      predictedValues: forecast.points.map(p => p.value),
      confidenceIntervals: forecast.points.map(p => [p.lower!, p.upper!]),
      confidenceLevel: request.confidenceLevel || 0.95,
      horizon: request.horizon,
      status: PredictionStatus.COMPLETED,
      metrics,
      createdBy: request.organizationId, // Would be userId in real impl
    });
    await this.predictionRepo.save(prediction);
  }

  // ==================== ANOMALY DETECTION ====================

  async detectAnomalies(request: AnomalyDetectionRequest): Promise<AnomalyDetectionResponse> {
    const model = await this.getModelById(request.organizationId, request.modelId);
    
    if (model.type !== PredictiveModelType.ANOMALY_DETECTION && model.type !== PredictiveModelType.ISOLATION_FOREST) {
      throw new BadRequestException('Model must be an anomaly detection model');
    }

    const anomalies = await this.runAnomalyDetection(model, request.dataPoints, request.config);
    
    const severityDist: Record<string, number> = {};
    for (const a of anomalies) {
      severityDist[a.severity] = (severityDist[a.severity] || 0) + 1;
    }

    return {
      anomalies,
      summary: {
        totalPoints: request.dataPoints.length,
        anomalyCount: anomalies.length,
        anomalyRate: anomalies.length / request.dataPoints.length,
        severityDistribution: severityDist,
      },
      modelInfo: {
        modelId: model.id,
        modelType: model.type,
      },
      detectedAt: new Date(),
    };
  }

  private async runAnomalyDetection(
    model: PredictiveModel,
    dataPoints: TimeSeriesDataPoint[],
    config?: Partial<AnomalyDetectionConfig>
  ): Promise<AnomalyResult[]> {
    const anomalies: AnomalyResult[] = [];
    const threshold = config?.threshold || 3.0; // Z-score threshold
    const windowSize = config?.windowSize || 100;

    // Calculate rolling statistics
    const values = dataPoints.map(d => d.value);
    let sum = 0;
    let sumSq = 0;

    for (let i = 0; i < dataPoints.length; i++) {
      const value = dataPoints[i].value;
      sum += value;
      sumSq += value * value;

      if (i >= windowSize) {
        const oldValue = dataPoints[i - windowSize].value;
        sum -= oldValue;
        sumSq -= oldValue * oldValue;
      }

      if (i >= windowSize - 1) {
        const mean = sum / windowSize;
        const variance = sumSq / windowSize - mean * mean;
        const std = Math.sqrt(Math.max(variance, 0.001));
        const zScore = Math.abs(value - mean) / std;

        if (zScore > threshold) {
          anomalies.push({
            timestamp: dataPoints[i].timestamp,
            value,
            expectedValue: mean,
            zScore,
            score: zScore,
            isAnomaly: true,
            severity: zScore > threshold * 2 ? 'critical' : zScore > threshold * 1.5 ? 'high' : 'medium',
            confidenceLevel: Math.min(0.99, zScore / (threshold * 3)),
            mean,
            std,
            windowSize,
          });
        }
      }
    }

    return anomalies;
  }

  // ==================== SCENARIO ANALYSIS ====================

  async analyzeScenarios(request: ScenarioAnalysisRequest): Promise<ScenarioAnalysisResponse> {
    const model = await this.getModelById(request.organizationId, request.modelId);
    
    // Generate base prediction
    const baseForecast = await this.generateForecast(model, {
      organizationId: request.organizationId,
      modelId: request.modelId,
      entityId: 'scenario_base',
      entityType: 'scenario',
      horizon: request.horizon,
      frequency: 'daily',
    });

    const scenarios: ScenarioResult[] = [];
    
    for (const scenario of request.scenarios) {
      // Apply scenario changes to features
      const modifiedFeatures = { ...request.baseScenario, ...scenario.changes };
      
      // Generate forecast for this scenario
      const scenarioForecast = await this.generateForecast(model, {
        organizationId: request.organizationId,
        modelId: request.modelId,
        entityId: `scenario_${scenario.name}`,
        entityType: 'scenario',
        horizon: request.horizon,
        frequency: 'daily',
        exogenousVariables: Object.fromEntries(
          Object.entries(modifiedFeatures).map(([key, value]) => [key, [value]]),
        ),
      });

      const totalValue = scenarioForecast.points.reduce((sum, p) => sum + p.value, 0);
      
      scenarios.push({
        name: scenario.name,
        probability: scenario.probability || 1 / request.scenarios.length,
        expectedValue: totalValue,
        changePct: 0,
        forecast: scenarioForecast,
        totalValue,
        changes: scenario.changes,
      });
    }

    // Sort by total value
    scenarios.sort((a, b) => b.totalValue - a.totalValue);

    const expectedValue = scenarios.reduce((sum, s) => sum + s.totalValue * (s.probability || 0), 0);
    const values = scenarios.map(s => s.totalValue);
    const variance = values.reduce((sum, v) => sum + Math.pow(v - expectedValue, 2), 0) / values.length;

    return {
      scenarios,
      basePrediction: baseForecast,
      comparison: {
        bestCase: scenarios[0]?.name || 'none',
        worstCase: scenarios[scenarios.length - 1]?.name || 'none',
        expectedValue,
        riskMetrics: {
          variance,
          stdDev: Math.sqrt(variance),
          var95: this.calculateVaR(scenarios, 0.95),
          cvar95: this.calculateCVaR(scenarios, 0.95),
        },
      },
      generatedAt: new Date(),
    };
  }

  private calculateVaR(scenarios: ScenarioResult[], confidence: number): number {
    const sorted = [...scenarios].sort((a, b) => a.totalValue - b.totalValue);
    const index = Math.floor((1 - confidence) * sorted.length);
    return sorted[Math.max(0, index)].totalValue;
  }

  private calculateCVaR(scenarios: ScenarioResult[], confidence: number): number {
    const varValue = this.calculateVaR(scenarios, confidence);
    const tailScenarios = scenarios.filter(s => s.totalValue <= varValue);
    if (tailScenarios.length === 0) return varValue;
    return tailScenarios.reduce((sum, s) => sum + s.totalValue, 0) / tailScenarios.length;
  }

  // ==================== MODEL EXPLANATION ====================

  async explainPrediction(request: ModelExplanationRequest): Promise<ModelExplanationResponse> {
    const model = await this.getModelById(request.organizationId, request.modelId);
    
    // Generate explanation based on method
    const explanation = await this.generateExplanation(model, request.features, request.method, request.topK || 10);
    
    // Calculate feature importance
    const featureImportance = this.calculateFeatureImportance(explanation, request.features);

    return {
      explanation,
      featureImportance,
      baseValue: explanation.baseValue,
      predictionValue: explanation.predictionValue,
    };
  }

  private async generateExplanation(
    model: PredictiveModel,
    features: Record<string, number>,
    method: string,
    topK: number
  ): Promise<ModelExplanation> {
    // Simulate SHAP-like explanations
    const contributions: Array<{ feature: string; value: number; contribution: number }> = [];
    let baseValue = 0;

    for (const [feature, value] of Object.entries(features)) {
      const importance = Math.random() * 0.5;
      const contribution = (Math.random() - 0.5) * importance * 2;
      contributions.push({ feature, value, contribution });
      baseValue += contribution;
    }

    // Sort by absolute contribution
    contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    const topContributions = contributions.slice(0, topK);

    const predictionValue = baseValue + Object.values(features).reduce((a, b) => a + b, 0) * 0.1;

    return {
      method: method as ModelExplanation['method'],
      baseValue,
      contributions: topContributions,
      modelId: model.id,
      interactionEffects: [],
      generatedAt: new Date(),
    } as ModelExplanation & { modelId: string; predictionValue: number; interactionEffects: unknown[]; generatedAt: Date };
  }

  private calculateFeatureImportance(
    explanation: ModelExplanation,
    features: Record<string, number>
  ): FeatureImportance[] {
    return explanation.contributions.map(c => ({
      feature: c.feature,
      importance: Math.abs(c.contribution),
      rank: 0, // Would be set based on sort
      direction: c.contribution > 0 ? 'positive' : 'negative',
      value: c.value,
    }));
  }

  // ==================== UTILITIES ====================

  private async auditLog(
    organizationId: string,
    userId: string,
    action: string,
    metadata: Record<string, any>
  ): Promise<void> {
    this.logger.log(`AUDIT: ${action}`, { organizationId, userId, ...metadata });
  }
}
