import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import * as crypto from 'crypto';

import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';
import {
  ABTest,
  ABTestAssignment,
  ABTestMetric,
  ABTestStatus,
  ABTestVariant,
  AlertSeverity,
  AutoMLExperiment,
  AutoMLStatus,
  AutoMLTrial,
  DistributedTrainingJob,
  DistributedTrainingStatus,
  ExplainabilityStatus,
  FeatureService,
  FeatureStoreAdvanced,
  FeatureStoreStatus,
  FeatureView,
  ModelExplainabilityJob,
  ModelMonitoringAlert,
  ModelMonitoringJob,
  MonitoringStatus,
  TrainingCluster,
  TrainingJob,
} from '../entities';
import {
  AssignABTestUnitDto,
  CompleteExplainabilityJobDto,
  CreateABTestDto,
  CreateDistributedTrainingJobDto,
  CreateExplainabilityJobDto,
  CreateFeatureServiceDto,
  CreateFeatureStoreDto,
  CreateFeatureViewDto,
  CreateModelMonitoringJobDto,
  CreateAutoMLExperimentDto,
  CreateTrainingClusterDto,
  ListAutoMLExperimentsDto,
  ListABTestsDto,
  ListExplainabilityJobsDto,
  ListMonitoringAlertsDto,
  ListMonitoringJobsDto,
  ListTrainingJobsDto,
  RecordABTestMetricDto,
  RecordAutoMLTrialDto,
  RecordMonitoringRunDto,
  RegisterWorkerJobDto,
  ResolveMonitoringAlertDto,
  StopABTestDto,
  UpdateABTestDto,
  UpdateAutoMLExperimentDto,
  UpdateAutoMLTrialDto,
  UpdateFeatureViewDto,
  UpdateTrainingJobStatusDto,
  UpdateWorkerJobDto,
} from '../dto/ai-ml-platform-advanced.dto';

/** Two-proportion z-test (one-sided helper used for A/B test conclusions). */
function twoProportionZTest(
  successesA: number,
  totalA: number,
  successesB: number,
  totalB: number,
): number {
  if (totalA <= 0 || totalB <= 0) return 1;
  const pooled = (successesA + successesB) / (totalA + totalB);
  if (pooled <= 0 || pooled >= 1) return 1;
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / totalA + 1 / totalB));
  if (se <= 0) return 1;
  return (successesB / totalB - successesA / totalA) / se;
}

function startOfDay(date: Date | string | undefined): Date {
  const value = date ? new Date(date) : new Date();
  value.setUTCHours(0, 0, 0, 0);
  return value;
}

/**
 * Service layer for the advanced AI/ML platform capabilities: AutoML
 * experiment tracking, model explainability, A/B testing, distributed
 * training, the advanced feature store and production model monitoring.
 */
@Injectable()
export class AIMLPlatformAdvancedService {
  private readonly logger = new Logger(AIMLPlatformAdvancedService.name);

  constructor(
    @InjectRepository(AutoMLExperiment)
    private readonly experimentRepo: Repository<AutoMLExperiment>,
    @InjectRepository(AutoMLTrial)
    private readonly trialRepo: Repository<AutoMLTrial>,
    @InjectRepository(ModelExplainabilityJob)
    private readonly explainabilityRepo: Repository<ModelExplainabilityJob>,
    @InjectRepository(ABTest)
    private readonly abTestRepo: Repository<ABTest>,
    @InjectRepository(ABTestVariant)
    private readonly abTestVariantRepo: Repository<ABTestVariant>,
    @InjectRepository(ABTestAssignment)
    private readonly abTestAssignmentRepo: Repository<ABTestAssignment>,
    @InjectRepository(ABTestMetric)
    private readonly abTestMetricRepo: Repository<ABTestMetric>,
    @InjectRepository(DistributedTrainingJob)
    private readonly trainingJobRepo: Repository<DistributedTrainingJob>,
    @InjectRepository(TrainingJob)
    private readonly workerJobRepo: Repository<TrainingJob>,
    @InjectRepository(TrainingCluster)
    private readonly clusterRepo: Repository<TrainingCluster>,
    @InjectRepository(FeatureStoreAdvanced)
    private readonly featureStoreRepo: Repository<FeatureStoreAdvanced>,
    @InjectRepository(FeatureView)
    private readonly featureViewRepo: Repository<FeatureView>,
    @InjectRepository(FeatureService)
    private readonly featureServiceRepo: Repository<FeatureService>,
    @InjectRepository(ModelMonitoringJob)
    private readonly monitoringJobRepo: Repository<ModelMonitoringJob>,
    @InjectRepository(ModelMonitoringAlert)
    private readonly monitoringAlertRepo: Repository<ModelMonitoringAlert>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // =========================================================================
  // AutoML
  // =========================================================================

  async createAutoMLExperiment(
    organizationId: string,
    userId: string,
    dto: CreateAutoMLExperimentDto,
  ): Promise<AutoMLExperiment> {
    const experiment = this.experimentRepo.create({
      organizationId,
      createdBy: userId,
      name: dto.name,
      description: dto.description,
      taskType: dto.taskType,
      status: AutoMLStatus.PENDING,
      dataset: dto.dataset,
      searchSpace: dto.searchSpace,
      optimization: dto.optimization,
      constraints: dto.constraints,
      ensemble: dto.ensemble,
      totalTrials: 0,
      completedTrials: 0,
      failedTrials: 0,
      prunedTrials: 0,
    });

    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.automl.experiment.create',
      resource_type: 'automl_experiment',
      resource_id: saved.id,
      metadata: { taskType: dto.taskType, name: dto.name },
    });

