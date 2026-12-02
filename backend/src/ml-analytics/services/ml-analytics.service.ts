// @ts-nocheck
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  MLModel,
  MLModelType,
  MLModelStatus,
  MLModelFramework,
  MLPrediction,
  MLTrainingJob,
  MLFeature,
  MLFeatureValue,
  MLAnomalyAlert,
} from '../entities/ml-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';

export interface TrainingDataQuery {
  entityType: string;
  entityIds?: string[];
  dateRange?: { start: Date; end: Date };
  filters?: Record<string, any>;
  limit?: number;
}

export interface PredictionRequest {
  modelId: string;
  entityType: string;
  entityId: string;
  features?: Record<string, any>;
  explain?: boolean;
}

export interface BatchPredictionRequest {
  modelId: string;
  entityType: string;
  entityIds: string[];
  features?: Record<string, Record<string, any>>;
}

export interface ModelPerformanceMetrics {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1Score?: number;
  mae?: number;
  mse?: number;
  rmse?: number;
  mape?: number;
  r2Score?: number;
  auc?: number;
  customMetrics?: Record<string, number>;
}

export interface DriftDetectionResult {
  hasDrift: boolean;
  driftScore: number;
  affectedFeatures: string[];
  recommendations: string[];
}

@Injectable()
export class MLAnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(MLAnalyticsService.name);
  private modelCache = new Map<string, MLModel>();
  private featureCache = new Map<string, MLFeature[]>();

  constructor(
    @InjectRepository(MLModel)
    private readonly modelRepo: Repository<MLModel>,
    @InjectRepository(MLPrediction)
    private readonly predictionRepo: Repository<MLPrediction>,
    @InjectRepository(MLTrainingJob)
    private readonly trainingJobRepo: Repository<MLTrainingJob>,
    @InjectRepository(MLFeature)
    private readonly featureRepo: Repository<MLFeature>,
    @InjectRepository(MLFeatureValue)
    private readonly featureValueRepo: Repository<MLFeatureValue>,
    @InjectRepository(MLAnomalyAlert)
    private readonly anomalyAlertRepo: Repository<MLAnomalyAlert>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    await this.warmUpModelCache();
  }

  private async warmUpModelCache() {
    const deployedModels = await this.modelRepo.find({
      where: { status: MLModelStatus.DEPLOYED },
    });
    for (const model of deployedModels) {
      this.modelCache.set(model.id, model);
    }
    this.logger.log(`Warmed up cache with ${deployedModels.length} deployed models`);
  }

  // ==================== MODEL MANAGEMENT ====================

  async createModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: MLModelType;
      framework: MLModelFramework;
      hyperparameters?: Record<string, any>;
      featureConfig?: Record<string, any>;
      trainingConfig?: Record<string, any>;
      isAutoRetrain?: boolean;
      retrainIntervalDays?: number;
    },
  ): Promise<MLModel> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });

    const model = this.modelRepo.create({
      ...data,
      organizationId,
      createdById: userId,
      status: MLModelStatus.DRAFT,
      version: '1.0.0',
    });

    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.create',
      entityType: 'ml_model',
      entityId: saved.id,
      metadata: { name: saved.name, type: saved.type, framework: saved.framework },
    });

    this.eventEmitter.emit('ml.model.created', { model: saved });
    return saved;
  }

  async getModel(modelId: string, organizationId: string): Promise<MLModel> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organizationId },
      relations: ['organization', 'createdBy'],
    });
    if (!model) throw new NotFoundException('ML Model not found');
    return model;
  }

  async listModels(
    organizationId: string,
    filters?: { type?: MLModelType; status?: MLModelStatus },
  ): Promise<MLModel[]> {
    const query = this.modelRepo.createQueryBuilder('model').where('model.organizationId = :organizationId', { organizationId });
    if (filters?.type) query.andWhere('model.type = :type', { type: filters.type });
    if (filters?.status) query.andWhere('model.status = :status', { status: filters.status });
    return query.orderBy('model.createdAt', 'DESC').getMany();
  }

  async updateModel(
    modelId: string,
    organizationId: string,
    userId: string,
    data: Partial<Pick<MLModel, 'name' | 'description' | 'hyperparameters' | 'featureConfig' | 'trainingConfig' | 'isAutoRetrain' | 'retrainIntervalDays'>>,
  ): Promise<MLModel> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status === MLModelStatus.DEPLOYED) {
      throw new BadRequestException('Cannot update deployed model. Create a new version instead.');
    }
    Object.assign(model, data);
    const saved = await this.modelRepo.save(model);
    this.modelCache.delete(modelId);
    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.update',
      entityType: 'ml_model',
      entityId: modelId,
      metadata: data,
    });
    return saved;
  }

  async deleteModel(modelId: string, organizationId: string, userId: string): Promise<void> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status === MLModelStatus.DEPLOYED) {
      throw new BadRequestException('Cannot delete deployed model. Deprecate it first.');
    }
    await this.modelRepo.remove(model);
    this.modelCache.delete(modelId);
    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.delete',
      entityType: 'ml_model',
      entityId: modelId,
    });
  }

  // ==================== TRAINING ====================

  async startTraining(
    modelId: string,
    organizationId: string,
    userId: string,
    trainingDataQuery: TrainingDataQuery,
    hyperparameters?: Record<string, any>,
  ): Promise<MLTrainingJob> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status === MLModelStatus.TRAINING) {
      throw new BadRequestException('Model is already training');
    }

    const job = this.trainingJobRepo.create({
      modelId,
      organizationId,
      triggeredById: userId,
      trainingDataConfig: trainingDataQuery,
      hyperparameters: hyperparameters || model.hyperparameters,
      status: 'pending',
    });

    await this.trainingJobRepo.save(job);

    model.status = MLModelStatus.TRAINING;
    await this.modelRepo.save(model);
    this.modelCache.delete(modelId);

    // Trigger async training
    this.executeTraining(job.id).catch((err) => {
      this.logger.error(`Training job ${job.id} failed:`, err);
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.train',
      entityType: 'ml_model',
      entityId: modelId,
      metadata: { jobId: job.id, trainingDataQuery },
    });

    return job;
  }

  private async executeTraining(jobId: string): Promise<void> {
    const job = await this.trainingJobRepo.findOne({
      where: { id: jobId },
      relations: ['model', 'organization'],
    });
    if (!job) return;

    try {
      job.status = 'running';
      job.startedAt = new Date();
      await this.trainingJobRepo.save(job);

      // Simulate training - in production, this would call Python ML service
      const { model, metrics, artifactPath } = await this.runTraining(job);

      job.status = 'completed';
      job.completedAt = new Date();
      job.durationSeconds = Math.floor((job.completedAt.getTime() - job.startedAt.getTime()) / 1000);
      job.metrics = metrics;
      await this.trainingJobRepo.save(job);

      model.status = MLModelStatus.TRAINED;
      model.metrics = metrics as Record<string, number>;
      model.modelArtifactPath = artifactPath;
      model.trainedAt = new Date();
      model.version = this.incrementVersion(model.version);
      await this.modelRepo.save(model);
      this.modelCache.set(model.id, model);

      this.eventEmitter.emit('ml.model.trained', { model, job, metrics });
      this.logger.log(`Model ${model.id} trained successfully with metrics:`, metrics);
    } catch (error) {
      job.status = 'failed';
      job.errorMessage = error.message;
      job.completedAt = new Date();
      if (job.startedAt) {
        job.durationSeconds = Math.floor((job.completedAt.getTime() - job.startedAt.getTime()) / 1000);
      }
      await this.trainingJobRepo.save(job);

      const model = await this.modelRepo.findOneBy({ id: job.modelId });
      if (model) {
        model.status = MLModelStatus.FAILED;
        await this.modelRepo.save(model);
        this.modelCache.delete(model.id);
      }

      this.eventEmitter.emit('ml.model.training_failed', { job, error: error.message });
      this.logger.error(`Training job ${jobId} failed:`, error);
    }
  }

  private async runTraining(job: MLTrainingJob): Promise<{ model: MLModel; metrics: ModelPerformanceMetrics; artifactPath: string }> {
    // This would integrate with Python ML service (via gRPC/REST)
    // For now, simulate training with mock metrics
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const model = job.model;
    const mockMetrics: ModelPerformanceMetrics = {
      accuracy: 0.85 + Math.random() * 0.1,
      precision: 0.82 + Math.random() * 0.1,
      recall: 0.8 + Math.random() * 0.1,
      f1Score: 0.81 + Math.random() * 0.1,
      mae: Math.random() * 0.2,
      mse: Math.random() * 0.1,
      rmse: Math.random() * 0.3,
      mape: Math.random() * 0.15,
      r2Score: 0.75 + Math.random() * 0.2,
      auc: 0.8 + Math.random() * 0.15,
    };

    const artifactPath = `/models/${model.organizationId}/${model.id}/v${model.version}/model.pkl`;

    return { model, metrics: mockMetrics, artifactPath };
  }

  private incrementVersion(version: string): string {
    const parts = version.split('.').map(Number);
    parts[2] = (parts[2] || 0) + 1;
    return parts.join('.');
  }

  async getTrainingJob(jobId: string, organizationId: string): Promise<MLTrainingJob> {
    const job = await this.trainingJobRepo.findOne({
      where: { id: jobId, organizationId },
      relations: ['model', 'triggeredBy'],
    });
    if (!job) throw new NotFoundException('Training job not found');
    return job;
  }

  async listTrainingJobs(
    organizationId: string,
    modelId?: string,
    status?: string,
  ): Promise<MLTrainingJob[]> {
    const query = this.trainingJobRepo.createQueryBuilder('job').where('job.organizationId = :organizationId', { organizationId });
    if (modelId) query.andWhere('job.modelId = :modelId', { modelId });
    if (status) query.andWhere('job.status = :status', { status });
    return query.orderBy('job.createdAt', 'DESC').getMany();
  }

  // ==================== DEPLOYMENT ====================

  async deployModel(modelId: string, organizationId: string, userId: string): Promise<MLModel> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status !== MLModelStatus.TRAINED) {
      throw new BadRequestException('Only trained models can be deployed');
    }
    if (!model.modelArtifactPath) {
      throw new BadRequestException('Model artifact not found');
    }

    // Validate model artifact exists and is loadable
    await this.validateModelArtifact(model);

    model.status = MLModelStatus.DEPLOYED;
    model.deployedAt = new Date();
    if (model.isAutoRetrain && model.retrainIntervalDays) {
      model.nextRetrainAt = new Date(Date.now() + model.retrainIntervalDays * 24 * 60 * 60 * 1000);
    }
    const saved = await this.modelRepo.save(model);
    this.modelCache.set(model.id, saved);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.deploy',
      entityType: 'ml_model',
      entityId: modelId,
      metadata: { version: model.version },
    });

    this.eventEmitter.emit('ml.model.deployed', { model: saved });
    return saved;
  }

  async deprecateModel(modelId: string, organizationId: string, userId: string): Promise<MLModel> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status !== MLModelStatus.DEPLOYED) {
      throw new BadRequestException('Only deployed models can be deprecated');
    }
    model.status = MLModelStatus.DEPRECATED;
    const saved = await this.modelRepo.save(model);
    this.modelCache.delete(modelId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_model.deprecate',
      entityType: 'ml_model',
      entityId: modelId,
    });

    return saved;
  }

  private async validateModelArtifact(model: MLModel): Promise<void> {
    // In production, verify model file exists and can be loaded
    this.logger.debug(`Validating model artifact: ${model.modelArtifactPath}`);
  }

  // ==================== PREDICTION ====================

  async predict(request: PredictionRequest, organizationId: string): Promise<MLPrediction> {
    const model = await this.getDeployedModel(request.modelId, organizationId);
    const features = request.features || (await this.extractFeatures(request.entityType, request.entityId, organizationId));

    const prediction = await this.runInference(model, features, request.explain);
    const saved = await this.savePrediction(model, request.entityType, request.entityId, features, prediction, organizationId);

    model.predictionCount++;
    model.lastPredictedAt = new Date();
    await this.modelRepo.save(model);
    this.modelCache.set(model.id, model);

    // Check for anomalies if this is an anomaly detection model
    if (model.type === MLModelType.ANOMALY_DETECTION) {
      await this.checkAndCreateAnomalyAlert(model, saved, organizationId);
    }

    return saved;
  }

  async batchPredict(request: BatchPredictionRequest, organizationId: string): Promise<MLPrediction[]> {
    const model = await this.getDeployedModel(request.modelId, organizationId);
    const predictions: MLPrediction[] = [];

    for (const entityId of request.entityIds) {
      const features = request.features?.[entityId] || (await this.extractFeatures(request.entityType, entityId, organizationId));
      const prediction = await this.runInference(model, features, false);
      const saved = await this.savePrediction(model, request.entityType, entityId, features, prediction, organizationId);
      predictions.push(saved);
    }

    model.predictionCount += request.entityIds.length;
    model.lastPredictedAt = new Date();
    await this.modelRepo.save(model);
    this.modelCache.set(model.id, model);

    return predictions;
  }

  private async getDeployedModel(modelId: string, organizationId: string): Promise<MLModel> {
    let model = this.modelCache.get(modelId);
    if (!model) {
      model = await this.modelRepo.findOne({
        where: { id: modelId, organizationId, status: MLModelStatus.DEPLOYED },
      });
      if (!model) throw new NotFoundException('Deployed model not found');
      this.modelCache.set(modelId, model);
    }
    return model;
  }

  private async runInference(
    model: MLModel,
    features: Record<string, any>,
    explain?: boolean,
  ): Promise<{ prediction: Record<string, any>; confidence: number; explanation?: Record<string, any> }> {
    // In production, call Python ML inference service
    // Simulate inference
    await new Promise((resolve) => setTimeout(resolve, 50));

    const mockPrediction = this.generateMockPrediction(model.type, features);
    const confidence = 0.7 + Math.random() * 0.25;
    const explanation = explain ? this.generateExplanation(model, features, mockPrediction) : undefined;

    return { prediction: mockPrediction, confidence, explanation };
  }

  private generateMockPrediction(type: MLModelType, features: Record<string, any>): Record<string, any> {
    switch (type) {
      case MLModelType.DEMAND_FORECASTING:
        return { predictedDemand: Math.floor(Math.random() * 1000) + 100, trend: 'increasing', seasonality: 'high' };
      case MLModelType.ANOMALY_DETECTION:
        return { isAnomaly: Math.random() > 0.95, anomalyScore: Math.random() };
      case MLModelType.PRICE_OPTIMIZATION:
        return { optimalPrice: Math.round((50 + Math.random() * 200) * 100) / 100, expectedVolume: Math.floor(Math.random() * 500) };
      case MLModelType.CUSTOMER_CHURN:
        return { churnProbability: Math.random(), riskLevel: Math.random() > 0.7 ? 'high' : Math.random() > 0.4 ? 'medium' : 'low' };
      case MLModelType.RECOMMENDATION:
        return { recommendations: Array.from({ length: 5 }, (_, i) => ({ itemId: `item_${i}`, score: Math.random() })) };
      case MLModelType.SPEND_CLASSIFICATION:
        return { category: ['direct', 'indirect', 'mro', 'capex'][Math.floor(Math.random() * 4)], confidence: Math.random() };
      case MLModelType.SUPPLIER_RISK:
        return { riskScore: Math.random(), riskFactors: ['financial', 'operational', 'compliance'].slice(0, Math.floor(Math.random() * 3) + 1) };
      case MLModelType.INVENTORY_OPTIMIZATION:
        return { optimalStockLevel: Math.floor(Math.random() * 1000), reorderPoint: Math.floor(Math.random() * 200), safetyStock: Math.floor(Math.random() * 100) };
      case MLModelType.CASH_FLOW_PREDICTION:
        return { predictedInflow: Math.random() * 100000, predictedOutflow: Math.random() * 80000, netFlow: Math.random() * 20000 };
      case MLModelType.FRAUD_DETECTION:
        return { isFraud: Math.random() > 0.99, fraudScore: Math.random(), riskIndicators: [] };
      case MLModelType.LEAD_SCORING:
        return { score: Math.floor(Math.random() * 100), grade: ['A', 'B', 'C', 'D'][Math.floor(Math.random() * 4)] };
      case MLModelType.CONTRACT_RISK:
        return { riskScore: Math.random(), riskyClauses: ['liability', 'termination', 'indemnification'].slice(0, Math.floor(Math.random() * 3)) };
      default:
        return { result: Math.random() };
    }
  }

  private generateExplanation(
    model: MLModel,
    features: Record<string, any>,
    prediction: Record<string, any>,
  ): Record<string, any> {
    // SHAP-like explanations
    const featureImportance = model.featureImportance || {};
    return {
      method: 'shap',
      baseValue: 0.5,
      contributions: Object.entries(features).map(([key, value]) => ({
        feature: key,
        value,
        contribution: featureImportance[key] ? featureImportance[key] * (Math.random() - 0.5) : Math.random() * 0.1,
      })),
    };
  }

  private async extractFeatures(entityType: string, entityId: string, organizationId: string): Promise<Record<string, any>> {
    const featureValues = await this.featureValueRepo.find({
      where: { organizationId, entityType, entityId },
      relations: ['feature'],
    });
    const features: Record<string, any> = {};
    for (const fv of featureValues) {
      features[fv.feature.name] = fv.value;
    }
    return features;
  }

  private async savePrediction(
    model: MLModel,
    entityType: string,
    entityId: string,
    inputFeatures: Record<string, any>,
    result: { prediction: Record<string, any>; confidence: number; explanation?: Record<string, any> },
    organizationId: string,
  ): Promise<MLPrediction> {
    const prediction = this.predictionRepo.create({
      modelId: model.id,
      organizationId,
      entityType,
      entityId,
      inputFeatures,
      prediction: result.prediction,
      explanation: result.explanation,
      confidence: result.confidence,
    });
    return this.predictionRepo.save(prediction);
  }

  // ==================== ANOMALY DETECTION ====================

  private async checkAndCreateAnomalyAlert(
    model: MLModel,
    prediction: MLPrediction,
    organizationId: string,
  ): Promise<void> {
    const anomalyScore = prediction.prediction.anomalyScore;
    const threshold = model.trainingConfig?.anomalyThreshold || 0.8;

    if (anomalyScore && anomalyScore > threshold) {
      const severity = anomalyScore > 0.95 ? 'critical' : anomalyScore > 0.9 ? 'high' : 'medium';

      const alert = this.anomalyAlertRepo.create({
        modelId: model.id,
        organizationId,
        entityType: prediction.entityType,
        entityId: prediction.entityId,
        anomalyDetails: prediction.prediction,
        anomalyScore,
        threshold,
        severity,
        status: 'open',
      });

      await this.anomalyAlertRepo.save(alert);

      // Notify relevant users
      await this.notificationsService.createNotification({
        organizationId,
        type: 'anomaly_detected',
        title: `Anomaly Detected: ${prediction.entityType} ${prediction.entityId}`,
        message: `Anomaly score ${anomalyScore.toFixed(2)} exceeds threshold ${threshold}`,
        severity,
        metadata: { alertId: alert.id, modelId: model.id, entityType: prediction.entityType, entityId: prediction.entityId },
      });

      this.eventEmitter.emit('ml.anomaly_detected', { alert, model, prediction });
    }
  }

  async getAnomalyAlerts(
    organizationId: string,
    filters?: { status?: string; severity?: string; modelId?: string; entityType?: string; entityId?: string },
  ): Promise<MLAnomalyAlert[]> {
    const query = this.anomalyAlertRepo.createQueryBuilder('alert').where('alert.organizationId = :organizationId', { organizationId });
    if (filters?.status) query.andWhere('alert.status = :status', { status: filters.status });
    if (filters?.severity) query.andWhere('alert.severity = :severity', { severity: filters.severity });
    if (filters?.modelId) query.andWhere('alert.modelId = :modelId', { modelId: filters.modelId });
    if (filters?.entityType) query.andWhere('alert.entityType = :entityType', { entityType: filters.entityType });
    if (filters?.entityId) query.andWhere('alert.entityId = :entityId', { entityId: filters.entityId });
    return query.orderBy('alert.createdAt', 'DESC').limit(100).getMany();
  }

  async resolveAnomalyAlert(
    alertId: string,
    organizationId: string,
    userId: string,
    resolutionNotes: string,
    status: 'resolved' | 'false_positive' | 'suppressed' = 'resolved',
  ): Promise<MLAnomalyAlert> {
    const alert = await this.anomalyAlertRepo.findOne({ where: { id: alertId, organizationId } });
    if (!alert) throw new NotFoundException('Anomaly alert not found');

    alert.status = status;
    alert.resolutionNotes = resolutionNotes;
    alert.resolvedAt = new Date();
    await this.anomalyAlertRepo.save(alert);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'ml_anomaly.resolve',
      entityType: 'ml_anomaly_alert',
      entityId: alertId,
      metadata: { status, resolutionNotes },
    });

    return alert;
  }

  // ==================== DRIFT DETECTION ====================

  async detectDrift(modelId: string, organizationId: string): Promise<DriftDetectionResult> {
    const model = await this.getModel(modelId, organizationId);
    if (model.status !== MLModelStatus.DEPLOYED) {
      throw new BadRequestException('Only deployed models can be checked for drift');
    }

    // Compare recent prediction distributions with training distributions
    const recentPredictions = await this.predictionRepo.find({
      where: { modelId, organizationId, createdAt: MoreThan(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) },
      order: { createdAt: 'DESC' },
      take: 1000,
    });

    if (recentPredictions.length < 50) {
      return { hasDrift: false, driftScore: 0, affectedFeatures: [], recommendations: ['Insufficient data for drift detection'] };
    }

    // Simulate drift detection - in production, use statistical tests (KS test, PSI, etc.)
    const driftScore = Math.random() * 0.5;
    const hasDrift = driftScore > 0.3;
    const affectedFeatures = hasDrift ? Object.keys(model.featureImportance || {}).slice(0, 3) : [];

    const result: DriftDetectionResult = {
      hasDrift,
      driftScore,
      affectedFeatures,
      recommendations: hasDrift
        ? ['Consider retraining the model', 'Review feature engineering pipeline', 'Check for data quality issues']
        : ['Model is stable', 'Continue monitoring'],
    };

    // Update model drift metrics
    model.driftMetrics = { ...model.driftMetrics, lastCheck: Date.now(), driftScore, hasDrift: Number(hasDrift) };
    await this.modelRepo.save(model);

    if (hasDrift) {
      await this.notificationsService.createNotification({
        userId: model.createdById,
        type: 'model_drift_detected',
        title: `Model Drift Detected: ${model.name}`,
        message: `Drift score: ${driftScore.toFixed(2)}. Affected features: ${affectedFeatures.join(', ')}`,
        severity: 'medium',
        metadata: { modelId, driftScore, affectedFeatures },
      });
    }

    return result;
  }

  // ==================== FEATURE MANAGEMENT ====================

  async createFeature(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      entityType: string;
      featureGroup?: string;
      dataType: string;
      description?: string;
      transformation?: Record<string, any>;
      validationRules?: Record<string, any>;
    },
  ): Promise<MLFeature> {
    const feature = this.featureRepo.create({
      ...data,
      organizationId,
    });
    const saved = await this.featureRepo.save(feature);
    this.invalidateFeatureCache(organizationId, data.entityType);
    return saved;
  }

  async getFeatures(organizationId: string, entityType?: string): Promise<MLFeature[]> {
    const cacheKey = `${organizationId}:${entityType || 'all'}`;
    if (this.featureCache.has(cacheKey)) {
      return this.featureCache.get(cacheKey)!;
    }

    const query = this.featureRepo.createQueryBuilder('feature').where('feature.organizationId = :organizationId', { organizationId });
    if (entityType) query.andWhere('feature.entityType = :entityType', { entityType });
    query.andWhere('feature.isActive = :isActive', { isActive: true });
    const features = await query.getMany();

    this.featureCache.set(cacheKey, features);
    return features;
  }

  async computeFeatureValues(
    organizationId: string,
    entityType: string,
    entityIds: string[],
    featureNames?: string[],
  ): Promise<MLFeatureValue[]> {
    const features = await this.getFeatures(organizationId, entityType);
    const targetFeatures = featureNames ? features.filter((f) => featureNames.includes(f.name)) : features;

    const results: MLFeatureValue[] = [];
    for (const entityId of entityIds) {
      for (const feature of targetFeatures) {
        const value = await this.computeSingleFeature(feature, entityId, organizationId);
        const fv = this.featureValueRepo.create({
          featureId: feature.id,
          organizationId,
          entityType,
          entityId,
          value,
          validFrom: new Date(),
        });
        results.push(fv);
      }
    }

    return this.featureValueRepo.save(results);
  }

  private async computeSingleFeature(
    feature: MLFeature,
    entityId: string,
    organizationId: string,
  ): Promise<Record<string, any>> {
    // In production, execute feature transformation logic
    // This would query relevant tables and apply transformations
    return { computed: true, value: Math.random() * 100, timestamp: new Date().toISOString() };
  }

  private invalidateFeatureCache(organizationId: string, entityType?: string): void {
    const keysToDelete = Array.from(this.featureCache.keys()).filter((k) => k.startsWith(`${organizationId}:`));
    for (const key of keysToDelete) {
      this.featureCache.delete(key);
    }
  }

  // ==================== AUTO RETRAIN ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async checkAutoRetrain(): Promise<void> {
    const models = await this.modelRepo.find({
      where: { isAutoRetrain: true, status: MLModelStatus.DEPLOYED },
    });

    for (const model of models) {
      if (model.nextRetrainAt && model.nextRetrainAt <= new Date()) {
        this.logger.log(`Auto-retrain triggered for model ${model.id}`);
        try {
          await this.startTraining(model.id, model.organizationId, model.createdById, {
            entityType: model.featureConfig?.entityType || 'unknown',
            dateRange: { start: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), end: new Date() },
          });
        } catch (error) {
          this.logger.error(`Auto-retrain failed for model ${model.id}:`, error);
        }
      }
    }
  }

  // ==================== MODEL PERFORMANCE MONITORING ====================

  async getModelPerformance(modelId: string, organizationId: string, days = 30): Promise<{
    predictionsCount: number;
    averageConfidence: number;
    accuracy?: number;
    driftHistory: Array<{ date: Date; driftScore: number; hasDrift: boolean }>;
    predictionDistribution: Record<string, number>;
  }> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const predictions = await this.predictionRepo.find({
      where: { modelId, organizationId, createdAt: MoreThan(since) },
    });

    const model = await this.getModel(modelId, organizationId);
    const predictionsWithActual = predictions.filter((p) => p.isActualKnown);
    const accuracy = predictionsWithActual.length > 0
      ? predictionsWithActual.reduce((sum, p) => sum + (p.accuracy || 0), 0) / predictionsWithActual.length
      : undefined;

    const avgConfidence = predictions.length > 0
      ? predictions.reduce((sum, p) => sum + (p.confidence || 0), 0) / predictions.length
      : 0;

    // Drift history from model.driftMetrics
    const driftHistory = model.driftMetrics?.history || [];

    // Prediction distribution
    const distribution: Record<string, number> = {};
    for (const p of predictions) {
      const key = JSON.stringify(p.prediction);
      distribution[key] = (distribution[key] || 0) + 1;
    }

    return {
      predictionsCount: predictions.length,
      averageConfidence: avgConfidence,
      accuracy,
      driftHistory,
      predictionDistribution: distribution,
    };
  }
}