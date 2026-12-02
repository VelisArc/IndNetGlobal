import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  AiModel,
  ModelType,
  ModelProvider,
  ModelStatus,
  TrainingConfig,
  Hyperparameters,
} from '../entities/ai-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';

export interface FineTuningJob {
  id: string;
  organizationId: string;
  baseModelId: string;
  name: string;
  description?: string;
  status: 'pending' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  provider: ModelProvider;
  config: FineTuningConfig;
  dataset: DatasetConfig;
  hyperparameters: Hyperparameters;
  progress: number;
  currentStep: number;
  totalSteps: number;
  metrics: TrainingMetrics;
  checkpoints: Checkpoint[];
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
  estimatedCompletionAt?: Date;
  createdBy: string;
  createdAt: Date;
  externalJobId?: string;
}

export interface FineTuningConfig {
  method: 'lora' | 'qlora' | 'full' | 'adapter' | 'prefix_tuning' | 'p_tuning';
  loraConfig?: LoraConfig;
  qloraConfig?: QLoraConfig;
  adapterConfig?: AdapterConfig;
  outputModelName: string;
  outputModelDescription?: string;
  tags?: string[];
  pushToHub?: boolean;
  hubModelId?: string;
  privateHub?: boolean;
}

export interface LoraConfig {
  r: number;
  alpha: number;
  dropout: number;
  targetModules: string[];
  bias: 'none' | 'all' | 'lora_only';
  taskType: 'CAUSAL_LM' | 'SEQ_CLS' | 'TOKEN_CLS' | 'QUESTION_ANS';
}

export interface QLoraConfig {
  r: number;
  alpha: number;
  dropout: number;
  targetModules: string[];
  quantType: 'nf4' | 'fp4';
  doubleQuant: boolean;
  computeDtype: 'float16' | 'bfloat16' | 'float32';
}

export interface AdapterConfig {
  adapterSize: number;
  adapterLayers: number;
  adapterAct: string;
}

export interface DatasetConfig {
  trainDatasetId: string;
  valDatasetId?: string;
  testDatasetId?: string;
  format: 'alpaca' | 'sharegpt' | 'openai' | 'custom';
  trainSplit: number;
  valSplit: number;
  testSplit: number;
  promptTemplate: string;
  responseTemplate?: string;
  maxSequenceLength: number;
  packing: boolean;
  preprocessing?: PreprocessingConfig;
}

export interface PreprocessingConfig {
  removeEmpty: boolean;
  truncate: boolean;
  filterByLength: { min: number; max: number };
  deduplicate: boolean;
}

export interface TrainingMetrics {
  trainLoss?: number[];
  valLoss?: number[];
  learningRate?: number[];
  epoch?: number[];
  step?: number[];
  tokensPerSecond?: number;
  gpuMemoryUsed?: number;
  gpuUtilization?: number;
  customMetrics?: Record<string, number[]>;
}

export interface Checkpoint {
  step: number;
  epoch: number;
  loss: number;
  valLoss?: number;
  path: string;
  metrics: Record<string, number>;
  createdAt: Date;
}

