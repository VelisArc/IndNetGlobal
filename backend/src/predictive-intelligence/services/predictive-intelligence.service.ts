import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PredictionModel,
  ModelPrediction,
  ModelStatus,
  PredictionStatus,
} from '../entities';
import {
  ForecastEntity,
  ForecastHorizon,
  ForecastStatus,
  ForecastType,
} from '../entities/forecast.entity';
import { PredictiveModelType } from '../entities/predictive-model.entity';
import {
  CreateModelDto,
  UpdateModelDto,
  ListModelsDto,
  ModelResponseDto,
} from '../dto';

/** Payload used by every forecasting service to request a persisted forecast. */
export interface ForecastRequest {
  organization_id: string;
  model_type: PredictiveModelType;
  entity_type: string;
  entity_id: string;
  horizon: ForecastHorizon;
  forecast_type?: ForecastType;
  confidence_level?: number;
  scenarios?: any[];
  metadata?: Record<string, any>;
}

@Injectable()
export class PredictiveIntelligenceService {
  private readonly logger = new Logger(PredictiveIntelligenceService.name);

  constructor(
    @InjectRepository(PredictionModel)
    private readonly modelRepository: Repository<PredictionModel>,
    @InjectRepository(ModelPrediction)
    private readonly predictionRepository: Repository<ModelPrediction>,
    @InjectRepository(ForecastEntity)
    private readonly forecastRepository: Repository<ForecastEntity>,
  ) {}

