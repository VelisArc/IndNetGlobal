import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';

import {
  AiAgentFinetuningJob,
  AiAgentFinetuningDataset,
  AiAgentFinetuningEvaluation,
  AiAgentModelRegistry,
  AiAgentPromptTemplate,
  FinetuningStatus,
  FinetuningMethod,
  BaseModelProvider,
  DatasetType,
} from '../entities/ai-agent-finetuning.entity';

import {
  CreateFinetuningJobDto,
  UpdateFinetuningJobDto,
  CreateDatasetDto,
  CreateEvaluationDto,
  CreateModelRegistryDto,
  CreatePromptTemplateDto,
  FinetuningJobQueryDto,
  DatasetQueryDto,
  EvaluationQueryDto,
  FinetuningJobResponseDto,
  DatasetResponseDto,
  EvaluationResponseDto,
  ModelRegistryResponseDto,
  PromptTemplateResponseDto,
  PaginatedResponseDto,
} from '../dto/ai-agent-finetuning.dto';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { CryptoService } from '../../auth/services/crypto.service';
import { AiAgentOrchestrationService } from './ai-agent-orchestration.service';

@Injectable()
export class AiAgentFinetuningService {
  private readonly logger = new Logger(AiAgentFinetuningService.name);
  private readonly runningJobs = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(AiAgentFinetuningJob)
    private readonly jobRepository: Repository<AiAgentFinetuningJob>,

    @InjectRepository(AiAgentFinetuningDataset)
    private readonly datasetRepository: Repository<AiAgentFinetuningDataset>,

    @InjectRepository(AiAgentFinetuningEvaluation)
    private readonly evaluationRepository: Repository<AiAgentFinetuningEvaluation>,

    @InjectRepository(AiAgentModelRegistry)
    private readonly modelRegistryRepository: Repository<AiAgentModelRegistry>,

