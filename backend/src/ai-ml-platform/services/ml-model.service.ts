import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, ILike } from 'typeorm';
import { MLModel, MLModelType, MLModelStatus, MLFramework } from '../entities/ml-model.entity';
import { MLModelVersion, MLModelVersionStatus } from '../entities/ml-model-version.entity';
import { MLExperiment, MLExperimentStatus, MLExperimentType } from '../entities/ml-experiment.entity';
import { MLPipeline, MLPipelineStatus, MLPipelineType, MLPipelineRun } from '../entities/ml-pipeline.entity';
import { MLFeature, MLFeatureGroup, FeatureType, FeatureStatus, FeatureSourceType } from '../entities/ml-feature-store.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateMLModelDto } from '../dto/create-ml-model.dto';
import { UpdateMLModelDto } from '../dto/update-ml-model.dto';
import { CreateMLModelVersionDto } from '../dto/create-ml-model-version.dto';
import { CreateMLExperimentDto } from '../dto/create-ml-experiment.dto';
import { CreateMLPipelineDto } from '../dto/create-ml-pipeline.dto';
import { CreateMLFeatureDto } from '../dto/create-ml-feature.dto';
import { CreateMLFeatureGroupDto } from '../dto/create-ml-feature-group.dto';

@Injectable()
export class MLModelService {
  constructor(
    @InjectRepository(MLModel)
    private readonly modelRepository: Repository<MLModel>,
    @InjectRepository(MLModelVersion)
    private readonly modelVersionRepository: Repository<MLModelVersion>,
    @InjectRepository(MLExperiment)
    private readonly experimentRepository: Repository<MLExperiment>,
    @InjectRepository(MLPipeline)
    private readonly pipelineRepository: Repository<MLPipeline>,
    @InjectRepository(MLFeature)
    private readonly featureRepository: Repository<MLFeature>,
  ) {}

  // ==================== ML Model CRUD ====================

  async createModel(
    organizationId: string,
    userId: string,
    createModelDto: CreateMLModelDto,
  ): Promise<MLModel> {
    const model = this.modelRepository.create({
      ...createModelDto,
      organizationId,
      createdById: userId,
      status: MLModelStatus.DRAFT,
      version: 1,
    });
    return this.modelRepository.save(model);
  }

  async findModels(
    organizationId: string,
    filters: {
      status?: MLModelStatus;
      modelType?: MLModelType;
      framework?: MLFramework;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: MLModel[]; total: number }> {
    const query = this.modelRepository
      .createQueryBuilder('model')
      .where('model.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('model.status = :status', { status: filters.status });
    }
    if (filters.modelType) {
      query.andWhere('model.modelType = :modelType', { modelType: filters.modelType });
    }
    if (filters.framework) {
      query.andWhere('model.framework = :framework', { framework: filters.framework });
    }
    if (filters.search) {
      query.andWhere('(model.name ILIKE :search OR model.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('model.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findModelById(organizationId: string, modelId: string): Promise<MLModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId, organizationId },
      relations: ['organization', 'createdBy', 'deployedBy', 'parentModel', 'childModels'],
    });

    if (!model) {
      throw new NotFoundException('ML Model not found');
    }
    return model;
  }

  async updateModel(
    organizationId: string,
    modelId: string,
    userId: string,
    updateModelDto: UpdateMLModelDto,
  ): Promise<MLModel> {
    const model = await this.findModelById(organizationId, modelId);

    if (model.status === MLModelStatus.DEPLOYED && updateModelDto.status !== MLModelStatus.ARCHIVED) {
      throw new BadRequestException('Cannot modify a deployed model. Archive it first.');
    }

    Object.assign(model, updateModelDto);
    return this.modelRepository.save(model);
  }

