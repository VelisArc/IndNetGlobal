import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';

import {
  DemandForecastModelEntity,
  ForecastModelType,
  ForecastStatus,
  ForecastGranularity,
} from '../entities/demand-planning.entity';
import {
  DemandForecastEntity,
} from '../entities/demand-planning.entity';
import {
  DemandPlanEntity,
  PlanStatus,
  ScenarioType,
} from '../entities/demand-planning.entity';
import {
  DemandPlanVersionEntity,
} from '../entities/demand-planning.entity';
import {
  DemandSensingSignalEntity,
} from '../entities/demand-planning.entity';
import {
  DemandForecastAccuracyEntity,
} from '../entities/demand-planning.entity';
import {
  DemandPlanningScenarioEntity,
} from '../entities/demand-planning.entity';
import {
  DemandExternalFactorEntity,
} from '../entities/demand-planning.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface ForecastRequest {
  modelId: string;
  entityType: string;
  entityIds: string[];
  startDate: Date;
  endDate: Date;
  granularity: ForecastGranularity;
  scenarios?: string[];
}

interface ForecastResult {
  entityType: string;
  entityId: string;
  predictions: Array<{
    date: string;
    predictedValue: number;
    lowerBound: number;
    upperBound: number;
    confidence: number;
  }>;
}

interface HistoricDemandPoint {
  entityType: string;
  entityId: string;
  granularity: ForecastGranularity;
  date: string;
  value: number;
}

interface TrainingFeatures {
  X_train: number[][];
  y_train: number[];
  X_val: number[][];
  y_val: number[];
  X_test: number[][];
  y_test: number[];
}

@Injectable()
export class DemandPlanningService {
  private readonly logger = new Logger(DemandPlanningService.name);

  constructor(
    @InjectRepository(DemandForecastModelEntity)
    private readonly modelRepository: Repository<DemandForecastModelEntity>,
    @InjectRepository(DemandForecastEntity)
    private readonly forecastRepository: Repository<DemandForecastEntity>,
    @InjectRepository(DemandPlanEntity)
    private readonly planRepository: Repository<DemandPlanEntity>,
    @InjectRepository(DemandPlanVersionEntity)
    private readonly planVersionRepository: Repository<DemandPlanVersionEntity>,
    @InjectRepository(DemandSensingSignalEntity)
    private readonly signalRepository: Repository<DemandSensingSignalEntity>,
    @InjectRepository(DemandForecastAccuracyEntity)
    private readonly accuracyRepository: Repository<DemandForecastAccuracyEntity>,
    @InjectRepository(DemandPlanningScenarioEntity)
    private readonly scenarioRepository: Repository<DemandPlanningScenarioEntity>,
    @InjectRepository(DemandExternalFactorEntity)
    private readonly externalFactorRepository: Repository<DemandExternalFactorEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
  ) {}

  // ==================== MODEL METHODS ====================

