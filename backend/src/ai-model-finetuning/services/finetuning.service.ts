import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  FinetuningJobEntity,
  FinetuningDatasetEntity,
  FinetuningTemplateEntity,
  FinetuningEvaluationEntity,
  FinetuningStatus,
  FinetuningMethod,
  ModelArchitecture,
  DatasetFormat,
  FinetuningEntities,
} from '../entities/finetuning-job.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelEntity } from '../../ai-model-registry/entities/model.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface TrainingProgress {
  jobId: string;
  step: number;
  epoch: number;
  loss: number;
  learningRate: number;
  gradNorm: number;
  tokensPerSecond: number;
  gpuMemoryUsed: number;
}

export interface FinetuningJobFilters {
  status?: FinetuningStatus;
  baseModelId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class FinetuningService {
  private readonly pythonServiceUrl: string;
  private readonly maxConcurrentJobs: number;
  private activeJobs: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    @InjectRepository(FinetuningJobEntity)
    private readonly jobRepository: Repository<FinetuningJobEntity>,
    @InjectRepository(FinetuningDatasetEntity)
    private readonly datasetRepository: Repository<FinetuningDatasetEntity>,
    @InjectRepository(FinetuningTemplateEntity)
    private readonly templateRepository: Repository<FinetuningTemplateEntity>,
    @InjectRepository(FinetuningEvaluationEntity)
    private readonly evaluationRepository: Repository<FinetuningEvaluationEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ModelEntity)
    private readonly modelRegistryRepository: Repository<ModelEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {
    this.pythonServiceUrl = this.configService.get('FINETUNING_PYTHON_SERVICE_URL') || 'http://localhost:8001';
    this.maxConcurrentJobs = this.configService.get('FINETUNING_MAX_CONCURRENT_JOBS') || 3;
  }

