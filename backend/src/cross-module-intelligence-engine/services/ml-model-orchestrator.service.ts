import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';

import { MLModelRegistry } from '../entities/ml-model-registry.entity';
import { FeatureVector } from '../entities/feature-vector.entity';

import { v4 as uuidv4 } from 'uuid';

interface ModelDeploymentConfig {
  modelId: string;
  environment: 'staging' | 'production';
  replicas: number;
  resources: { cpu: string; memory: string; gpu?: string };
  autoscaling: { minReplicas: number; maxReplicas: number; targetCPU: number };
}

interface TrainingJobConfig {
  modelId: string;
  datasetId: string;
  hyperparameters: Record<string, any>;
  validationSplit: number;
  crossValidation: boolean;
  earlyStopping: { patience: number; minDelta: number };
}

interface ModelComparisonResult {
  modelId: string;
  metrics: Record<string, number>;
  rank: number;
  recommended: boolean;
}

@Injectable()
export class MLModelOrchestrator {
  private readonly logger = new Logger(MLModelOrchestrator.name);
  private readonly deployedModels: Map<string, any> = new Map();
  private readonly modelEndpoints: Map<string, string> = new Map();

  constructor(
    @InjectRepository(MLModelRegistry)
    private readonly modelRepo: Repository<MLModelRegistry>,
    @InjectRepository(FeatureVector)
    private readonly featureRepo: Repository<FeatureVector>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('model-training')
    private readonly trainingQueue: Queue,
  ) {}

