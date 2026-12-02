import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { PredictiveModel, ModelTrainingRun, TrainingStatus, ModelStatus, PredictiveModelType } from '../entities/predictive-model.entity';
import { PredictiveMathUtil, TimeSeriesPoint, DemandForecastConfig } from '../utils/predictive-math.util';

interface TrainModelJobData {
  trainingRunId: string;
  modelId: string;
  organizationId: string;
  config?: Record<string, any>;
}

interface GenerateForecastJobData {
  organizationId: string;
  productId: string;
  warehouseId?: string;
  horizonDays: number;
  modelId?: string;
}

interface DetectAnomaliesJobData {
  organizationId: string;
  entityType: string;
  entityId: string;
  timeSeriesData: TimeSeriesPoint[];
  config: {
    method: 'zscore' | 'iqr';
    threshold: number;
    windowSize: number;
    minPeriods: number;
  };
  modelId?: string;
}

@Processor('predictive-analytics', { concurrency: 5 })
@Injectable()
export class PredictiveAnalyticsProcessor extends WorkerHost {
  private readonly logger = new Logger(PredictiveAnalyticsProcessor.name);

  constructor(
    @InjectRepository(PredictiveModel)
    private readonly modelRepo: Repository<PredictiveModel>,
    @InjectRepository(ModelTrainingRun)
    private readonly trainingRunRepo: Repository<ModelTrainingRun>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job<TrainModelJobData | GenerateForecastJobData | DetectAnomaliesJobData>): Promise<any> {
    this.logger.debug(`Processing job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'train-model':
        return this.handleTrainModel(job.data as TrainModelJobData);
      case 'generate-forecast':
        return this.handleGenerateForecast(job.data as GenerateForecastJobData);
      case 'detect-anomalies':
        return this.handleDetectAnomalies(job.data as DetectAnomaliesJobData);
      default:
        throw new Error(`Unknown job type: ${job.name}`);
    }
  }

  private async handleTrainModel(data: TrainModelJobData): Promise<void> {
    const { trainingRunId, modelId, organizationId, config } = data;

    const trainingRun = await this.trainingRunRepo.findOneBy({ id: trainingRunId });
    if (!trainingRun) {
      throw new Error(`Training run ${trainingRunId} not found`);
    }

    try {
      trainingRun.status = TrainingStatus.RUNNING;
      trainingRun.started_at = new Date();
      await this.trainingRunRepo.save(trainingRun);

      const model = await this.modelRepo.findOneBy({ id: modelId });
      if (!model) {
        throw new Error(`Model ${modelId} not found`);
      }

      model.status = ModelStatus.TRAINING;
      await this.modelRepo.save(model);

      // Simulate training process
      // In production, this would call ML training pipeline (Python, etc.)
      await this.simulateTraining(trainingRun, model, config);

      trainingRun.status = TrainingStatus.COMPLETED;
      trainingRun.completed_at = new Date();
      trainingRun.training_metrics = {
        accuracy: 0.92,
        precision: 0.89,
        recall: 0.91,
        f1_score: 0.90,
        mape: 8.5,
        rmse: 12.3,
        training_time_seconds: 45,
      };
      await this.trainingRunRepo.save(trainingRun);

      model.status = ModelStatus.TRAINED;
      model.evaluation_metrics = trainingRun.training_metrics;
      model.model_artifact = { model_path: `models/${modelId}/latest`, version: '1.0.0' };
      await this.modelRepo.save(model);

      this.eventEmitter.emit('model.training.completed', {
        organizationId,
        modelId,
        trainingRunId,
        metrics: trainingRun.training_metrics,
      });

      this.logger.log(`Model training completed for ${modelId}`);
    } catch (error) {
      trainingRun.status = TrainingStatus.FAILED;
      trainingRun.error_message = error.message;
      trainingRun.completed_at = new Date();
      await this.trainingRunRepo.save(trainingRun);

      const model = await this.modelRepo.findOneBy({ id: modelId });
      if (model) {
        model.status = ModelStatus.FAILED;
        await this.modelRepo.save(model);
      }

      this.eventEmitter.emit('model.training.failed', {
        organizationId,
        modelId,
        trainingRunId,
        error: error.message,
      });

      this.logger.error(`Model training failed for ${modelId}: ${error.message}`);
      throw error;
    }
  }

  private async handleGenerateForecast(data: GenerateForecastJobData): Promise<void> {
    const { organizationId, productId, warehouseId, horizonDays, modelId } = data;

    this.logger.debug(`Generating forecast for product ${productId}`);

    // This would integrate with the PredictiveAnalyticsService
    // For now, emit event for service to handle
    this.eventEmitter.emit('forecast.generation.requested', {
      organizationId,
      productId,
      warehouseId,
      horizonDays,
      modelId,
    });
  }

  private async handleDetectAnomalies(data: DetectAnomaliesJobData): Promise<void> {
    const { organizationId, entityType, entityId, timeSeriesData, config, modelId } = data;

    this.logger.debug(`Detecting anomalies for ${entityType}:${entityId}`);

    // This would integrate with the PredictiveAnalyticsService
    this.eventEmitter.emit('anomaly.detection.requested', {
      organizationId,
      entityType,
      entityId,
      timeSeriesData,
      config,
      modelId,
    });
  }

  private async simulateTraining(
    trainingRun: ModelTrainingRun,
    model: PredictiveModel,
    config?: Record<string, any>,
  ): Promise<void> {
    // Simulate training time based on model type and data size
    const baseTime = config?.epochs || 100;
    const delay = Math.min(baseTime * 50, 30000); // Max 30 seconds simulation

    await new Promise((resolve) => setTimeout(resolve, delay));

    // In production, this would:
    // 1. Fetch training data based on model.feature_config and model.training_data_config
    // 2. Call ML training pipeline (Python microservice, SageMaker, Vertex AI, etc.)
    // 3. Store model artifacts to object storage
    // 4. Compute evaluation metrics on validation set
    // 5. Generate SHAP explanations if configured
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Job ${job.id} failed: ${err.message}`);
  }