  async createJob(
    organizationId: string,
    userId: string,
    dto: any,
  ): Promise<FinetuningJobEntity> {
    const baseModel = await this.modelRegistryRepository.findOne({
      where: { id: dto.baseModelId, organization_id: organizationId },
    });
    if (!baseModel) {
      throw new NotFoundException('Base model not found');
    }

    let dataset: FinetuningDatasetEntity | null = null;
    if (dto.datasetId) {
      dataset = await this.datasetRepository.findOne({
        where: { id: dto.datasetId, organizationId },
      });
      if (!dataset) {
        throw new NotFoundException('Dataset not found');
      }
    }

    const estimatedCost = this.estimateCost(dto.computeConfig, dto.trainingConfig);
    const estimatedTime = this.estimateTime(dto.computeConfig, dto.trainingConfig);

    const job = this.jobRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      baseModelId: dto.baseModelId,
      baseModelName: baseModel.name,
      architecture: dto.architecture,
      method: dto.method,
      methodConfig: dto.methodConfig,
      datasetId: dto.datasetId,
      datasetName: dto.datasetName,
      datasetFormat: dto.datasetFormat,
      datasetConfig: dto.datasetConfig || {},
      trainingConfig: dto.trainingConfig,
      computeConfig: dto.computeConfig,
      outputModelName: dto.outputModelName,
      outputModelDescription: dto.outputModelDescription,
      outputModelTags: dto.outputModelTags || [],
      totalEpochs: dto.trainingConfig.numEpochs,
      totalSteps: this.calculateTotalSteps(dto.trainingConfig, dataset?.numTrainSamples || 1000),
      status: FinetuningStatus.PENDING,
      createdBy: userId,
      isTemplate: dto.isTemplate || false,
      estimatedCostUsd: estimatedCost,
      estimatedTimeMinutes: estimatedTime,
    });

    const savedJob = await this.jobRepository.save(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.job.create',
      resourceType: 'finetuning_job',
      resourceId: savedJob.id,
      metadata: { name: dto.name, method: dto.method, baseModel: baseModel.name },
    });

    this.eventEmitter.emit('finetuning.job.created', {
      jobId: savedJob.id,
      organizationId,
      userId,
    });

    await this.queueJob(savedJob.id);

    return savedJob;
  }

  async getJob(organizationId: string, jobId: string): Promise<FinetuningJobEntity> {
    const job = await this.jobRepository.findOne({
      where: { id: jobId, organizationId },
      relations: ['baseModel', 'organization', 'creator'],
    });
    if (!job) {
      throw new NotFoundException('Finetuning job not found');
    }
    return job;
  }

  async listJobs(organizationId: string, filters: FinetuningJobFilters): Promise<PaginatedResult<FinetuningJobEntity>> {
    const {
      status,
      baseModelId,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = filters;

    const queryBuilder = this.jobRepository.createQueryBuilder('job')
      .where('job.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('job.baseModel', 'baseModel')
      .leftJoinAndSelect('job.creator', 'creator');

    if (status) {
      queryBuilder.andWhere('job.status = :status', { status });
    }

    if (baseModelId) {
      queryBuilder.andWhere('job.baseModelId = :baseModelId', { baseModelId });
    }

    if (search) {
      queryBuilder.andWhere(
        '(job.name ILIKE :search OR job.description ILIKE :search OR job.outputModelName ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'status', 'startedAt', 'completedAt'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`job.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateJob(organizationId: string, jobId: string, userId: string, dto: any): Promise<FinetuningJobEntity> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status !== FinetuningStatus.PENDING && job.status !== FinetuningStatus.QUEUED) {
      throw new BadRequestException('Can only update pending or queued jobs');
    }

    if (dto.trainingConfig) {
      job.trainingConfig = { ...job.trainingConfig, ...dto.trainingConfig };
      job.totalEpochs = dto.trainingConfig.numEpochs || job.totalEpochs;
      job.totalSteps = this.calculateTotalSteps(job.trainingConfig, job.datasetId ? 1000 : 1000);
    }

    if (dto.computeConfig) {
      job.computeConfig = { ...job.computeConfig, ...dto.computeConfig };
    }

    if (dto.name) job.name = dto.name;
    if (dto.description !== undefined) job.description = dto.description;

    const updatedJob = await this.jobRepository.save(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.job.update',
      resourceType: 'finetuning_job',
      resourceId: jobId,
      metadata: { changes: dto },
    });

    return updatedJob;
  }

  async cancelJob(organizationId: string, jobId: string, userId: string): Promise<FinetuningJobEntity> {
    const job = await this.getJob(organizationId, jobId);

    if (![FinetuningStatus.PENDING, FinetuningStatus.QUEUED, FinetuningStatus.PREPARING_DATA, FinetuningStatus.TRAINING, FinetuningStatus.VALIDATING].includes(job.status)) {
      throw new BadRequestException('Job cannot be cancelled in current state');
    }

    job.status = FinetuningStatus.CANCELLED;
    job.completedAt = new Date();
    job.errorMessage = 'Cancelled by user';

    const timeout = this.activeJobs.get(jobId);
    if (timeout) {
      clearTimeout(timeout);
      this.activeJobs.delete(jobId);
    }

    const updatedJob = await this.jobRepository.save(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.job.cancel',
      resourceType: 'finetuning_job',
      resourceId: jobId,
    });

    this.eventEmitter.emit('finetuning.job.cancelled', {
      jobId,
      organizationId,
      userId,
    });

    await this.notificationsService.createNotification({
      userId: job.createdBy,
      type: 'finetuning_job_cancelled',
      title: 'Finetuning Job Cancelled',
      body: `Job "${job.name}" has been cancelled.`,
      action_data: { jobId },
    });

    return updatedJob;
  }

  async deleteJob(organizationId: string, jobId: string, userId: string): Promise<void> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status === FinetuningStatus.TRAINING || job.status === FinetuningStatus.PREPARING_DATA) {
      throw new BadRequestException('Cannot delete running job');
    }

    await this.jobRepository.remove(job);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.job.delete',
      resourceType: 'finetuning_job',
      resourceId: jobId,
    });
  }

  async getJobProgress(organizationId: string, jobId: string): Promise<any> {
    const job = await this.getJob(organizationId, jobId);
    return {
      jobId: job.id,
      status: job.status,
      currentEpoch: job.currentEpoch,
      totalEpochs: job.totalEpochs,
      currentStep: job.currentStep,
      totalSteps: job.totalSteps,
      trainLoss: job.trainLoss,
      evalLoss: job.evalLoss,
      metrics: job.metrics,
      progressPercent: job.totalSteps > 0 ? (job.currentStep / job.totalSteps) * 100 : 0,
      estimatedCompletionAt: job.estimatedCompletionAt,
      trainingLogs: job.trainingLogs?.slice(-100) || [],
    };
  }

  async getJobLogs(organizationId: string, jobId: string, lines: number = 100): Promise<string[]> {
    const job = await this.getJob(organizationId, jobId);
    return job.trainingLogs?.slice(-lines).map(log => 
      `[${log.timestamp}] Step ${log.step} (Epoch ${log.epoch}): Loss=${log.loss.toFixed(4)}, LR=${log.learningRate}, Tokens/s=${log.tokensPerSecond}, GPU Mem=${log.gpuMemoryUsed}GB`
    ) || [];
  }

  async createDataset(organizationId: string, userId: string, dto: any): Promise<FinetuningDatasetEntity> {
    const dataset = this.datasetRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      format: dto.format,
      sourceType: dto.sourceType,
      sourceConfig: dto.sourceConfig,
      preprocessingConfig: dto.preprocessingConfig,
      status: 'pending',
      createdBy: userId,
    });

    const savedDataset = await this.datasetRepository.save(dataset);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.dataset.create',
      resourceType: 'finetuning_dataset',
      resourceId: savedDataset.id,
      metadata: { name: dto.name, format: dto.format },
    });

    this.processDataset(savedDataset.id).catch(err => {
      console.error(`Failed to process dataset ${savedDataset.id}:`, err);
    });

    return savedDataset;
  }

  private async processDataset(datasetId: string): Promise<void> {
    const dataset = await this.datasetRepository.findOne({ where: { id: datasetId } });
    if (!dataset) return;

    dataset.status = 'processing';
    await this.datasetRepository.save(dataset);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/datasets/process`, {
          datasetId,
          sourceConfig: dataset.sourceConfig,
          format: dataset.format,
          preprocessingConfig: dataset.preprocessingConfig,
        }),
      );

      dataset.numSamples = response.data.numSamples;
      dataset.numTrainSamples = response.data.numTrainSamples;
      dataset.numValSamples = response.data.numValSamples;
      dataset.numTestSamples = response.data.numTestSamples;
      dataset.avgTokensPerSample = response.data.avgTokensPerSample;
      dataset.maxTokensPerSample = response.data.maxTokensPerSample;
      dataset.vocabSize = response.data.vocabSize;
      dataset.languages = response.data.languages || [];
      dataset.domains = response.data.domains || [];
      dataset.qualityScore = response.data.qualityScore;
      dataset.qualityMetrics = response.data.qualityMetrics;
      dataset.status = 'ready';
      dataset.processedAt = new Date();

      await this.datasetRepository.save(dataset);

      this.eventEmitter.emit('finetuning.dataset.ready', {
        datasetId,
        organizationId: dataset.organizationId,
      });
    } catch (error) {
      dataset.status = 'failed';
      await this.datasetRepository.save(dataset);
      throw error;
    }
  }

  async listDatasets(organizationId: string, page = 1, limit = 20): Promise<PaginatedResult<FinetuningDatasetEntity>> {
    const [data, total] = await this.datasetRepository.findAndCount({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getDataset(organizationId: string, datasetId: string): Promise<FinetuningDatasetEntity> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId, organizationId },
    });
    if (!dataset) {
      throw new NotFoundException('Dataset not found');
    }
    return dataset;
  }

  async createTemplate(organizationId: string, userId: string, dto: any): Promise<FinetuningTemplateEntity> {
    const template = this.templateRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      architecture: dto.architecture,
      method: dto.method,
      methodConfig: dto.methodConfig,
      trainingConfig: dto.trainingConfig,
      computeConfig: dto.computeConfig,
      datasetFormat: dto.datasetFormat,
      datasetConfig: dto.datasetConfig,
      useCases: dto.useCases || [],
      estimatedCostUsd: dto.estimatedCostUsd,
      estimatedTimeMinutes: dto.estimatedTimeMinutes,
      isPublic: dto.isPublic || false,
      createdBy: userId,
    });

    return this.templateRepository.save(template);
  }

  async listTemplates(organizationId: string, includePublic = true): Promise<FinetuningTemplateEntity[]> {
    const queryBuilder = this.templateRepository.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (includePublic) {
      queryBuilder.orWhere('template.isPublic = true');
    }

    return queryBuilder.orderBy('template.usageCount', 'DESC').getMany();
  }

  async getTemplate(templateId: string): Promise<FinetuningTemplateEntity> {
    const template = await this.templateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException('Template not found');
    }
    return template;
  }

  async startEvaluation(organizationId: string, userId: string, jobId: string, dto: any): Promise<FinetuningEvaluationEntity> {
    const job = await this.getJob(organizationId, jobId);

    if (job.status !== FinetuningStatus.COMPLETED) {
      throw new BadRequestException('Can only evaluate completed jobs');
    }

    const evaluation = this.evaluationRepository.create({
      organizationId,
      jobId,
      modelId: dto.modelId || job.outputModelId,
      evaluationName: dto.evaluationName,
      evaluationType: dto.evaluationType,
      benchmarkConfig: dto.benchmarkConfig,
      status: 'pending',
      createdBy: userId,
    });

    const savedEvaluation = await this.evaluationRepository.save(evaluation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'finetuning.evaluation.start',
      resourceType: 'finetuning_evaluation',
      resourceId: savedEvaluation.id,
      metadata: { jobId, evaluationName: dto.evaluationName },
    });

    this.runEvaluation(savedEvaluation.id).catch(err => {
      console.error(`Evaluation ${savedEvaluation.id} failed:`, err);
    });

    return savedEvaluation;
  }

  private async runEvaluation(evaluationId: string): Promise<void> {
    const evaluation = await this.evaluationRepository.findOne({ where: { id: evaluationId } });
    if (!evaluation) return;

    evaluation.status = 'running';
    evaluation.startedAt = new Date();
    await this.evaluationRepository.save(evaluation);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/evaluations/run`, {
          evaluationId,
          modelId: evaluation.modelId,
          benchmarkConfig: evaluation.benchmarkConfig,
        }),
      );

      evaluation.results = response.data.results;
      evaluation.status = 'completed';
      evaluation.completedAt = new Date();
    } catch (error) {
      evaluation.status = 'failed';
      evaluation.errorMessage = error.message;
      evaluation.completedAt = new Date();
    }

    await this.evaluationRepository.save(evaluation);
  }

  async listEvaluations(organizationId: string, jobId?: string): Promise<FinetuningEvaluationEntity[]> {
    const where: any = { organizationId };
    if (jobId) where.jobId = jobId;
    return this.evaluationRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  private async queueJob(jobId: string): Promise<void> {
    const runningCount = await this.jobRepository.count({
      where: { status: In([FinetuningStatus.TRAINING, FinetuningStatus.PREPARING_DATA]) },
    });

    if (runningCount >= this.maxConcurrentJobs) {
      return;
    }

    await this.startJob(jobId);
  }

  private async startJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job || job.status !== FinetuningStatus.PENDING && job.status !== FinetuningStatus.QUEUED) {
      return;
    }

    job.status = FinetuningStatus.PREPARING_DATA;
    job.startedAt = new Date();
    await this.jobRepository.save(job);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/jobs/start`, {
          jobId,
          baseModel: {
            id: job.baseModelId,
            name: job.baseModelName,
            architecture: job.architecture,
          },
          method: job.method,
          methodConfig: job.methodConfig,
          dataset: {
            id: job.datasetId,
            name: job.datasetName,
            format: job.datasetFormat,
            config: job.datasetConfig,
          },
          trainingConfig: job.trainingConfig,
          computeConfig: job.computeConfig,
          outputModelName: job.outputModelName,
        }),
      );

      job.status = FinetuningStatus.TRAINING;
      await this.jobRepository.save(job);

      this.monitorJob(jobId);
    } catch (error) {
      job.status = FinetuningStatus.FAILED;
      job.errorMessage = error.message;
      job.errorDetails = { stack: error.stack };
      job.completedAt = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('finetuning.job.failed', {
        jobId,
        organizationId: job.organizationId,
        error: error.message,
      });

      await this.notificationsService.createNotification({
        userId: job.createdBy,
        type: 'finetuning_job_failed',
        title: 'Finetuning Job Failed',
        body: `Job "${job.name}" failed: ${error.message}`,
        action_data: { jobId },
      });

      this.checkQueue();
    }
  }

  private monitorJob(jobId: string): void {
    const checkProgress = async () => {
      try {
        const job = await this.jobRepository.findOne({ where: { id: jobId } });
        if (!job || ![FinetuningStatus.TRAINING, FinetuningStatus.VALIDATING].includes(job.status)) {
          this.activeJobs.delete(jobId);
          return;
        }

        const response = await firstValueFrom(
          this.httpService.get(`${this.pythonServiceUrl}/jobs/${jobId}/progress`),
        );

        const progress: TrainingProgress = response.data;

        job.currentStep = progress.step;
        job.currentEpoch = progress.epoch;
        job.trainLoss = progress.loss;

        if (!job.trainingLogs) job.trainingLogs = [];
        job.trainingLogs.push({
          step: progress.step,
          epoch: progress.epoch,
          loss: progress.loss,
          learningRate: progress.learningRate,
          gradNorm: progress.gradNorm,
          tokensPerSecond: progress.tokensPerSecond,
          gpuMemoryUsed: progress.gpuMemoryUsed,
          timestamp: new Date().toISOString(),
        });

        if (job.trainingLogs.length > 1000) {
          job.trainingLogs = job.trainingLogs.slice(-1000);
        }

        const progressPercent = job.totalSteps > 0 ? (job.currentStep / job.totalSteps) * 100 : 0;
        if (progressPercent >= 100) {
          job.status = FinetuningStatus.VALIDATING;
        }

        const estimatedRemainingSteps = job.totalSteps - job.currentStep;
        const avgTimePerStep = job.trainingLogs.length > 1 
          ? (Date.now() - new Date(job.trainingLogs[0].timestamp).getTime()) / job.trainingLogs.length 
          : 0;
        if (avgTimePerStep > 0 && estimatedRemainingSteps > 0) {
          job.estimatedCompletionAt = new Date(Date.now() + estimatedRemainingSteps * avgTimePerStep);
        }

        await this.jobRepository.save(job);

        this.eventEmitter.emit('finetuning.job.progress', {
          jobId,
          organizationId: job.organizationId,
          progress: {
            step: job.currentStep,
            epoch: job.currentEpoch,
            loss: job.trainLoss,
            progressPercent,
          },
        });

        if (job.status === FinetuningStatus.VALIDATING) {
          await this.completeJob(jobId);
        } else {
          const timeout = setTimeout(checkProgress, 10000);
          this.activeJobs.set(jobId, timeout);
        }
      } catch (error) {
        console.error(`Error monitoring job ${jobId}:`, error);
        const timeout = setTimeout(checkProgress, 30000);
        this.activeJobs.set(jobId, timeout);
      }
    };

    checkProgress();
  }

  private async completeJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.pythonServiceUrl}/jobs/${jobId}/finalize`, {
          outputModelName: job.outputModelName,
          outputModelDescription: job.outputModelDescription,
          outputModelTags: job.outputModelTags,
        }),
      );

      job.status = FinetuningStatus.COMPLETED;
      job.completedAt = new Date();
      job.outputModelId = response.data.modelId;
      job.evalLoss = response.data.evalLoss;
      job.metrics = response.data.metrics;
      job.evalResults = response.data.evalResults;
      job.costUsd = response.data.costUsd;
      job.computeHours = response.data.computeHours;

      await this.jobRepository.save(job);

      this.eventEmitter.emit('finetuning.job.completed', {
        jobId,
        organizationId: job.organizationId,
        outputModelId: job.outputModelId,
      });

      await this.notificationsService.createNotification({
        userId: job.createdBy,
        type: 'finetuning_job_completed',
        title: 'Finetuning Job Completed',
        body: `Job "${job.name}" completed successfully. Model "${job.outputModelName}" is ready.`,
        action_data: { jobId, modelId: job.outputModelId },
      });
    } catch (error) {
      job.status = FinetuningStatus.FAILED;
      job.errorMessage = error.message;
      job.errorDetails = { stack: error.stack };
      job.completedAt = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('finetuning.job.failed', {
        jobId,
        organizationId: job.organizationId,
        error: error.message,
      });

      await this.notificationsService.createNotification({
        userId: job.createdBy,
        type: 'finetuning_job_failed',
        title: 'Finetuning Job Failed',
        body: `Job "${job.name}" failed during finalization: ${error.message}`,
        action_data: { jobId },
      });
    }

    this.activeJobs.delete(jobId);
    this.checkQueue();
  }

  private checkQueue(): void {
    this.jobRepository
      .find({
        where: { status: FinetuningStatus.QUEUED },
        order: { createdAt: 'ASC' },
        take: this.maxConcurrentJobs,
      })
      .then(jobs => {
        jobs.forEach(job => this.startJob(job.id));
      });
  }

  private estimateCost(computeConfig: any, trainingConfig: any): number {
    const gpuHourlyRate = this.getGpuHourlyRate(computeConfig.gpuType);
    const estimatedHours = this.estimateTrainingHours(computeConfig, trainingConfig);
    return gpuHourlyRate * computeConfig.gpuCount * estimatedHours;
  }

  private estimateTime(computeConfig: any, trainingConfig: any): number {
    return Math.round(this.estimateTrainingHours(computeConfig, trainingConfig) * 60);
  }

  private estimateTrainingHours(computeConfig: any, trainingConfig: any): number {
    const tokensPerSecond = this.estimateTokensPerSecond(computeConfig, trainingConfig);
    const totalTokens = trainingConfig.numEpochs * trainingConfig.batchSize * 2048;
    return totalTokens / tokensPerSecond / 3600;
  }

  private estimateTokensPerSecond(computeConfig: any, trainingConfig: any): number {
    const baseTokensPerSecond = computeConfig.gpuCount * computeConfig.gpuMemoryGb * 1000;
    const efficiency = trainingConfig.gradientCheckpointing ? 0.7 : 1.0;
    const precisionFactor = trainingConfig.bf16 ? 1.5 : (trainingConfig.fp16 ? 1.3 : 1.0);
    return baseTokensPerSecond * efficiency * precisionFactor;
  }

  private getGpuHourlyRate(gpuType: string): number {
    const rates: Record<string, number> = {
      'A100-40GB': 2.5,
      'A100-80GB': 3.5,
      'H100-80GB': 8.0,
      'H100-94GB': 10.0,
      'V100-32GB': 1.5,
      'T4-16GB': 0.5,
      'L4-24GB': 0.8,
      'A10G-24GB': 1.2,
    };
    return rates[gpuType] || 2.0;
  }

  private calculateTotalSteps(trainingConfig: any, numTrainSamples: number): number {
    const stepsPerEpoch = Math.ceil(numTrainSamples / (trainingConfig.batchSize * trainingConfig.gradientAccumulationSteps));
    return stepsPerEpoch * trainingConfig.numEpochs;
  }

  async getStatistics(organizationId: string): Promise<any> {
    const [totalJobs, completedJobs, failedJobs, runningJobs, totalCost] = await Promise.all([
      this.jobRepository.count({ where: { organizationId } }),
      this.jobRepository.count({ where: { organizationId, status: FinetuningStatus.COMPLETED } }),
      this.jobRepository.count({ where: { organizationId, status: FinetuningStatus.FAILED } }),
      this.jobRepository.count({ where: { organizationId, status: In([FinetuningStatus.TRAINING, FinetuningStatus.PREPARING_DATA, FinetuningStatus.VALIDATING]) } }),
      this.jobRepository
        .createQueryBuilder('job')
        .select('SUM(job.costUsd)', 'total')
        .where('job.organizationId = :organizationId', { organizationId })
        .getRawOne(),
    ]);

    const avgTrainingTime = await this.jobRepository
      .createQueryBuilder('job')
      .select('AVG(EXTRACT(EPOCH FROM (job.completedAt - job.startedAt))/3600)', 'avgHours')
      .where('job.organizationId = :organizationId', { organizationId })
      .andWhere('job.status = :status', { status: FinetuningStatus.COMPLETED })
      .getRawOne();

    return {
      totalJobs,
      completedJobs,
      failedJobs,
      runningJobs,
      successRate: totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0,
      totalCostUsd: parseFloat(totalCost?.total || '0'),
      avgTrainingTimeHours: parseFloat(avgTrainingTime?.avgHours || '0'),
    };
  }

  async getAvailableGpuTypes(): Promise<Array<{ type: string; name: string; memoryGb: number; hourlyRate: number }>> {
    return [
      { type: 'A100-40GB', name: 'NVIDIA A100 40GB', memoryGb: 40, hourlyRate: 2.5 },
      { type: 'A100-80GB', name: 'NVIDIA A100 80GB', memoryGb: 80, hourlyRate: 3.5 },
      { type: 'H100-80GB', name: 'NVIDIA H100 80GB', memoryGb: 80, hourlyRate: 8.0 },
      { type: 'H100-94GB', name: 'NVIDIA H100 94GB (HBM3)', memoryGb: 94, hourlyRate: 10.0 },
      { type: 'V100-32GB', name: 'NVIDIA V100 32GB', memoryGb: 32, hourlyRate: 1.5 },
      { type: 'T4-16GB', name: 'NVIDIA T4 16GB', memoryGb: 16, hourlyRate: 0.5 },
      { type: 'L4-24GB', name: 'NVIDIA L4 24GB', memoryGb: 24, hourlyRate: 0.8 },
      { type: 'A10G-24GB', name: 'NVIDIA A10G 24GB', memoryGb: 24, hourlyRate: 1.2 },
    ];
  }

  async getSupportedArchitectures(): Promise<Array<{ value: ModelArchitecture; name: string; description: string }>> {
    return [
      { value: ModelArchitecture.LLAMA, name: 'LLaMA', description: 'Meta LLaMA family (LLaMA, LLaMA 2, CodeLLaMA)' },
      { value: ModelArchitecture.MISTRAL, name: 'Mistral', description: 'Mistral AI models (Mistral 7B, Mixtral 8x7B)' },
      { value: ModelArchitecture.FALCON, name: 'Falcon', description: 'TII Falcon models (Falcon 7B, 40B, 180B)' },
      { value: ModelArchitecture.GPT_NEOX, name: 'GPT-NeoX', description: 'EleutherAI GPT-NeoX models' },
      { value: ModelArchitecture.BLOOM, name: 'BLOOM', description: 'BigScience BLOOM multilingual models' },
      { value: ModelArchitecture.BERT, name: 'BERT', description: 'Google BERT and variants' },
      { value: ModelArchitecture.ROBERTA, name: 'RoBERTa', description: 'Facebook RoBERTa models' },
      { value: ModelArchitecture.T5, name: 'T5', description: 'Google T5 text-to-text transfer transformer' },
      { value: ModelArchitecture.FLAN_T5, name: 'FLAN-T5', description: 'Instruction-tuned T5 variants' },
      { value: ModelArchitecture.CODE_LLAMA, name: 'CodeLLaMA', description: 'Meta CodeLLaMA for code generation' },
      { value: ModelArchitecture.STAR_CODER, name: 'StarCoder', description: 'BigCode StarCoder models' },
      { value: ModelArchitecture.MPT, name: 'MPT', description: 'MosaicML MPT models' },
      { value: ModelArchitecture.CUSTOM, name: 'Custom', description: 'Custom architecture' },
    ];
  }

  async getSupportedMethods(architecture: ModelArchitecture): Promise<Array<{ value: FinetuningMethod; name: string; description: string; recommended: boolean }>> {
    const allMethods = [
      { value: FinetuningMethod.FULL_FINETUNING, name: 'Full Finetuning', description: 'Update all model parameters', recommended: false },
      { value: FinetuningMethod.LORA, name: 'LoRA', description: 'Low-Rank Adaptation (recommended for most cases)', recommended: true },
      { value: FinetuningMethod.QLORA, name: 'QLoRA', description: 'Quantized LoRA for memory efficiency', recommended: true },
      { value: FinetuningMethod.PREFIX_TUNING, name: 'Prefix Tuning', description: 'Prepend trainable vectors to input', recommended: false },
      { value: FinetuningMethod.PROMPT_TUNING, name: 'Prompt Tuning', description: 'Learn soft prompts', recommended: false },
      { value: FinetuningMethod.ADAPTERS, name: 'Adapters', description: 'Bottleneck adapter layers', recommended: false },
      { value: FinetuningMethod.BITFIT, name: 'BitFit', description: 'Only train bias terms', recommended: false },
      { value: FinetuningMethod.IA3, name: 'IA³', description: 'Infused Adapter by Inhibiting and Amplifying', recommended: false },
      { value: FinetuningMethod.PROMPT_TUNING_V2, name: 'Prompt Tuning v2', description: 'Improved prompt tuning with initialization', recommended: false },
      { value: FinetuningMethod.CUSTOM, name: 'Custom', description: 'Custom finetuning method', recommended: false },
    ];

    if (architecture === ModelArchitecture.BERT || architecture === ModelArchitecture.ROBERTA || architecture === ModelArchitecture.T5 || architecture === ModelArchitecture.FLAN_T5) {
      return allMethods.filter(m => 
        [FinetuningMethod.FULL_FINETUNING, FinetuningMethod.LORA, FinetuningMethod.ADAPTERS, FinetuningMethod.BITFIT].includes(m.value)
      );
    }

    return allMethods;
  }
}