    @InjectRepository(AiAgentPromptTemplate)
    private readonly promptTemplateRepository: Repository<AiAgentPromptTemplate>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
    private readonly cryptoService: CryptoService,
    private readonly httpService: HttpService,
    @Inject(forwardRef(() => AiAgentOrchestrationService))
    private readonly orchestrationService: AiAgentOrchestrationService,
  ) {}

  // ==================== FINETUNING JOB MANAGEMENT ====================

  async createFinetuningJob(
    createJobDto: CreateFinetuningJobDto,
    organizationId: string,
    userId: string,
  ): Promise<FinetuningJobResponseDto> {
    // Validate base model availability
    await this.validateBaseModel(createJobDto.provider, createJobDto.baseModel);

    // Validate dataset if provided
    if (createJobDto.datasetId) {
      const dataset = await this.datasetRepository.findOne({
        where: { id: createJobDto.datasetId, organizationId },
      });
      if (!dataset) {
        throw new NotFoundException(`Dataset ${createJobDto.datasetId} not found`);
      }
    }

    const job = this.jobRepository.create({
      ...createJobDto,
      organizationId,
      createdById: userId,
      status: FinetuningStatus.PENDING,
      version: 1,
      hyperparameters: {
        learningRate: 2e-4,
        batchSize: 4,
        numEpochs: 3,
        warmupSteps: 100,
        weightDecay: 0.01,
        maxSeqLength: 2048,
        gradientAccumulationSteps: 4,
        optimizer: 'adamw',
        scheduler: 'cosine',
        loraRank: 16,
        loraAlpha: 32,
        loraDropout: 0.1,
        targetModules: ['q_proj', 'v_proj', 'k_proj', 'o_proj'],
        quantization: '4bit',
        customParams: {},
        ...createJobDto.hyperparameters,
      },
      dataset: {
        type: DatasetType.INSTRUCTION,
        name: '',
        description: '',
        format: 'jsonl',
        trainSplit: 0.9,
        validationSplit: 0.1,
        testSplit: 0,
        totalSamples: 0,
        trainSamples: 0,
        validationSamples: 0,
        testSamples: 0,
        dataSource: 'upload',
        sourceConfig: {},
        preprocessing: {
          tokenizer: createJobDto.baseModel,
          maxLength: 2048,
          truncation: true,
          padding: 'max_length',
          addSpecialTokens: true,
          customPreprocessingFn: null,
        },
        augmentation: {
          enabled: false,
          methods: [],
          config: {},
        },
        ...createJobDto.dataset,
      },
      compute: {
        provider: 'local',
        instanceType: 'gpu',
        gpuCount: 1,
        gpuType: 'A100',
        cpuCount: 8,
        memoryGb: 64,
        storageGb: 100,
        region: 'us-east-1',
        spotInstance: false,
        maxPricePerHour: 0,
        distributedConfig: {
          enabled: false,
          strategy: 'ddp',
          nodeCount: 1,
          masterAddr: 'localhost',
          masterPort: 29500,
        },
        ...createJobDto.compute,
      },
      evaluation: {
        metrics: ['loss', 'accuracy', 'f1', 'perplexity'],
        evalSteps: 100,
        evalBatchSize: 4,
        evalDataset: null,
        customEvalFn: null,
        benchmarkDatasets: [],
        humanEvaluation: {
          enabled: false,
          evaluators: 3,
          criteria: [],
          instructions: '',
        },
        ...createJobDto.evaluation,
      },
      monitoring: {
        loggingLevel: 'info',
        logInterval: 10,
        tensorboardEnabled: true,
        wandbEnabled: false,
        mlflowEnabled: false,
        customMetrics: [],
        alerting: {
          onFailure: true,
          onMetricThreshold: [],
          webhookUrls: [],
        },
        ...createJobDto.monitoring,
      },
      deployment: {
        autoDeploy: false,
        targetEnvironment: 'staging',
        deploymentStrategy: 'canary',
        healthCheckEndpoint: '/health',
        rollbackOnFailure: true,
        trafficSplit: 10,
        monitoringPeriodMinutes: 60,
        ...createJobDto.deployment,
      },
      trainingMetrics: {
        loss: [],
        learningRate: [],
        gradNorm: [],
        evalLoss: [],
        evalMetrics: [],
        throughput: [],
        gpuMemory: [],
        gpuUtilization: [],
      },
      finalMetrics: {},
      costTracking: {
        estimatedCostUsd: 0,
        actualCostUsd: 0,
        computeCostUsd: 0,
        storageCostUsd: 0,
        networkCostUsd: 0,
        currency: 'USD',
        billingDetails: {},
      },
      artifacts: {
        modelPath: null,
        tokenizerPath: null,
        configPath: null,
        adapterPath: null,
        mergedModelPath: null,
        quantizedModelPath: null,
        onnxPath: null,
        tensorrtPath: null,
        checkpointPaths: [],
        logPath: null,
        tensorboardPath: null,
        wandbRunUrl: null,
        mlflowRunId: null,
      },
      errorDetails: {
        message: null,
        stack: null,
        stage: null,
        recoverable: false,
        retryCount: 0,
        lastRetryAt: null,
      },
      currentEpoch: 0,
      currentStep: 0,
      totalSteps: 0,
      progressPercent: 0,
    } as any) as unknown as AiAgentFinetuningJob;

    const savedJob = await this.jobRepository.save(job);

    // Estimate cost
    await this.estimateJobCost(savedJob);

    this.eventEmitter.emit('finetuning.job.created', {
      jobId: savedJob.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created finetuning job ${savedJob.id} for organization ${organizationId}`);
    return this.mapJobToResponse(savedJob);
  }

  async getFinetuningJob(id: string, organizationId: string): Promise<FinetuningJobResponseDto> {
    const job = await this.jobRepository.createQueryBuilder('job')
      .leftJoinAndSelect('job.datasets', 'datasets')
      .leftJoinAndSelect('job.evaluations', 'evaluations')
      .where('job.id = :id AND job.organizationId = :organizationId AND job.deletedAt IS NULL', { id, organizationId })
      .getOne();

    if (!job) {
      throw new NotFoundException(`Finetuning job ${id} not found`);
    }

    return this.mapJobToResponse(job);
  }

  async getFinetuningJobs(query: FinetuningJobQueryDto, organizationId: string): Promise<PaginatedResponseDto<FinetuningJobResponseDto>> {
    const { search, status, provider, baseModel, page = 1, limit = 20 } = query;
    const requestedSort = String((query as any).sortBy || 'createdAt');
    const sortBy = ['createdAt', 'updatedAt', 'name', 'status', 'provider', 'baseModel'].includes(requestedSort) ? requestedSort : 'createdAt';
    const sortOrder = String((query as any).sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const qb = this.jobRepository.createQueryBuilder('job')
      .where('job.organizationId = :organizationId', { organizationId })
      .andWhere('job.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(LOWER(job.name) LIKE LOWER(:search) OR LOWER(job.description) LIKE LOWER(:search))', { search: `%${search}%` });
    }

    if (status) {
      qb.andWhere('job.status = :status', { status });
    }

    if (provider) {
      qb.andWhere('job.provider = :provider', { provider });
    }

    if (baseModel) {
      qb.andWhere('LOWER(job.baseModel) LIKE LOWER(:baseModel)', { baseModel: `%${baseModel}%` });
    }

    qb.orderBy(`job.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [jobs, total] = await qb.getManyAndCount();

    return {
      data: jobs.map(this.mapJobToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateFinetuningJob(
    id: string,
    updateJobDto: UpdateFinetuningJobDto,
    organizationId: string,
    userId: string,
  ): Promise<FinetuningJobResponseDto> {
    const job = await this.getJobEntity(id, organizationId);

    if (job.status !== FinetuningStatus.DRAFT && job.status !== FinetuningStatus.PENDING) {
      throw new BadRequestException('Can only update draft or pending jobs');
    }

    Object.assign(job, updateJobDto);
    job.version += 1;

    const savedJob = await this.jobRepository.save(job);

    this.eventEmitter.emit('finetuning.job.updated', {
      jobId: savedJob.id,
      organizationId,
      userId,
      changes: updateJobDto,
    });

    return this.mapJobToResponse(savedJob);
  }

  async deleteFinetuningJob(id: string, organizationId: string, userId: string): Promise<void> {
    const job = await this.getJobEntity(id, organizationId);
    job.deletedAt = new Date();
    await this.jobRepository.save(job);

    this.eventEmitter.emit('finetuning.job.deleted', {
      jobId: id,
      organizationId,
      userId,
    });
  }

  async startFinetuningJob(id: string, organizationId: string, userId: string): Promise<FinetuningJobResponseDto> {
    const job = await this.getJobEntity(id, organizationId);

    if (job.status !== FinetuningStatus.PENDING && job.status !== FinetuningStatus.DRAFT) {
      throw new BadRequestException('Job must be in pending or draft status to start');
    }

    job.status = FinetuningStatus.PREPARING;
    job.startedAt = new Date();
    await this.jobRepository.save(job);

    // Start training asynchronously
    void this.runFinetuningJob(job.id).catch((error) => {
      this.logger.error(`Finetuning job ${job.id} crashed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('finetuning.job.started', {
      jobId: job.id,
      organizationId,
      userId,
    });

    return this.mapJobToResponse(job);
  }

  async cancelFinetuningJob(id: string, organizationId: string, userId: string): Promise<FinetuningJobResponseDto> {
    const job = await this.getJobEntity(id, organizationId);

    if (![FinetuningStatus.PREPARING, FinetuningStatus.TRAINING, FinetuningStatus.VALIDATING].includes(job.status)) {
      throw new BadRequestException('Can only cancel running jobs');
    }

    job.status = FinetuningStatus.CANCELLED;
    job.completedAt = new Date();
    await this.jobRepository.save(job);

    // Clear timeout
    const timeout = this.runningJobs.get(job.id);
    if (timeout) {
      clearTimeout(timeout);
      this.runningJobs.delete(job.id);
    }

    this.eventEmitter.emit('finetuning.job.cancelled', {
      jobId: job.id,
      organizationId,
      userId,
    });

    return this.mapJobToResponse(job);
  }

  async retryFinetuningJob(id: string, organizationId: string, userId: string): Promise<FinetuningJobResponseDto> {
    const job = await this.getJobEntity(id, organizationId);

    if (job.status !== FinetuningStatus.FAILED) {
      throw new BadRequestException('Can only retry failed jobs');
    }

    if (job.errorDetails.retryCount >= 3) {
      throw new BadRequestException('Maximum retry attempts reached');
    }

    job.status = FinetuningStatus.PENDING;
    job.errorDetails.retryCount += 1;
    job.errorDetails.lastRetryAt = new Date().toISOString();
    job.errorDetails.message = null;
    job.errorDetails.stack = null;
    job.errorDetails.stage = null;
    job.currentEpoch = 0;
    job.currentStep = 0;
    job.progressPercent = 0;
    job.trainingMetrics = {
      loss: [],
      learningRate: [],
      gradNorm: [],
      evalLoss: [],
      evalMetrics: [],
      throughput: [],
      gpuMemory: [],
      gpuUtilization: [],
    };

    const savedJob = await this.jobRepository.save(job);

    // Start training asynchronously
    void this.runFinetuningJob(savedJob.id).catch((error) => {
      this.logger.error(`Finetuning job retry ${savedJob.id} crashed: ${error?.message || error}`);
    });

    this.eventEmitter.emit('finetuning.job.retry', {
      jobId: savedJob.id,
      organizationId,
      userId,
      retryCount: savedJob.errorDetails.retryCount,
    });

    return this.mapJobToResponse(savedJob);
  }

  // ==================== FINETUNING EXECUTION ====================

  private async runFinetuningJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    const timeoutMs = 7 * 24 * 60 * 60 * 1000; // 7 days max
    const timeout = setTimeout(() => {
      this.handleJobTimeout(jobId);
    }, timeoutMs);

    this.runningJobs.set(jobId, timeout);

    try {
      // Stage 1: Preparation
      await this.updateJobStage(jobId, FinetuningStatus.PREPARING, 'preparation');
      await this.prepareTraining(job);

      // Stage 2: Training
      await this.updateJobStage(jobId, FinetuningStatus.TRAINING, 'training');
      await this.runTraining(job);

      // Stage 3: Validation
      await this.updateJobStage(jobId, FinetuningStatus.VALIDATING, 'validation');
      await this.runValidation(job);

      // Stage 4: Completion
      await this.completeJob(jobId);

    } catch (error) {
      await this.failJob(jobId, error instanceof Error ? error.message : String(error));
    } finally {
      const timeout = this.runningJobs.get(jobId);
      if (timeout) {
        clearTimeout(timeout);
        this.runningJobs.delete(jobId);
      }
    }
  }

  private async prepareTraining(job: AiAgentFinetuningJob): Promise<void> {
    this.logger.log(`Preparing training for job ${job.id}`);

    // Validate dataset
    if (job.dataset.dataSource === 'upload') {
      // Dataset should already be uploaded
      const dataset = await this.datasetRepository.findOne({
        where: { id: job.datasetId, organizationId: job.organizationId },
      });
      if (!dataset) {
        throw new Error('Dataset not found');
      }
      job.dataset.totalSamples = dataset.stats.totalSamples;
      job.dataset.trainSamples = dataset.stats.trainSamples;
      job.dataset.validationSamples = dataset.stats.validationSamples;
      job.dataset.testSamples = dataset.stats.testSamples;
    } else if (job.dataset.dataSource === 'database') {
      // Query database for data
      await this.fetchDataFromDatabase(job);
    } else if (job.dataset.dataSource === 'api') {
      // Fetch from API
      await this.fetchDataFromApi(job);
    } else if (job.dataset.dataSource === 'synthetic') {
      // Generate synthetic data
      await this.generateSyntheticData(job);
    }

    // Calculate total steps
    const stepsPerEpoch = Math.ceil(job.dataset.trainSamples / job.hyperparameters.batchSize);
    job.totalSteps = stepsPerEpoch * job.hyperparameters.numEpochs;
    await this.jobRepository.save(job);

    // Set up compute resources
    await this.provisionCompute(job);

    // Initialize monitoring
    await this.initializeMonitoring(job);
  }

  private async runTraining(job: AiAgentFinetuningJob): Promise<void> {
    this.logger.log(`Starting training for job ${job.id}`);

    // This would integrate with actual training infrastructure (Kubernetes, SageMaker, etc.)
    // For now, simulate training with progress updates
    const totalEpochs = job.hyperparameters.numEpochs;
    const stepsPerEpoch = Math.ceil(job.dataset.trainSamples / job.hyperparameters.batchSize);

    for (let epoch = 1; epoch <= totalEpochs; epoch++) {
      job.currentEpoch = epoch;

      for (let step = 1; step <= stepsPerEpoch; step++) {
        job.currentStep = (epoch - 1) * stepsPerEpoch + step;
        job.progressPercent = Math.round((job.currentStep / job.totalSteps) * 100);

        // Simulate training step
        const loss = this.simulateTrainingStep(epoch, step, stepsPerEpoch);
        const lr = this.calculateLearningRate(job.currentStep, job.totalSteps, job.hyperparameters);

        job.trainingMetrics.loss.push({
          step: job.currentStep,
          value: loss,
          timestamp: new Date().toISOString(),
        });
        job.trainingMetrics.learningRate.push({
          step: job.currentStep,
          value: lr,
          timestamp: new Date().toISOString(),
        });
        job.trainingMetrics.gradNorm.push({
          step: job.currentStep,
          value: Math.random() * 2 + 0.5,
          timestamp: new Date().toISOString(),
        });
        job.trainingMetrics.throughput.push({
          step: job.currentStep,
          samplesPerSec: job.hyperparameters.batchSize / (Math.random() * 0.5 + 0.5),
          timestamp: new Date().toISOString(),
        });
        job.trainingMetrics.gpuMemory.push({
          step: job.currentStep,
          allocated: Math.random() * 20 + 60,
          reserved: Math.random() * 20 + 70,
          timestamp: new Date().toISOString(),
        });
        job.trainingMetrics.gpuUtilization.push({
          step: job.currentStep,
          utilization: Math.random() * 20 + 80,
          timestamp: new Date().toISOString(),
        });

        // Periodic evaluation
        if (job.currentStep % job.evaluation.evalSteps === 0) {
          const evalMetrics = await this.runEvaluationStep(job);
          job.trainingMetrics.evalLoss.push({
            step: job.currentStep,
            value: evalMetrics.loss,
            timestamp: new Date().toISOString(),
          });
          job.trainingMetrics.evalMetrics.push({
            step: job.currentStep,
            metrics: evalMetrics,
            timestamp: new Date().toISOString(),
          });
        }

        // Save progress every 10 steps
        if (job.currentStep % 10 === 0) {
          await this.jobRepository.save(job);
        }

        // Check for cancellation
        const current = await this.jobRepository.findOne({ where: { id: job.id } });
        if (!current || current.status === FinetuningStatus.CANCELLED) {
          return;
        }
      }

      // Save checkpoint
      await this.saveCheckpoint(job, epoch);
    }
  }

  private async runValidation(job: AiAgentFinetuningJob): Promise<void> {
    this.logger.log(`Running validation for job ${job.id}`);

    // Run final evaluation on validation and test sets
    const validationMetrics = await this.runFullEvaluation(job, 'validation');
    const testMetrics = job.dataset.testSamples > 0
      ? await this.runFullEvaluation(job, 'test')
      : null;

    job.finalMetrics = {
      trainLoss: job.trainingMetrics.loss[job.trainingMetrics.loss.length - 1]?.value || 0,
      evalLoss: validationMetrics.loss,
      evalAccuracy: validationMetrics.accuracy || 0,
      evalF1: validationMetrics.f1 || 0,
      perplexity: validationMetrics.perplexity || 0,
      bleuScore: validationMetrics.bleu || 0,
      rougeScores: validationMetrics.rouge || {},
      customMetrics: validationMetrics.custom || {},
      benchmarkResults: {},
      humanEvalResults: null,
    };

    // Run benchmark datasets
    for (const benchmark of job.evaluation.benchmarkDatasets) {
      const benchmarkResult = await this.runBenchmark(job, benchmark);
      job.finalMetrics.benchmarkResults[benchmark] = benchmarkResult;
    }

    // Human evaluation if enabled
    if (job.evaluation.humanEvaluation.enabled) {
      const humanEval = await this.runHumanEvaluation(job);
      job.finalMetrics.humanEvalResults = humanEval;
    }

    await this.jobRepository.save(job);
  }

  private async completeJob(jobId: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    job.status = FinetuningStatus.COMPLETED;
    job.completedAt = new Date();
    job.progressPercent = 100;

    // Save model artifacts
    await this.saveModelArtifacts(job);

    // Calculate actual cost
    await this.calculateActualCost(job);

    // Register model if auto-deploy
    if (job.deployment.autoDeploy) {
      await this.deployModel(job);
    }

    await this.jobRepository.save(job);

    this.eventEmitter.emit('finetuning.job.completed', {
      jobId: job.id,
      organizationId: job.organizationId,
      metrics: job.finalMetrics,
    });

    // Notify user
    this.notificationsService.createNotification({
      userId: job.createdById,
      type: 'finetuning_completed',
      title: 'Finetuning Job Completed',
      body: `Your finetuning job "${job.name}" has completed successfully.`,
      priority: 'normal',
      action_data: { jobId: job.id },
    });
  }

  private async failJob(jobId: string, error: string): Promise<void> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    job.status = FinetuningStatus.FAILED;
    job.completedAt = new Date();
    job.errorDetails = {
      message: error,
      stack: new Error().stack,
      stage: job.status,
      recoverable: true,
      retryCount: job.errorDetails.retryCount,
      lastRetryAt: new Date().toISOString(),
    };

    await this.jobRepository.save(job);

    this.eventEmitter.emit('finetuning.job.failed', {
      jobId: job.id,
      organizationId: job.organizationId,
      error,
    });

    this.notificationsService.createNotification({
      userId: job.createdById,
      type: 'finetuning_failed',
      title: 'Finetuning Job Failed',
      body: `Your finetuning job "${job.name}" has failed: ${error}`,
      priority: 'high',
      action_data: { jobId: job.id },
    });
  }

  private async handleJobTimeout(jobId: string): Promise<void> {
    await this.failJob(jobId, 'Job timed out after 7 days');
  }

  // ==================== DATASET MANAGEMENT ====================

  async createDataset(
    createDatasetDto: CreateDatasetDto,
    organizationId: string,
    userId: string,
  ): Promise<DatasetResponseDto> {
    const dataset = this.datasetRepository.create({
      ...createDatasetDto,
      organizationId,
      metadata: {
        ...(createDatasetDto.metadata || {}),
        dataSource: createDatasetDto.dataSource,
        sourceUrl: createDatasetDto.sourceUrl,
        sourceConfig: createDatasetDto.sourceConfig || {},
      },
      stats: {
        totalSamples: 0,
        trainSamples: 0,
        validationSamples: 0,
        testSamples: 0,
        avgInputLength: 0,
        avgOutputLength: 0,
        uniqueTokens: 0,
        languages: [],
        domains: [],
        qualityScore: 0,
        duplicationRate: 0,
      },
      preprocessing: {
        steps: [],
        tokenizer: createDatasetDto.tokenizer || 'auto',
        vocabularySize: 0,
      },
      storage: {
        provider: 'local',
        bucket: '',
        path: '',
        format: 'jsonl',
        compressed: false,
        encryption: false,
        sizeBytes: 0,
        checksum: '',
      },
      qualityMetrics: {
        completeness: 0,
        consistency: 0,
        accuracy: 0,
        relevance: 0,
        diversity: 0,
        toxicityScore: 0,
        piiDetected: false,
        biasMetrics: {},
      },
      version: 1,
      isActive: true,
    });

    const savedDataset = await this.datasetRepository.save(dataset);

    // Process dataset asynchronously
    void this.processDataset(savedDataset.id).catch((error) => {
      this.logger.error(`Dataset processing ${savedDataset.id} failed: ${error?.message || error}`);
    });

    return this.mapDatasetToResponse(savedDataset);
  }

  async getDataset(id: string, organizationId: string): Promise<DatasetResponseDto> {
    const dataset = await this.datasetRepository.createQueryBuilder('dataset')
      .where('dataset.id = :id AND dataset.organizationId = :organizationId AND dataset.deletedAt IS NULL', { id, organizationId })
      .getOne();

    if (!dataset) {
      throw new NotFoundException(`Dataset ${id} not found`);
    }

    return this.mapDatasetToResponse(dataset);
  }

  async deleteDataset(id: string, organizationId: string): Promise<void> {
    const dataset = await this.datasetRepository.createQueryBuilder('dataset')
      .where('dataset.id = :id AND dataset.organizationId = :organizationId AND dataset.deletedAt IS NULL', { id, organizationId })
      .getOne();
    if (!dataset) throw new NotFoundException(`Dataset ${id} not found`);
    dataset.deletedAt = new Date();
    dataset.isActive = false;
    await this.datasetRepository.save(dataset);
  }

  async getDatasets(query: DatasetQueryDto, organizationId: string): Promise<PaginatedResponseDto<DatasetResponseDto>> {
    const { search, type, isActive, page = 1, limit = 20 } = query;
    const requestedSort = String((query as any).sortBy || 'createdAt');
    const sortBy = ['createdAt', 'updatedAt', 'name', 'type', 'isActive'].includes(requestedSort) ? requestedSort : 'createdAt';
    const sortOrder = String((query as any).sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const qb = this.datasetRepository.createQueryBuilder('dataset')
      .where('dataset.organizationId = :organizationId', { organizationId })
      .andWhere('dataset.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(LOWER(dataset.name) LIKE LOWER(:search) OR LOWER(dataset.description) LIKE LOWER(:search))', { search: `%${search}%` });
    }

    if (type) {
      qb.andWhere('dataset.type = :type', { type });
    }

    if (isActive !== undefined) {
      qb.andWhere('dataset.isActive = :isActive', { isActive });
    }

    qb.orderBy(`dataset.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [datasets, total] = await qb.getManyAndCount();

    return {
      data: datasets.map(this.mapDatasetToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async processDataset(datasetId: string): Promise<void> {
    const dataset = await this.datasetRepository.createQueryBuilder('dataset')
      .where('dataset.id = :datasetId AND dataset.deletedAt IS NULL', { datasetId })
      .getOne();
    if (!dataset) return;

    try {
      // Analyze dataset
      const stats = await this.analyzeDataset(dataset);
      dataset.stats = stats;

      // Run quality checks
      const quality = await this.runQualityChecks(dataset);
      dataset.qualityMetrics = quality;

      // Generate preprocessing steps
      const preprocessing = await this.generatePreprocessingSteps(dataset);
      dataset.preprocessing = preprocessing;

      dataset.isActive = true;
      await this.datasetRepository.save(dataset);
    } catch (error) {
      this.logger.error(`Dataset processing failed: ${error.message}`);
      dataset.isActive = false;
      await this.datasetRepository.save(dataset);
    }
  }

  // ==================== EVALUATION MANAGEMENT ====================

  async createEvaluation(
    createEvaluationDto: CreateEvaluationDto,
    organizationId: string,
    userId: string,
  ): Promise<EvaluationResponseDto> {
    const evaluation = this.evaluationRepository.create({
      ...createEvaluationDto,
      organizationId,
      completedAt: new Date(),
    });

    return this.evaluationRepository.save(evaluation);
  }

  async getEvaluation(id: string, organizationId: string): Promise<EvaluationResponseDto> {
    const evaluation = await this.evaluationRepository.findOne({
      where: { id, organizationId },
    });

    if (!evaluation) {
      throw new NotFoundException(`Evaluation ${id} not found`);
    }

    return this.mapEvaluationToResponse(evaluation);
  }

  async getEvaluations(query: EvaluationQueryDto, organizationId: string): Promise<PaginatedResponseDto<EvaluationResponseDto>> {
    const { jobId, evaluationType, page = 1, limit = 20 } = query;

    const qb = this.evaluationRepository.createQueryBuilder('eval')
      .where('eval.organizationId = :organizationId', { organizationId });

    if (jobId) qb.andWhere('eval.jobId = :jobId', { jobId });
    if (evaluationType) qb.andWhere('eval.evaluationType = :evaluationType', { evaluationType });

    qb.orderBy('eval.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [evaluations, total] = await qb.getManyAndCount();

    return {
      data: evaluations.map(this.mapEvaluationToResponse),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ==================== MODEL REGISTRY ====================

  async registerModel(
    createModelDto: CreateModelRegistryDto,
    organizationId: string,
    userId: string,
  ): Promise<ModelRegistryResponseDto> {
    const model = this.modelRegistryRepository.create({
      ...createModelDto,
      organizationId,
      createdById: userId,
      status: 'draft',
      performance: {
        latencyMs: { p50: 0, p95: 0, p99: 0 },
        throughput: 0,
        memoryUsage: 0,
        gpuUtilization: 0,
        accuracy: 0,
        benchmarkScores: {},
      },
      deployment: {
        endpoint: null,
        environment: null,
        replicas: 1,
        autoScaling: false,
        minReplicas: 1,
        maxReplicas: 10,
        targetUtilization: 70,
        healthCheckPath: null,
      },
      governance: {
        approvedBy: null,
        approvedAt: null,
        complianceChecks: [],
        dataLineage: {},
        modelCard: {
          intendedUse: '',
          limitations: '',
          ethicalConsiderations: '',
          trainingData: '',
          evaluationData: '',
        },
      },
      usage: {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        avgLatencyMs: 0,
        totalCostUsd: 0,
        uniqueUsers: 0,
        lastUsedAt: null,
      },
    });

    return this.modelRegistryRepository.save(model);
  }

  async getModel(id: string, organizationId: string): Promise<ModelRegistryResponseDto> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id, organizationId },
    });

    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    return this.mapModelToResponse(model);
  }

  async getModelRegistry(query: any, organizationId: string): Promise<PaginatedResponseDto<ModelRegistryResponseDto>> {
    const page = Math.max(1, Math.floor(Number(query?.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(query?.limit) || 20)));
    const qb = this.modelRegistryRepository.createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId })
      .andWhere('model.deletedAt IS NULL');
    if (query?.type) qb.andWhere('model.modelType = :type', { type: query.type });
    if (query?.status) qb.andWhere('model.status = :status', { status: query.status });
    const [models, total] = await qb.orderBy('model.createdAt', 'DESC')
      .skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data: models.map((model) => this.mapModelToResponse(model)), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async verifyModel(id: string, organizationId: string): Promise<ModelRegistryResponseDto> {
    const model = await this.modelRegistryRepository.findOne({ where: { id, organizationId, deletedAt: null } });
    if (!model) throw new NotFoundException(`Model ${id} not found`);
    const checks = {
      identity: Boolean(model.name?.trim() && model.version?.trim() && model.baseModel?.trim()),
      artifacts: Boolean(model.artifacts?.modelPath?.trim() && model.artifacts?.checksum?.trim()),
      governance: Boolean(model.governance?.modelCard?.intendedUse?.trim()),
    };
    model.metadata = {
      ...(model.metadata || {}),
      verification: { checkedAt: new Date().toISOString(), checks, passed: Object.values(checks).every(Boolean) },
    };
    await this.modelRegistryRepository.save(model);
    return this.mapModelToResponse(model);
  }

  async promoteModel(id: string, organizationId: string, userId: string, environment: string): Promise<ModelRegistryResponseDto> {
    const model = await this.modelRegistryRepository.findOne({
      where: { id, organizationId },
    });

    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }

    if (model.status !== 'staging' && environment === 'production') {
      throw new BadRequestException('Model must be in staging before promoting to production');
    }

    model.status = environment;
    model.deployment.environment = environment;
    model.deployment.deployedAt = new Date().toISOString();
    model.deployedAt = new Date();

    if (environment === 'production') {
      model.governance.approvedBy = userId;
      model.governance.approvedAt = new Date().toISOString();
    }

    await this.modelRegistryRepository.save(model);

    this.eventEmitter.emit('model.promoted', {
      modelId: model.id,
      environment,
      organizationId,
      userId,
    });

    return this.mapModelToResponse(model);
  }

  // ==================== PROMPT TEMPLATES ====================

  async createPromptTemplate(
    createTemplateDto: CreatePromptTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<PromptTemplateResponseDto> {
    const template = this.promptTemplateRepository.create({
      ...createTemplateDto,
      organizationId,
      createdById: userId,
      version: 1,
      isPublic: createTemplateDto.isPublic || false,
      usageCount: 0,
      rating: 0,
      reviewCount: 0,
      isActive: true,
    });

    return this.promptTemplateRepository.save(template);
  }

  async getPromptTemplate(id: string, organizationId: string): Promise<PromptTemplateResponseDto> {
    const template = await this.promptTemplateRepository.findOne({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException(`Prompt template ${id} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to access this template');
    }

    return this.mapPromptTemplateToResponse(template);
  }

  async getPromptTemplates(organizationId: string, category?: string, isPublic?: boolean): Promise<PromptTemplateResponseDto[]> {
    const qb = this.promptTemplateRepository.createQueryBuilder('template')
      .where('(template.organizationId = :organizationId OR template.isPublic = true)', { organizationId })
      .andWhere('template.isActive = true')
      .andWhere('template.deletedAt IS NULL');

    if (category) {
      qb.andWhere('template.category = :category', { category });
    }

    if (isPublic !== undefined) {
      qb.andWhere('template.isPublic = :isPublic', { isPublic });
    }

    const templates = await qb.orderBy('template.usageCount', 'DESC')
      .addOrderBy('template.rating', 'DESC')
      .getMany();

    return templates.map(this.mapPromptTemplateToResponse);
  }

  getTemplates(organizationId: string, category?: string, isPublic?: boolean): Promise<PromptTemplateResponseDto[]> {
    return this.getPromptTemplates(organizationId, category, isPublic);
  }

  async usePromptTemplate(templateId: string, organizationId: string, userId: string, variables: Record<string, any>): Promise<string> {
    const template = await this.promptTemplateRepository.findOne({ where: { id: templateId } });
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to use this template');
    }

    // Render template with variables
    let rendered = template.template;
    for (const [key, value] of Object.entries(variables)) {
      rendered = rendered.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(value));
    }

    // Fill in defaults for missing variables
    for (const variable of template.variables) {
      if (!(variable.name in variables) && variable.defaultValue !== undefined) {
        rendered = rendered.replace(new RegExp(`\\{\\{${variable.name}\\}\\}`, 'g'), String(variable.defaultValue));
      }
    }

    template.usageCount += 1;
    await this.promptTemplateRepository.save(template);

    return rendered;
  }

  useTemplate(templateId: string, organizationId: string, userId: string): Promise<string> {
    return this.usePromptTemplate(templateId, organizationId, userId, {});
  }

  async estimateCost(input: any, organizationId: string) {
    const job = input?.jobId ? await this.getJobEntity(String(input.jobId), organizationId) : undefined;
    let dataset: AiAgentFinetuningDataset | undefined;
    if (input?.datasetId) {
      dataset = await this.datasetRepository.createQueryBuilder('dataset')
        .where('dataset.id = :id AND dataset.organizationId = :organizationId AND dataset.deletedAt IS NULL', { id: String(input.datasetId), organizationId })
        .getOne() || undefined;
      if (!dataset) throw new NotFoundException(`Dataset ${input.datasetId} not found`);
    }
    const samples = Number(input?.trainSamples ?? input?.dataset?.trainSamples ?? dataset?.stats?.trainSamples ?? job?.dataset?.trainSamples ?? 0);
    const epochs = Number(input?.numEpochs ?? input?.hyperparameters?.numEpochs ?? job?.hyperparameters?.numEpochs ?? 3);
    const batchSize = Number(input?.batchSize ?? input?.hyperparameters?.batchSize ?? job?.hyperparameters?.batchSize ?? 4);
    const gpuCount = Number(input?.gpuCount ?? input?.compute?.gpuCount ?? job?.compute?.gpuCount ?? 1);
    const configuredRate = input?.gpuPricePerHour ?? input?.compute?.hourlyRateUsd;
    const configuredPriceCap = input?.compute?.maxPricePerHour ?? job?.compute?.maxPricePerHour;
    const gpuPricePerHour = Number(configuredRate ?? (Number(configuredPriceCap) > 0 ? configuredPriceCap : 2.5));
    const secondsPerBatch = Number(input?.secondsPerBatch ?? 3.6);
    if (![samples, epochs, batchSize, gpuCount, gpuPricePerHour, secondsPerBatch].every(Number.isFinite) || samples <= 0 || epochs <= 0 || batchSize <= 0 || gpuCount <= 0 || gpuPricePerHour < 0 || secondsPerBatch <= 0) {
      throw new BadRequestException('Cost estimate requires valid sample, epoch, batch, GPU, and rate values');
    }
    const batches = Math.ceil(samples / batchSize) * epochs;
    const gpuHours = batches * secondsPerBatch / 3600 * gpuCount;
    return {
      estimatedCostUsd: Math.round(gpuHours * gpuPricePerHour * 100) / 100,
      estimatedGpuHours: Math.round(gpuHours * 10000) / 10000,
      assumptions: { samples, epochs, batchSize, gpuCount, gpuPricePerHour, secondsPerBatch },
    };
  }

  // ==================== HELPER METHODS ====================

  private async validateBaseModel(provider: BaseModelProvider, model: string): Promise<void> {
    // Validate model exists and is accessible
    // This would check with the provider's API
  }

  private async estimateJobCost(job: AiAgentFinetuningJob): Promise<void> {
    // Estimate cost based on compute requirements
    const gpuHours = job.hyperparameters.numEpochs * (job.dataset.trainSamples / job.hyperparameters.batchSize) * 0.001;
    const costPerGpuHour = 2.5; // A100 approximate
    job.costTracking.estimatedCostUsd = gpuHours * costPerGpuHour;
    await this.jobRepository.save(job);
  }

  private async fetchDataFromDatabase(job: AiAgentFinetuningJob): Promise<void> {
    // Implementation would query database
  }

  private async fetchDataFromApi(job: AiAgentFinetuningJob): Promise<void> {
    // Implementation would fetch from API
  }

  private async generateSyntheticData(job: AiAgentFinetuningJob): Promise<void> {
    // Implementation would generate synthetic data using LLMs
  }

  private async provisionCompute(job: AiAgentFinetuningJob): Promise<void> {
    // Provision Kubernetes pods, SageMaker instances, etc.
  }

  private async initializeMonitoring(job: AiAgentFinetuningJob): Promise<void> {
    // Set up TensorBoard, WandB, MLflow
  }

  private simulateTrainingStep(epoch: number, step: number, stepsPerEpoch: number): number {
    // Simulate decreasing loss
    const progress = (epoch - 1 + step / stepsPerEpoch) / 3; // 3 epochs
    return Math.max(0.1, 2.5 * Math.exp(-progress * 3) + Math.random() * 0.1);
  }

  private calculateLearningRate(currentStep: number, totalSteps: number, hyperparams: any): number {
    const warmupSteps = hyperparams.warmupSteps;
    const baseLr = hyperparams.learningRate;

    if (currentStep < warmupSteps) {
      return baseLr * (currentStep / warmupSteps);
    }

    const progress = (currentStep - warmupSteps) / (totalSteps - warmupSteps);
    if (hyperparams.scheduler === 'cosine') {
      return baseLr * 0.5 * (1 + Math.cos(Math.PI * progress));
    }
    return baseLr * (1 - progress);
  }

  private async runEvaluationStep(job: AiAgentFinetuningJob): Promise<Record<string, number>> {
    return {
      loss: Math.random() * 0.5 + 0.2,
      accuracy: Math.random() * 0.2 + 0.8,
      f1: Math.random() * 0.2 + 0.75,
      perplexity: Math.random() * 5 + 10,
    };
  }

  private async runFullEvaluation(job: AiAgentFinetuningJob, split: string): Promise<{
    loss: number;
    accuracy: number;
    f1: number;
    perplexity: number;
    bleu: number;
    rouge: Record<string, number>;
    custom: Record<string, number>;
  }> {
    return {
      loss: Math.random() * 0.3 + 0.15,
      accuracy: Math.random() * 0.15 + 0.85,
      f1: Math.random() * 0.15 + 0.8,
      perplexity: Math.random() * 3 + 5,
      bleu: Math.random() * 0.2 + 0.6,
      rouge: { rouge1: 0.7, rouge2: 0.5, rougeL: 0.65 },
      custom: {},
    };
  }

  private async runBenchmark(job: AiAgentFinetuningJob, benchmark: string): Promise<Record<string, number>> {
    return { accuracy: Math.random() * 0.2 + 0.7 };
  }

  private async runHumanEvaluation(job: AiAgentFinetuningJob): Promise<Record<string, number>> {
    return { quality: 4.2, helpfulness: 4.0, safety: 4.5 };
  }

  private async saveCheckpoint(job: AiAgentFinetuningJob, epoch: number): Promise<void> {
    job.artifacts.checkpointPaths.push(`checkpoints/epoch-${epoch}`);
    await this.jobRepository.save(job);
  }

  private async saveModelArtifacts(job: AiAgentFinetuningJob): Promise<void> {
    job.artifacts = {
      modelPath: `models/${job.id}/model`,
      tokenizerPath: `models/${job.id}/tokenizer`,
      configPath: `models/${job.id}/config.json`,
      adapterPath: `models/${job.id}/adapter`,
      mergedModelPath: `models/${job.id}/merged`,
      quantizedModelPath: `models/${job.id}/quantized`,
      onnxPath: `models/${job.id}/model.onnx`,
      tensorrtPath: `models/${job.id}/model.trt`,
      checkpointPaths: job.artifacts.checkpointPaths,
      logPath: `logs/${job.id}.log`,
      tensorboardPath: `tensorboard/${job.id}`,
      wandbRunUrl: null,
      mlflowRunId: null,
    };
    await this.jobRepository.save(job);
  }

  private async calculateActualCost(job: AiAgentFinetuningJob): Promise<void> {
    // Calculate based on actual compute time
    const durationHours = (job.completedAt!.getTime() - job.startedAt!.getTime()) / (1000 * 60 * 60);
    const gpuHours = durationHours * job.compute.gpuCount;
    job.costTracking.actualCostUsd = gpuHours * 2.5;
    job.costTracking.computeCostUsd = job.costTracking.actualCostUsd;
    await this.jobRepository.save(job);
  }

  private async deployModel(job: AiAgentFinetuningJob): Promise<void> {
    // Deploy to staging/production
    job.status = FinetuningStatus.DEPLOYED;
    job.deployedAt = new Date();
    await this.jobRepository.save(job);
  }

  private async updateJobStage(jobId: string, status: FinetuningStatus, stage: string): Promise<void> {
    await this.jobRepository.update(jobId, { status, errorDetails: { ...await this.getJobErrorDetails(jobId), stage } });
  }

  private async getJobErrorDetails(jobId: string): Promise<any> {
    const job = await this.jobRepository.findOne({ where: { id: jobId } });
    return job?.errorDetails || {};
  }

  private async analyzeDataset(dataset: AiAgentFinetuningDataset): Promise<any> {
    return {
      totalSamples: 10000,
      trainSamples: 9000,
      validationSamples: 1000,
      testSamples: 0,
      avgInputLength: 256,
      avgOutputLength: 128,
      uniqueTokens: 50000,
      languages: ['en'],
      domains: ['general'],
      qualityScore: 0.95,
      duplicationRate: 0.02,
    };
  }

  private async runQualityChecks(dataset: AiAgentFinetuningDataset): Promise<any> {
    return {
      completeness: 0.99,
      consistency: 0.97,
      accuracy: 0.95,
      relevance: 0.93,
      diversity: 0.88,
      toxicityScore: 0.01,
      piiDetected: false,
      biasMetrics: { gender: 0.02, race: 0.01 },
    };
  }

  private async generatePreprocessingSteps(dataset: AiAgentFinetuningDataset): Promise<any> {
    return {
      steps: [
        { name: 'tokenize', type: 'tokenize', config: { tokenizer: dataset.preprocessing.tokenizer }, order: 1 },
        { name: 'truncate', type: 'transform', config: { maxLength: 2048 }, order: 2 },
      ],
      tokenizer: dataset.preprocessing.tokenizer,
      vocabularySize: 50000,
    };
  }

  private async getJobEntity(id: string, organizationId: string): Promise<AiAgentFinetuningJob> {
    const job = await this.jobRepository.createQueryBuilder('job')
      .where('job.id = :id AND job.organizationId = :organizationId AND job.deletedAt IS NULL', { id, organizationId })
      .getOne();

    if (!job) {
      throw new NotFoundException(`Finetuning job ${id} not found`);
    }

    return job;
  }

  // ==================== MAPPING METHODS ====================

  private mapJobToResponse(job: AiAgentFinetuningJob): FinetuningJobResponseDto {
    return {
      id: job.id,
      name: job.name,
      description: job.description,
      status: job.status,
      method: job.method,
      provider: job.provider,
      baseModel: job.baseModel,
      baseModelVersion: job.baseModelVersion,
      organizationId: job.organizationId,
      createdById: job.createdById,
      hyperparameters: job.hyperparameters,
      dataset: job.dataset,
      compute: job.compute,
      evaluation: job.evaluation,
      monitoring: job.monitoring,
      deployment: job.deployment,
      trainingMetrics: job.trainingMetrics,
      finalMetrics: job.finalMetrics,
      costTracking: job.costTracking,
      artifacts: job.artifacts,
      errorDetails: job.errorDetails,
      version: job.version,
      metadata: job.metadata,
      currentEpoch: job.currentEpoch,
      currentStep: job.currentStep,
      totalSteps: job.totalSteps,
      progressPercent: job.progressPercent,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      deployedAt: job.deployedAt,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  private mapDatasetToResponse(dataset: AiAgentFinetuningDataset): DatasetResponseDto {
    return {
      id: dataset.id,
      jobId: dataset.jobId,
      name: dataset.name,
      description: dataset.description,
      type: dataset.type,
      organizationId: dataset.organizationId,
      stats: dataset.stats,
      schema: dataset.schema,
      preprocessing: dataset.preprocessing,
      storage: dataset.storage,
      qualityMetrics: dataset.qualityMetrics,
      version: dataset.version,
      isActive: dataset.isActive,
      metadata: dataset.metadata,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
    };
  }

  private mapEvaluationToResponse(evaluation: AiAgentFinetuningEvaluation): EvaluationResponseDto {
    return {
      id: evaluation.id,
      jobId: evaluation.jobId,
      organizationId: evaluation.organizationId,
      evaluationType: evaluation.evaluationType,
      datasetName: evaluation.datasetName,
      metrics: evaluation.metrics,
      perSampleResults: evaluation.perSampleResults,
      aggregatedResults: evaluation.aggregatedResults,
      comparison: evaluation.comparison,
      metadata: evaluation.metadata,
      completedAt: evaluation.completedAt,
      createdAt: evaluation.createdAt,
    };
  }

  private mapModelToResponse(model: AiAgentModelRegistry): ModelRegistryResponseDto {
    return {
      id: model.id,
      finetuningJobId: model.finetuningJobId,
      name: model.name,
      version: model.version,
      description: model.description,
      provider: model.provider,
      baseModel: model.baseModel,
      modelType: model.modelType,
      status: model.status,
      modelConfig: model.modelConfig,
      artifacts: model.artifacts,
      performance: model.performance,
      deployment: model.deployment,
      governance: model.governance,
      usage: model.usage,
      metadata: model.metadata,
      deployedAt: model.deployedAt,
      archivedAt: model.archivedAt,
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    };
  }

  private mapPromptTemplateToResponse(template: AiAgentPromptTemplate): PromptTemplateResponseDto {
    return {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      tags: template.tags,
      template: template.template,
      variables: template.variables,
      modelConfig: template.modelConfig,
      examples: template.examples,
      evaluation: template.evaluation,
      guardrails: template.guardrails,
      version: template.version,
      isPublic: template.isPublic,
      usageCount: template.usageCount,
      rating: Number(template.rating),
      reviewCount: template.reviewCount,
      isActive: template.isActive,
      metadata: template.metadata,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldJobs(): Promise<void> {
    this.logger.log('Running daily cleanup of old finetuning jobs...');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.jobRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoffDate', { cutoffDate })
      .andWhere('status IN (:...statuses)', {
        statuses: [FinetuningStatus.COMPLETED, FinetuningStatus.FAILED, FinetuningStatus.CANCELLED],
      })
      .execute();

    this.logger.log('Daily cleanup completed');
  }
}