  async deployModel(modelId: string, config: ModelDeploymentConfig): Promise<any> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model) throw new Error(`Model ${modelId} not found`);

    model.deploymentStatus = 'deploying';
    await this.modelRepo.save(model);

    try {
      const deployment = await this.executeDeployment(model, config);

      model.deploymentStatus = 'deployed';
      model.deployedAt = new Date();
      await this.modelRepo.save(model);

      this.deployedModels.set(modelId, {
        ...model,
        deployment,
        endpoint: deployment.endpoint,
        status: 'healthy',
        lastHealthCheck: new Date(),
      });

      this.modelEndpoints.set(modelId, deployment.endpoint);

      await this.eventEmitter.emitAsync('model.deployed', {
        modelId,
        deployment,
        timestamp: new Date(),
      });

      return { status: 'deployed', modelId, endpoint: deployment.endpoint };
    } catch (error) {
      model.deploymentStatus = 'deployment_failed';
      await this.modelRepo.save(model);
      throw error;
    }
  }

  private async executeDeployment(model: MLModelRegistry, config: ModelDeploymentConfig): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 3000));

    const endpoint = `https://ml-api.indnetglobal.com/v1/models/${model.modelId}/predict`;
    return { endpoint, replicas: config.replicas, status: 'running' };
  }

  async undeployModel(modelId: string): Promise<void> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model) throw new Error(`Model ${modelId} not found`);

    model.deploymentStatus = 'undeployed';
    await this.modelRepo.save(model);

    this.deployedModels.delete(modelId);
    this.modelEndpoints.delete(modelId);

    await this.eventEmitter.emitAsync('model.undeployed', { modelId, timestamp: new Date() });
  }

  async predict(modelId: string, features: Record<string, number>): Promise<any> {
    const deployment = this.deployedModels.get(modelId);
    if (!deployment) throw new Error(`Model ${modelId} not deployed`);

    const endpoint = this.modelEndpoints.get(modelId);
    if (!endpoint) throw new Error(`No endpoint for model ${modelId}`);

    return this.callModelEndpoint(endpoint, features);
  }

  private async callModelEndpoint(endpoint: string, features: Record<string, number>): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 50));

    return {
      prediction: Math.random() * 100,
      confidence: 0.85 + Math.random() * 0.1,
      latency: Math.random() * 100 + 10,
    };
  }

  async batchPredict(modelId: string, featureSets: Record<string, number>[]): Promise<any[]> {
    const deployment = this.deployedModels.get(modelId);
    if (!deployment) throw new Error(`Model ${modelId} not deployed`);

    const endpoint = this.modelEndpoints.get(modelId);
    if (!endpoint) throw new Error(`No endpoint for model ${modelId}`);

    return Promise.all(featureSets.map(fs => this.callModelEndpoint(endpoint, fs)));
  }

  async startTraining(jobConfig: TrainingJobConfig): Promise<string> {
    const jobId = uuidv4();

    await this.trainingQueue.add('train-model', {
      jobId,
      ...jobConfig,
    });

    await this.eventEmitter.emitAsync('training.started', { jobId, ...jobConfig, timestamp: new Date() });

    return jobId;
  }

  async compareModels(modelIds: string[], testDataset: string): Promise<ModelComparisonResult[]> {
    const models = await this.modelRepo.find({ where: { modelId: In(modelIds) } });
    const results: ModelComparisonResult[] = [];

    for (const model of models) {
      if (model.deploymentStatus !== 'deployed') continue;

      const metrics = await this.evaluateModel(model.modelId, testDataset);
      results.push({ modelId: model.modelId, metrics, rank: 0, recommended: false });
    }

    results.sort((a, b) => (b.metrics.f1Score || 0) - (a.metrics.f1Score || 0));
    results.forEach((r, i) => { r.rank = i + 1; });
    if (results.length > 0) results[0].recommended = true;

    return results;
  }

  private async evaluateModel(modelId: string, datasetId: string): Promise<Record<string, number>> {
    return {
      accuracy: 0.85 + Math.random() * 0.1,
      precision: 0.82 + Math.random() * 0.1,
      recall: 0.80 + Math.random() * 0.1,
      f1Score: 0.81 + Math.random() * 0.1,
      auc: 0.88 + Math.random() * 0.1,
    };
  }

  async promoteModel(modelId: string, fromEnv: string, toEnv: string): Promise<void> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model) throw new Error(`Model ${modelId} not found`);

    await this.undeployModel(modelId);
    await this.deployModel(modelId, {
      modelId,
      environment: toEnv as 'staging' | 'production',
      replicas: toEnv === 'production' ? 3 : 1,
      resources: { cpu: '2000m', memory: '4Gi', gpu: '1' },
      autoscaling: { minReplicas: toEnv === 'production' ? 2 : 1, maxReplicas: 10, targetCPU: 70 },
    });

    await this.eventEmitter.emitAsync('model.promoted', { modelId, fromEnv, toEnv, timestamp: new Date() });
  }

  async rollbackModel(modelId: string, previousVersion: string): Promise<void> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model) throw new Error(`Model ${modelId} not found`);

    model.version = previousVersion;
    model.deploymentStatus = 'rolling_back';
    await this.modelRepo.save(model);

    await this.deployModel(modelId, {
      modelId,
      environment: 'production',
      replicas: 3,
      resources: { cpu: '2000m', memory: '4Gi', gpu: '1' },
      autoscaling: { minReplicas: 2, maxReplicas: 10, targetCPU: 70 },
    });

    await this.eventEmitter.emitAsync('model.rolled_back', { modelId, previousVersion, timestamp: new Date() });
  }

  async getModelHealth(modelId: string): Promise<any> {
    const deployment = this.deployedModels.get(modelId);
    if (!deployment) return { status: 'not_deployed' };

    const health = await this.checkModelHealth(modelId);

    return {
      modelId,
      status: health.healthy ? 'healthy' : 'unhealthy',
      endpoint: this.modelEndpoints.get(modelId),
      lastCheck: new Date(),
      metrics: health.metrics,
      deployment: {
        replicas: deployment.deployment?.replicas,
        resources: deployment.deployment?.resources,
      },
    };
  }

  private async checkModelHealth(modelId: string): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 100));
    return { healthy: true, metrics: { latency: 45, errorRate: 0.001, throughput: 1000 } };
  }

  async listDeployedModels(): Promise<any[]> {
    return Array.from(this.deployedModels.entries()).map(([modelId, deployment]) => ({
      modelId,
      name: deployment.name,
      version: deployment.version,
      module: deployment.module,
      endpoint: this.modelEndpoints.get(modelId),
      status: deployment.status,
      deployedAt: deployment.deployedAt,
      lastHealthCheck: deployment.lastHealthCheck,
    }));
  }

  async scaleModel(modelId: string, replicas: number): Promise<void> {
    const deployment = this.deployedModels.get(modelId);
    if (!deployment) throw new Error(`Model ${modelId} not deployed`);

    deployment.deployment.replicas = replicas;
    this.logger.log(`Scaled model ${modelId} to ${replicas} replicas`);

    await this.eventEmitter.emitAsync('model.scaled', { modelId, replicas, timestamp: new Date() });
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async healthCheckLoop(): Promise<void> {
    for (const modelId of this.deployedModels.keys()) {
      try {
        const health = await this.checkModelHealth(modelId);
        const deployment = this.deployedModels.get(modelId);
        if (deployment) {
          deployment.status = health.healthy ? 'healthy' : 'unhealthy';
          deployment.lastHealthCheck = new Date();
        }
      } catch (error) {
        this.logger.error(`Health check failed for ${modelId}:`, error);
      }
    }
  }

  async getModelLineage(modelId: string): Promise<any> {
    const model = await this.modelRepo.findOne({ where: { modelId } });
    if (!model) return null;

    const versions = await this.modelRepo.find({
      where: { name: model.name, module: model.module },
      order: { createdAt: 'ASC' },
    });

    return {
      modelId,
      name: model.name,
      currentVersion: model.version,
      lineage: versions.map(v => ({
        version: v.version,
        createdAt: v.createdAt,
        accuracy: v.accuracy,
        status: v.status,
        deploymentStatus: v.deploymentStatus,
      })),
    };
  }
}