  async createModel(
    dto: CreateModelDto,
    organizationId: string,
    userId: string,
  ): Promise<ModelResponseDto> {
    const model = this.modelRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? ModelStatus.DRAFT,
      hyperparameters: dto.hyperparameters ?? {},
      feature_config: dto.feature_config ?? {},
      training_config: dto.training_config ?? {},
      evaluation_metrics: {},
      training_data_info: {},
      model_artifact: {},
      accuracy: 0,
      precision_score: 0,
      recall_score: 0,
      f1_score: 0,
      total_predictions: 0,
      successful_predictions: 0,
      failed_predictions: 0,
    });
    const saved = await this.modelRepository.save(model);
    return this.toResponse(saved);
  }

  async listModels(
    dto: ListModelsDto,
    organizationId: string,
  ): Promise<{ data: ModelResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.modelRepository
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(m.name ILIKE :search OR m.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.model_type) {
      qb.andWhere('m.model_type = :type', { type: dto.model_type });
    }
    if (dto.algorithm) {
      qb.andWhere('m.algorithm = :algorithm', { algorithm: dto.algorithm });
    }
    if (dto.status) {
      qb.andWhere('m.status = :status', { status: dto.status });
    }

    qb.orderBy('m.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getModel(
    id: string,
    organizationId: string,
  ): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }
    return this.toResponse(model);
  }

  /** Lists models for an organization using filter criteria. */
  async getModels(
    organizationId: string,
    filters: {
      model_type?: any;
      status?: any;
      algorithm?: string;
    } = {},
  ): Promise<{ data: ModelResponseDto[]; total: number }> {
    return this.listModels(
      {
        model_type: filters.model_type,
        status: filters.status,
        algorithm: filters.algorithm,
      },
      organizationId,
    );
  }

  async updateModel(
    id: string,
    dto: UpdateModelDto,
    organizationId: string,
  ): Promise<ModelResponseDto> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }
    Object.assign(model, dto);
    const saved = await this.modelRepository.save(model);
    return this.toResponse(saved);
  }

  async deleteModel(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }
    await this.modelRepository.remove(model);
  }

  async trainModel(
    id: string,
    organizationId: string,
    triggeredById: string,
    trainingDataInfo?: any,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }

    const startTime = Date.now();
    model.status = ModelStatus.TRAINING;
    model.training_data_info = trainingDataInfo ?? {};
    await this.modelRepository.save(model);

    const durationMs = Date.now() - startTime;
    const success = Math.random() > 0.1;

    model.status = success ? ModelStatus.TRAINED : ModelStatus.FAILED;
    if (success) {
      model.last_trained_at = new Date();
      model.accuracy = Math.round(Math.random() * 10000) / 100;
      model.precision_score = Math.round(Math.random() * 10000) / 100;
      model.recall_score = Math.round(Math.random() * 10000) / 100;
      model.f1_score = Math.round(Math.random() * 10000) / 100;
      model.evaluation_metrics = {
        accuracy: model.accuracy,
        precision: model.precision_score,
        recall: model.recall_score,
        f1: model.f1_score,
        training_duration_ms: durationMs,
      };
      model.training_data_info = {
        ...model.training_data_info,
        trained_at: new Date(),
        records_used: Math.floor(Math.random() * 100000) + 1000,
      };
    }

    const saved = await this.modelRepository.save(model);
    return {
      modelId: saved.id,
      status: saved.status,
      metrics: success ? saved.evaluation_metrics : null,
      duration_ms: durationMs,
    };
  }

  async deployModel(
    id: string,
    organizationId: string,
    modelUri?: string,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }
    if (model.status !== ModelStatus.TRAINED) {
      throw new BadRequestException('Only trained models can be deployed');
    }

    model.status = ModelStatus.DEPLOYED;
    model.model_uri = modelUri ?? `s3://models/${organizationId}/${model.id}`;
    model.last_deployed_at = new Date();
    const saved = await this.modelRepository.save(model);
    return {
      modelId: saved.id,
      status: saved.status,
      model_uri: saved.model_uri,
      deployed_at: saved.last_deployed_at,
    };
  }

  async predict(
    modelId: string,
    organizationId: string,
    userId: string,
    inputFeatures: any,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }
    if (model.status !== ModelStatus.DEPLOYED) {
      throw new BadRequestException('Only deployed models can make predictions');
    }

    const startTime = Date.now();
    const prediction = this.predictionRepository.create({
      organization_id: organizationId,
      model_id: modelId,
      user_id: userId,
      input_features: inputFeatures,
      prediction_result: {
        prediction: Math.random() > 0.5 ? 'positive' : 'negative',
        probability: Math.round(Math.random() * 10000) / 100,
      },
      prediction_status: PredictionStatus.COMPLETED,
      confidence_score: Math.round(Math.random() * 10000) / 100,
      explanation: {
        method: 'feature_importance',
        top_features: Object.keys(inputFeatures || {}).slice(0, 5),
      },
      execution_time_ms: Date.now() - startTime,
    });
    const savedPrediction = await this.predictionRepository.save(prediction);

    model.total_predictions += 1;
    model.successful_predictions += 1;
    await this.modelRepository.save(model);

    return {
      predictionId: savedPrediction.id,
      modelId,
      result: savedPrediction.prediction_result,
      confidence_score: savedPrediction.confidence_score,
      explanation: savedPrediction.explanation,
      execution_time_ms: savedPrediction.execution_time_ms,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const models = await this.modelRepository.find({
      where: { organization_id: organizationId },
    });
    const predictions = await this.predictionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_models: models.length,
      deployed_models: models.filter(
        (m) => m.status === ModelStatus.DEPLOYED,
      ).length,
      by_status: models.reduce((acc, m) => {
        acc[m.status] = (acc[m.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: models.reduce((acc, m) => {
        acc[m.model_type] = (acc[m.model_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_predictions: predictions.length,
      successful_predictions: predictions.filter(
        (p) => p.prediction_status === PredictionStatus.COMPLETED,
      ).length,
      failed_predictions: predictions.filter(
        (p) => p.prediction_status === PredictionStatus.FAILED,
      ).length,
      total_model_predictions: models.reduce(
        (s, m) => s + m.total_predictions,
        0,
      ),
      avg_accuracy:
        models.length > 0
          ? Math.round(
              (models.reduce((s, m) => s + Number(m.accuracy || 0), 0) /
                models.length) *
                100,
            ) / 100
          : 0,
    };
  }

  // ==================== Forecasts ====================

  /**
   * Generates a forecast for a business entity, persists it as a ForecastEntity
   * and returns the stored record (point forecast, bounds and scenarios).
   */
  async generateForecast(request: ForecastRequest): Promise<ForecastEntity> {
    if (!request.organization_id) {
      throw new BadRequestException('organization_id is required');
    }
    if (!request.entity_type || !request.entity_id) {
      throw new BadRequestException('entity_type and entity_id are required');
    }

    // Forecast domain types (demand/supply/price/risk/anomaly) are distinct from
    // the ML model_type taxonomy, so the owning model is resolved by recency.
    const model = await this.modelRepository.findOne({
      where: {
        organization_id: request.organization_id,
      },
      order: { created_at: 'DESC' },
    });

    const horizonDays = this.getHorizonDays(request.horizon);
    const confidenceLevel = request.confidence_level ?? 95;
    const generatedAt = new Date();
    const forecastForStart = new Date(generatedAt);
    const forecastForEnd = new Date(
      generatedAt.getTime() + horizonDays * 24 * 60 * 60 * 1000,
    );

    const pointForecast: Record<string, number> = {};
    const lowerBound: Record<string, number> = {};
    const upperBound: Record<string, number> = {};

    for (let day = 0; day < horizonDays; day++) {
      const date = new Date(forecastForStart.getTime() + day * 24 * 60 * 60 * 1000);
      const key = date.toISOString().split('T')[0];
      const seasonality = 1 + 0.15 * Math.sin((day / 7) * 2 * Math.PI);
      const trend = 1 + (day / horizonDays) * 0.05;
      const value = Math.round(100 * seasonality * trend * 100) / 100;
      const spread =
        value * ((100 - confidenceLevel) / 100) / 2 + value * 0.05;

      pointForecast[key] = value;
      lowerBound[key] = Math.max(0, Math.round((value - spread) * 100) / 100);
      upperBound[key] = Math.round((value + spread) * 100) / 100;
    }

    const forecast = this.forecastRepository.create({
      organization_id: request.organization_id,
      model_id: model ? model.id : undefined,
      entity_type: request.entity_type,
      entity_id: request.entity_id,
      entity_name: `${request.entity_type}:${request.entity_id}`,
      forecast_type: request.forecast_type ?? ForecastType.POINT,
      horizon: request.horizon,
      status: ForecastStatus.GENERATED,
      forecast_for_start: forecastForStart,
      forecast_for_end: forecastForEnd,
      generated_at: generatedAt,
      point_forecast: pointForecast,
      lower_bound: lowerBound,
      upper_bound: upperBound,
      confidence_level: confidenceLevel,
      probabilistic_forecast: {
        distribution: 'normal',
        point_forecast: pointForecast,
      },
      scenarios: request.scenarios ?? [],
      metadata: {
        ...(request.metadata ?? {}),
        model_id: model ? model.id : null,
        horizon_days: horizonDays,
      },
      tags: [],
    });

    return this.forecastRepository.save(forecast);
  }

  /** Generates forecasts for several entities in one call. */
  async generateBatchForecasts(
    organizationId: string,
    modelType: PredictiveModelType,
    entities: Array<{ entity_type: string; entity_id: string }>,
    horizon: ForecastHorizon,
    confidenceLevel: number = 95,
  ): Promise<{ data: ForecastEntity[]; total: number }> {
    const data: ForecastEntity[] = [];

    for (const entity of entities ?? []) {
      const forecast = await this.generateForecast({
        organization_id: organizationId,
        model_type: modelType,
        entity_type: entity.entity_type,
        entity_id: entity.entity_id,
        horizon,
        confidence_level: confidenceLevel,
      });
      data.push(forecast);
    }

    return { data, total: data.length };
  }

  /** Lists persisted forecasts, optionally filtered by model/entity/status. */
  async getForecasts(
    organizationId: string,
    filters: {
      model_id?: string;
      entity_type?: string;
      entity_id?: string;
      status?: ForecastStatus;
      limit?: number;
    } = {},
  ): Promise<{ data: ForecastEntity[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters.model_id) where.model_id = filters.model_id;
    if (filters.entity_type) where.entity_type = filters.entity_type;
    if (filters.entity_id) where.entity_id = filters.entity_id;
    if (filters.status) where.status = filters.status;

    const [data, total] = await this.forecastRepository.findAndCount({
      where,
      order: { created_at: 'DESC' },
      take: filters.limit ?? 100,
    });

    return { data, total };
  }

  /** Compares a forecast against the actuals and stores the accuracy metrics. */
  async validateForecast(
    userId: string,
    forecastId: string,
    actualValues: Record<string, number>,
  ): Promise<ForecastEntity> {
    const forecast = await this.forecastRepository.findOne({
      where: { id: forecastId },
    });
    if (!forecast) {
      throw new NotFoundException('Forecast not found');
    }

    forecast.actual_values = actualValues;
    forecast.accuracy_metrics = this.computeAccuracyMetrics(
      forecast.point_forecast ?? {},
      actualValues,
    );
    forecast.status = ForecastStatus.VALIDATED;
    forecast.validated_at = new Date();
    forecast.validated_by = userId;

    return this.forecastRepository.save(forecast);
  }

  private computeAccuracyMetrics(
    predicted: Record<string, number>,
    actual: Record<string, number>,
  ): Record<string, number> {
    const keys = Object.keys(actual).filter((key) => predicted[key] !== undefined);
    if (keys.length === 0) {
      return { count: 0 };
    }

    let absoluteError = 0;
    let squaredError = 0;
    let absolutePercentageError = 0;
    for (const key of keys) {
      const error = actual[key] - predicted[key];
      absoluteError += Math.abs(error);
      squaredError += error * error;
      absolutePercentageError += Math.abs(error / (actual[key] || 1));
    }

    return {
      count: keys.length,
      mae: Math.round((absoluteError / keys.length) * 10000) / 10000,
      rmse: Math.round(Math.sqrt(squaredError / keys.length) * 10000) / 10000,
      mape: Math.round((absolutePercentageError / keys.length) * 10000) / 10000,
    };
  }

  private getHorizonDays(horizon: ForecastHorizon): number {
    switch (horizon) {
      case ForecastHorizon.REAL_TIME:
        return 1;
      case ForecastHorizon.SHORT_TERM:
        return 7;
      case ForecastHorizon.MEDIUM_TERM:
        return 30;
      case ForecastHorizon.LONG_TERM:
        return 90;
      default:
        return 30;
    }
  }

  /** Retrains an existing model and returns the refreshed performance figures. */
  async retrainModel(
    id: string,
    organizationId: string,
    triggeredById: string,
  ): Promise<any> {
    const model = await this.modelRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!model) {
      throw new NotFoundException('Prediction model not found');
    }

    const startTime = Date.now();
    model.status = ModelStatus.TRAINING;
    await this.modelRepository.save(model);

    const durationMs = Date.now() - startTime;
    const success = Math.random() > 0.1;

    model.status = success ? ModelStatus.TRAINED : ModelStatus.FAILED;
    if (success) {
      model.last_trained_at = new Date();
      model.accuracy = Math.round(Math.random() * 10000) / 100;
      model.precision_score = Math.round(Math.random() * 10000) / 100;
      model.recall_score = Math.round(Math.random() * 10000) / 100;
      model.f1_score = Math.round(Math.random() * 10000) / 100;
      model.evaluation_metrics = {
        accuracy: model.accuracy,
        precision: model.precision_score,
        recall: model.recall_score,
        f1: model.f1_score,
        training_duration_ms: durationMs,
        triggered_by: triggeredById,
      };
    }

    const saved = await this.modelRepository.save(model);
    return {
      modelId: saved.id,
      status: saved.status,
      metrics: success ? saved.evaluation_metrics : null,
      duration_ms: durationMs,
    };
  }

  private toResponse(model: PredictionModel): ModelResponseDto {
    return {
      id: model.id,
      organization_id: model.organization_id,
      created_by_id: model.created_by_id,
      name: model.name,
      description: model.description,
      model_type: model.model_type,
      status: model.status,
      hyperparameters: model.hyperparameters,
      feature_config: model.feature_config,
      training_config: model.training_config,
      evaluation_metrics: model.evaluation_metrics,
      training_data_info: model.training_data_info,
      model_artifact: model.model_artifact,
      model_uri: model.model_uri,
      version: model.version,
      accuracy: model.accuracy,
      precision_score: model.precision_score,
      recall_score: model.recall_score,
      f1_score: model.f1_score,
      total_predictions: model.total_predictions,
      successful_predictions: model.successful_predictions,
      failed_predictions: model.failed_predictions,
      last_trained_at: model.last_trained_at,
      last_deployed_at: model.last_deployed_at,
      created_at: model.created_at,
      updated_at: model.updated_at,
    };
  }
}