  async createModel(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      modelType: ForecastModelType;
      configuration: any;
      trainingData: any;
    },
  ): Promise<DemandForecastModelEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.modelRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Model with key '${data.key}' already exists`);
    }

    const model = this.modelRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: ForecastStatus.DRAFT,
    });

    const savedModel = await this.modelRepository.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_FORECAST_MODEL_CREATED',
      resourceType: 'demand_forecast_model',
      resourceId: savedModel.id,
      metadata: { key: savedModel.key, modelType: savedModel.modelType },
    });

    this.eventEmitter.emit('demand.model.created', { model: savedModel, userId });

    return savedModel;
  }

  async getModel(organizationId: string, modelId: string): Promise<DemandForecastModelEntity> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    return model;
  }

  async getModels(organizationId: string, query: {
    modelType?: ForecastModelType;
    status?: ForecastStatus;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: DemandForecastModelEntity[]; total: number }> {
    const qb = this.modelRepository
      .createQueryBuilder('model')
      .leftJoinAndSelect('model.organization', 'organization')
      .leftJoinAndSelect('model.createdBy', 'createdBy')
      .where('model.organizationId = :organizationId', { organizationId });

    if (query.modelType) {
      qb.andWhere('model.modelType = :modelType', { modelType: query.modelType });
    }

    if (query.status) {
      qb.andWhere('model.status = :status', { status: query.status });
    }

    if (query.search) {
      qb.andWhere('(model.name ILIKE :search OR model.key ILIKE :search OR model.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy('model.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async trainModel(
    organizationId: string,
    userId: string,
    modelId: string,
  ): Promise<DemandForecastModelEntity> {
    const model = await this.getModel(organizationId, modelId);

    if (model.status === ForecastStatus.TRAINING) {
      throw new BadRequestException('Model is already training');
    }
    if (model.status === ForecastStatus.DEPLOYED) {
      throw new BadRequestException('Create a new model version instead of retraining a deployed model');
    }
    if (model.modelType !== ForecastModelType.MOVING_AVERAGE) {
      throw new ServiceUnavailableException(
        `Training for '${model.modelType}' is not configured; moving_average is currently supported`,
      );
    }
    if (model.trainingData?.source && model.trainingData.source !== 'internal') {
      throw new ServiceUnavailableException(
        `The '${model.trainingData.source}' training-data adapter is not configured; use internal forecast actuals`,
      );
    }

    // Fail before changing model status if usable, tenant-owned actuals do not exist.
    const history = await this.fetchTrainingData(model);
    const features = await this.prepareFeatures(history, model);

    model.status = ForecastStatus.TRAINING;
    model.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    await this.modelRepository.save(model);

    // Start training asynchronously
    this.executeModelTraining(model.id, organizationId, userId, features).catch(error => {
      this.logger.error(`Model training failed for ${modelId}: ${error.message}`);
    });

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_FORECAST_MODEL_TRAINING_STARTED',
      resourceType: 'demand_forecast_model',
      resourceId: modelId,
    });

    return model;
  }

  private async executeModelTraining(
    modelId: string,
    organizationId: string,
    userId: string,
    features: TrainingFeatures,
  ): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id: modelId, organizationId } });
    if (!model) throw new NotFoundException('Forecast model not found');

    try {
      if (model.modelType !== ForecastModelType.MOVING_AVERAGE) {
        throw new ServiceUnavailableException(`Training for '${model.modelType}' is not configured`);
      }
      const trained = await this.trainStatisticalModel(
        model, features.X_train, features.y_train, features.X_val, features.y_val,
      );
      const testMetrics = await this.evaluateModel(
        model, trained.modelArtifact, features.X_test, features.y_test,
      );

      model.status = ForecastStatus.TRAINED;
      model.metrics = { ...trained.metrics, test: testMetrics };
      model.modelArtifact = trained.modelArtifact;
      model.featureImportance = await this.calculateFeatureImportance(
        model, trained.modelArtifact, features.X_train,
      );
      model.trainedAt = new Date();
      model.version++;
      await this.modelRepository.save(model);

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'DEMAND_FORECAST_MODEL_TRAINED',
        resourceType: 'demand_forecast_model',
        resourceId: modelId,
        metadata: { metrics: model.metrics },
      });
      this.eventEmitter.emit('demand.model.trained', { model, metrics: model.metrics });
    } catch (error) {
      await this.updateModelStatus(
        organizationId,
        modelId,
        ForecastStatus.FAILED,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }

  private async fetchTrainingData(model: DemandForecastModelEntity): Promise<HistoricDemandPoint[]> {
    const forecasts = await this.forecastRepository
      .createQueryBuilder('forecast')
      .where('forecast.organizationId = :organizationId', { organizationId: model.organizationId })
      .andWhere('forecast.actuals IS NOT NULL')
      .orderBy('forecast.updatedAt', 'DESC')
      .take(5000)
      .getMany();

    // Prefer the newest actual value if overlapping forecasts contain the same
    // entity/date, so forecast count cannot silently reweight the training set.
    const unique = new Map<string, HistoricDemandPoint>();
    for (const forecast of forecasts) {
      if (!Array.isArray(forecast.actuals)) continue;
      for (const actual of forecast.actuals) {
        const date = this.periodKey(actual?.date, forecast.granularity);
        const value = Number(actual?.actualValue);
        if (!date || !Number.isFinite(value)) continue;
        const key = `${forecast.entityType}:${forecast.entityId}:${forecast.granularity}:${date}`;
        if (!unique.has(key)) {
          unique.set(key, {
            entityType: forecast.entityType,
            entityId: forecast.entityId,
            granularity: forecast.granularity,
            date,
            value,
          });
        }
        if (unique.size >= 50000) break;
      }
      if (unique.size >= 50000) break;
    }
    const history = [...unique.values()].sort((a, b) =>
      a.entityType.localeCompare(b.entityType) ||
      a.entityId.localeCompare(b.entityId) ||
      a.granularity.localeCompare(b.granularity) ||
      a.date.localeCompare(b.date),
    );
    if (!history.length) {
      throw new BadRequestException('Add actual demand observations to forecasts before training');
    }
    return history;
  }

  private async prepareFeatures(
    data: HistoricDemandPoint[],
    model: DemandForecastModelEntity,
  ): Promise<TrainingFeatures> {
    if (model.modelType !== ForecastModelType.MOVING_AVERAGE) {
      throw new ServiceUnavailableException(`Training for '${model.modelType}' is not configured`);
    }
    const configuredWindow = Number(model.configuration?.movingAverageWindow || 3);
    const windowSize = Math.floor(configuredWindow);
    if (!Number.isFinite(configuredWindow) || windowSize < 1 || windowSize > 52) {
      throw new BadRequestException('movingAverageWindow must be between 1 and 52');
    }

    const groups = new Map<string, HistoricDemandPoint[]>();
    for (const point of data) {
      const key = `${point.entityType}:${point.entityId}:${point.granularity}`;
      const series = groups.get(key) || [];
      series.push(point);
      groups.set(key, series);
    }
    const samples: Array<{ features: number[]; target: number }> = [];
    for (const series of groups.values()) {
      series.sort((a, b) => a.date.localeCompare(b.date));
      for (let index = windowSize; index < series.length; index += 1) {
        samples.push({
          features: series.slice(index - windowSize, index).map(point => point.value),
          target: series[index].value,
        });
      }
    }
    if (samples.length < 3) {
      throw new BadRequestException(
        `At least ${windowSize + 3} dated actuals in a demand series are required`,
      );
    }

    const trainRatio = Number(model.trainingData?.trainSplit ?? 0.7);
    const validationRatio = Number(model.trainingData?.validationSplit ?? 0.15);
    if (
      !Number.isFinite(trainRatio) || !Number.isFinite(validationRatio) ||
      trainRatio <= 0 || validationRatio < 0 || trainRatio + validationRatio >= 1
    ) {
      throw new BadRequestException('Training split must be positive and leave data for testing');
    }
    const trainEnd = Math.max(1, Math.min(samples.length - 2, Math.floor(samples.length * trainRatio)));
    const validationEnd = Math.max(
      trainEnd + 1,
      Math.min(samples.length - 1, Math.floor(samples.length * (trainRatio + validationRatio))),
    );
    return {
      X_train: samples.slice(0, trainEnd).map(sample => sample.features),
      y_train: samples.slice(0, trainEnd).map(sample => sample.target),
      X_val: samples.slice(trainEnd, validationEnd).map(sample => sample.features),
      y_val: samples.slice(trainEnd, validationEnd).map(sample => sample.target),
      X_test: samples.slice(validationEnd).map(sample => sample.features),
      y_test: samples.slice(validationEnd).map(sample => sample.target),
    };
  }

  private async trainStatisticalModel(model: DemandForecastModelEntity, X_train: any, y_train: any, X_val: any, y_val: any): Promise<{ metrics: any; modelArtifact: any }> {
    if (model.modelType !== ForecastModelType.MOVING_AVERAGE) {
      throw new ServiceUnavailableException(`Statistical trainer for '${model.modelType}' is not configured`);
    }
    const windowSize = Math.floor(Number(model.configuration?.movingAverageWindow || 3));
    const trainingMetrics = this.calculateModelMetrics(X_train, y_train);
    const validationMetrics = X_val.length ? this.calculateModelMetrics(X_val, y_val) : trainingMetrics;
    const manifest = JSON.stringify({ method: 'moving_average', windowSize, samples: X_train.length, trainingMetrics, validationMetrics });
    return {
      metrics: { train: trainingMetrics, validation: validationMetrics },
      modelArtifact: {
        method: 'moving_average',
        windowSize,
        storagePath: `inline://demand-forecast/${model.organizationId}/${model.id}`,
        format: 'joblib',
        sizeBytes: Buffer.byteLength(manifest),
        checksum: createHash('sha256').update(manifest).digest('hex'),
      },
    };
  }

  private async trainLstmModel(model: DemandForecastModelEntity, X_train: any, y_train: any, X_val: any, y_val: any): Promise<{ metrics: any; modelArtifact: any }> {
    throw new ServiceUnavailableException('LSTM training runtime is not configured');
  }

  private async trainTreeModel(model: DemandForecastModelEntity, X_train: any, y_train: any, X_val: any, y_val: any): Promise<{ metrics: any; modelArtifact: any }> {
    throw new ServiceUnavailableException('Tree-model training runtime is not configured');
  }

  private async trainEnsembleModel(model: DemandForecastModelEntity, X_train: any, y_train: any, X_val: any, y_val: any): Promise<{ metrics: any; modelArtifact: any }> {
    throw new ServiceUnavailableException('Ensemble training runtime is not configured');
  }

  private async trainCustomModel(model: DemandForecastModelEntity, X_train: any, y_train: any, X_val: any, y_val: any): Promise<{ metrics: any; modelArtifact: any }> {
    throw new ServiceUnavailableException('Custom-model training runtime is not configured');
  }

  private async evaluateModel(model: DemandForecastModelEntity, modelArtifact: any, X_test: any, y_test: any): Promise<any> {
    return this.calculateModelMetrics(X_test, y_test);
  }

  private async calculateFeatureImportance(model: DemandForecastModelEntity, modelArtifact: any, X_train: any): Promise<Record<string, number>> {
    if (model.modelType !== ForecastModelType.MOVING_AVERAGE) return {};
    const windowSize = Math.floor(Number(model.configuration?.movingAverageWindow || 3));
    return Object.fromEntries(
      Array.from({ length: windowSize }, (_, index) => [`lag_${index + 1}`, 1 / windowSize]),
    );
  }

  private calculateModelMetrics(features: number[][], actuals: number[]): {
    mae: number; mse: number; rmse: number; mape: number; smape: number;
  } {
    if (!features.length || features.length !== actuals.length) {
      throw new BadRequestException('Not enough matching observations to calculate forecast metrics');
    }
    let absoluteError = 0;
    let squaredError = 0;
    let absolutePercentageError = 0;
    let symmetricPercentageError = 0;
    for (let index = 0; index < features.length; index += 1) {
      const prediction = features[index].reduce((sum, value) => sum + value, 0) / features[index].length;
      const actual = actuals[index];
      const absError = Math.abs(prediction - actual);
      absoluteError += absError;
      squaredError += absError * absError;
      absolutePercentageError += absError / Math.max(Math.abs(actual), 1);
      symmetricPercentageError += (2 * absError) / (Math.abs(prediction) + Math.abs(actual) + 1e-10);
    }
    const count = features.length;
    return {
      mae: absoluteError / count,
      mse: squaredError / count,
      rmse: Math.sqrt(squaredError / count),
      mape: (absolutePercentageError / count) * 100,
      smape: (symmetricPercentageError / count) * 100,
    };
  }

  private async updateModelStatus(
    organizationId: string,
    modelId: string,
    status: ForecastStatus,
    error?: string,
  ): Promise<void> {
    const model = await this.modelRepository.findOne({ where: { id: modelId, organizationId } });
    if (model) {
      model.status = status;
      if (error) {
        this.logger.error(`Forecast model ${modelId} failed: ${error}`);
      }
      await this.modelRepository.save(model);
    }
  }

  async deployModel(organizationId: string, userId: string, modelId: string): Promise<DemandForecastModelEntity> {
    const model = await this.getModel(organizationId, modelId);

    if (model.status !== ForecastStatus.TRAINED) {
      throw new BadRequestException('Only trained models can be deployed');
    }

    if (
      model.modelType !== ForecastModelType.MOVING_AVERAGE ||
      (model.modelArtifact as any)?.method !== 'moving_average' ||
      !(model.modelArtifact as any)?.storagePath
    ) {
      throw new BadRequestException('Model has no supported, executable forecast artifact');
    }

    model.status = ForecastStatus.DEPLOYED;
    model.deployedAt = new Date();
    model.updatedBy = await this.userRepository.findOneByOrFail({ id: userId, organization_id: organizationId });
    const savedModel = await this.modelRepository.save(model);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_FORECAST_MODEL_DEPLOYED',
      resourceType: 'demand_forecast_model',
      resourceId: modelId,
    });

    this.eventEmitter.emit('demand.model.deployed', { model: savedModel });

    return savedModel;
  }

  // ==================== FORECAST METHODS ====================

  async generateForecast(
    organizationId: string,
    userId: string,
    request: ForecastRequest,
  ): Promise<DemandForecastEntity[]> {
    if (!request || typeof request.modelId !== 'string' || !request.modelId ||
        typeof request.entityType !== 'string' || !request.entityType.trim() || request.entityType.length > 50 ||
        !Array.isArray(request.entityIds) || request.entityIds.length === 0 || request.entityIds.length > 100 ||
        !Object.values(ForecastGranularity).includes(request.granularity)) {
      throw new BadRequestException('A model, entity type, 1–100 entity IDs, and valid granularity are required');
    }
    if (request.scenarios?.length) {
      throw new ServiceUnavailableException('Scenario adjustments are not supported by the moving-average forecast runtime');
    }
    const entityIds = [...new Set(request.entityIds.map(id => String(id).trim()))];
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (entityIds.some(id => !uuidPattern.test(id))) {
      throw new BadRequestException('Entity IDs must be valid UUIDs');
    }
    const startDate = new Date(request.startDate);
    const endDate = new Date(request.endDate);
    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate < startDate) {
      throw new BadRequestException('Forecast dates must be valid and endDate must be on or after startDate');
    }
    const normalizedRequest = { ...request, entityIds, startDate, endDate };
    const model = await this.modelRepository.findOne({
      where: { id: normalizedRequest.modelId, organizationId, status: ForecastStatus.DEPLOYED },
    });

    if (!model) {
      throw new NotFoundException('Deployed model not found');
    }

    if (model.modelType !== ForecastModelType.MOVING_AVERAGE || (model.modelArtifact as any)?.method !== 'moving_average') {
      throw new ServiceUnavailableException('This deployed model has no supported forecasting runtime');
    }

    const results = await this.executeForecast(model, normalizedRequest);

    const forecasts: DemandForecastEntity[] = [];
    for (const result of results) {
      const forecast = this.forecastRepository.create({
        organizationId,
        modelId: model.id,
        entityType: result.entityType,
        entityId: result.entityId,
        granularity: normalizedRequest.granularity,
        forecastDate: new Date(),
        startDate: normalizedRequest.startDate,
        endDate: normalizedRequest.endDate,
        predictions: result.predictions,
        generatedById: userId,
      });

      forecasts.push(await this.forecastRepository.save(forecast));
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_FORECAST_GENERATED',
      resourceType: 'demand_forecast',
      resourceId: forecasts[0]?.id,
      metadata: { modelId: normalizedRequest.modelId, count: forecasts.length },
    });

    this.eventEmitter.emit('demand.forecast.generated', { forecasts, modelId: normalizedRequest.modelId });

    return forecasts;
  }

  private async executeForecast(model: DemandForecastModelEntity, request: ForecastRequest): Promise<ForecastResult[]> {
    // Execute forecast using trained model
    // This would call the ML service with the model artifact
    const results: ForecastResult[] = [];

    for (const entityId of request.entityIds) {
      // Generate predictions for each entity
      const predictions = await this.predict(
        model,
        request.entityType,
        entityId,
        request.startDate,
        request.endDate,
        request.granularity,
      );

      results.push({
        entityType: request.entityType,
        entityId,
        predictions,
      });
    }

    return results;
  }

  private async predict(
    model: DemandForecastModelEntity,
    entityType: string,
    entityId: string,
    startDate: Date,
    endDate: Date,
    granularity: ForecastGranularity,
  ): Promise<Array<{ date: string; predictedValue: number; lowerBound: number; upperBound: number; confidence: number }>> {
    const artifact = model.modelArtifact as any;
    if (model.modelType !== ForecastModelType.MOVING_AVERAGE || artifact?.method !== 'moving_average') {
      throw new ServiceUnavailableException('No compatible inference runtime is configured for this forecast model');
    }
    const windowSize = Math.floor(Number(artifact.windowSize || model.configuration?.movingAverageWindow || 3));
    const horizon = Math.floor(Number(model.configuration?.forecastHorizon || 30));
    if (windowSize < 1 || windowSize > 52 || horizon < 1 || horizon > 10000) {
      throw new BadRequestException('Forecast model window or horizon configuration is invalid');
    }

    const rows = await this.forecastRepository
      .createQueryBuilder('forecast')
      .where('forecast.organizationId = :organizationId', { organizationId: model.organizationId })
      .andWhere('forecast.entityType = :entityType', { entityType })
      .andWhere('forecast.entityId = :entityId', { entityId })
      .andWhere('forecast.granularity = :granularity', { granularity })
      .andWhere('forecast.actuals IS NOT NULL')
      .orderBy('forecast.updatedAt', 'DESC')
      .take(1000)
      .getMany();

    const cutoff = this.periodKey(startDate, granularity);
    const actualsByDate = new Map<string, number>();
    for (const row of rows) {
      if (!Array.isArray(row.actuals)) continue;
      for (const actual of row.actuals) {
        const date = this.periodKey(actual?.date, granularity);
        const value = Number(actual?.actualValue);
        if (date && date < cutoff && Number.isFinite(value) && !actualsByDate.has(date)) {
          actualsByDate.set(date, value);
        }
        if (actualsByDate.size >= 50000) break;
      }
      if (actualsByDate.size >= 50000) break;
    }
    const values = [...actualsByDate.entries()]
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .slice(-windowSize)
      .map(([, value]) => value);
    if (values.length < windowSize) {
      throw new BadRequestException(
        `Entity ${entityId} needs ${windowSize} prior actuals at ${granularity} granularity before it can be forecast`,
      );
    }

    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    const standardDeviation = Math.sqrt(variance);
    const rawConfidence = Number(model.configuration?.confidenceInterval ?? 0.95);
    const confidence = rawConfidence > 1 ? rawConfidence / 100 : rawConfidence;
    if (!Number.isFinite(confidence) || confidence < 0.5 || confidence >= 1) {
      throw new BadRequestException('confidenceInterval must be between 0.5 and 1 (or 50 and 99)');
    }
    const zScore = confidence >= 0.99 ? 2.576 : confidence >= 0.95 ? 1.96 : confidence >= 0.9 ? 1.645 : confidence >= 0.8 ? 1.282 : 1.0;
    const predictions: Array<{ date: string; predictedValue: number; lowerBound: number; upperBound: number; confidence: number }> = [];
    const current = granularity === ForecastGranularity.HOURLY
      ? new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate(), startDate.getUTCHours()))
      : new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
    const finalDate = granularity === ForecastGranularity.HOURLY
      ? Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate(), endDate.getUTCHours())
      : Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate());
    while (current.getTime() <= finalDate) {
      if (predictions.length >= horizon) {
        throw new BadRequestException(`Requested date range exceeds the model horizon of ${horizon} periods`);
      }
      const uncertainty = zScore * standardDeviation * Math.sqrt(1 + predictions.length / windowSize);
      predictions.push({
        date: granularity === ForecastGranularity.HOURLY
          ? `${current.toISOString().slice(0, 13)}:00:00.000Z`
          : current.toISOString().slice(0, 10),
        predictedValue: mean,
        lowerBound: mean - uncertainty,
        upperBound: mean + uncertainty,
        confidence,
      });

      switch (granularity) {
        case ForecastGranularity.HOURLY: current.setUTCHours(current.getUTCHours() + 1); break;
        case ForecastGranularity.DAILY: current.setUTCDate(current.getUTCDate() + 1); break;
        case ForecastGranularity.WEEKLY: current.setUTCDate(current.getUTCDate() + 7); break;
        case ForecastGranularity.MONTHLY: current.setUTCMonth(current.getUTCMonth() + 1); break;
        case ForecastGranularity.QUARTERLY: current.setUTCMonth(current.getUTCMonth() + 3); break;
        case ForecastGranularity.YEARLY: current.setUTCFullYear(current.getUTCFullYear() + 1); break;
      }
    }
    return predictions;
  }

  private periodKey(value: string | Date | null | undefined, granularity: ForecastGranularity): string | null {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    if (granularity === ForecastGranularity.HOURLY) {
      return `${date.toISOString().slice(0, 13)}:00:00.000Z`;
    }
    return date.toISOString().slice(0, 10);
  }

  async getForecasts(organizationId: string, query: {
    modelId?: string;
    entityType?: string;
    entityId?: string;
    granularity?: ForecastGranularity;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }): Promise<{ data: DemandForecastEntity[]; total: number }> {
    const qb = this.forecastRepository
      .createQueryBuilder('forecast')
      .leftJoinAndSelect('forecast.model', 'model')
      .where('forecast.organizationId = :organizationId', { organizationId });

    if (query.modelId) {
      qb.andWhere('forecast.modelId = :modelId', { modelId: query.modelId });
    }

    if (query.entityType) {
      qb.andWhere('forecast.entityType = :entityType', { entityType: query.entityType });
    }

    if (query.entityId) {
      qb.andWhere('forecast.entityId = :entityId', { entityId: query.entityId });
    }

    if (query.granularity) {
      qb.andWhere('forecast.granularity = :granularity', { granularity: query.granularity });
    }

    if (query.startDate) {
      qb.andWhere('forecast.forecastDate >= :startDate', { startDate: query.startDate });
    }

    if (query.endDate) {
      qb.andWhere('forecast.forecastDate <= :endDate', { endDate: query.endDate });
    }

    const total = await qb.getCount();

    qb.orderBy('forecast.forecastDate', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateForecastActuals(
    organizationId: string,
    forecastId: string,
    actuals: Array<{ date: string; actualValue: number }>,
  ): Promise<DemandForecastEntity> {
    if (!Array.isArray(actuals) || actuals.length > 10000 || actuals.some(actual =>
      !actual || !this.periodKey(actual.date, ForecastGranularity.DAILY) || !Number.isFinite(Number(actual.actualValue)))) {
      throw new BadRequestException('Actuals must contain at most 10,000 valid dates and finite values');
    }
    const forecast = await this.forecastRepository.findOne({
      where: { id: forecastId, organizationId },
    });

    if (!forecast) {
      throw new NotFoundException('Forecast not found');
    }

    forecast.actuals = actuals;

    // Calculate accuracy metrics
    const metrics = this.calculateAccuracyMetrics(forecast.predictions, actuals, forecast.granularity);
    forecast.accuracyMetrics = metrics;

    // Store accuracy records
    await this.storeAccuracyRecords(forecast, actuals);

    const savedForecast = await this.forecastRepository.save(forecast);

    this.eventEmitter.emit('demand.forecast.actuals_updated', { forecast: savedForecast });

    return savedForecast;
  }

  private calculateAccuracyMetrics(
    predictions: any[],
    actuals: any[],
    granularity: ForecastGranularity,
  ): any {
    let mae = 0, mse = 0, mape = 0, smape = 0, bias = 0;
    let count = 0;
    let withinCI = 0;

    for (const actual of actuals) {
      const actualKey = this.periodKey(actual.date, granularity);
      const pred = predictions.find(p => this.periodKey(p.date, granularity) === actualKey);
      if (!pred) continue;

      const error = pred.predictedValue - actual.actualValue;
      const absError = Math.abs(error);

      mae += absError;
      mse += error * error;
      mape += absError / Math.max(Math.abs(actual.actualValue), 1);
      smape += (2 * absError) / (Math.abs(pred.predictedValue) + Math.abs(actual.actualValue) + 1e-10);
      bias += error;

      if (actual.actualValue >= pred.lowerBound && actual.actualValue <= pred.upperBound) {
        withinCI++;
      }
      count++;
    }

    if (count === 0) return {};

    return {
      mae: mae / count,
      mse: mse / count,
      rmse: Math.sqrt(mse / count),
      mape: (mape / count) * 100,
      smape: (smape / count) * 100,
      bias: bias / count,
      coverage: (withinCI / count) * 100,
    };
  }

  private async storeAccuracyRecords(forecast: DemandForecastEntity, actuals: any[]): Promise<void> {
    for (const actual of actuals) {
      const actualKey = this.periodKey(actual.date, forecast.granularity);
      const pred = forecast.predictions.find(p => this.periodKey(p.date, forecast.granularity) === actualKey);
      if (!pred) continue;

      const accuracy = this.accuracyRepository.create({
        organizationId: forecast.organizationId,
        modelId: forecast.modelId,
        date: new Date(actual.date),
        entityType: forecast.entityType,
        entityId: forecast.entityId,
        granularity: forecast.granularity,
        horizonDays: Math.ceil((new Date(actual.date).getTime() - forecast.forecastDate.getTime()) / (1000 * 60 * 60 * 24)),
        predictedValue: pred.predictedValue,
        actualValue: actual.actualValue,
        absoluteError: Math.abs(pred.predictedValue - actual.actualValue),
        percentageError: ((pred.predictedValue - actual.actualValue) / Math.max(Math.abs(actual.actualValue), 1)) * 100,
        lowerBound: pred.lowerBound,
        upperBound: pred.upperBound,
        withinConfidenceInterval: actual.actualValue >= pred.lowerBound && actual.actualValue <= pred.upperBound,
      });

      await this.accuracyRepository.save(accuracy);
    }
  }

  // ==================== DEMAND PLAN METHODS ====================

  async createPlan(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      planPeriodStart: Date;
      planPeriodEnd: Date;
      granularity: ForecastGranularity;
      baselineForecastId?: string;
      scenarios?: Record<string, any>;
      constraints?: any;
      collaboration?: any;
    },
  ): Promise<DemandPlanEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.planRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Plan with key '${data.key}' already exists`);
    }

    const plan = this.planRepository.create({
      ...data,
      organizationId,
      organization,
      createdById: user.id,
      updatedById: user.id,
      createdBy: user,
      updatedBy: user,
      planPeriodStart: data.planPeriodStart,
      planPeriodEnd: data.planPeriodEnd,
      status: PlanStatus.DRAFT,
    });

    const savedPlan = await this.planRepository.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_PLAN_CREATED',
      resourceType: 'demand_plan',
      resourceId: savedPlan.id,
      metadata: { key: savedPlan.key, period: `${data.planPeriodStart} to ${data.planPeriodEnd}` },
    });

    this.eventEmitter.emit('demand.plan.created', { plan: savedPlan, userId });

    return savedPlan;
  }

  async getPlan(organizationId: string, planId: string): Promise<DemandPlanEntity> {
    const plan = await this.planRepository.findOne({
      where: { id: planId, organizationId },
      relations: ['organization', 'createdBy', 'updatedBy', 'approvedBy'],
    });

    if (!plan) {
      throw new NotFoundException('Plan not found');
    }

    return plan;
  }

  async getPlans(organizationId: string, query: {
    status?: PlanStatus;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: DemandPlanEntity[]; total: number }> {
    const qb = this.planRepository
      .createQueryBuilder('plan')
      .leftJoinAndSelect('plan.organization', 'organization')
      .leftJoinAndSelect('plan.createdBy', 'createdBy')
      .where('plan.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('plan.status = :status', { status: query.status });
    }

    if (query.search) {
      qb.andWhere('(plan.name ILIKE :search OR plan.key ILIKE :search OR plan.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy('plan.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async adjustForecast(
    organizationId: string,
    userId: string,
    planId: string,
    adjustments: Array<{
      entityType: string;
      entityId: string;
      date: string;
      adjustedValue: number;
      adjustmentReason: string;
    }>,
  ): Promise<DemandPlanEntity> {
    const plan = await this.getPlan(organizationId, planId);

    if (plan.status !== PlanStatus.DRAFT) {
      throw new BadRequestException('Only draft plans can be adjusted');
    }

    // Create version before changes
    await this.createPlanVersion(planId, userId, `Adjustment: ${adjustments.length} changes`);

    const user = await this.userRepository.findOneByOrFail({ id: userId });

    for (const adj of adjustments) {
      const baseline = plan.adjustedForecast?.find(
        f => f.entityType === adj.entityType && f.entityId === adj.entityId && f.date === adj.date
      ) || { baselineValue: 0 };

      plan.adjustedForecast = plan.adjustedForecast || [];
      const existingIndex = plan.adjustedForecast.findIndex(
        f => f.entityType === adj.entityType && f.entityId === adj.entityId && f.date === adj.date
      );

      const adjustment = {
        entityType: adj.entityType,
        entityId: adj.entityId,
        date: adj.date,
        baselineValue: baseline.baselineValue || 0,
        adjustedValue: adj.adjustedValue,
        adjustmentReason: adj.adjustmentReason,
        adjustedBy: userId,
        adjustedAt: new Date().toISOString(),
      };

      if (existingIndex >= 0) {
        plan.adjustedForecast[existingIndex] = adjustment;
      } else {
        plan.adjustedForecast.push(adjustment);
      }
    }

    plan.updatedBy = user;
    plan.updatedById = userId;
    const savedPlan = await this.planRepository.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_PLAN_ADJUSTED',
      resourceType: 'demand_plan',
      resourceId: planId,
      metadata: { adjustmentCount: adjustments.length },
    });

    this.eventEmitter.emit('demand.plan.adjusted', { plan: savedPlan, adjustments });

    return savedPlan;
  }

  async createScenario(
    organizationId: string,
    userId: string,
    data: {
      planId?: string;
      key: string;
      name: string;
      description?: string;
      type: ScenarioType;
      assumptions: Record<string, any>;
      adjustments: Array<{
        entityType: string;
        entityId: string;
        dateRange: { start: string; end: string };
        adjustmentType: 'multiplier' | 'absolute' | 'percentage';
        value: number;
        reason: string;
      }>;
    },
  ): Promise<DemandPlanningScenarioEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.scenarioRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Scenario with key '${data.key}' already exists`);
    }

    const scenario = this.scenarioRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
    });

    const savedScenario = await this.scenarioRepository.save(scenario);

    // Simulate scenario
    await this.simulateScenario(savedScenario.id);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_SCENARIO_CREATED',
      resourceType: 'demand_scenario',
      resourceId: savedScenario.id,
      metadata: { key: savedScenario.key, type: savedScenario.type },
    });

    return savedScenario;
  }

  private async simulateScenario(scenarioId: string): Promise<void> {
    const scenario = await this.scenarioRepository.findOneByOrFail({ id: scenarioId });

    // Apply adjustments to baseline forecast and calculate impact
    // This is a simplified simulation
    scenario.results = {
      totalDemandImpact: 0,
      revenueImpact: 0,
      serviceLevelImpact: 0,
      inventoryImpact: 0,
      byEntity: {},
    };

    await this.scenarioRepository.save(scenario);
  }

  async submitPlan(organizationId: string, userId: string, planId: string): Promise<DemandPlanEntity> {
    const plan = await this.getPlan(organizationId, planId);

    if (plan.status !== PlanStatus.DRAFT) {
      throw new BadRequestException('Only draft plans can be submitted');
    }

    plan.status = PlanStatus.SUBMITTED;
    plan.submittedAt = new Date();
    plan.updatedBy = await this.userRepository.findOneByOrFail({ id: userId });
    const savedPlan = await this.planRepository.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_PLAN_SUBMITTED',
      resourceType: 'demand_plan',
      resourceId: planId,
    });

    // Notify approvers
    if (plan.collaboration?.approvers) {
      for (const approverId of plan.collaboration.approvers) {
        this.eventEmitter.emit('notification.send', {
          userId: approverId,
          template: 'demand-plan-approval-request',
          data: { planName: plan.name, planId },
        });
      }
    }

    return savedPlan;
  }

  async approvePlan(organizationId: string, userId: string, planId: string): Promise<DemandPlanEntity> {
    const plan = await this.getPlan(organizationId, planId);

    if (plan.status !== PlanStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted plans can be approved');
    }

    plan.status = PlanStatus.APPROVED;
    plan.approvedAt = new Date();
    plan.approvedBy = await this.userRepository.findOneByOrFail({ id: userId });
    const savedPlan = await this.planRepository.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'DEMAND_PLAN_APPROVED',
      resourceType: 'demand_plan',
      resourceId: planId,
    });

    this.eventEmitter.emit('demand.plan.approved', { plan: savedPlan });

    return savedPlan;
  }

  private async createPlanVersion(planId: string, userId: string, changelog: string): Promise<void> {
    const plan = await this.planRepository.findOneByOrFail({ id: planId });

    const latestVersion = await this.planVersionRepository.findOne({
      where: { planId },
      order: { version: 'DESC' },
    });

    const version = (latestVersion?.version || 0) + 1;

    const planVersion = this.planVersionRepository.create({
      planId,
      version,
      adjustedForecast: plan.adjustedForecast,
      scenarios: plan.scenarios,
      changelog,
      createdById: userId,
    });

    await this.planVersionRepository.save(planVersion);
  }

  // ==================== SENSING & SIGNALS ====================

  async ingestSignal(
    organizationId: string,
    data: {
      signalType: string;
      entityType: string;
      entityId: string;
      date: Date;
      value: number;
      metadata?: Record<string, any>;
      source?: any;
    },
  ): Promise<DemandSensingSignalEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });

    const signal = this.signalRepository.create({
      ...data,
      organization,
    });

    const savedSignal = await this.signalRepository.save(signal);

    // Trigger forecast update if significant change detected
    await this.checkForSignificantChange(savedSignal);

    this.eventEmitter.emit('demand.signal.ingested', { signal: savedSignal });

    return savedSignal;
  }

  private async checkForSignificantChange(signal: DemandSensingSignalEntity): Promise<void> {
    // Compare with historical average and trigger forecast refresh if needed
    // Implementation would analyze signal patterns
  }

  async getSignals(organizationId: string, query: {
    signalType?: string;
    entityType?: string;
    entityId?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }): Promise<{ data: DemandSensingSignalEntity[]; total: number }> {
    const qb = this.signalRepository
      .createQueryBuilder('signal')
      .where('signal.organization_id = :organizationId', { organizationId });

    if (query.signalType) {
      qb.andWhere('signal.signal_type = :signalType', { signalType: query.signalType });
    }

    if (query.entityType) {
      qb.andWhere('signal.entity_type = :entityType', { entityType: query.entityType });
    }

    if (query.entityId) {
      qb.andWhere('signal.entity_id = :entityId', { entityId: query.entityId });
    }

    if (query.startDate) {
      qb.andWhere('signal.date >= :startDate', { startDate: query.startDate });
    }

    if (query.endDate) {
      qb.andWhere('signal.date <= :endDate', { endDate: query.endDate });
    }

    const total = await qb.getCount();

    qb.orderBy('signal.date', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== EXTERNAL FACTORS ====================

  async createExternalFactor(
    organizationId: string,
    userId: string,
    data: {
      factorType: string;
      name: string;
      description?: string;
      startDate: Date;
      endDate?: Date;
      impact: any;
      metadata?: Record<string, any>;
    },
  ): Promise<DemandExternalFactorEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const factor = this.externalFactorRepository.create({
      ...data,
      organization,
      createdBy: user,
    });

    return this.externalFactorRepository.save(factor);
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async generateDailyForecasts(): Promise<void> {
    const deployedModels = await this.modelRepository.find({
      where: { status: ForecastStatus.DEPLOYED },
    });

    for (const model of deployedModels) {
      try {
        // Generate forecasts for next period based on model configuration
        const horizon = model.configuration?.forecastHorizon || 30;
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + horizon);

        await this.generateForecast(model.organizationId, '', {
          modelId: model.id,
          entityType: 'product', // Would be configurable
          entityIds: [], // Would fetch active entities
          startDate: new Date(),
          endDate,
          granularity: ForecastGranularity.DAILY,
        });
      } catch (error) {
        this.logger.error(`Daily forecast generation failed for model ${model.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async updateForecastAccuracy(): Promise<void> {
    // Update accuracy metrics for recent forecasts
    const recentForecasts = await this.forecastRepository.find({
      where: {
        forecastDate: Between(
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          new Date()
        ),
      },
    });

    for (const forecast of recentForecasts) {
      if (forecast.actuals && forecast.actuals.length > 0) {
        await this.updateForecastActuals(forecast.organizationId, forecast.id, forecast.actuals);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async retrainModels(): Promise<void> {
    // Retrain models that have enough new data
    const models = await this.modelRepository.find({
      where: { status: ForecastStatus.DEPLOYED },
    });

    for (const model of models) {
      // Check if enough new data accumulated for retraining
      // In production, this would be based on data drift detection, performance degradation, etc.
    }
  }
}
