import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';

export interface PredictionModel {
  id: string;
  name: string;
  description: string;
  model_type: 'time_series' | 'regression' | 'classification' | 'clustering' | 'anomaly_detection';
  target_metric: string;
  organization_id: string;
  status: 'training' | 'trained' | 'deployed' | 'failed' | 'deprecated';
  accuracy: number | null;
  last_trained_at: Date | null;
  created_at: Date;
}

export interface PredictionResult {
  id: string;
  model_id: string;
  prediction_type: 'forecast' | 'classification' | 'anomaly';
  input_data: Record<string, any>;
  prediction: Record<string, any>;
  confidence: number;
  organization_id: string;
  created_at: Date;
}

export interface ForecastDataPoint {
  timestamp: Date;
  value: number;
  lower_bound: number;
  upper_bound: number;
}

@Injectable()
export class PredictiveAnalyticsService {
  private readonly logger = new Logger(PredictiveAnalyticsService.name);
  private readonly models: Map<string, PredictionModel[]> = new Map();
  private readonly predictions: Map<string, PredictionResult[]> = new Map();

  constructor(
    @InjectRepository(PredictionModel)
    private readonly modelRepo: Repository<PredictionModel>,
    @InjectRepository(PredictionResult)
    private readonly predictionRepo: Repository<PredictionResult>,
  ) {}

  // ============================================================
  // MODEL MANAGEMENT
  // ============================================================

  async createModel(
    organizationId: string,
    data: {
      name: string;
      description: string;
      model_type: 'time_series' | 'regression' | 'classification' | 'clustering' | 'anomaly_detection';
      target_metric: string;
      training_config?: Record<string, any>;
    },
  ): Promise<PredictionModel> {
    const model: PredictionModel = {
      id: `model_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: data.name,
      description: data.description,
      model_type: data.model_type,
      target_metric: data.target_metric,
      organization_id: organizationId,
      status: 'training',
      accuracy: null,
      last_trained_at: null,
      created_at: new Date(),
    };

    const orgModels = this.models.get(organizationId) || [];
    orgModels.push(model);
    this.models.set(organizationId, orgModels);

    // Simulate training
    setTimeout(() => {
      model.status = 'trained';
      model.accuracy = 0.85 + Math.random() * 0.1;
      model.last_trained_at = new Date();
    }, 1000);

    this.logger.log(`Created prediction model: ${data.name} (${data.model_type})`);
    return model;
  }

  async listModels(organizationId: string): Promise<PredictionModel[]> {
    return this.models.get(organizationId) || [];
  }

  async getModel(modelId: string, organizationId: string): Promise<PredictionModel | null> {
    const all = this.models.get(organizationId) || [];
    return all.find((m) => m.id === modelId) || null;
  }

  async deleteModel(modelId: string, organizationId: string): Promise<void> {
    const all = this.models.get(organizationId) || [];
    const index = all.findIndex((m) => m.id === modelId);
    if (index === -1) throw new NotFoundException('Model not found');
    all.splice(index, 1);
    this.models.set(organizationId, all);
  }

  async trainModel(modelId: string, organizationId: string): Promise<PredictionModel> {
    const model = await this.getModel(modelId, organizationId);
    if (!model) throw new NotFoundException('Model not found');

    model.status = 'training';
    setTimeout(() => {
      model.status = 'trained';
      model.accuracy = 0.80 + Math.random() * 0.15;
      model.last_trained_at = new Date();
    }, 2000);

    return model;
  }

  // ============================================================
  // PREDICTION EXECUTION
  // ============================================================

  async predict(
    modelId: string,
    organizationId: string,
    inputData: Record<string, any>,
  ): Promise<PredictionResult> {
    const model = await this.getModel(modelId, organizationId);
    if (!model) throw new NotFoundException('Model not found');
    if (model.status !== 'trained' && model.status !== 'deployed') {
      throw new BadRequestException('Model not trained yet');
    }

    const result: PredictionResult = {
      id: `pred_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      model_id: modelId,
      prediction_type: model.model_type === 'time_series' ? 'forecast' : 'classification',
      input_data: inputData,
      prediction: this.generatePrediction(model, inputData),
      confidence: model.accuracy ?? 0.5,
      organization_id,
      created_at: new Date(),
    };

    const orgPredictions = this.predictions.get(organizationId) || [];
    orgPredictions.push(result);
    this.predictions.set(organizationId, orgPredictions);

    return result;
  }

  private generatePrediction(
    model: PredictionModel,
    inputData: Record<string, any>,
  ): Record<string, any> {
    // Generate realistic prediction based on model type
    switch (model.model_type) {
      case 'time_series':
        return {
          forecast_value: 100 + Math.random() * 50,
          trend: Math.random() > 0.5 ? 'increasing' : 'decreasing',
          seasonality: 'weekly',
          confidence_interval: [80, 120],
        };
      case 'regression':
        return {
          predicted_value: 50 + Math.random() * 100,
          feature_importance: {
            feature_a: 0.35,
            feature_b: 0.25,
            feature_c: 0.40,
          },
        };
      case 'classification':
        return {
          predicted_class: Math.random() > 0.5 ? 'class_a' : 'class_b',
          probabilities: { class_a: 0.65, class_b: 0.35 },
        };
      case 'clustering':
        return {
          assigned_cluster: `cluster_${Math.floor(Math.random() * 5)}`,
          distance_to_centroid: Math.random() * 10,
        };
      case 'anomaly_detection':
        return {
          is_anomaly: Math.random() > 0.9,
          anomaly_score: Math.random(),
          threshold: 0.8,
        };
      default:
        return { result: 'unknown' };
    }
  }

