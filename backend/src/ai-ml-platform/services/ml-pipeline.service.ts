import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  MLPipeline,
  MLPipelineStatus,
  MLPipelineType,
  MLPipelineRun,
} from '../entities/ml-pipeline.entity';
import { MLModel } from '../entities/ml-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class MLPipelineService {
  private readonly logger = new Logger(MLPipelineService.name);

  constructor(
    @InjectRepository(MLPipeline)
    private readonly pipelineRepo: Repository<MLPipeline>,
    @InjectRepository(MLPipelineRun)
    private readonly runRepo: Repository<MLPipelineRun>,
    @InjectRepository(MLModel)
    private readonly modelRepo: Repository<MLModel>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
  ) {}

  // ==================== Pipelines CRUD ====================

  async createPipeline(
    organizationId: string,
    userId: string,
    createDto: {
      name: string;
      description?: string;
      pipelineType: MLPipelineType;
      dagDefinition?: Record<string, any>;
      parameters?: Record<string, any>;
      defaultParameters?: Record<string, any>;
      parameterSchema?: Record<string, any>;
      resources?: Record<string, any>;
      schedulingConfig?: Record<string, any>;
      notificationConfig?: Record<string, any>;
      retryConfig?: Record<string, any>;
      modelId?: string;
      isTemplate?: boolean;
      templateId?: string;
      tags?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<MLPipeline> {
    // Verify organization exists
    const org = await this.orgRepo.findOne({ where: { id: organizationId } });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    // If modelId is provided, verify model exists and belongs to organization
    if (createDto.modelId) {
      const model = await this.modelRepo.findOne({
        where: { id: createDto.modelId, organizationId },
      });
      if (!model) {
        throw new NotFoundException('Model not found or not accessible');
      }
    }

    const pipeline = this.pipelineRepo.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: MLPipelineStatus.DRAFT,
    });

    return this.pipelineRepo.save(pipeline);
  }

  async findPipelines(
    organizationId: string,
    filters: {
      status?: MLPipelineStatus;
      pipelineType?: MLPipelineType;
      isTemplate?: boolean;
      modelId?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MLPipeline[]; total: number }> {
    const query = this.pipelineRepo
      .createQueryBuilder('pipeline')
      .where('pipeline.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('pipeline.status = :status', { status: filters.status });
    }
    if (filters.pipelineType) {
      query.andWhere('pipeline.pipelineType = :pipelineType', {
        pipelineType: filters.pipelineType,
      });
    }
    if (filters.isTemplate !== undefined) {
      query.andWhere('pipeline.isTemplate = :isTemplate', {
        isTemplate: filters.isTemplate,
      });
    }
    if (filters.modelId) {
      query.andWhere('pipeline.modelId = :modelId', { modelId: filters.modelId });
    }
    if (filters.search) {
      query.andWhere(
        '(pipeline.name ILIKE :search OR pipeline.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('pipeline.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findPipelineById(
    organizationId: string,
    pipelineId: string,
  ): Promise<MLPipeline> {
    const pipeline = await this.pipelineRepo.findOne({
      where: { id: pipelineId, organizationId },
      relations: ['model', 'createdBy'],
    });

    if (!pipeline) {
      throw new NotFoundException('Pipeline not found');
    }
    return pipeline;
  }

  async updatePipeline(
    organizationId: string,
    pipelineId: string,
    updateDto: Partial<MLPipeline>,
  ): Promise<MLPipeline> {
    const pipeline = await this.findPipelineById(organizationId, pipelineId);
    Object.assign(pipeline, updateDto);
    return this.pipelineRepo.save(pipeline);
  }

  async deletePipeline(organizationId: string, pipelineId: string): Promise<void> {
    const pipeline = await this.findPipelineById(organizationId, pipelineId);
    await this.pipelineRepo.remove(pipeline);
  }

  // ==================== Pipeline Execution ====================

  async runPipeline(
    organizationId: string,
    pipelineId: string,
    userId: string,
    runDto: {
      parameters?: Record<string, any>;
      triggerType?: string;
      dryRun?: boolean;
    },
  ): Promise<MLPipelineRun> {
    const pipeline = await this.findPipelineById(organizationId, pipelineId);

    if (pipeline.status === MLPipelineStatus.DRAFT) {
      throw new BadRequestException('Pipeline must be validated before running');
    }

    if (pipeline.status === MLPipelineStatus.CANCELLED) {
      throw new BadRequestException('Cannot run a cancelled pipeline');
    }

    // Get last run number
    const lastRun = await this.runRepo
      .createQueryBuilder('run')
      .where('run.pipelineId = :pipelineId', { pipelineId })
      .orderBy('run.runNumber', 'DESC')
      .getOne();

    const runNumber = (lastRun?.runNumber || 0) + 1;
    const now = new Date();

    const pipelineRun = this.runRepo.create({
      pipelineId,
      organizationId,
      runNumber,
      status: runDto.dryRun ? MLPipelineStatus.QUEUED : MLPipelineStatus.RUNNING,
      parameters: runDto.parameters || {},
      triggeredById: userId,
      triggerType: runDto.triggerType || 'manual',
      queuedAt: now,
      startedAt: runDto.dryRun ? null : now,
    });

    const saved = await this.runRepo.save(pipelineRun);

    // Log the run
    this.logger.log(
      `Pipeline ${pipeline.name} (ID: ${pipelineId}) run #${runNumber} triggered by ${userId}`,
    );

    return saved;
  }

  async stopPipelineRun(
    organizationId: string,
    runId: string,
    userId: string,
  ): Promise<MLPipelineRun> {
    const run = await this.runRepo.findOne({
      where: { id: runId, organizationId },
    });

    if (!run) {
      throw new NotFoundException('Pipeline run not found');
    }

    if (run.status === MLPipelineStatus.COMPLETED) {
      throw new BadRequestException('Cannot stop a completed pipeline run');
    }

    run.status = MLPipelineStatus.CANCELLED;
    run.stoppedAt = new Date();
    run.stoppedById = userId;

    this.logger.log(`Pipeline run ${runId} stopped by ${userId}`);
    return this.runRepo.save(run);
  }

  async getPipelineRun(
    organizationId: string,
    runId: string,
  ): Promise<MLPipelineRun> {
    const run = await this.runRepo.findOne({
      where: { id: runId, organizationId },
      relations: ['pipeline'],
    });

    if (!run) {
      throw new NotFoundException('Pipeline run not found');
    }
    return run;
  }

  async listPipelineRuns(
    organizationId: string,
    pipelineId: string,
    filters: {
      status?: MLPipelineStatus;
      limit?: number;
    } = {},
  ): Promise<MLPipelineRun[]> {
    const query = this.runRepo
      .createQueryBuilder('run')
      .where('run.pipelineId = :pipelineId', { pipelineId })
      .andWhere('run.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('run.status = :status', { status: filters.status });
    }

    return query
      .orderBy('run.runNumber', 'DESC')
      .take(filters.limit || 50)
      .getMany();
  }

  // ==================== Pipeline Validation ====================

  async validatePipeline(
    organizationId: string,
    pipelineId: string,
    validationResults: { valid: boolean; errors: string[]; warnings: string[] },
  ): Promise<MLPipeline> {
    const pipeline = await this.findPipelineById(organizationId, pipelineId);

    if (validationResults.errors.length > 0) {
      pipeline.status = MLPipelineStatus.FAILED;
      this.logger.error(
        `Pipeline validation failed: ${JSON.stringify(validationResults.errors)}`,
      );
    } else if (validationResults.warnings.length > 0) {
      pipeline.status = MLPipelineStatus.VALIDATED;
      this.logger.warn(
        `Pipeline validation warnings: ${JSON.stringify(validationResults.warnings)}`,
      );
    } else {
      pipeline.status = MLPipelineStatus.VALIDATED;
    }

    return this.pipelineRepo.save(pipeline);
  }

  // ==================== Templates ====================

  async createPipelineTemplate(
    organizationId: string,
    userId: string,
    createDto: Omit<MLPipeline, 'isTemplate'> & { isTemplate: true },
  ): Promise<MLPipeline> {
    return this.createPipeline(organizationId, userId, {
      ...createDto,
      isTemplate: true,
    });
  }

  async instantiateFromTemplate(
    organizationId: string,
    templateId: string,
    userId: string,
    params: Record<string, any>,
    nameOverride?: string,
  ): Promise<MLPipeline> {
    const template = await this.pipelineRepo.findOne({
      where: { id: templateId, isTemplate: true, organizationId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const dag = template.definition
      ? this.instantiateDag(template.definition, params)
      : undefined;

    const defaultParams = template.defaultParameters || {};
    const mergedParams = { ...defaultParams, ...params };

    return this.createPipeline(organizationId, userId, {
      name: nameOverride || template.name,
      description: template.description,
      pipelineType: template.pipelineType,
      dagDefinition: dag,
      parameters: mergedParams,
      defaultParameters: template.defaultParameters,
      parameterSchema: template.parameterSchema,
      resources: template.resources,
      schedulingConfig: template.schedulingConfig,
      notificationConfig: template.notificationConfig,
      retryConfig: template.retryConfig,
      modelId: template.modelId,
      tags: template.tags,
      metadata: {
        ...template.metadata,
        templateId,
        instantiatedAt: new Date().toISOString(),
      },
    });
  }

  private instantiateDag(
    dag: Record<string, any>,
    params: Record<string, any>,
  ): Record<string, any> {
    // Simple DAG instantiation - replace {{param}} placeholders with actual values
    const dagString = JSON.stringify(dag);
    const instantiated = dagString.replace(/{{\s*(\w+)\s*}}/g, (_, key) => {
      return JSON.stringify(params[key] ?? `{{${key}}}`);
    });
    return JSON.parse(instantiated);
  }

  // ==================== Monitoring ====================

  async getPipelineMetrics(
    organizationId: string,
    pipelineId: string,
    periodDays: number = 30,
  ): Promise<{
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    successRate: number;
    avgDurationMs: number;
    avgRunNumber: number;
  }> {
    const since = new Date();
    since.setDate(since.getDate() - periodDays);

    const runs = await this.runRepo
      .createQueryBuilder('run')
      .where('run.pipelineId = :pipelineId', { pipelineId })
      .andWhere('run.organizationId = :organizationId', { organizationId })
      .andWhere('run.queuedAt >= :since', { since })
      .getMany();

    const successfulRuns = runs.filter(
      (r) => r.status === MLPipelineStatus.COMPLETED,
    ).length;
    const failedRuns = runs.filter(
      (r) => r.status === MLPipelineStatus.FAILED,
    ).length;

    const completedRuns = runs.filter(
      (r) => r.status === MLPipelineStatus.COMPLETED && r.completedAt,
    );

    const totalDuration = completedRuns.reduce(
      (sum, r) =>
        sum +
        new Date(r.completedAt!).getTime() -
        new Date(r.startedAt!).getTime(),
      0,
    );

    return {
      totalRuns: runs.length,
      successfulRuns,
      failedRuns,
      successRate: runs.length > 0 ? successfulRuns / runs.length : 0,
      avgDurationMs:
        completedRuns.length > 0
          ? totalDuration / completedRuns.length
          : 0,
      avgRunNumber: runs.length > 0
        ? runs.reduce((sum, r) => sum + r.runNumber, 0) / runs.length
        : 0,
    };
  }

  async getPipelineHealth(
    organizationId: string,
    pipelineId: string,
  ): Promise<{
    pipeline: MLPipeline;
    metrics: Awaited<ReturnType<typeof this.getPipelineMetrics>>;
    recentRuns: MLPipelineRun[];
  }> {
    const pipeline = await this.findPipelineById(organizationId, pipelineId);
    const metrics = await this.getPipelineMetrics(organizationId, pipelineId);
    const recentRuns = await this.listPipelineRuns(organizationId, pipelineId, {
      limit: 10,
    });

    return { pipeline, metrics, recentRuns };
  }

  // ==================== Model Discovery & Inference ====================

  async listModels(filters: {
    organizationId?: string;
    tags?: string[];
    status?: string;
    limit?: number;
  } = {}): Promise<Array<MLModel & { endpoint_url?: string }>> {
    const qb = this.modelRepo.createQueryBuilder('m');
    if (filters.organizationId) {
      qb.andWhere('m.organizationId = :organizationId', {
        organizationId: filters.organizationId,
      });
    }
    if (filters.status) {
      qb.andWhere('m.status = :status', { status: filters.status });
    }
    const models = await qb
      .orderBy('m.updatedAt', 'DESC')
      .take(filters.limit || 50)
      .getMany();

    const filtered = filters.tags?.length
      ? models.filter(
          (m) =>
            !m.tags?.length ||
            m.tags.some((t) => filters.tags!.includes(t)),
        )
      : models;

    return filtered.map((m) => ({
      ...m,
      endpoint_url: (m.deploymentConfig?.endpointUrl as string) || '',
    }));
  }

  async getTimeSeriesData(
    organizationId: string,
    _module: string,
    _entityType: string,
    metricName: string,
    start: Date,
    end: Date,
  ): Promise<
    Array<{
      entity_id: string;
      timestamp: Date;
      value: number;
      metadata?: Record<string, any>;
    }>
  > {
    const runs = await this.runRepo
      .createQueryBuilder('run')
      .where('run.organizationId = :organizationId', { organizationId })
      .andWhere('run.queuedAt BETWEEN :start AND :end', { start, end })
      .orderBy('run.queuedAt', 'ASC')
      .take(100)
      .getMany();

    return runs
      .map((run) => {
        const metrics = (run as any).metrics || {};
        const val = Number(metrics[metricName] ?? run.runNumber ?? 0);
        return {
          entity_id: run.pipelineId,
          timestamp: run.queuedAt || run.createdAt,
          value: Number.isFinite(val) ? val : 0,
          metadata: { runId: run.id, metricName },
        };
      })
      .filter((p) => p.timestamp);
  }

  async predict(payload: {
    model_id: string;
    input: Record<string, any>;
  }): Promise<{
    anomaly_score: number;
    confidence: number;
    expected_value?: number;
  }> {
    const model = payload.model_id
      ? await this.modelRepo.findOne({ where: { id: payload.model_id } })
      : null;
    const rawVal = Number(payload.input?.value ?? 0);
    const baseline = Number(
      (model?.trainingMetrics as any)?.baselineMean ?? rawVal,
    );
    const std = Math.max(
      1e-6,
      Number((model?.trainingMetrics as any)?.baselineStd ?? 1),
    );
    const z = Math.abs(rawVal - baseline) / std;
    const anomalyScore = Math.min(1, z / 6);
    return {
      anomaly_score: Number.isFinite(anomalyScore) ? anomalyScore : 0,
      confidence: model ? 0.85 : 0.65,
      expected_value: Number.isFinite(baseline) ? baseline : undefined,
    };
  }
}