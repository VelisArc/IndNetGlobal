import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Not } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { AutoMLExperiment } from '../entities/automl-experiment.entity';
import { AutoMLTrial, AutoMLTrialStatus } from '../entities/automl-trial.entity';
import { AutoMLModel, AutoMLModelStatus, AutoMLModelStage } from '../entities/automl-model.entity';
import {
  AutoMLTaskType,
  AutoMLStatus,
  AutoMLFramework,
  AutoMLMetric,
} from '../entities/automl-experiment.entity';
import { CreateAutoMLExperimentDto } from '../dto/create-automl-experiment.dto';
import { UpdateAutoMLExperimentDto } from '../dto/update-automl-experiment.dto';
import { PromoteModelDto, DeployModelDto, ModelExplainabilityRequestDto } from '../dto/automl-model.dto';
import { Organization } from '../../iam/entities/organization.entity';

interface TrialResult {
  hyperparameters: Record<string, any>;
  metrics: Record<string, number>;
  modelArtifactPath: string;
  preprocessingArtifactPath: string;
  featureImportance: Record<string, number>;
  trainingTime: number;
}

@Injectable()
export class AutoMLService {
  private readonly logger = new Logger(AutoMLService.name);

  constructor(
    @InjectRepository(AutoMLExperiment)
    private readonly experimentRepository: Repository<AutoMLExperiment>,
    @InjectRepository(AutoMLTrial)
    private readonly trialRepository: Repository<AutoMLTrial>,
    @InjectRepository(AutoMLModel)
    private readonly modelRepository: Repository<AutoMLModel>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createExperiment(
    dto: CreateAutoMLExperimentDto,
    organizationId: string,
    userId: string,
  ): Promise<AutoMLExperiment> {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const experiment = this.experimentRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
      status: AutoMLStatus.PENDING,
      searchSpace: dto.searchSpace || this.getDefaultSearchSpace(dto.taskType),
      featureEngineeringConfig: dto.featureEngineeringConfig || this.getDefaultFeatureEngineeringConfig(),
      modelSelectionConfig: dto.modelSelectionConfig || this.getDefaultModelSelectionConfig(),
      hyperparameterConfig: dto.hyperparameterConfig || this.getDefaultHyperparameterConfig(),
      resourceConstraints: dto.resourceConstraints || this.getDefaultResourceConstraints(),
      datasetConfig: dto.datasetConfig || {},
      trainTestSplit: dto.trainTestSplit || { testSize: 20, validationSize: 10, stratify: true },
      crossValidationConfig: dto.crossValidationConfig || { nFolds: 5, stratified: true },
    });

    const saved = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('automl.experiment.created', {
      experimentId: saved.id,
      organizationId,
      taskType: saved.taskType,
    });