  async listPredictions(
    organizationId: string,
    options: {
      modelId?: string;
      limit?: number;
    } = {},
  ): Promise<PredictionResult[]> {
    const all = this.predictions.get(organizationId) || [];
    let filtered = all;

    if (options.modelId) {
      filtered = filtered.filter((p) => p.model_id === options.modelId);
    }

    return filtered.sort(
      (a, b) => b.created_at.getTime() - a.created_at.getTime(),
    ).slice(0, options.limit || 50);
  }

  // ============================================================
  // TIME SERIES FORECASTING
  // ============================================================

  async forecastTimeSeries(
    organizationId: string,
    data: {
      metric: string;
      historicalData: Array<{ timestamp: Date; value: number }>;
      forecastPeriods: number;
    },
  ): Promise<{
    forecast: ForecastDataPoint[];
    trend: 'increasing' | 'decreasing' | 'stable';
    seasonality: string | null;
    accuracy: number;
  }> {
    const historical = data.historicalData.sort(
      (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
    );

    if (historical.length < 2) {
      throw new BadRequestException('Insufficient historical data for forecasting');
    }

    // Simple linear trend + seasonal pattern
    const firstValue = historical[0].value;
    const lastValue = historical[historical.length - 1].value;
    const trendDirection =
      lastValue > firstValue * 1.05 ? 'increasing' :
      lastValue < firstValue * 0.95 ? 'decreasing' : 'stable';

    const avgValue =
      historical.reduce((sum, d) => sum + d.value, 0) / historical.length;
    const volatility =
      Math.sqrt(
        historical.reduce((sum, d) => sum + Math.pow(d.value - avgValue, 2), 0) /
          historical.length,
      );

    const forecast: ForecastDataPoint[] = [];
    const now = new Date();
    const periodMs = 24 * 60 * 60 * 1000; // Daily

    for (let i = 1; i <= data.forecastPeriods; i++) {
      const trendFactor = 1 + ((lastValue - firstValue) / firstValue) * (i / data.forecastPeriods);
      const seasonalFactor = 1 + 0.1 * Math.sin((i * 2 * Math.PI) / 7); // Weekly seasonality
      const baseValue = lastValue * trendFactor * seasonalFactor;

      forecast.push({
        timestamp: new Date(now.getTime() + i * periodMs),
        value: Math.max(0, baseValue),
        lower_bound: Math.max(0, baseValue - volatility * 1.5),
        upper_bound: baseValue + volatility * 1.5,
      });
    }

    const accuracy = Math.max(0.5, Math.min(0.99, 1 - volatility / avgValue));

    return {
      forecast,
      trend: trendDirection,
      seasonality: trendDirection !== 'stable' ? 'weekly' : null,
      accuracy: Math.round(accuracy * 100) / 100,
    };
  }

  // ============================================================
  // ANOMALY DETECTION
  // ============================================================

  async detectAnomalies(
    organizationId: string,
    data: {
      metric: string;
      values: Array<{ timestamp: Date; value: number }>;
      sensitivity?: number;
    },
  ): Promise<{
    anomalies: Array<{ timestamp: Date; value: number; score: number; reason: string }>;
    threshold: number;
    totalPoints: number;
  }> {
    const sensitivity = data.sensitivity ?? 0.8;
    const values = data.values.sort(
      (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
    );

    if (values.length < 3) {
      return { anomalies: [], threshold: 0, totalPoints: values.length };
    }

    const mean =
      values.reduce((sum, v) => sum + v.value, 0) / values.length;
    const stdDev =
      Math.sqrt(
        values.reduce((sum, v) => sum + Math.pow(v.value - mean, 2), 0) /
          values.length,
      );

    const threshold = mean + sensitivity * stdDev;
    const anomalies: Array<{ timestamp: Date; value: number; score: number; reason: string }> = [];

    for (const point of values) {
      const zScore = Math.abs(point.value - mean) / (stdDev || 1);
      if (zScore > sensitivity * 2) {
        anomalies.push({
          timestamp: point.timestamp,
          value: point.value,
          score: zScore,
          reason: `Value deviates ${zScore.toFixed(2)} standard deviations from mean`,
        });
      }
    }

    return {
      anomalies,
      threshold,
      totalPoints: values.length,
    };
  }

  // ============================================================
  // METRICS & MONITORING
  // ============================================================

  async getAnalyticsMetrics(organizationId: string): Promise<{
    totalModels: number;
    trainedModels: number;
    deployedModels: number;
    totalPredictions: number;
    avgAccuracy: number;
    predictionsByType: Record<string, number>;
    modelTypes: Record<string, number>;
  }> {
    const models = this.models.get(organizationId) || [];
    const predictions = this.predictions.get(organizationId) || [];

    const trainedModels = models.filter((m) => m.status === 'trained' || m.status === 'deployed').length;
    const deployedModels = models.filter((m) => m.status === 'deployed').length;

    const accuracies = models.filter((m) => m.accuracy !== null).map((m) => m.accuracy!);
    const avgAccuracy =
      accuracies.length > 0
        ? accuracies.reduce((sum, a) => sum + a, 0) / accuracies.length
        : 0;

    const predictionsByType: Record<string, number> = {};
    for (const p of predictions) {
      predictionsByType[p.prediction_type] =
        (predictionsByType[p.prediction_type] || 0) + 1;
    }

    const modelTypes: Record<string, number> = {};
    for (const m of models) {
      modelTypes[m.model_type] = (modelTypes[m.model_type] || 0) + 1;
    }

    return {
      totalModels: models.length,
      trainedModels,
      deployedModels,
      totalPredictions: predictions.length,
      avgAccuracy: Math.round(avgAccuracy * 100) / 100,
      predictionsByType,
      modelTypes,
    };
  }
}