    return saved;
  }

  async getAutoMLExperiment(
    organizationId: string,
    experimentId: string,
  ): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepo.findOne({
      where: { id: experimentId, organizationId },
      relations: ['trials'],
    });
    if (!experiment) throw new NotFoundException('AutoML experiment not found');
    return experiment;
  }

  async listAutoMLExperiments(
    organizationId: string,
    dto: ListAutoMLExperimentsDto,
  ): Promise<{ data: AutoMLExperiment[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = { organizationId };
    if (dto.status) where.status = dto.status;
    if (dto.taskType) where.taskType = dto.taskType;

    const [data, total] = await this.experimentRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }

  async updateAutoMLExperiment(
    organizationId: string,
    experimentId: string,
    userId: string,
    dto: UpdateAutoMLExperimentDto,
  ): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepo.findOneBy({ id: experimentId, organizationId });
    if (!experiment) throw new NotFoundException('AutoML experiment not found');

    if (dto.name !== undefined) experiment.name = dto.name;
    if (dto.description !== undefined) experiment.description = dto.description;
    if (dto.status !== undefined) experiment.status = dto.status;
    if (dto.searchSpace !== undefined) experiment.searchSpace = dto.searchSpace;
    if (dto.optimization !== undefined) experiment.optimization = dto.optimization;
    if (dto.constraints !== undefined) experiment.constraints = dto.constraints;
    experiment.updatedBy = userId;

    const saved = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.automl.experiment.update',
      resource_type: 'automl_experiment',
      resource_id: saved.id,
      metadata: { ...dto },
    });

    return saved;
  }

  async startAutoMLExperiment(
    organizationId: string,
    experimentId: string,
  ): Promise<AutoMLExperiment> {
    const experiment = await this.experimentRepo.findOneBy({ id: experimentId, organizationId });
    if (!experiment) throw new NotFoundException('AutoML experiment not found');
    if (experiment.status === AutoMLStatus.RUNNING) {
      throw new BadRequestException('Experiment is already running');
    }

    experiment.status = AutoMLStatus.RUNNING;
    experiment.startedAt = new Date();
    const saved = await this.experimentRepo.save(experiment);
    return saved;
  }

  async recordAutoMLTrial(
    organizationId: string,
    experimentId: string,
    userId: string,
    dto: RecordAutoMLTrialDto,
  ): Promise<AutoMLTrial> {
    const experiment = await this.experimentRepo.findOneBy({ id: experimentId, organizationId });
    if (!experiment) throw new NotFoundException('AutoML experiment not found');

    const trial = this.trialRepo.create({
      experimentId,
      algorithm: dto.algorithm,
      hyperparameters: dto.hyperparameters ?? {},
      status: 'running',
      metrics: dto.metrics ?? {},
      validationMetrics: dto.validationMetrics,
      testMetrics: dto.testMetrics,
      modelPath: dto.modelPath,
      trainingTimeSeconds: dto.trainingTimeSeconds,
      startedAt: new Date(),
    });

    const savedTrial = await this.trialRepo.save(trial);

    experiment.totalTrials = (experiment.totalTrials ?? 0) + 1;
    await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.automl.trial.record',
      resource_type: 'automl_trial',
      resource_id: savedTrial.id,
      metadata: { experimentId, algorithm: dto.algorithm },
    });

    return savedTrial;
  }

  async listAutoMLTrials(
    organizationId: string,
    experimentId: string,
  ): Promise<AutoMLTrial[]> {
    const experiment = await this.experimentRepo.findOneBy({ id: experimentId, organizationId });
    if (!experiment) throw new NotFoundException('AutoML experiment not found');

    return this.trialRepo.find({
      where: { experimentId },
      order: { rank: 'ASC', createdAt: 'ASC' },
    });
  }

  async completeAutoMLTrial(
    organizationId: string,
    experimentId: string,
    trialId: string,
    userId: string,
    dto: UpdateAutoMLTrialDto,
  ): Promise<{ trial: AutoMLTrial; experiment: AutoMLExperiment }> {
    const trial = await this.trialRepo.findOne({
      where: { id: trialId, experimentId },
      relations: ['experiment'],
    });
    if (!trial) throw new NotFoundException('AutoML trial not found');
    if (trial.experiment.organizationId !== organizationId) {
      throw new NotFoundException('AutoML trial not found');
    }

    if (dto.status !== undefined) trial.status = dto.status;
    if (dto.metrics !== undefined) trial.metrics = dto.metrics;
    if (dto.errorMessage !== undefined) trial.errorMessage = dto.errorMessage;
    if (dto.rank !== undefined) trial.rank = dto.rank;
    if (trial.status === 'completed') trial.completedAt = new Date();

    const savedTrial = await this.trialRepo.save(trial);

    // Keep the experiment rollup counters and best-trial summary in sync.
    const experiment = trial.experiment;
    const completed = await this.trialRepo.count({
      where: { experimentId, status: 'completed' },
    });
    const failed = await this.trialRepo.count({
      where: { experimentId, status: 'failed' },
    });
    const pruned = await this.trialRepo.count({
      where: { experimentId, status: 'pruned' },
    });
    experiment.completedTrials = completed;
    experiment.failedTrials = failed;
    experiment.prunedTrials = pruned;

    const bestCompleted = await this.trialRepo.find({
      where: { experimentId, status: 'completed' },
      order: { rank: 'ASC', createdAt: 'ASC' },
      take: 1,
    });
    experiment.bestTrial = bestCompleted[0]
      ? {
          trialId: bestCompleted[0].id,
          algorithm: bestCompleted[0].algorithm,
          hyperparameters: bestCompleted[0].hyperparameters ?? {},
          metrics: bestCompleted[0].metrics,
          modelPath: bestCompleted[0].modelPath ?? '',
          modelSizeMb: bestCompleted[0].modelSizeMb ?? 0,
          trainingTimeSeconds: bestCompleted[0].trainingTimeSeconds ?? 0,
        }
      : undefined;
    experiment.updatedBy = userId;

    const savedExperiment = await this.experimentRepo.save(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.automl.trial.complete',
      resource_type: 'automl_trial',
      resource_id: savedTrial.id,
      metadata: { experimentId, status: dto.status },
    });

    return { trial: savedTrial, experiment: savedExperiment };
  }

  // =========================================================================
  // Model explainability
  // =========================================================================

  async createExplainabilityJob(
    organizationId: string,
    userId: string,
    dto: CreateExplainabilityJobDto,
  ): Promise<ModelExplainabilityJob> {
    const job = this.explainabilityRepo.create({
      modelId: dto.modelId,
      modelVersionId: dto.modelVersionId,
      name: dto.name,
      description: dto.description,
      method: dto.method,
      scope: dto.scope,
      status: ExplainabilityStatus.PENDING,
      config: dto.config,
      inputData: dto.inputData,
      createdBy: userId,
    });

    const saved = await this.explainabilityRepo.save(job);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.explainability.job.create',
      resource_type: 'model_explainability_job',
      resource_id: saved.id,
      metadata: { modelId: dto.modelId, method: dto.method, scope: dto.scope },
    });

    return saved;
  }

  async listExplainabilityJobs(
    organizationId: string,
    dto: ListExplainabilityJobsDto,
  ): Promise<{ data: ModelExplainabilityJob[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = {};
    if (dto.modelId) where.modelId = dto.modelId;
    if (dto.method) where.method = dto.method;

    const [data, total] = await this.explainabilityRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Explainability jobs are keyed by model id; the caller passes an explicit
    // model filter whenever tenant scoping is required.
    return { data, total, page, limit };
  }

  async getExplainabilityJob(jobId: string): Promise<ModelExplainabilityJob> {
    const job = await this.explainabilityRepo.findOneBy({ id: jobId });
    if (!job) throw new NotFoundException('Explainability job not found');
    return job;
  }

  async completeExplainabilityJob(
    organizationId: string,
    jobId: string,
    userId: string,
    dto: CompleteExplainabilityJobDto,
  ): Promise<ModelExplainabilityJob> {
    const job = await this.explainabilityRepo.findOneBy({ id: jobId });
    if (!job) throw new NotFoundException('Explainability job not found');
    void organizationId;

    job.status = ExplainabilityStatus.COMPLETED;
    job.results = dto.results;
    if (dto.visualizations !== undefined) job.visualizations = dto.visualizations;
    job.startedAt = job.startedAt ?? new Date();
    job.completedAt = new Date();
    job.createdBy = job.createdBy ?? userId;

    const saved = await this.explainabilityRepo.save(job);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.explainability.job.complete',
      resource_type: 'model_explainability_job',
      resource_id: saved.id,
      metadata: { modelId: saved.modelId, method: saved.method },
    });

    return saved;
  }

  // =========================================================================
  // A/B testing
  // =========================================================================

  async createABTest(
    organizationId: string,
    userId: string,
    dto: CreateABTestDto,
  ): Promise<ABTest> {
    const totalTraffic = dto.variants.reduce((sum, v) => sum + v.trafficPercentage, 0);
    if (totalTraffic > 100) {
      throw new BadRequestException('Variant traffic allocation exceeds 100%');
    }
    if (!dto.variants.some((v) => v.isControl)) {
      throw new BadRequestException('A control variant is required');
    }

    const test = this.abTestRepo.create({
      organizationId,
      createdBy: userId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      status: ABTestStatus.DRAFT,
      allocationStrategy: dto.allocationStrategy,
      targeting: dto.targeting,
      variants: dto.variants.map((v) => ({
        id: v.variantId,
        name: v.name,
        description: v.description,
        modelId: v.modelId,
        modelVersionId: v.modelVersionId,
        config: v.config,
        trafficPercentage: v.trafficPercentage,
        isControl: v.isControl ?? false,
      })),
      primaryMetric: dto.primaryMetric,
      secondaryMetrics: dto.secondaryMetrics ?? [],
      statisticalConfig: dto.statisticalConfig,
      stoppingRules: dto.stoppingRules,
      segmentation: dto.segmentation,
      results: { status: 'not_started' },
      startDate: dto.startDate ? new Date(dto.startDate) : undefined,
    });

    const saved = await this.abTestRepo.save(test);

    for (const variant of dto.variants) {
      await this.abTestVariantRepo.save(
        this.abTestVariantRepo.create({
          abTestId: saved.id,
          variantId: variant.variantId,
          name: variant.name,
          description: variant.description,
          modelId: variant.modelId,
          modelVersionId: variant.modelVersionId,
          config: variant.config,
          trafficPercentage: variant.trafficPercentage,
          isControl: variant.isControl ?? false,
          isActive: true,
        }),
      );
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.ab_test.create',
      resource_type: 'ab_test',
      resource_id: saved.id,
      metadata: { type: dto.type, variants: dto.variants.length },
    });

    return this.getABTest(organizationId, saved.id);
  }

  async getABTest(organizationId: string, testId: string): Promise<ABTest> {
    const test = await this.abTestRepo.findOne({
      where: { id: testId, organizationId },
      relations: ['variantDetails'],
    });
    if (!test) throw new NotFoundException('A/B test not found');
    return test;
  }

  async listABTests(
    organizationId: string,
    dto: ListABTestsDto,
  ): Promise<{ data: ABTest[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = { organizationId };
    if (dto.status) where.status = dto.status;
    if (dto.type) where.type = dto.type;

    const [data, total] = await this.abTestRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }

  async updateABTest(
    organizationId: string,
    testId: string,
    userId: string,
    dto: UpdateABTestDto,
  ): Promise<ABTest> {
    const test = await this.abTestRepo.findOneBy({ id: testId, organizationId });
    if (!test) throw new NotFoundException('A/B test not found');

    if (dto.name !== undefined) test.name = dto.name;
    if (dto.description !== undefined) test.description = dto.description;
    if (dto.status !== undefined) test.status = dto.status;
    if (dto.stoppingRules !== undefined) test.stoppingRules = dto.stoppingRules;
    if (dto.endDate !== undefined) test.endDate = new Date(dto.endDate);
    test.updatedBy = userId;

    if (dto.status === ABTestStatus.RUNNING && !test.startDate) {
      test.startDate = new Date();
    }
    if (dto.status === ABTestStatus.PAUSED) {
      test.pausedAt = new Date();
      test.pausedBy = userId;
    }
    if (dto.status === ABTestStatus.RUNNING && test.pausedAt) {
      test.pausedAt = undefined;
      test.pausedBy = undefined;
    }

    const saved = await this.abTestRepo.save(test);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.ab_test.update',
      resource_type: 'ab_test',
      resource_id: saved.id,
      metadata: { ...dto },
    });

    return saved;
  }

  async assignABTestUnit(
    organizationId: string,
    testId: string,
    dto: AssignABTestUnitDto,
  ): Promise<ABTestAssignment> {
    const test = await this.getABTest(organizationId, testId);
    if (test.status !== ABTestStatus.RUNNING) {
      throw new BadRequestException('Assignments are only accepted for running tests');
    }

    const existing = await this.abTestAssignmentRepo.findOne({
      where: {
        abTestId: testId,
        assignmentUnit: dto.assignmentUnit,
        assignmentValue: dto.assignmentValue,
      },
      relations: ['variant'],
    });
    if (existing) {
      return existing;
    }

    // Deterministic sticky assignment: hash the unit identifier so the same
    // unit always lands in the same variant bucket.
    const digest = crypto
      .createHash('sha1')
      .update(`${testId}:${dto.assignmentUnit}:${dto.assignmentValue}`)
      .digest();
    const bucket = digest.readUInt32BE(0) % 100;

    const variants = test.variantDetails
      .filter((v) => v.isActive)
      .sort((a, b) => a.variantId.localeCompare(b.variantId));
    if (variants.length === 0) {
      throw new BadRequestException('Test has no active variants');
    }

    let cumulative = 0;
    let chosen = variants[variants.length - 1];
    for (const variant of variants) {
      cumulative += variant.trafficPercentage;
      if (bucket < cumulative) {
        chosen = variant;
        break;
      }
    }

    const assignment = this.abTestAssignmentRepo.create({
      abTestId: testId,
      variantId: chosen.variantId,
      assignmentUnit: dto.assignmentUnit,
      assignmentValue: dto.assignmentValue,
      context: dto.context,
      assignedAt: new Date(),
      isExposed: false,
    });

    return this.abTestAssignmentRepo.save(assignment);
  }

  async recordABTestMetric(
    organizationId: string,
    testId: string,
    dto: RecordABTestMetricDto,
  ): Promise<ABTestMetric> {
    const test = await this.getABTest(organizationId, testId);
    if (test.status === ABTestStatus.DRAFT) {
      throw new BadRequestException('Metrics are only accepted once the test runs');
    }

    const variant = test.variantDetails.find((v) => v.variantId === dto.variantId);
    if (!variant) {
      throw new BadRequestException(`Unknown variant: ${dto.variantId}`);
    }

    const date = startOfDay(dto.date);
    let metric = await this.abTestMetricRepo.findOne({
      where: {
        abTestId: testId,
        variantId: dto.variantId,
        metricName: dto.metricName,
        date,
      },
    });

    const events = dto.events ?? 1;
    if (metric) {
      metric.sampleSize += events;
      metric.events += events;
      metric.value = metric.value + dto.value;
      metric.sum += dto.value;
      metric.sumSquares += dto.value * dto.value;
      metric.min = Math.min(metric.min, dto.value);
      metric.max = Math.max(metric.max, dto.value);
    } else {
      metric = this.abTestMetricRepo.create({
        abTestId: testId,
        variantId: dto.variantId,
        metricName: dto.metricName,
        date,
        sampleSize: events,
        events,
        value: dto.value,
        sum: dto.value,
        sumSquares: dto.value * dto.value,
        min: dto.value,
        max: dto.value,
      });
    }

    return this.abTestMetricRepo.save(metric);
  }

  async stopABTest(
    organizationId: string,
    testId: string,
    userId: string,
    dto: StopABTestDto,
  ): Promise<ABTest> {
    const test = await this.getABTest(organizationId, testId);
    if (test.status === ABTestStatus.STOPPED || test.status === ABTestStatus.COMPLETED) {
      throw new BadRequestException('Test is already concluded');
    }

    const results = await this.computeABTestResults(test);

    test.status = ABTestStatus.COMPLETED;
    test.endDate = new Date();
    test.results = results;
    test.updatedBy = userId;
    if (dto.winnerVariantId) {
      test.results.winnerVariantId = dto.winnerVariantId;
    }
    if (dto.conclusion) {
      test.results.conclusion = dto.conclusion;
    }

    const saved = await this.abTestRepo.save(test);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.ab_test.stop',
      resource_type: 'ab_test',
      resource_id: saved.id,
      metadata: { winnerVariantId: saved.results?.winnerVariantId },
    });

    return saved;
  }

  async getABTestResults(
    organizationId: string,
    testId: string,
  ): Promise<{
    testId: string;
    primaryMetric: string;
    perVariant: Array<{
      variantId: string;
      sampleSize: number;
      mean: number;
      conversionRate: number;
    }>;
    results: ABTest['results'];
  }> {
    const test = await this.getABTest(organizationId, testId);
    const aggregated: Record<string, { sampleSize: number; sum: number; events: number }> = {};

    for (const variant of test.variantDetails) {
      aggregated[variant.variantId] = { sampleSize: 0, sum: 0, events: 0 };
    }

    const metrics = await this.abTestMetricRepo.find({
      where: { abTestId: testId, metricName: test.primaryMetric.name },
    });

    for (const metric of metrics) {
      const bucket = aggregated[metric.variantId];
      if (!bucket) continue;
      bucket.sampleSize += metric.sampleSize;
      bucket.sum += metric.sum;
      bucket.events += metric.events;
    }

    const perVariant = test.variantDetails.map((variant) => {
      const bucket = aggregated[variant.variantId];
      const sampleSize = bucket.sampleSize;
      return {
        variantId: variant.variantId,
        sampleSize,
        mean: sampleSize > 0 ? bucket.sum / sampleSize : 0,
        conversionRate: sampleSize > 0 ? bucket.events / sampleSize : 0,
      };
    });

    return {
      testId: test.id,
      primaryMetric: test.primaryMetric.name,
      perVariant,
      results: test.results,
    };
  }

  private async computeABTestResults(test: ABTest): Promise<ABTest['results']> {
    const control = test.variantDetails.find((v) => v.isControl);
    const metricName = test.primaryMetric.name;

    const metrics = await this.abTestMetricRepo.find({
      where: { abTestId: test.id, metricName },
    });

    const totals = new Map<string, { sampleSize: number; sum: number; events: number }>();
    for (const variant of test.variantDetails) {
      totals.set(variant.variantId, { sampleSize: 0, sum: 0, events: 0 });
    }
    for (const metric of metrics) {
      const bucket = totals.get(metric.variantId);
      if (!bucket) continue;
      bucket.sampleSize += metric.sampleSize;
      bucket.sum += metric.sum;
      bucket.events += metric.events;
    }

    const metricValues: Record<string, Record<string, number>> = {};
    const sampleSizes: Record<string, number> = {};
    for (const [variantId, bucket] of totals.entries()) {
      metricValues[variantId] = {
        mean: bucket.sampleSize > 0 ? bucket.sum / bucket.sampleSize : 0,
        events: bucket.events,
      };
      sampleSizes[variantId] = bucket.sampleSize;
    }

    const controlBucket = control ? totals.get(control.variantId) : undefined;
    let winnerVariantId: string | undefined;
    let bestValue = Number.NEGATIVE_INFINITY;
    let pValue: number | undefined;

    if (controlBucket && controlBucket.sampleSize > 0 && test.primaryMetric.aggregation !== 'count') {
      for (const [variantId, bucket] of totals.entries()) {
        if (variantId === control?.variantId) continue;
        const direction = test.primaryMetric.direction === 'increase' ? 1 : -1;
        const value = direction * (bucket.events / Math.max(bucket.sampleSize, 1) -
          controlBucket.events / controlBucket.sampleSize);
        if (value > bestValue) {
          bestValue = value;
          winnerVariantId = variantId;
        }
      }
      const challenger = winnerVariantId ? totals.get(winnerVariantId) : undefined;
      if (challenger) {
        pValue = twoProportionZTest(
          controlBucket.events,
          controlBucket.sampleSize,
          challenger.events,
          challenger.sampleSize,
        );
      }
    } else {
      for (const [variantId, bucket] of totals.entries()) {
        const mean = bucket.sampleSize > 0 ? bucket.sum / bucket.sampleSize : 0;
        const direction = test.primaryMetric.direction === 'increase' ? 1 : -1;
        if (direction * mean > bestValue) {
          bestValue = direction * mean;
          winnerVariantId = variantId;
        }
      }
    }

    const significanceLevel = test.statisticalConfig?.significanceLevel ?? 0.05;
    const isSignificant = pValue !== undefined && pValue < significanceLevel;

    return {
      status: isSignificant ? 'completed' : 'inconclusive',
      winnerVariantId,
      pValue,
      confidenceLevel: pValue !== undefined ? 1 - pValue : undefined,
      sampleSizes,
      metricValues,
      concludedAt: new Date(),
      recommendation: isSignificant
        ? 'IMPLEMENT_WINNER'
        : winnerVariantId
          ? 'RUN_LONGER'
          : 'KEEP_CONTROL',
    };
  }

  // =========================================================================
  // Distributed training
  // =========================================================================

  async createTrainingCluster(
    organizationId: string,
    userId: string,
    dto: CreateTrainingClusterDto,
  ): Promise<TrainingCluster> {
    const cluster = this.clusterRepo.create({
      organizationId,
      createdBy: userId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      status: 'active',
      config: dto.config,
      nodePools: dto.nodePools,
      networking: dto.networking,
      storage: dto.storage,
    });

    const saved = await this.clusterRepo.save(cluster);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.training.cluster.create',
      resource_type: 'training_cluster',
      resource_id: saved.id,
      metadata: { type: dto.type, name: dto.name },
    });

    return saved;
  }

  async listTrainingClusters(organizationId: string): Promise<TrainingCluster[]> {
    return this.clusterRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getTrainingCluster(organizationId: string, clusterId: string): Promise<TrainingCluster> {
    const cluster = await this.clusterRepo.findOneBy({ id: clusterId, organizationId });
    if (!cluster) throw new NotFoundException('Training cluster not found');
    return cluster;
  }

  async createDistributedTrainingJob(
    organizationId: string,
    userId: string,
    dto: CreateDistributedTrainingJobDto,
  ): Promise<DistributedTrainingJob> {
    if (dto.clusterId) {
      const cluster = await this.clusterRepo.findOneBy({
        id: dto.clusterId,
        organizationId,
      });
      if (!cluster) throw new NotFoundException('Training cluster not found');
    }

    const job = this.trainingJobRepo.create({
      organizationId,
      createdBy: userId,
      name: dto.name,
      description: dto.description,
      clusterId: dto.clusterId,
      strategy: dto.strategy,
      status: DistributedTrainingStatus.PENDING,
      model: dto.model,
      dataset: dto.dataset,
      trainingConfig: dto.trainingConfig,
      parallelism: dto.parallelism,
      resources: dto.resources,
      checkpointing: dto.checkpointing,
      monitoring: dto.monitoring,
      faultTolerance: dto.faultTolerance,
    });

    const saved = await this.trainingJobRepo.save(job);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.training.job.create',
      resource_type: 'distributed_training_job',
      resource_id: saved.id,
      metadata: { strategy: dto.strategy, clusterId: dto.clusterId },
    });

    return saved;
  }

  async listDistributedTrainingJobs(
    organizationId: string,
    dto: ListTrainingJobsDto,
  ): Promise<{ data: DistributedTrainingJob[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = { organizationId };
    if (dto.status) where.status = dto.status;
    if (dto.clusterId) where.clusterId = dto.clusterId;

    const [data, total] = await this.trainingJobRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }

  async getDistributedTrainingJob(
    organizationId: string,
    jobId: string,
  ): Promise<DistributedTrainingJob> {
    const job = await this.trainingJobRepo.findOne({
      where: { id: jobId, organizationId },
      relations: ['cluster', 'trainingJobs'],
    });
    if (!job) throw new NotFoundException('Training job not found');
    return job;
  }

  async updateDistributedTrainingJob(
    organizationId: string,
    jobId: string,
    userId: string,
    dto: UpdateTrainingJobStatusDto,
  ): Promise<DistributedTrainingJob> {
    const job = await this.trainingJobRepo.findOneBy({ id: jobId, organizationId });
    if (!job) throw new NotFoundException('Training job not found');

    job.status = dto.status;
    if (dto.currentState !== undefined) job.currentState = dto.currentState;
    if (dto.bestMetrics !== undefined) job.bestMetrics = dto.bestMetrics;
    if (dto.finalMetrics !== undefined) job.finalMetrics = dto.finalMetrics;
    if (dto.errorMessage !== undefined) job.errorMessage = dto.errorMessage;
    if (dto.errorDetails !== undefined) job.errorDetails = dto.errorDetails;
    job.updatedBy = userId;

    if (dto.status === 'running' && !job.startedAt) job.startedAt = new Date();
    if (dto.status === 'completed' || dto.status === 'failed') {
      job.completedAt = new Date();
    }

    const saved = await this.trainingJobRepo.save(job);

    if (dto.status === 'failed') {
      await this.notificationService.create({
        userId: job.createdBy,
        type: 'distributed_training_failed',
        title: `Training job "${job.name}" failed`,
        body: dto.errorMessage ?? 'The distributed training job failed.',
        priority: 'high',
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.training.job.status',
      resource_type: 'distributed_training_job',
      resource_id: saved.id,
      metadata: { status: dto.status },
    });

    return saved;
  }

  async registerWorkerJob(
    organizationId: string,
    jobId: string,
    dto: RegisterWorkerJobDto,
  ): Promise<TrainingJob> {
    const parent = await this.trainingJobRepo.findOneBy({ id: jobId, organizationId });
    if (!parent) throw new NotFoundException('Training job not found');

    const worker = this.workerJobRepo.create({
      distributedTrainingJobId: jobId,
      workerId: dto.workerId,
      rank: dto.rank,
      localRank: dto.localRank,
      worldSize: dto.worldSize,
      status: DistributedTrainingStatus.PENDING,
      assignedNode: dto.assignedNode,
    });

    return this.workerJobRepo.save(worker);
  }

  async listWorkerJobs(organizationId: string, jobId: string): Promise<TrainingJob[]> {
    const parent = await this.trainingJobRepo.findOneBy({ id: jobId, organizationId });
    if (!parent) throw new NotFoundException('Training job not found');

    return this.workerJobRepo.find({
      where: { distributedTrainingJobId: jobId },
      order: { rank: 'ASC' },
    });
  }

  async updateWorkerJob(
    organizationId: string,
    jobId: string,
    workerId: string,
    dto: UpdateWorkerJobDto,
  ): Promise<TrainingJob> {
    const parent = await this.trainingJobRepo.findOneBy({ id: jobId, organizationId });
    if (!parent) throw new NotFoundException('Training job not found');

    const worker = await this.workerJobRepo.findOne({
      where: { distributedTrainingJobId: jobId, workerId },
    });
    if (!worker) throw new NotFoundException('Worker job not found');

    if (dto.status !== undefined) worker.status = dto.status;
    if (dto.metrics !== undefined) worker.metrics = dto.metrics;
    if (dto.errorMessage !== undefined) worker.errorMessage = dto.errorMessage;
    if (dto.status === 'running' && !worker.startedAt) worker.startedAt = new Date();
    if (dto.status === 'completed' || dto.status === 'failed') {
      worker.completedAt = new Date();
    }

    return this.workerJobRepo.save(worker);
  }

  // =========================================================================
  // Feature store
  // =========================================================================

  async createFeatureStore(
    organizationId: string,
    userId: string,
    dto: CreateFeatureStoreDto,
  ): Promise<FeatureStoreAdvanced> {
    const store = this.featureStoreRepo.create({
      organizationId,
      createdBy: userId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      status: FeatureStoreStatus.ACTIVE,
      onlineStore: dto.onlineStore,
      offlineStore: dto.offlineStore,
      registry: dto.registry,
      compute: dto.compute,
      accessControl: dto.accessControl,
    });

    const saved = await this.featureStoreRepo.save(store);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.feature_store.create',
      resource_type: 'feature_store',
      resource_id: saved.id,
      metadata: { type: dto.type, name: dto.name },
    });

    return saved;
  }

  async listFeatureStores(organizationId: string): Promise<FeatureStoreAdvanced[]> {
    return this.featureStoreRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getFeatureStore(
    organizationId: string,
    storeId: string,
  ): Promise<FeatureStoreAdvanced> {
    const store = await this.featureStoreRepo.findOne({
      where: { id: storeId, organizationId },
      relations: ['featureViews', 'featureServices'],
    });
    if (!store) throw new NotFoundException('Feature store not found');
    return store;
  }

  async createFeatureView(
    organizationId: string,
    storeId: string,
    userId: string,
    dto: CreateFeatureViewDto,
  ): Promise<FeatureView> {
    const store = await this.getFeatureStore(organizationId, storeId);

    const view = this.featureViewRepo.create({
      featureStoreId: store.id,
      name: dto.name,
      description: dto.description,
      entities: dto.entities,
      schema: dto.schema,
      source: dto.source,
      transformations: dto.transformations,
      aggregation: dto.aggregation,
      onlineConfig: dto.onlineConfig,
      offlineConfig: dto.offlineConfig,
      status: 'draft',
      tags: dto.tags,
      createdBy: userId,
    });

    const saved = await this.featureViewRepo.save(view);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.feature_view.create',
      resource_type: 'feature_view',
      resource_id: saved.id,
      metadata: { featureStoreId: store.id, name: dto.name },
    });

    return saved;
  }

  async listFeatureViews(
    organizationId: string,
    storeId?: string,
  ): Promise<FeatureView[]> {
    if (storeId) {
      await this.getFeatureStore(organizationId, storeId);
      return this.featureViewRepo.find({
        where: { featureStoreId: storeId },
        order: { createdAt: 'DESC' },
      });
    }

    const stores = await this.featureStoreRepo.find({
      where: { organizationId },
      select: ['id'],
    });
    const storeIds = stores.map((store) => store.id);
    if (storeIds.length === 0) return [];

    return this.featureViewRepo.find({
      where: { featureStoreId: In(storeIds) },
      order: { createdAt: 'DESC' },
    });
  }

  async updateFeatureView(
    organizationId: string,
    viewId: string,
    userId: string,
    dto: UpdateFeatureViewDto,
  ): Promise<FeatureView> {
    const view = await this.featureViewRepo.findOne({
      where: { id: viewId },
      relations: ['featureStore'],
    });
    if (!view || view.featureStore.organizationId !== organizationId) {
      throw new NotFoundException('Feature view not found');
    }

    if (dto.description !== undefined) view.description = dto.description;
    if (dto.transformations !== undefined) view.transformations = dto.transformations;
    if (dto.schema !== undefined) {
      view.schema = dto.schema;
      view.version = (view.version ?? 1) + 1;
    }
    view.updatedBy = userId;

    const saved = await this.featureViewRepo.save(view);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.feature_view.update',
      resource_type: 'feature_view',
      resource_id: saved.id,
      metadata: { version: saved.version },
    });

    return saved;
  }

  async createFeatureService(
    organizationId: string,
    storeId: string,
    userId: string,
    dto: CreateFeatureServiceDto,
  ): Promise<FeatureService> {
    const store = await this.getFeatureStore(organizationId, storeId);

    const service = this.featureServiceRepo.create({
      featureStoreId: store.id,
      name: dto.name,
      description: dto.description,
      features: dto.features,
      loggingConfig: dto.loggingConfig,
      status: 'draft',
      createdBy: userId,
    });

    const saved = await this.featureServiceRepo.save(service);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.feature_service.create',
      resource_type: 'feature_service',
      resource_id: saved.id,
      metadata: { featureStoreId: store.id, name: dto.name },
    });

    return saved;
  }

  async listFeatureServices(
    organizationId: string,
    storeId?: string,
  ): Promise<FeatureService[]> {
    if (storeId) {
      await this.getFeatureStore(organizationId, storeId);
      return this.featureServiceRepo.find({
        where: { featureStoreId: storeId },
        order: { createdAt: 'DESC' },
      });
    }

    const stores = await this.featureStoreRepo.find({
      where: { organizationId },
      select: ['id'],
    });
    const storeIds = stores.map((store) => store.id);
    if (storeIds.length === 0) return [];

    return this.featureServiceRepo.find({
      where: { featureStoreId: In(storeIds) },
      order: { createdAt: 'DESC' },
    });
  }

  // =========================================================================
  // Model monitoring
  // =========================================================================

  async createMonitoringJob(
    organizationId: string,
    userId: string,
    dto: CreateModelMonitoringJobDto,
  ): Promise<ModelMonitoringJob> {
    const job = this.monitoringJobRepo.create({
      modelId: dto.modelId,
      modelVersionId: dto.modelVersionId,
      name: dto.name,
      description: dto.description,
      monitoringType: dto.monitoringType,
      status: MonitoringStatus.ACTIVE,
      schedule: dto.schedule,
      dataSource: dto.dataSource,
      features: dto.features,
      target: dto.target,
      performanceMetrics: dto.performanceMetrics,
      dataQualityChecks: dto.dataQualityChecks,
      segmentation: dto.segmentation,
      alerting: dto.alerting,
      runCount: 0,
      alertCount: 0,
      createdBy: userId,
    });

    const saved = await this.monitoringJobRepo.save(job);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'aiml.monitoring.job.create',
      resource_type: 'model_monitoring_job',
      resource_id: saved.id,
      metadata: { modelId: dto.modelId, monitoringType: dto.monitoringType },
    });

    return saved;
  }

  async listMonitoringJobs(
    dto: ListMonitoringJobsDto,
  ): Promise<{ data: ModelMonitoringJob[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = {};
    if (dto.status) where.status = dto.status;
    if (dto.monitoringType) where.monitoringType = dto.monitoringType;
    if (dto.modelId) where.modelId = dto.modelId;

    const [data, total] = await this.monitoringJobRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }

  async getMonitoringJob(jobId: string): Promise<ModelMonitoringJob> {
    const job = await this.monitoringJobRepo.findOneBy({ id: jobId });
    if (!job) throw new NotFoundException('Monitoring job not found');
    return job;
  }

  async recordMonitoringRun(
    organizationId: string,
    jobId: string,
    userId: string,
    dto: RecordMonitoringRunDto,
  ): Promise<ModelMonitoringJob> {
    const job = await this.monitoringJobRepo.findOneBy({ id: jobId });
    if (!job) throw new NotFoundException('Monitoring job not found');

    const now = new Date();
    const history = job.historicalResults ?? [];
    history.push({
      computedAt: dto.currentResults.computedAt ?? now,
      overallStatus: dto.currentResults.overallStatus,
      driftScore: dto.currentResults.driftScore,
      dataQualityScore: dto.currentResults.dataQualityScore,
      performanceScore: dto.currentResults.performanceScore,
    });

    job.currentResults = dto.currentResults;
    job.historicalResults = history.slice(-50);
    job.lastRunAt = now;
    job.runCount = (job.runCount ?? 0) + 1;
    job.alertCount = job.alertCount ?? 0;
    job.updatedBy = userId;
    if (dto.lastError !== undefined) {
      job.lastError = dto.lastError;
      job.lastErrorDetails = { message: dto.lastError, at: now };
    }
    if (job.schedule?.intervalMs) {
      job.nextRunAt = new Date(now.getTime() + job.schedule.intervalMs);
    }

    const saved = await this.monitoringJobRepo.save(job);

    if (dto.currentResults.overallStatus === 'CRITICAL' || dto.currentResults.overallStatus === 'WARNING') {
      const severity =
        dto.currentResults.overallStatus === 'CRITICAL' ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
      const alert = this.monitoringAlertRepo.create({
        monitoringJobId: job.id,
        modelId: job.modelId,
        alertType: `${dto.currentResults.overallStatus.toLowerCase()}_monitoring_run`,
        severity,
        title: `Monitoring job "${job.name}" is ${dto.currentResults.overallStatus.toLowerCase()}`,
        message: `Drift score ${dto.currentResults.driftScore}, data quality ${dto.currentResults.dataQualityScore}, performance ${dto.currentResults.performanceScore}.`,
        details: {},
        status: 'firing',
        firedAt: now,
      });
      const savedAlert = await this.monitoringAlertRepo.save(alert);
      job.alertCount = (job.alertCount ?? 0) + 1;
      await this.monitoringJobRepo.save(job);

      if (job.alerting?.enabled) {
        await this.notificationService.create({
          userId: job.createdBy,
          type: 'model_monitoring_alert',
          title: savedAlert.title,
          body: savedAlert.message,
          priority: severity === AlertSeverity.CRITICAL ? 'urgent' : 'high',
          action_data: { alertId: savedAlert.id, monitoringJobId: job.id },
        });
      }

      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'aiml.monitoring.alert',
        resource_type: 'model_monitoring_alert',
        resource_id: savedAlert.id,
        metadata: { severity, monitoringJobId: job.id },
      });
    } else {
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'aiml.monitoring.run',
        resource_type: 'model_monitoring_job',
        resource_id: saved.id,
        metadata: { runCount: saved.runCount, status: saved.status },
      });
    }

    return saved;
  }

  async listMonitoringAlerts(
    dto: ListMonitoringAlertsDto,
  ): Promise<{ data: ModelMonitoringAlert[]; total: number; page: number; limit: number }> {
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const where: Record<string, any> = {};
    if (dto.monitoringJobId) where.monitoringJobId = dto.monitoringJobId;
    if (dto.modelId) where.modelId = dto.modelId;
    if (dto.status) where.status = dto.status;
    if (dto.severity) where.severity = dto.severity;

    const [data, total] = await this.monitoringAlertRepo.findAndCount({
      where,
      order: { firedAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit };
  }

  async acknowledgeMonitoringAlert(
    alertId: string,
    userId: string,
  ): Promise<ModelMonitoringAlert> {
    const alert = await this.monitoringAlertRepo.findOneBy({ id: alertId });
    if (!alert) throw new NotFoundException('Monitoring alert not found');

    if (alert.status !== 'firing') {
      throw new BadRequestException('Only firing alerts can be acknowledged');
    }

    alert.status = 'acknowledged';
    alert.acknowledgedBy = userId;
    alert.acknowledgedAt = new Date();

    return this.monitoringAlertRepo.save(alert);
  }

  async resolveMonitoringAlert(
    alertId: string,
    userId: string,
    dto: ResolveMonitoringAlertDto,
  ): Promise<ModelMonitoringAlert> {
    const alert = await this.monitoringAlertRepo.findOneBy({ id: alertId });
    if (!alert) throw new NotFoundException('Monitoring alert not found');

    alert.status = 'resolved';
    alert.resolvedBy = userId;
    alert.resolvedAt = new Date();
    if (dto.resolutionNotes !== undefined) alert.resolutionNotes = dto.resolutionNotes;

    return this.monitoringAlertRepo.save(alert);
  }
}