export interface Dataset {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  format: 'alpaca' | 'sharegpt' | 'openai' | 'custom' | 'csv' | 'jsonl' | 'parquet';
  source: 'upload' | 'huggingface' | 's3' | 'gcs' | 'azure' | 'generated';
  sourcePath?: string;
  size: number;
  numExamples: number;
  schema: DatasetSchema;
  splits: DatasetSplit[];
  status: 'uploading' | 'processing' | 'ready' | 'failed';
  tags: string[];
  version: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DatasetSchema {
  fields: DatasetField[];
  promptField: string;
  responseField?: string;
  conversationField?: string;
  systemField?: string;
}

export interface DatasetField {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  required: boolean;
  description?: string;
}

export interface DatasetSplit {
  name: string;
  size: number;
  path: string;
  stats: DatasetStats;
}

export interface DatasetStats {
  avgPromptLength: number;
  avgResponseLength: number;
  maxPromptLength: number;
  maxResponseLength: number;
  tokenCount: number;
  uniqueTokens: number;
  labelDistribution?: Record<string, number>;
}

export interface HyperparameterSearchJob {
  id: string;
  organizationId: string;
  baseModelId: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  searchSpace: HyperparameterSearchSpace;
  algorithm: 'grid' | 'random' | 'bayesian' | 'hyperband';
  maxTrials: number;
  maxParallelTrials: number;
  objective: HyperparameterObjective;
  trials: HyperparameterTrial[];
  bestTrial?: HyperparameterTrial;
  createdBy: string;
  createdAt: Date;
  completedAt?: Date;
}

export interface HyperparameterSearchSpace {
  learningRate?: { min: number; max: number; scale: 'linear' | 'log' };
  batchSize?: { values: number[] };
  epochs?: { min: number; max: number };
  loraR?: { min: number; max: number };
  loraAlpha?: { min: number; max: number };
  loraDropout?: { min: number; max: number };
  weightDecay?: { min: number; max: number; scale: 'linear' | 'log' };
  warmupSteps?: { min: number; max: number };
  custom?: Record<string, { type: 'categorical' | 'int' | 'float'; values?: any[]; min?: number; max?: number }>;
}

export interface HyperparameterObjective {
  metric: 'val_loss' | 'val_accuracy' | 'val_f1' | 'train_loss' | 'custom';
  mode: 'minimize' | 'maximize';
}

export interface HyperparameterTrial {
  id: string;
  jobId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'pruned';
  parameters: Record<string, any>;
  metrics: Record<string, number>;
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
}

@Injectable()
export class FineTuningEngineService {
  private readonly logger = new Logger(FineTuningEngineService.name);
  private fineTuningJobs = new Map<string, FineTuningJob>();
  private datasets = new Map<string, Dataset>();
  private hyperparameterSearchJobs = new Map<string, HyperparameterSearchJob>();