  async deleteModel(organizationId: string, modelId: string): Promise<void> {
    const model = await this.findModelById(organizationId, modelId);

    if (model.status === MLModelStatus.DEPLOYED) {
      throw new BadRequestException('Cannot delete a deployed model. Archive it first.');
    }

    await this.modelRepository.remove(model);
  }

  async deployModel(
    organizationId: string,
    modelId: string,
    userId: string,
    deploymentConfig: Record<string, any>,
  ): Promise<MLModel> {
    const model = await this.findModelById(organizationId, modelId);

    if (model.status !== MLModelStatus.TRAINED) {
      throw new BadRequestException('Only trained models can be deployed');
    }

    model.status = MLModelStatus.DEPLOYED;
    model.deployedById = userId;
    model.deployedAt = new Date();
    model.deploymentConfig = deploymentConfig;

    return this.modelRepository.save(model);
  }

  async archiveModel(organizationId: string, modelId: string, userId: string): Promise<MLModel> {
    const model = await this.findModelById(organizationId, modelId);
    model.status = MLModelStatus.ARCHIVED;
    model.archivedAt = new Date();
    return this.modelRepository.save(model);
  }

  // ==================== ML Model Version ====================

  async createModelVersion(
    organizationId: string,
    modelId: string,
    userId: string,
    createVersionDto: CreateMLModelVersionDto,
  ): Promise<MLModelVersion> {
    const model = await this.findModelById(organizationId, modelId);

    const latestVersion = await this.modelVersionRepository
      .createQueryBuilder('version')
      .where('version.modelId = :modelId', { modelId })
      .orderBy('version.version', 'DESC')
      .getOne();

    const nextVersion = (latestVersion?.version || 0) + 1;

    const version = this.modelVersionRepository.create({
      ...createVersionDto,
      modelId,
      organizationId,
      version: nextVersion,
      status: MLModelVersionStatus.PENDING,
      trainedById: userId,
    });

    return this.modelVersionRepository.save(version);
  }

