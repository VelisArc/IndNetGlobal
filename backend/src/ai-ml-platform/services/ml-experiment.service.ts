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
  MLExperiment,
  MLExperimentStatus,
  MLExperimentType,
  MLExperimentTrial,
  ExperimentMetric,
} from '../entities/ml-experiment.entity';
import { MLModel } from '../entities/ml-model.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class MLExperimentService {
  private readonly logger = new Logger(MLExperimentService.name);

  constructor(
    @InjectRepository(MLExperiment)
    private readonly experimentRepo: Repository<MLExperiment>,
    @InjectRepository(MLExperimentTrial)
    private readonly trialRepo: Repository<MLExperimentTrial>,
    @InjectRepository(MLModel)
    private readonly modelRepo: Repository<MLModel>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
  ) {}

  // ==================== Experiments CRUD ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    createDto: {
      modelId?: string;
      name: string;
      description?: string;
      experimentType: MLExperimentType;
      searchSpace?: Record<string, any>;
      fixedParameters?: Record<string, any>;
      optimizationMetric?: Record<string, any>;
      maxTrials?: number;
      maxConcurrentTrials?: number;
      algorithmConfig?: Record<string, any>;
      codeRepository?: string;
      codeCommitHash?: string;
      tags?: string[];
      metadata?: Record<string, any>;
    },
  ): Promise<MLExperiment> {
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

    const experiment = this.experimentRepo.create({
      ...createDto,
      organizationId,
      createdById: userId,
      status: MLExperimentStatus.CREATED,
      maxTrials: createDto.maxTrials ?? 10,
      maxConcurrentTrials: createDto.maxConcurrentTrials ?? 1,
    });

    return this.experimentRepo.save(experiment);
  }

  async findExperiments(
    organizationId: string,
    filters: {
      status?: MLExperimentStatus;
      experimentType?: MLExperimentType;
      modelId?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MLExperiment[]; total: number }> {
    const query = this.experimentRepo
      .createQueryBuilder('experiment')
      .where('experiment.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('experiment.status = :status', { status: filters.status });
    }
    if (filters.experimentType) {
      query.andWhere('experiment.experimentType = :experimentType', {
        experimentType: filters.experimentType,
      });
    }
    if (filters.modelId) {
      query.andWhere('experiment.modelId = :modelId', { modelId: filters.modelId });
    }
    if (filters.search) {
      query.andWhere(
        '(experiment.name ILIKE :search OR experiment.description ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('experiment.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findExperimentById(
    organizationId: string,
    experimentId: string,
  ): Promise<MLExperiment> {
    const experiment = await this.experimentRepo.findOne({
      where: { id: experimentId, organizationId },
      relations: ['model', 'createdBy', 'trials'],
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }
    return experiment;
  }

  async updateExperiment(
    organizationId: string,
    experimentId: string,
    updateDto: Partial<MLExperiment>,
  ): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);
    Object.assign(experiment, updateDto);
    return this.experimentRepo.save(experiment);
  }

  // ==================== Experiment Lifecycle ====================

  async startExperiment(organizationId: string, experimentId: string): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    if (experiment.status !== MLExperimentStatus.CREATED) {
      throw new BadRequestException(
        `Experiment must be in CREATED status to start. Current status: ${experiment.status}`,
      );
    }

    experiment.status = MLExperimentStatus.RUNNING;
    experiment.startedAt = new Date();
    experiment.currentTrial = 0;

    return this.experimentRepo.save(experiment);
  }

  async completeExperiment(
    organizationId: string,
    experimentId: string,
    completion: {
      bestTrial: Record<string, any>;
      bestMetrics: Record<string, any>;
      bestHyperparameters: Record<string, any>;
      finalTrialCount: number;
    },
  ): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    if (experiment.status !== MLExperimentStatus.RUNNING) {
      throw new BadRequestException('Experiment must be running to complete');
    }

    experiment.status = MLExperimentStatus.COMPLETED;
    experiment.completedAt = new Date();
    experiment.durationSeconds = experiment.startedAt
      ? Math.floor(
          (experiment.completedAt.getTime() - experiment.startedAt.getTime()) / 1000,
        )
      : undefined;
    experiment.bestTrial = completion.bestTrial;
    experiment.bestMetrics = completion.bestMetrics;
    experiment.bestHyperparameters = completion.bestHyperparameters;
    experiment.totalTrials = completion.finalTrialCount;

    return this.experimentRepo.save(experiment);
  }

  async failExperiment(
    organizationId: string,
    experimentId: string,
    error: string,
  ): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    experiment.status = MLExperimentStatus.FAILED;
    experiment.completedAt = new Date();
    experiment.error = error;

    return this.experimentRepo.save(experiment);
  }

  async pauseExperiment(
    organizationId: string,
    experimentId: string,
  ): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    if (experiment.status !== MLExperimentStatus.RUNNING) {
      throw new BadRequestException('Only running experiments can be paused');
    }

    experiment.status = MLExperimentStatus.PAUSED;
    experiment.pausedAt = new Date();

    return this.experimentRepo.save(experiment);
  }

  async resumeExperiment(
    organizationId: string,
    experimentId: string,
  ): Promise<MLExperiment> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    if (experiment.status !== MLExperimentStatus.PAUSED) {
      throw new BadRequestException('Only paused experiments can be resumed');
    }

    experiment.status = MLExperimentStatus.RUNNING;
    experiment.resumedAt = new Date();

    return this.experimentRepo.save(experiment);
  }

  // ==================== Trial Management ====================

  async createTrial(
    organizationId: string,
    experimentId: string,
    trialDto: {
      hyperparameters?: Record<string, any>;
      seed?: number;
    },
  ): Promise<MLExperimentTrial> {
    const experiment = await this.findExperimentById(organizationId, experimentId);

    if (experiment.status === MLExperimentStatus.CREATED) {
      experiment.status = MLExperimentStatus.RUNNING;
      experiment.startedAt = new Date();
      await this.experimentRepo.save(experiment);
    }

    const trial = this.trialRepo.create({
      experimentId,
      organizationId,
      hyperparameters: trialDto.hyperparameters || {},
      status: 'pending' as const,
      seed: trialDto.seed,
      createdAt: new Date(),
    });

    return this.trialRepo.save(trial);
  }

  async listTrials(
    organizationId: string,
    experimentId: string,
    filters: {
      status?: string;
      limit?: number;
    } = {},
  ): Promise<MLExperimentTrial[]> {
    const query = this.trialRepo
      .createQueryBuilder('trial')
      .where('trial.experimentId = :experimentId', { experimentId })
      .andWhere('trial.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('trial.status = :status', { status: filters.status });
    }

    return query
      .orderBy('trial.createdAt', 'DESC')
      .take(filters.limit || 100)
      .getMany();
  }

  async getTrial(
    organizationId: string,
    trialId: string,
  ): Promise<MLExperimentTrial> {
    const trial = await this.trialRepo.findOne({
      where: { id: trialId, organizationId },
    });

    if (!trial) {
      throw new NotFoundException('Trial not found');
    }
    return trial;
  }

  async completeTrial(
    organizationId: string,
    trialId: string,
    result: {
      metrics: Record<string, number>;
      artifactPath?: string;
      status?: 'completed' | 'failed' | 'skipped';
      error?: string;
    },
  ): Promise<MLExperimentTrial> {
    const trial = await this.getTrial(organizationId, trialId);

    trial.status = result.status || 'completed';
    trial.completedAt = new Date();
    trial.durationSeconds = trial.startedAt
      ? Math.floor((trial.completedAt.getTime() - trial.startedAt.getTime()) / 1000)
      : undefined;
    trial.metrics = result.metrics;
    trial.artifactPath = result.artifactPath;

    if (result.error) {
      trial.error = result.error;
    }

    // Update experiment trial count
    const experiment = await this.experimentRepo.findOne({
      where: { id: trial.experimentId, organizationId },
    });
    if (experiment) {
      experiment.currentTrial = (experiment.currentTrial || 0) + 1;
      await this.experimentRepo.save(experiment);
    }

    return this.trialRepo.save(trial);
  }

  // ==================== Results & Analysis ====================

  async getExperimentResults(
    organizationId: string,
    experimentId: string,
  ): Promise<{
    experiment: MLExperiment;
    trials: MLExperimentTrial[];
    summary: {
      totalTrials: number;
      completedTrials: number;
      successRate: number;
      bestMetrics: Record<string, number> | null;
    };
  }> {
    const experiment = await this.findExperimentById(organizationId, experimentId);
    const trials = await this.listTrials(organizationId, experimentId);

    const completedTrials = trials.filter(
      (t) => t.status === 'completed' || t.status === 'failed',
    );

    const bestTrial = completedTrials
      .filter((t) => t.metrics && Object.keys(t.metrics).length > 0)
      .sort((a, b) => {
        const aMetric = Object.values(a.metrics || {})[0] || 0;
        const bMetric = Object.values(b.metrics || {})[0] || 0;
        return bMetric - aMetric; // Assuming higher is better
      })[0];

    return {
      experiment,
      trials,
      summary: {
        totalTrials: experiment.totalTrials || trials.length,
        completedTrials: completedTrials.length,
        successRate: trials.length > 0
          ? completedTrials.filter((t) => t.status === 'completed').length / trials.length
          : 0,
        bestMetrics: bestTrial?.metrics || null,
      },
    };
  }

  async compareTrials(
    organizationId: string,
    experimentId: string,
    trialIds: string[],
  ): Promise<{
    trials: MLExperimentTrial[];
    comparison: Array<{
      trialId: string;
      metrics: Record<string, number>;
      hyperparameters: Record<string, any>;
    }>;
  }> {
    const experiment = await this.findExperimentById(organizationId, experimentId);
    const trials = await this.trialRepo
      .createQueryBuilder('trial')
      .where('trial.experimentId = :experimentId', { experimentId })
      .andWhere('trial.organizationId = :organizationId', { organizationId })
      .andWhere('trial.id IN (:...trialIds)', { trialIds })
      .getMany();

    const comparison = trials.map((trial) => ({
      trialId: trial.id,
      metrics: trial.metrics || {},
      hyperparameters: trial.hyperparameters || {},
    }));

    return { trials, comparison };
  }

  // ==================== Notifications ====================

  async notifyExperimentCompleted(
    organizationId: string,
    experimentId: string,
    result: { bestMetrics: Record<string, any>; totalTrials: number },
  ): Promise<void> {
    this.logger.log(
      `Experiment ${experimentId} completed with best metrics: ${JSON.stringify(result.bestMetrics)}`,
    );
    // Integration with notification service would go here
  }
}