  constructor(
    @InjectRepository(AiModel)
    private readonly modelRepo: Repository<AiModel>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DATASET MANAGEMENT ====================

  async createDataset(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      format: Dataset['format'];
      source: Dataset['source'];
      sourcePath?: string;
      file?: Express.Multer.File;
      schema: DatasetSchema;
      tags?: string[];
    }
  ): Promise<Dataset> {
    const dataset: Dataset = {
      id: crypto.randomUUID(),
      organizationId,
      name: data.name,
      description: data.description,
      format: data.format,
      source: data.source,
      sourcePath: data.sourcePath,
      size: data.file?.size || 0,
      numExamples: 0,
      schema: data.schema,
      splits: [],
      status: 'uploading',
      tags: data.tags || [],
      version: 1,
      createdBy: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.datasets.set(dataset.id, dataset);

    // Process dataset asynchronously
    this.processDataset(dataset, data.file).catch((err) => {
      this.logger.error(`Dataset processing failed: ${dataset.id}`, err);
      dataset.status = 'failed';
      dataset.updatedAt = new Date();
    });

    await this.auditLog(organizationId, userId, 'dataset.create', { datasetId: dataset.id });
    return dataset;
  }

  private async processDataset(dataset: Dataset, file?: Express.Multer.File): Promise<void> {
    try {
      dataset.status = 'processing';
      this.datasets.set(dataset.id, dataset);

      // Parse dataset based on format
      let examples: any[] = [];
      
      if (file) {
        const content = file.buffer.toString('utf-8');
        examples = this.parseDataset(content, dataset.format);
      } else if (dataset.sourcePath) {
        // Would fetch from external source
        examples = [];
      }

      dataset.numExamples = examples.length;
      dataset.size = Buffer.byteLength(JSON.stringify(examples), 'utf8');

      // Analyze dataset
      const stats = this.analyzeDataset(examples, dataset.schema);
      
      // Create splits
      const trainSplit = Math.floor(dataset.numExamples * 0.8);
      const valSplit = Math.floor(dataset.numExamples * 0.1);
      
      dataset.splits = [
        {
          name: 'train',
          size: trainSplit,
          path: `/datasets/${dataset.id}/train.jsonl`,
          stats,
        },
        {
          name: 'validation',
          size: valSplit,
          path: `/datasets/${dataset.id}/val.jsonl`,
          stats,
        },
        {
          name: 'test',
          size: dataset.numExamples - trainSplit - valSplit,
          path: `/datasets/${dataset.id}/test.jsonl`,
          stats,
        },
      ];

      dataset.status = 'ready';
      dataset.updatedAt = new Date();
      this.datasets.set(dataset.id, dataset);

      await this.auditLog(dataset.organizationId, dataset.createdBy, 'dataset.processed', {
        datasetId: dataset.id,
        numExamples: dataset.numExamples,
      });

      this.eventEmitter.emit('dataset.ready', { dataset });
    } catch (error) {
      dataset.status = 'failed';
      dataset.updatedAt = new Date();
      this.datasets.set(dataset.id, dataset);
      throw error;
    }
  }

  private parseDataset(content: string, format: Dataset['format']): any[] {
    switch (format) {
      case 'jsonl':
        return content.trim().split('\n').map(line => JSON.parse(line));
      case 'csv':
        // Simple CSV parsing - in production use proper CSV parser
        const lines = content.trim().split('\n');
        const headers = lines[0].split(',');
        return lines.slice(1).map(line => {
          const values = line.split(',');
          const obj: any = {};
          headers.forEach((h, i) => obj[h.trim()] = values[i]?.trim());
          return obj;
        });
      case 'alpaca':
      case 'sharegpt':
      case 'openai':
        return content.trim().split('\n').map(line => JSON.parse(line));
      default:
        return content.trim().split('\n').map(line => JSON.parse(line));
    }
  }

  private analyzeDataset(examples: any[], schema: DatasetSchema): DatasetStats {
    let totalPromptLength = 0;
    let totalResponseLength = 0;
    let maxPromptLength = 0;
    let maxResponseLength = 0;
    let tokenCount = 0;
    const tokens = new Set<string>();
    const labelDistribution: Record<string, number> = {};

    for (const example of examples) {
      const prompt = example[schema.promptField] || '';
      const response = example[schema.responseField] || example[schema.conversationField] || '';
      
      const promptTokens = prompt.split(/\s+/).length;
      const responseTokens = response.split(/\s+/).length;
      
      totalPromptLength += promptTokens;
      totalResponseLength += responseTokens;
      maxPromptLength = Math.max(maxPromptLength, promptTokens);
      maxResponseLength = Math.max(maxResponseLength, responseTokens);
      tokenCount += promptTokens + responseTokens;
      
      prompt.split(/\s+/).forEach(t => tokens.add(t));
      response.split(/\s+/).forEach(t => tokens.add(t));

      // Label distribution for classification
      if (schema.responseField && example[schema.responseField]) {
        const label = String(example[schema.responseField]);
        labelDistribution[label] = (labelDistribution[label] || 0) + 1;
      }
    }

    return {
      avgPromptLength: totalPromptLength / examples.length || 0,
      avgResponseLength: totalResponseLength / examples.length || 0,
      maxPromptLength,
      maxResponseLength,
      tokenCount,
      uniqueTokens: tokens.size,
      labelDistribution: Object.keys(labelDistribution).length > 0 ? labelDistribution : undefined,
    };
  }

  async getDataset(datasetId: string): Promise<Dataset | null> {
    return this.datasets.get(datasetId) || null;
  }

  async listDatasets(organizationId: string, filters?: { status?: Dataset['status']; tag?: string }): Promise<Dataset[]> {
    let datasets = Array.from(this.datasets.values())
      .filter(d => d.organizationId === organizationId);

    if (filters?.status) {
      datasets = datasets.filter(d => d.status === filters.status);
    }

    if (filters?.tag) {
      datasets = datasets.filter(d => d.tags.includes(filters.tag!));
    }

    return datasets.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async deleteDataset(datasetId: string): Promise<void> {
    this.datasets.delete(datasetId);
  }

  // ==================== FINE-TUNING JOBS ====================

  async createFineTuningJob(
    organizationId: string,
    userId: string,
    data: {
      baseModelId: string;
      name: string;
      description?: string;
      provider: ModelProvider;
      config: FineTuningConfig;
      dataset: DatasetConfig;
      hyperparameters: Hyperparameters;
    }
  ): Promise<FineTuningJob> {
    // Validate base model
    const baseModel = await this.modelRepo.findOne({
      where: { id: data.baseModelId, organization_id: organizationId },
    });

    if (!baseModel) {
      throw new NotFoundException('Base model not found');
    }

    if (baseModel.status !== ModelStatus.DEPLOYED && baseModel.status !== ModelStatus.READY) {
      throw new BadRequestException('Base model must be deployed or ready');
    }

    // Validate dataset
    const trainDataset = this.datasets.get(data.dataset.trainDatasetId);
    if (!trainDataset || trainDataset.organizationId !== organizationId) {
      throw new NotFoundException('Training dataset not found');
    }

    if (trainDataset.status !== 'ready') {
      throw new BadRequestException('Training dataset is not ready');
    }

    const valDataset = data.dataset.valDatasetId ? this.datasets.get(data.dataset.valDatasetId) : null;
    if (data.dataset.valDatasetId && (!valDataset || valDataset.organizationId !== organizationId)) {
      throw new NotFoundException('Validation dataset not found');
    }

    const job: FineTuningJob = {
      id: crypto.randomUUID(),
      organizationId,
      baseModelId: data.baseModelId,
      name: data.name,
      description: data.description,
      status: 'pending',
      provider: data.provider,
      config: data.config,
      dataset: data.dataset,
      hyperparameters: data.hyperparameters,
      progress: 0,
      currentStep: 0,
      totalSteps: 0,
      metrics: {},
      checkpoints: [],
      createdBy: userId,
      createdAt: new Date(),
    };

    // Estimate total steps
    job.totalSteps = Math.ceil(
      (trainDataset.numExamples * (data.hyperparameters.epochs || 3)) / (data.hyperparameters.batchSize || 16)
    );

    // Estimate completion time (rough: ~2 min per step for LoRA on A100)
    job.estimatedCompletionAt = new Date(Date.now() + job.totalSteps * 2 * 60 * 1000);

    this.fineTuningJobs.set(job.id, job);

    // Queue for execution
    this.queueFineTuningJob(job).catch(err => {
      this.logger.error(`Fine-tuning job ${job.id} failed:`, err);
      job.status = 'failed';
      job.error = err.message;
      job.completedAt = new Date();
    });

    await this.auditLog(organizationId, userId, 'finetuning.job.create', {
      jobId: job.id,
      baseModelId: data.baseModelId,
      datasetId: data.dataset.trainDatasetId,
    });

    return job;
  }

  private async queueFineTuningJob(job: FineTuningJob): Promise<void> {
    job.status = 'queued';
    this.fineTuningJobs.set(job.id, job);

    // In production, this would be queued to a job queue (BullMQ, etc.)
    // For now, simulate execution
    await this.executeFineTuningJob(job);
  }

  private async executeFineTuningJob(job: FineTuningJob): Promise<void> {
    job.status = 'running';
    job.startedAt = new Date();
    this.fineTuningJobs.set(job.id, job);

    try {
      // Get provider-specific training endpoint
      const trainingResult = await this.runProviderTraining(job);
      
      job.externalJobId = trainingResult.jobId;
      
      // Monitor training progress
      await this.monitorTraining(job);

      // Widen the narrowed status back to the full union so the cancellation
      // guard stays meaningful after monitorTraining reassigned it.
      const jobStatus: FineTuningJob['status'] = job.status;
      if ((jobStatus as string) !== 'cancelled') {
        job.status = 'completed';
        job.completedAt = new Date();
        job.progress = 100;

        // Create new model from fine-tuned checkpoint
        await this.createFineTunedModel(job);

        await this.auditLog(job.organizationId, job.createdBy, 'finetuning.job.completed', {
          jobId: job.id,
          outputModelId: job.config.outputModelName,
        });

        this.eventEmitter.emit('finetuning.job.completed', { job });
      }
    } catch (error) {
      job.status = 'failed';
      job.error = error.message;
      job.completedAt = new Date();

      await this.auditLog(job.organizationId, job.createdBy, 'finetuning.job.failed', {
        jobId: job.id,
        error: error.message,
      });

      this.eventEmitter.emit('finetuning.job.failed', { job, error: error.message });
    } finally {
      this.fineTuningJobs.set(job.id, job);
    }
  }

  private async runProviderTraining(job: FineTuningJob): Promise<{ jobId: string }> {
    switch (job.provider) {
      case ModelProvider.OPENAI:
        return this.runOpenAIFineTuning(job);
      case ModelProvider.AZURE_OPENAI:
        return this.runAzureOpenAIFineTuning(job);
      case ModelProvider.HUGGINGFACE:
        return this.runHuggingFaceFineTuning(job);
      case ModelProvider.AWS_BEDROCK:
        return this.runBedrockFineTuning(job);
      case ModelProvider.LOCAL:
        return this.runLocalFineTuning(job);
      default:
        throw new Error(`Fine-tuning not supported for provider: ${job.provider}`);
    }
  }

  private async runOpenAIFineTuning(job: FineTuningJob): Promise<{ jobId: string }> {
    // Upload training file to OpenAI
    const trainDataset = this.datasets.get(job.dataset.trainDatasetId)!;
    
    const formData = new FormData();
    // In production, create proper training file
    // formData.append('file', trainingFile);
    formData.append('model', 'gpt-3.5-turbo');
    formData.append('hyperparameters', JSON.stringify({
      n_epochs: job.hyperparameters.epochs || 3,
      batch_size: job.hyperparameters.batchSize || 16,
      learning_rate_multiplier: job.hyperparameters.learningRate || 0.1,
    }));

    const apiKey = this.configService.get('OPENAI_API_KEY');
    const response = await firstValueFrom(this.httpService.post(
      'https://api.openai.com/v1/fine_tuning/jobs',
      formData,
      { headers: { Authorization: `Bearer ${apiKey}` } }
    ));

    return { jobId: response.data.id };
  }

  private async runAzureOpenAIFineTuning(job: FineTuningJob): Promise<{ jobId: string }> {
    // Similar to OpenAI but with Azure endpoint
    return { jobId: `azure-${crypto.randomUUID()}` };
  }

  private async runHuggingFaceFineTuning(job: FineTuningJob): Promise<{ jobId: string }> {
    // Use Hugging Face AutoTrain or custom training
    return { jobId: `hf-${crypto.randomUUID()}` };
  }

  private async runBedrockFineTuning(job: FineTuningJob): Promise<{ jobId: string }> {
    // AWS Bedrock custom model training
    return { jobId: `bedrock-${crypto.randomUUID()}` };
  }

  private async runLocalFineTuning(job: FineTuningJob): Promise<{ jobId: string }> {
    // Local training using Axolotl, Unsloth, or custom scripts
    return { jobId: `local-${crypto.randomUUID()}` };
  }

  private async monitorTraining(job: FineTuningJob): Promise<void> {
    const maxPollAttempts = 1000;
    let attempts = 0;

    while (attempts < maxPollAttempts) {
      if ((job.status as string) === 'cancelled') break;

      const status = await this.getProviderTrainingStatus(job);
      
      job.progress = status.progress || 0;
      job.currentStep = status.currentStep || 0;
      job.metrics = { ...job.metrics, ...status.metrics };
      
      if (status.checkpoints) {
        job.checkpoints = status.checkpoints;
      }

      this.fineTuningJobs.set(job.id, job);

      if (status.status === 'completed') {
        break;
      } else if (status.status === 'failed') {
        throw new Error(status.error || 'Training failed');
      }

      await this.sleep(30000); // Poll every 30 seconds
      attempts++;
    }
  }

  private async getProviderTrainingStatus(job: FineTuningJob): Promise<{
    status: 'running' | 'completed' | 'failed';
    progress: number;
    currentStep: number;
    metrics: TrainingMetrics;
    checkpoints: Checkpoint[];
    error?: string;
  }> {
    // In production, poll provider API
    // Simulate progress
    const progress = Math.min(95, job.progress + Math.random() * 5);
    const currentStep = Math.min(job.totalSteps, job.currentStep + Math.floor(Math.random() * 10));

    return {
      status: progress >= 95 ? 'completed' : 'running',
      progress,
      currentStep,
      metrics: {
        trainLoss: [Math.random() * 2 + 0.5],
        valLoss: [Math.random() * 2 + 0.6],
        learningRate: [job.hyperparameters.learningRate || 0.0001],
        step: [currentStep],
      },
      checkpoints: (currentStep % 100 === 0 ? [{
        step: currentStep,
        epoch: Math.floor(currentStep / (job.totalSteps / (job.hyperparameters.epochs || 3))),
        loss: Math.random() * 2 + 0.5,
        path: `/checkpoints/${job.id}/step-${currentStep}`,
        metrics: { train_loss: Math.random() * 2 + 0.5 },
        createdAt: new Date(),
      }] : []) as any,
    };
  }

  private async createFineTunedModel(job: FineTuningJob): Promise<AiModel> {
    const baseModel = await this.modelRepo.findOneByOrFail({ id: job.baseModelId } as any);

    const newModel = Object.assign(new AiModel(), {
      organization_id: job.organizationId,
      name: job.config.outputModelName,
      description: job.config.outputModelDescription || `Fine-tuned from ${baseModel.name}`,
      type: baseModel.type,
      provider: ModelProvider.LOCAL, // Fine-tuned models are typically self-hosted
      model_id: job.config.outputModelName,
      version: '1.0.0',
      status: ModelStatus.READY,
      config: baseModel.config,
      hyperparameters: job.hyperparameters,
      training_config: {
        ...baseModel.training_config,
        datasetId: job.dataset.trainDatasetId,
        fineTunedFrom: job.baseModelId,
        fineTuningMethod: job.config.method,
      },
      deployment: baseModel.deployment,
      monitoring: baseModel.monitoring,
      pricing: baseModel.pricing,
      limits: baseModel.limits,
      metadata: {
        ...baseModel.metadata,
        fineTuned: true,
        baseModelId: job.baseModelId,
        fineTuningJobId: job.id,
        fineTuningConfig: job.config,
        fineTuningMetrics: job.metrics,
      },
      created_by: job.createdBy,
      tags: [...(baseModel.tags || []), ...(job.config.tags || []), 'fine-tuned'],
      permissions: baseModel.permissions,
    } as any);

    return (await this.modelRepo.save(newModel as any)) as unknown as AiModel;
  }

  async getFineTuningJob(jobId: string): Promise<FineTuningJob | null> {
    return this.fineTuningJobs.get(jobId) || null;
  }

  async listFineTuningJobs(
    organizationId: string,
    filters?: { status?: FineTuningJob['status']; baseModelId?: string }
  ): Promise<FineTuningJob[]> {
    let jobs = Array.from(this.fineTuningJobs.values())
      .filter(j => j.organizationId === organizationId);

    if (filters?.status) {
      jobs = jobs.filter(j => j.status === filters.status);
    }

    if (filters?.baseModelId) {
      jobs = jobs.filter(j => j.baseModelId === filters.baseModelId);
    }

    return jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async cancelFineTuningJob(jobId: string): Promise<void> {
    const job = this.fineTuningJobs.get(jobId);
    if (job && ['pending', 'queued', 'running'].includes(job.status)) {
      job.status = 'cancelled';
      job.completedAt = new Date();
      
      // Cancel provider job if exists
      if (job.externalJobId) {
        await this.cancelProviderJob(job);
      }
    }
  }

  private async cancelProviderJob(job: FineTuningJob): Promise<void> {
    // Call provider API to cancel
    switch (job.provider) {
      case ModelProvider.OPENAI:
        // await this.httpService.post(`https://api.openai.com/v1/fine_tuning/jobs/${job.externalJobId}/cancel`);
        break;
    }
  }

  // ==================== HYPERPARAMETER SEARCH ====================

  async createHyperparameterSearch(
    organizationId: string,
    userId: string,
    data: {
      baseModelId: string;
      name: string;
      searchSpace: HyperparameterSearchSpace;
      algorithm: HyperparameterSearchJob['algorithm'];
      maxTrials: number;
      maxParallelTrials: number;
      objective: HyperparameterObjective;
      datasetId: string;
    }
  ): Promise<HyperparameterSearchJob> {
    const job: HyperparameterSearchJob = {
      id: crypto.randomUUID(),
      organizationId,
      baseModelId: data.baseModelId,
      name: data.name,
      status: 'pending',
      searchSpace: data.searchSpace,
      algorithm: data.algorithm,
      maxTrials: data.maxTrials,
      maxParallelTrials: data.maxParallelTrials,
      objective: data.objective,
      trials: [],
      createdBy: userId,
      createdAt: new Date(),
    };

    this.hyperparameterSearchJobs.set(job.id, job);
    
    // Start search asynchronously
    this.runHyperparameterSearch(job, data.datasetId).catch(err => {
      this.logger.error(`HPO job ${job.id} failed:`, err);
      job.status = 'failed';
      job.completedAt = new Date();
    });

    return job;
  }

  private async runHyperparameterSearch(job: HyperparameterSearchJob, datasetId: string): Promise<void> {
    job.status = 'running';
    this.hyperparameterSearchJobs.set(job.id, job);

    const trials: HyperparameterTrial[] = [];
    const numTrials = job.maxTrials;

    for (let i = 0; i < numTrials; i++) {
      const searchStatus: string = job.status;
      if (searchStatus === 'cancelled') break;

      // Sample parameters based on algorithm
      const parameters = this.sampleParameters(job.searchSpace, job.algorithm, trials);
      
      const trial: HyperparameterTrial = {
        id: crypto.randomUUID(),
        jobId: job.id,
        status: 'running',
        parameters,
        metrics: {},
        startedAt: new Date(),
      };

      job.trials.push(trial);
      this.hyperparameterSearchJobs.set(job.id, job);

      // Run fine-tuning trial
      try {
        const ftJob = await this.createFineTuningJob(job.organizationId, job.createdBy, {
          baseModelId: job.baseModelId,
          name: `${job.name}-trial-${i}`,
          provider: ModelProvider.LOCAL,
          config: {
            method: 'lora',
            outputModelName: `${job.name}-trial-${i}`,
            loraConfig: {
              r: parameters.loraR || 16,
              alpha: parameters.loraAlpha || 32,
              dropout: parameters.loraDropout || 0.1,
              targetModules: ['q_proj', 'v_proj'],
              bias: 'none',
              taskType: 'CAUSAL_LM',
            },
          },
          dataset: {
            trainDatasetId: datasetId,
            format: 'alpaca',
            trainSplit: 0.8,
            valSplit: 0.1,
            testSplit: 0.1,
            promptTemplate: '### Instruction:\n{instruction}\n\n### Response:\n{response}',
            maxSequenceLength: 2048,
            packing: true,
          },
          hyperparameters: {
            learningRate: parameters.learningRate || 0.0001,
            batchSize: parameters.batchSize || 16,
            epochs: parameters.epochs || 3,
            optimizer: 'adamw',
            weightDecay: parameters.weightDecay || 0.01,
          },
        });

        // Wait for completion
        await this.waitForJob(ftJob.id);
        
        const completedJob = this.fineTuningJobs.get(ftJob.id)!;
        trial.status = completedJob.status === 'completed' ? 'completed' : 'failed';
        trial.metrics = {
          val_loss: completedJob.metrics.valLoss?.[completedJob.metrics.valLoss.length - 1] || 999,
          train_loss: completedJob.metrics.trainLoss?.[completedJob.metrics.trainLoss.length - 1] || 999,
        };
        trial.completedAt = new Date();

        // Update best trial
        if (!job.bestTrial || this.isBetterTrial(trial, job.bestTrial, job.objective)) {
          job.bestTrial = trial;
        }
      } catch (error) {
        trial.status = 'failed';
        trial.error = error.message;
        trial.completedAt = new Date();
      }

      this.hyperparameterSearchJobs.set(job.id, job);
    }

    job.status = 'completed';
    job.completedAt = new Date();
    this.hyperparameterSearchJobs.set(job.id, job);

    await this.auditLog(job.organizationId, job.createdBy, 'hpo.job.completed', {
      jobId: job.id,
      bestTrialId: job.bestTrial?.id,
      bestMetrics: job.bestTrial?.metrics,
    });
  }

  private sampleParameters(
    searchSpace: HyperparameterSearchSpace,
    algorithm: HyperparameterSearchJob['algorithm'],
    previousTrials: HyperparameterTrial[]
  ): Record<string, any> {
    const params: Record<string, any> = {};

    for (const [key, space] of Object.entries(searchSpace)) {
      if (!space) continue;

      if ('values' in space) {
        // Categorical
        params[key] = space.values[Math.floor(Math.random() * space.values.length)];
      } else if ('min' in space && 'max' in space) {
        // Continuous or integer
        const scale = space.scale || 'linear';
        if (scale === 'log') {
          const logMin = Math.log(space.min);
          const logMax = Math.log(space.max);
          const logVal = logMin + Math.random() * (logMax - logMin);
          params[key] = Math.exp(logVal);
        } else {
          params[key] = space.min + Math.random() * (space.max - space.min);
        }
        // Round if integer-like
        if (key.includes('batchSize') || key.includes('epochs') || key.includes('r') || key.includes('steps')) {
          params[key] = Math.round(params[key]);
        }
      }
    }

    return params;
  }

  private isBetterTrial(trial: HyperparameterTrial, bestTrial: HyperparameterTrial, objective: HyperparameterObjective): boolean {
    const trialMetric = trial.metrics[objective.metric];
    const bestMetric = bestTrial.metrics[objective.metric];

    if (trialMetric === undefined || bestMetric === undefined) return false;

    return objective.mode === 'minimize' ? trialMetric < bestMetric : trialMetric > bestMetric;
  }

  private async waitForJob(jobId: string): Promise<void> {
    while (true) {
      const job = this.fineTuningJobs.get(jobId);
      if (!job) break;
      
      if (['completed', 'failed', 'cancelled'].includes(job.status)) break;
      
      await this.sleep(10000);
    }
  }

  async getHyperparameterSearchJob(jobId: string): Promise<HyperparameterSearchJob | null> {
    return this.hyperparameterSearchJobs.get(jobId) || null;
  }

  async listHyperparameterSearchJobs(organizationId: string): Promise<HyperparameterSearchJob[]> {
    return Array.from(this.hyperparameterSearchJobs.values())
      .filter(j => j.organizationId === organizationId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  // ==================== MODEL MERGING ====================

  async mergeModels(
    organizationId: string,
    userId: string,
    data: {
      baseModelId: string;
      adapterModelIds: string[];
      method: 'weighted' | 'ties' | 'dare' | 'linear' | 'slerp';
      weights?: number[];
      outputModelName: string;
      outputModelDescription?: string;
    }
  ): Promise<AiModel> {
    // Validate models
    const baseModel = await this.modelRepo.findOne({
      where: { id: data.baseModelId, organization_id: organizationId },
    });
    if (!baseModel) throw new NotFoundException('Base model not found');

    const adapterModels = await Promise.all(
      data.adapterModelIds.map(id => this.modelRepo.findOne({ where: { id, organization_id: organizationId } }))
    );
    if (adapterModels.some(m => !m)) throw new NotFoundException('One or more adapter models not found');

    // In production, this would use mergekit or similar
    // For now, create merged model record
    const mergedModel = Object.assign(new AiModel(), {
      organization_id: organizationId,
      name: data.outputModelName,
      description: data.outputModelDescription || `Merged from ${baseModel.name} + ${adapterModels.map(m => m.name).join(', ')}`,
      type: baseModel.type,
      provider: ModelProvider.LOCAL,
      model_id: data.outputModelName,
      version: '1.0.0',
      status: ModelStatus.READY,
      config: baseModel.config,
      hyperparameters: baseModel.hyperparameters,
      training_config: {
        ...baseModel.training_config,
        mergedFrom: [baseModel.id, ...data.adapterModelIds],
        mergeMethod: data.method,
        mergeWeights: data.weights,
      },
      deployment: baseModel.deployment,
      monitoring: baseModel.monitoring,
      pricing: baseModel.pricing,
      limits: baseModel.limits,
      metadata: {
        ...baseModel.metadata,
        merged: true,
        baseModelId: baseModel.id,
        adapterModelIds: data.adapterModelIds,
        mergeMethod: data.method,
        mergeWeights: data.weights,
      },
      created_by: userId,
      tags: [...(baseModel.tags || []), 'merged'],
      permissions: baseModel.permissions,
    } as any);

    const saved = (await this.modelRepo.save(mergedModel as any)) as AiModel;

    await this.auditLog(organizationId, userId, 'model.merge', {
      outputModelId: saved.id,
      baseModelId: data.baseModelId,
      adapterModelIds: data.adapterModelIds,
      method: data.method,
    });

    return saved;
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

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