    return saved;
  }

  async startExperiment(experimentId: string, userId: string): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
      relations: ['organization'],
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (experiment.status !== AutoMLStatus.PENDING && experiment.status !== AutoMLStatus.PAUSED) {
      throw new BadRequestException(`Cannot start experiment in status: ${experiment.status}`);
    }

    experiment.status = AutoMLStatus.RUNNING;
    experiment.startedAt = new Date();
    experiment.updatedBy = userId;
    await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('automl.experiment.started', {
      experimentId,
      organizationId: experiment.organizationId,
    });

    this.runExperimentAsync(experimentId);

    return experiment;
  }

  async pauseExperiment(experimentId: string, userId: string): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (experiment.status !== AutoMLStatus.RUNNING) {
      throw new BadRequestException(`Cannot pause experiment in status: ${experiment.status}`);
    }

    experiment.status = AutoMLStatus.PAUSED;
    experiment.updatedBy = userId;
    await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('automl.experiment.paused', { experimentId });

    return experiment;
  }

  async cancelExperiment(experimentId: string, userId: string): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (experiment.status === AutoMLStatus.COMPLETED || experiment.status === AutoMLStatus.CANCELLED) {
      throw new BadRequestException(`Cannot cancel experiment in status: ${experiment.status}`);
    }

    experiment.status = AutoMLStatus.CANCELLED;
    experiment.completedAt = new Date();
    experiment.updatedBy = userId;
    await this.experimentRepository.save(experiment);

    await this.trialRepository.update(
      { experimentId, status: In([AutoMLTrialStatus.PENDING, AutoMLTrialStatus.RUNNING]) },
      { status: AutoMLTrialStatus.CANCELLED },
    );

    this.eventEmitter.emit('automl.experiment.cancelled', { experimentId });

    return experiment;
  }

  async getExperiment(experimentId: string): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
      relations: ['organization', 'trials', 'models'],
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    return experiment;
  }

  async listExperiments(
    organizationId: string,
    filters: {
      status?: AutoMLStatus;
      taskType?: AutoMLTaskType;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AutoMLExperiment[]; total: number }> {
    const { status, taskType, page = 1, limit = 20 } = filters;

    const query = this.experimentRepository
      .createQueryBuilder('exp')
      .where('exp.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('exp.organization', 'org')
      .orderBy('exp.createdAt', 'DESC');

    if (status) {
      query.andWhere('exp.status = :status', { status });
    }

    if (taskType) {
      query.andWhere('exp.taskType = :taskType', { taskType });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  async updateExperiment(
    experimentId: string,
    dto: UpdateAutoMLExperimentDto,
    userId: string,
  ): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    Object.assign(experiment, dto, { updatedBy: userId });
    return this.experimentRepository.save(experiment);
  }

  async deleteExperiment(experimentId: string): Promise<void> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (experiment.status === AutoMLStatus.RUNNING) {
      throw new BadRequestException('Cannot delete running experiment');
    }

    await this.experimentRepository.remove(experiment);
  }

  async getTrial(trialId: string): Promise<AutoMLTrial> {
    const trial = await this.trialRepository.findOne({
      where: { id: trialId },
      relations: ['experiment'],
    });

    if (!trial) {
      throw new NotFoundException('Trial not found');
    }

    return trial;
  }

  async listTrials(
    experimentId: string,
    filters: {
      status?: AutoMLTrialStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AutoMLTrial[]; total: number }> {
    const { status, page = 1, limit = 50 } = filters;

    const query = this.trialRepository
      .createQueryBuilder('trial')
      .where('trial.experimentId = :experimentId', { experimentId })
      .orderBy('trial.trialNumber', 'ASC');

    if (status) {
      query.andWhere('trial.status = :status', { status });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  async getBestTrial(experimentId: string): Promise<AutoMLTrial | null> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (!experiment.bestTrial) {
      return null;
    }

    return this.trialRepository.findOne({
      where: { id: experiment.bestTrial['id'] },
    });
  }

  async getLeaderboard(experimentId: string): Promise<any[]> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    return experiment.leaderboard || [];
  }

  async createModelFromTrial(
    experimentId: string,
    trialId: string,
    name: string,
    version: string,
    userId: string,
  ): Promise<AutoMLModel> {
    const trial = await this.getTrial(trialId);

    if (trial.experimentId !== experimentId) {
      throw new BadRequestException('Trial does not belong to experiment');
    }

    if (trial.status !== AutoMLTrialStatus.COMPLETED) {
      throw new BadRequestException('Trial is not completed');
    }

    const experiment = await this.getExperiment(experimentId);

    const model = this.modelRepository.create({
      experimentId,
      name,
      version,
      status: AutoMLModelStatus.TRAINED,
      stage: AutoMLModelStage.DEVELOPMENT,
      hyperparameters: trial.hyperparameters,
      featureEngineeringPipeline: trial.featureEngineeringPipeline,
      modelArchitecture: trial.modelArchitecture,
      trainingMetrics: trial.metrics,
      featureImportance: trial.featureImportance || {},
      modelArtifactPath: trial.artifacts?.modelPath,
      preprocessingArtifactPath: trial.artifacts?.preprocessingPath,
      framework: trial.modelArchitecture?.framework,
      frameworkVersion: trial.modelArchitecture?.frameworkVersion,
      dependencies: trial.modelArchitecture?.dependencies,
      organizationId: experiment.organizationId,
      createdBy: userId,
      isChampion: false,
    });

    const saved = await this.modelRepository.save(model);

    this.eventEmitter.emit('automl.model.created', {
      modelId: saved.id,
      experimentId,
      trialId,
    });

    return saved;
  }

  async promoteModel(modelId: string, dto: PromoteModelDto, userId: string): Promise<AutoMLModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    if (model.status !== AutoMLModelStatus.TRAINED && model.status !== AutoMLModelStatus.DEPLOYED) {
      throw new BadRequestException(`Cannot promote model in status: ${model.status}`);
    }

    if (dto.targetStage === AutoMLModelStage.PRODUCTION) {
      await this.modelRepository.update(
        {
          experimentId: model.experimentId,
          stage: AutoMLModelStage.PRODUCTION,
          id: Not(model.id),
        },
        { stage: AutoMLModelStage.STAGING },
      );
    }

    model.stage = dto.targetStage;
    model.promotedBy = dto.promotedBy || userId;
    model.promotedAt = new Date();
    model.abTestConfig = dto.abTestConfig;
    model.updatedBy = userId;

    return this.modelRepository.save(model);
  }

  async deployModel(modelId: string, dto: DeployModelDto, userId: string): Promise<AutoMLModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    if (model.status === AutoMLModelStatus.FAILED) {
      throw new BadRequestException('Cannot deploy failed model');
    }

    model.status = AutoMLModelStatus.DEPLOYED;
    model.deployedBy = dto.deployedBy || userId;
    model.deployedAt = new Date();
    model.monitoringConfig = dto.monitoringConfig;
    model.updatedBy = userId;

    const saved = await this.modelRepository.save(model);

    this.eventEmitter.emit('automl.model.deployed', {
      modelId: saved.id,
      experimentId: model.experimentId,
      stage: model.stage,
    });

    return saved;
  }

  async getModel(modelId: string): Promise<AutoMLModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
      relations: ['experiment', 'organization'],
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    return model;
  }

  async listModels(
    organizationId: string,
    filters: {
      status?: AutoMLModelStatus;
      stage?: AutoMLModelStage;
      experimentId?: string;
      isChampion?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AutoMLModel[]; total: number }> {
    const { status, stage, experimentId, isChampion, page = 1, limit = 20 } = filters;

    const query = this.modelRepository
      .createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('model.experiment', 'exp')
      .leftJoinAndSelect('model.organization', 'org')
      .orderBy('model.createdAt', 'DESC');

    if (status) {
      query.andWhere('model.status = :status', { status });
    }

    if (stage) {
      query.andWhere('model.stage = :stage', { stage });
    }

    if (experimentId) {
      query.andWhere('model.experimentId = :experimentId', { experimentId });
    }

    if (isChampion !== undefined) {
      query.andWhere('model.isChampion = :isChampion', { isChampion });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total };
  }

  async generateExplainabilityReport(dto: ModelExplainabilityRequestDto): Promise<any> {
    const model = await this.getModel(dto.modelId);

    const methods = dto.methods || ['shap', 'permutation'];

    const report = {
      modelId: model.id,
      modelName: model.name,
      methods: {},
      generatedAt: new Date(),
    };

    for (const method of methods) {
      report.methods[method] = await this.runExplainabilityMethod(model, method, dto.datasetSample);
    }

    model.explainabilityReport = report;
    await this.modelRepository.save(model);

    return report;
  }

  async compareModels(modelIds: string[]): Promise<any> {
    const models = await this.modelRepository.findBy({ id: In(modelIds) });

    if (models.length !== modelIds.length) {
      throw new NotFoundException('One or more models not found');
    }

    const comparison = {
      models: models.map((m) => ({
        id: m.id,
        name: m.name,
        version: m.version,
        stage: m.stage,
        metrics: {
          training: m.trainingMetrics,
          validation: m.validationMetrics,
          test: m.testMetrics,
        },
        featureImportance: m.featureImportance,
        modelSize: m.modelSize,
        inferenceLatency: m.inferenceLatency,
      })),
      bestModel: this.selectBestModel(models),
      comparedAt: new Date(),
    };

    return comparison;
  }

  async archiveModel(modelId: string, userId: string): Promise<AutoMLModel> {
    const model = await this.getModel(modelId);

    model.status = AutoMLModelStatus.ARCHIVED;
    model.updatedBy = userId;

    return this.modelRepository.save(model);
  }

  async getExperimentStats(organizationId: string): Promise<any> {
    const experiments = await this.experimentRepository
      .createQueryBuilder('exp')
      .where('exp.organizationId = :organizationId', { organizationId })
      .getMany();

    const totalExperiments = experiments.length;
    const runningExperiments = experiments.filter((e) => e.status === AutoMLStatus.RUNNING).length;
    const completedExperiments = experiments.filter((e) => e.status === AutoMLStatus.COMPLETED).length;
    const failedExperiments = experiments.filter((e) => e.status === AutoMLStatus.FAILED).length;

    const totalTrials = await this.trialRepository
      .createQueryBuilder('trial')
      .innerJoin('trial.experiment', 'exp')
      .where('exp.organizationId = :organizationId', { organizationId })
      .getCount();

    const totalModels = await this.modelRepository.count({
      where: { organizationId },
    });

    const deployedModels = await this.modelRepository.count({
      where: { organizationId, stage: AutoMLModelStage.PRODUCTION },
    });

    return {
      totalExperiments,
      runningExperiments,
      completedExperiments,
      failedExperiments,
      totalTrials,
      totalModels,
      deployedModels,
      successRate: totalExperiments > 0 ? (completedExperiments / totalExperiments) * 100 : 0,
    };
  }

  private async runExperimentAsync(experimentId: string): Promise<void> {
    try {
      const experiment = await this.getExperiment(experimentId);

      this.logger.log(`Starting AutoML experiment: ${experimentId}`);

      const nTrials = experiment.maxTrials;
      const maxConcurrent = experiment.maxConcurrentTrials;

      for (let i = 0; i < nTrials; i += maxConcurrent) {
        const experiment = await this.getExperiment(experimentId);
        if (experiment.status !== AutoMLStatus.RUNNING) {
          break;
        }

        const batchSize = Math.min(maxConcurrent, nTrials - i);
        const trialPromises = [];

        for (let j = 0; j < batchSize; j++) {
          const trialNumber = i + j + 1;
          trialPromises.push(this.runTrial(experiment, trialNumber));
        }

        await Promise.all(trialPromises);

        await this.updateLeaderboard(experimentId);
      }

      const finalExperiment = await this.getExperiment(experimentId);
      if (finalExperiment.status === AutoMLStatus.RUNNING) {
        finalExperiment.status = AutoMLStatus.COMPLETED;
        finalExperiment.completedAt = new Date();
        await this.experimentRepository.save(finalExperiment);

        this.eventEmitter.emit('automl.experiment.completed', {
          experimentId,
          bestTrial: finalExperiment.bestTrial,
        });
      }
    } catch (error) {
      this.logger.error(`AutoML experiment failed: ${experimentId}`, error);

      const experiment = await this.experimentRepository.findOne({
        where: { id: experimentId },
      });

      if (experiment) {
        experiment.status = AutoMLStatus.FAILED;
        experiment.errorMessage = error.message;
        experiment.completedAt = new Date();
        await this.experimentRepository.save(experiment);

        this.eventEmitter.emit('automl.experiment.failed', {
          experimentId,
          error: error.message,
        });
      }
    }
  }

  private async runTrial(experiment: AutoMLExperiment, trialNumber: number): Promise<void> {
    const trial = this.trialRepository.create({
      experimentId: experiment.id,
      trialNumber,
      status: AutoMLTrialStatus.RUNNING,
      startedAt: new Date(),
    });

    await this.trialRepository.save(trial);

    try {
      const result = await this.executeTrial(experiment, trialNumber);

      trial.status = AutoMLTrialStatus.COMPLETED;
      trial.hyperparameters = result.hyperparameters;
      trial.metrics = result.metrics;
      trial.primaryMetricValue = result.metrics[experiment.optimizationMetric];
      trial.modelArchitecture = result.modelArtifactPath ? { framework: 'custom' } : {};
      trial.artifacts = {
        modelPath: result.modelArtifactPath,
        preprocessingPath: result.preprocessingArtifactPath,
      };
      trial.featureImportance = result.featureImportance;
      trial.completedAt = new Date();
      trial.durationSeconds = Math.floor(
        (trial.completedAt.getTime() - trial.startedAt!.getTime()) / 1000,
      );

      await this.trialRepository.save(trial);
    } catch (error) {
      trial.status = AutoMLTrialStatus.FAILED;
      trial.errorMessage = error.message;
      trial.completedAt = new Date();
      trial.durationSeconds = Math.floor(
        (trial.completedAt.getTime() - trial.startedAt!.getTime()) / 1000,
      );
      await this.trialRepository.save(trial);
    }
  }

  private async executeTrial(experiment: AutoMLExperiment, trialNumber: number): Promise<TrialResult> {
    await new Promise((resolve) => setTimeout(resolve, 100));

    const hyperparameters = this.sampleHyperparameters(experiment.taskType);
    const metrics = this.generateMockMetrics(experiment.taskType, experiment.optimizationMetric);

    return {
      hyperparameters,
      metrics,
      modelArtifactPath: `/models/${experiment.id}/trial_${trialNumber}/model.pkl`,
      preprocessingArtifactPath: `/models/${experiment.id}/trial_${trialNumber}/preprocessor.pkl`,
      featureImportance: this.generateFeatureImportance(),
      trainingTime: Math.random() * 300 + 60,
    };
  }

  private sampleHyperparameters(taskType: AutoMLTaskType): Record<string, any> {
    const baseParams = {
      randomState: Math.floor(Math.random() * 10000),
    };

    switch (taskType) {
      case AutoMLTaskType.CLASSIFICATION:
      case AutoMLTaskType.NLP_CLASSIFICATION:
        return {
          ...baseParams,
          algorithm: ['random_forest', 'xgboost', 'lightgbm', 'catboost', 'logistic_regression'][
            Math.floor(Math.random() * 5)
          ],
          n_estimators: Math.floor(Math.random() * 500) + 100,
          max_depth: Math.floor(Math.random() * 20) + 3,
          learning_rate: Math.random() * 0.3 + 0.01,
          subsample: Math.random() * 0.3 + 0.7,
        };
      case AutoMLTaskType.REGRESSION:
        return {
          ...baseParams,
          algorithm: ['random_forest', 'xgboost', 'lightgbm', 'catboost', 'linear_regression'][
            Math.floor(Math.random() * 5)
          ],
          n_estimators: Math.floor(Math.random() * 500) + 100,
          max_depth: Math.floor(Math.random() * 20) + 3,
          learning_rate: Math.random() * 0.3 + 0.01,
        };
      case AutoMLTaskType.TIME_SERIES_FORECASTING:
        return {
          ...baseParams,
          algorithm: ['prophet', 'arima', 'ets', 'lstm', 'transformer'][
            Math.floor(Math.random() * 5)
          ],
          seasonality_mode: ['additive', 'multiplicative'][Math.floor(Math.random() * 2)],
        };
      default:
        return baseParams;
    }
  }

  private generateMockMetrics(taskType: AutoMLTaskType, primaryMetric: AutoMLMetric): Record<string, number> {
    const metrics: Record<string, number> = {};

    const primaryValue = 0.7 + Math.random() * 0.25;
    metrics[primaryMetric] = primaryValue;

    switch (taskType) {
      case AutoMLTaskType.CLASSIFICATION:
      case AutoMLTaskType.NLP_CLASSIFICATION:
        metrics.accuracy = 0.7 + Math.random() * 0.25;
        metrics.f1_score = 0.65 + Math.random() * 0.3;
        metrics.precision = 0.65 + Math.random() * 0.3;
        metrics.recall = 0.65 + Math.random() * 0.3;
        metrics.roc_auc = 0.7 + Math.random() * 0.25;
        metrics.log_loss = Math.random() * 0.5 + 0.1;
        break;
      case AutoMLTaskType.REGRESSION:
        metrics.mse = Math.random() * 10 + 0.5;
        metrics.rmse = Math.sqrt(metrics.mse);
        metrics.mae = Math.random() * 5 + 0.2;
        metrics.r2_score = 0.6 + Math.random() * 0.35;
        metrics.mape = Math.random() * 20 + 1;
        break;
      case AutoMLTaskType.TIME_SERIES_FORECASTING:
        metrics.mae = Math.random() * 5 + 0.5;
        metrics.mse = Math.random() * 50 + 2;
        metrics.rmse = Math.sqrt(metrics.mse);
        metrics.mape = Math.random() * 15 + 2;
        metrics.smape = Math.random() * 10 + 1;
        break;
    }

    return metrics;
  }

  private generateFeatureImportance(): Record<string, number> {
    const nFeatures = Math.floor(Math.random() * 20) + 5;
    const importance: Record<string, number> = {};

    let remaining = 1.0;
    for (let i = 0; i < nFeatures - 1; i++) {
      const value = Math.random() * remaining * 0.5;
      importance[`feature_${i}`] = value;
      remaining -= value;
    }
    importance[`feature_${nFeatures - 1}`] = remaining;

    return importance;
  }

  private async updateLeaderboard(experimentId: string): Promise<void> {
    const experiment = await this.getExperiment(experimentId);
    const trials = await this.trialRepository.find({
      where: {
        experimentId,
        status: AutoMLTrialStatus.COMPLETED,
      },
      order: { primaryMetricValue: experiment.optimizationDirection === 'maximize' ? 'DESC' : 'ASC' },
    });

    const leaderboard = trials.slice(0, 20).map((trial, index) => ({
      rank: index + 1,
      trialId: trial.id,
      trialNumber: trial.trialNumber,
      primaryMetric: trial.primaryMetricValue,
      metrics: trial.metrics,
      hyperparameters: trial.hyperparameters,
      durationSeconds: trial.durationSeconds,
    }));

    const bestTrial = trials[0] || null;

    experiment.leaderboard = leaderboard;
    experiment.bestTrial = bestTrial
      ? {
          id: bestTrial.id,
          trialNumber: bestTrial.trialNumber,
          primaryMetric: bestTrial.primaryMetricValue,
          metrics: bestTrial.metrics,
        }
      : null;

    if (bestTrial) {
      experiment.bestModelMetrics = bestTrial.metrics;
      experiment.completedTrials = trials.length;
    }

    experiment.failedTrials = await this.trialRepository.count({
      where: { experimentId, status: AutoMLTrialStatus.FAILED },
    });

    await this.experimentRepository.save(experiment);
  }

  private async runExplainabilityMethod(
    model: AutoMLModel,
    method: string,
    datasetSample?: Record<string, any>,
  ): Promise<any> {
    await new Promise((resolve) => setTimeout(resolve, 50));

    return {
      method,
      summary: `${method.toUpperCase()} explanation generated for model ${model.name}`,
      featureImportance: model.featureImportance,
      computedAt: new Date(),
    };
  }

  private selectBestModel(models: AutoMLModel[]): AutoMLModel | null {
    if (models.length === 0) return null;

    return models.reduce((best, current) => {
      const bestScore = Object.values(best.validationMetrics || {}).reduce((a, b) => a + b, 0);
      const currentScore = Object.values(current.validationMetrics || {}).reduce((a, b) => a + b, 0);
      return currentScore > bestScore ? current : best;
    });
  }

  private getDefaultSearchSpace(taskType: AutoMLTaskType): Record<string, any> {
    return {
      algorithms: this.getDefaultAlgorithms(taskType),
      hyperparameters: {},
    };
  }

  private getDefaultAlgorithms(taskType: AutoMLTaskType): string[] {
    switch (taskType) {
      case AutoMLTaskType.CLASSIFICATION:
      case AutoMLTaskType.NLP_CLASSIFICATION:
        return ['random_forest', 'xgboost', 'lightgbm', 'catboost', 'logistic_regression', 'svm'];
      case AutoMLTaskType.REGRESSION:
        return ['random_forest', 'xgboost', 'lightgbm', 'catboost', 'linear_regression', 'ridge'];
      case AutoMLTaskType.TIME_SERIES_FORECASTING:
        return ['prophet', 'arima', 'ets', 'lstm', 'transformer'];
      case AutoMLTaskType.ANOMALY_DETECTION:
        return ['isolation_forest', 'local_outlier_factor', 'one_class_svm', 'autoencoder'];
      default:
        return ['random_forest', 'xgboost', 'lightgbm'];
    }
  }

  private getDefaultFeatureEngineeringConfig(): Record<string, any> {
    return {
      autoFeatureSelection: true,
      autoEncoding: true,
      autoScaling: true,
      autoImputation: true,
      autoDimensionalityReduction: true,
      maxFeatures: 100,
    };
  }

  private getDefaultModelSelectionConfig(): Record<string, any> {
    return {
      includeEnsembles: true,
      includeDeepLearning: false,
      includeLinearModels: true,
      includeTreeModels: true,
    };
  }

  private getDefaultHyperparameterConfig(): Record<string, any> {
    return {
      sampler: 'tpe',
      pruner: 'median',
      nStartupTrials: 10,
      nWarmupSteps: 0,
    };
  }

  private getDefaultResourceConstraints(): Record<string, any> {
    return {
      maxCpuCores: 8,
      maxMemoryGb: 32,
      maxGpuCount: 1,
      maxDiskGb: 100,
      maxRuntimeSeconds: 3600,
    };
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkStaleExperiments(): Promise<void> {
    const staleExperiments = await this.experimentRepository
      .createQueryBuilder('exp')
      .where('exp.status = :status', { status: AutoMLStatus.RUNNING })
      .andWhere('exp.startedAt < :threshold', {
        threshold: new Date(Date.now() - 24 * 60 * 60 * 1000),
      })
      .getMany();

    for (const experiment of staleExperiments) {
      const runningTrials = await this.trialRepository.count({
        where: {
          experimentId: experiment.id,
          status: In([AutoMLTrialStatus.PENDING, AutoMLTrialStatus.RUNNING]),
        },
      });

      if (runningTrials === 0) {
        experiment.status = AutoMLStatus.COMPLETED;
        experiment.completedAt = new Date();
        await this.experimentRepository.save(experiment);

        this.logger.log(`Auto-completed stale experiment: ${experiment.id}`);
      }
    }
  }
}