  async findModelVersions(
    organizationId: string,
    modelId: string,
    filters: { status?: MLModelVersionStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: MLModelVersion[]; total: number }> {
    const query = this.modelVersionRepository
      .createQueryBuilder('version')
      .where('version.modelId = :modelId', { modelId })
      .andWhere('version.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('version.status = :status', { status: filters.status });
    }

    query.orderBy('version.version', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findModelVersionById(
    organizationId: string,
    versionId: string,
  ): Promise<MLModelVersion> {
    const version = await this.modelVersionRepository.findOne({
      where: { id: versionId, organizationId },
      relations: ['model'],
    });

    if (!version) {
      throw new NotFoundException('Model version not found');
    }

    return version;
  }

  async approveModelVersion(
    organizationId: string,
    versionId: string,
    userId: string,
    notes?: string,
  ): Promise<MLModelVersion> {
    const version = await this.modelVersionRepository.findOne({
      where: { id: versionId, organizationId },
    });

    if (!version) {
      throw new NotFoundException('Model version not found');
    }

    version.status = MLModelVersionStatus.PASSED;
    version.approvedById = userId;
    version.approvedAt = new Date();
    version.approvalNotes = notes;

    return this.modelVersionRepository.save(version);
  }

  async deployModelVersion(
    organizationId: string,
    versionId: string,
    userId: string,
    deploymentConfig: Record<string, any>,
  ): Promise<MLModelVersion> {
    const version = await this.modelVersionRepository.findOne({
      where: { id: versionId, organizationId },
      relations: ['model'],
    });

    if (!version) {
      throw new NotFoundException('Model version not found');
    }

    if (version.status !== MLModelVersionStatus.PASSED) {
      throw new BadRequestException('Only approved versions can be deployed');
    }

    version.status = MLModelVersionStatus.DEPLOYED;
    version.deployedById = userId;
    version.deployedAt = new Date();
    version.deploymentConfig = deploymentConfig;

    // Update parent model
    await this.modelRepository.update(version.modelId, {
      status: MLModelStatus.DEPLOYED,
      deployedById: userId,
      deployedAt: new Date(),
      modelPath: version.modelPath,
      artifactPath: version.modelPath,
    });

    return this.modelVersionRepository.save(version);
  }

  // ==================== ML Experiments ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    createExperimentDto: CreateMLExperimentDto,
  ): Promise<MLExperiment> {
    const experiment = this.experimentRepository.create({
      ...createExperimentDto,
      organizationId,
      createdById: userId,
      status: MLExperimentStatus.CREATED,
    });
    return this.experimentRepository.save(experiment);
  }

  async findExperiments(
    organizationId: string,
    filters: { status?: MLExperimentStatus; experimentType?: MLExperimentType; page?: number; limit?: number } = {},
  ): Promise<{ data: MLExperiment[]; total: number }> {
    const query = this.experimentRepository
      .createQueryBuilder('experiment')
      .where('experiment.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('experiment.status = :status', { status: filters.status });
    }
    if (filters.experimentType) {
      query.andWhere('experiment.experimentType = :experimentType', { experimentType: filters.experimentType });
    }

    query.orderBy('experiment.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async startExperiment(organizationId: string, experimentId: string): Promise<MLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId, organizationId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    if (experiment.status !== MLExperimentStatus.CREATED) {
      throw new BadRequestException('Experiment already started');
    }

    experiment.status = MLExperimentStatus.RUNNING;
    experiment.startedAt = new Date();
    return this.experimentRepository.save(experiment);
  }

  async completeExperiment(
    organizationId: string,
    experimentId: string,
    bestTrial: Record<string, any>,
    bestMetrics: Record<string, any>,
    bestHyperparameters: Record<string, any>,
  ): Promise<MLExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id: experimentId, organizationId },
    });

    if (!experiment) {
      throw new NotFoundException('Experiment not found');
    }

    experiment.status = MLExperimentStatus.COMPLETED;
    experiment.completedAt = new Date();
    experiment.durationSeconds = Math.floor(
      (experiment.completedAt.getTime() - experiment.startedAt.getTime()) / 1000,
    );
    experiment.bestTrial = bestTrial;
    experiment.bestMetrics = bestMetrics;
    experiment.bestHyperparameters = bestHyperparameters;

    return this.experimentRepository.save(experiment);
  }

  // ==================== ML Pipelines ====================

  async createPipeline(
    organizationId: string,
    userId: string,
    createPipelineDto: CreateMLPipelineDto,
  ): Promise<MLPipeline> {
    const pipeline = this.pipelineRepository.create({
      ...createPipelineDto,
      organizationId,
      createdById: userId,
      status: MLPipelineStatus.DRAFT,
    });
    return this.pipelineRepository.save(pipeline);
  }

  async findPipelines(
    organizationId: string,
    filters: { status?: MLPipelineStatus; pipelineType?: MLPipelineType; isTemplate?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: MLPipeline[]; total: number }> {
    const query = this.pipelineRepository
      .createQueryBuilder('pipeline')
      .where('pipeline.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('pipeline.status = :status', { status: filters.status });
    }
    if (filters.pipelineType) {
      query.andWhere('pipeline.pipelineType = :pipelineType', { pipelineType: filters.pipelineType });
    }
    if (filters.isTemplate !== undefined) {
      query.andWhere('pipeline.isTemplate = :isTemplate', { isTemplate: filters.isTemplate });
    }

    query.orderBy('pipeline.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async runPipeline(
    organizationId: string,
    pipelineId: string,
    userId: string,
    parameters: Record<string, any> = {},
    triggerType = 'manual',
  ): Promise<MLPipelineRun> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id: pipelineId, organizationId },
    });

    if (!pipeline) {
      throw new NotFoundException('Pipeline not found');
    }

    if (pipeline.status === MLPipelineStatus.DRAFT) {
      throw new BadRequestException('Pipeline must be validated before running');
    }

    const lastRun = await this.pipelineRepository.manager
      .createQueryBuilder(MLPipelineRun, 'run')
      .where('run.pipelineId = :pipelineId', { pipelineId })
      .orderBy('run.runNumber', 'DESC')
      .getOne();

    const runNumber = (lastRun?.runNumber || 0) + 1;

    const pipelineRun = this.pipelineRepository.manager.create(MLPipelineRun, {
      pipelineId,
      organizationId,
      runNumber,
      status: MLPipelineStatus.RUNNING,
      parameters,
      triggeredById: userId,
      triggerType,
      queuedAt: new Date(),
      startedAt: new Date(),
    });

    return this.pipelineRepository.manager.save(pipelineRun);
  }

  // ==================== Feature Store ====================

  async createFeatureGroup(
    organizationId: string,
    userId: string,
    createFeatureGroupDto: CreateMLFeatureGroupDto,
  ): Promise<MLFeatureGroup> {
    const featureGroup = this.featureRepository.manager.create(MLFeatureGroup, {
      ...createFeatureGroupDto,
      organizationId,
      status: FeatureStatus.DRAFT,
    });
    return this.featureRepository.manager.save(featureGroup);
  }

  async createFeature(
    organizationId: string,
    userId: string,
    createFeatureDto: CreateMLFeatureDto,
  ): Promise<MLFeature> {
    const feature = this.featureRepository.create({
      ...createFeatureDto,
      organizationId,
      createdById: userId,
      status: FeatureStatus.DRAFT,
    });
    return this.featureRepository.save(feature);
  }

  async findFeatures(
    organizationId: string,
    filters: { featureGroupId?: string; entityType?: string; status?: FeatureStatus; search?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: MLFeature[]; total: number }> {
    const query = this.featureRepository
      .createQueryBuilder('feature')
      .where('feature.organizationId = :organizationId', { organizationId });

    if (filters.featureGroupId) {
      query.andWhere('feature.featureGroupId = :featureGroupId', { featureGroupId: filters.featureGroupId });
    }
    if (filters.entityType) {
      query.andWhere('feature.entityType = :entityType', { entityType: filters.entityType });
    }
    if (filters.status) {
      query.andWhere('feature.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere('(feature.name ILIKE :search OR feature.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('feature.createdAt', 'DESC');

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async getFeatureValues(
    organizationId: string,
    featureGroupId: string,
    entityIds: string[],
    eventTimestamp?: Date,
  ): Promise<Record<string, any>> {
    const query = this.featureRepository.manager
      .createQueryBuilder('value', 'ml_feature_values')
      .where('value.featureGroupId = :featureGroupId', { featureGroupId })
      .andWhere('value.entityId IN (:...entityIds)', { entityIds });

    if (eventTimestamp) {
      query.andWhere('value.eventTimestamp <= :eventTimestamp', { eventTimestamp });
    }

    query.andWhere('value.isLatest = :isLatest', { isLatest: true });
    query.orderBy('value.eventTimestamp', 'DESC');

    const values = await query.getRawMany();

    const result: Record<string, any> = {};
    for (const value of values) {
      if (!result[value.entityId]) {
        result[value.entityId] = {};
      }
      // Get feature name
      const feature = await this.featureRepository.findOne({ where: { id: value.featureId } });
      if (feature) {
        result[value.entityId][feature.name] = value.value;
      }
    }

    return result;
  }

  async promoteFeature(
    organizationId: string,
    featureId: string,
    userId: string,
  ): Promise<MLFeature> {
    const feature = await this.featureRepository.findOne({
      where: { id: featureId, organizationId },
    });

    if (!feature) {
      throw new NotFoundException('Feature not found');
    }

    feature.status = FeatureStatus.ACTIVE;
    feature.approvedById = userId;
    feature.approvedAt = new Date();
    return this.featureRepository.save(feature);
  }
}