  @OnWorkerEvent('progress')
  onProgress(job: Job, progress: number) {
    this.logger.debug(`Job ${job.id} progress: ${progress}%`);
  }
}

// Separate processor for scheduled jobs
@Processor('predictive-analytics-scheduled', { concurrency: 2 })
@Injectable()
export class PredictiveAnalyticsScheduledProcessor extends WorkerHost {
  private readonly logger = new Logger(PredictiveAnalyticsScheduledProcessor.name);

  constructor(
    @InjectRepository(PredictiveModel)
    private readonly modelRepo: Repository<PredictiveModel>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job): Promise<any> {
    switch (job.name) {
      case 'daily-demand-forecasting':
        return this.handleDailyForecasting();
      case 'weekly-spend-prediction':
        return this.handleWeeklySpendPrediction();
      case 'hourly-anomaly-detection':
        return this.handleHourlyAnomalyDetection();
      case 'daily-model-performance':
        return this.handleModelPerformanceTracking();
      default:
        throw new Error(`Unknown scheduled job: ${job.name}`);
    }
  }

  private async handleDailyForecasting(): Promise<void> {
    this.logger.log('Running daily demand forecasting for all active models');

    const models = await this.modelRepo.find({
      where: {
        model_type: PredictiveModelType.DEMAND_FORECASTING,
        status: ModelStatus.DEPLOYED,
      },
    });

    for (const model of models) {
      this.eventEmitter.emit('forecast.daily.scheduled', {
        organizationId: model.organization_id,
        modelId: model.id,
      });
    }

    this.logger.log(`Scheduled forecasting for ${models.length} models`);
  }

  private async handleWeeklySpendPrediction(): Promise<void> {
    this.logger.log('Running weekly spend prediction');

    const models = await this.modelRepo.find({
      where: {
        model_type: PredictiveModelType.SPEND_PREDICTION,
        status: ModelStatus.DEPLOYED,
      },
    });

    for (const model of models) {
      this.eventEmitter.emit('spend.prediction.scheduled', {
        organizationId: model.organization_id,
        modelId: model.id,
      });
    }
  }

  private async handleHourlyAnomalyDetection(): Promise<void> {
    this.logger.log('Running hourly anomaly detection');

    const models = await this.modelRepo.find({
      where: {
        model_type: PredictiveModelType.ANOMALY_DETECTION,
        status: ModelStatus.DEPLOYED,
      },
    });

    for (const model of models) {
      this.eventEmitter.emit('anomaly.detection.scheduled', {
        organizationId: model.organization_id,
        modelId: model.id,
      });
    }
  }

  private async handleModelPerformanceTracking(): Promise<void> {
    this.logger.log('Running model performance tracking');

    const models = await this.modelRepo.find({
      where: {
        status: ModelStatus.DEPLOYED,
      },
    });

    for (const model of models) {
      this.eventEmitter.emit('model.performance.tracking', {
        organizationId: model.organization_id,
        modelId: model.id,
      });
    }
  }
}