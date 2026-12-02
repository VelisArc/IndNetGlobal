import {
  Injectable, Logger, NotFoundException, BadRequestException, ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  FeatureDefinition, FeatureValue, TrainingDataset, ModelRegistry, ExperimentRun,
  FeatureType, FeatureStatus, DatasetStatus, ModelStage, RunStatus,
  MLFeatureStoreEntities,
} from '../entities/ml-feature-store.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';

interface Actor { id: string; organization_id: string; }

@Injectable()
export class MLFeatureStoreService {
  private readonly logger = new Logger(MLFeatureStoreService.name);

  constructor(
    @InjectRepository(FeatureDefinition) private readonly featureRepo: Repository<FeatureDefinition>,
    @InjectRepository(FeatureValue) private readonly valueRepo: Repository<FeatureValue>,
    @InjectRepository(TrainingDataset) private readonly datasetRepo: Repository<TrainingDataset>,
    @InjectRepository(ModelRegistry) private readonly modelRepo: Repository<ModelRegistry>,
    @InjectRepository(ExperimentRun) private readonly runRepo: Repository<ExperimentRun>,
    @InjectRepository(Organization) private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== FEATURE DEFINITIONS ====================

  async createFeature(actor: Actor, data: any): Promise<FeatureDefinition> {
    const existing = await this.featureRepo.findOne({
      where: { organization_id: actor.organization_id, name: data.name, version: data.version },
    });
    if (existing) throw new ConflictException('Feature definition with this name and version already exists');

    const feature = this.featureRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      version: data.version,
      description: data.description,
      feature_type: data.feature_type,
      entity_type: data.entity_type,
      status: FeatureStatus.DRAFT,
      transformation: data.transformation,
      schema: data.schema,
      lineage: data.lineage,
      serving_mode: data.serving_mode || 'batch',
      tags: data.tags || [],
      created_by_id: actor.id,
    });

    const saved = await this.featureRepo.save(feature);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_feature_created',
      resource_type: 'ml_feature_definition',
      resource_id: saved.id,
      metadata: { name: data.name, version: data.version },
    });
    return saved;
  }

  async activateFeature(actor: Actor, featureId: string): Promise<FeatureDefinition> {
    const feature = await this.featureRepo.findOne({
      where: { id: featureId, organization_id: actor.organization_id },
    });
    if (!feature) throw new NotFoundException('Feature definition not found');
    feature.status = FeatureStatus.ACTIVE;
    const saved = await this.featureRepo.save(feature);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_feature_activated',
      resource_type: 'ml_feature_definition',
      resource_id: featureId,
      metadata: {},
    });
    return saved;
  }

  async getFeatures(organization_id: string, filters: any = {}): Promise<FeatureDefinition[]> {
    const qb = this.featureRepo.createQueryBuilder('f')
      .where('f.organization_id = :orgId', { orgId: organization_id });
    if (filters.status) qb.andWhere('f.status = :status', { status: filters.status });
    if (filters.feature_type) qb.andWhere('f.feature_type = :type', { type: filters.feature_type });
    if (filters.entity_type) qb.andWhere('f.entity_type = :entityType', { entityType: filters.entity_type });
    return qb.orderBy('f.created_at', 'DESC').take(Math.min(filters.limit || 100, 200)).getMany();
  }

  async getFeature(organization_id: string, featureId: string): Promise<FeatureDefinition> {
    const feature = await this.featureRepo.findOne({
      where: { id: featureId, organization_id },
    });
    if (!feature) throw new NotFoundException('Feature definition not found');
    return feature;
  }

  // ==================== FEATURE VALUES (ONLINE STORE) ====================

  async setFeatureValue(actor: Actor, feature_id: string, entity_id: string, value: any, expiresAt?: Date): Promise<FeatureValue> {
    const feature = await this.featureRepo.findOne({
      where: { id: feature_id, organization_id: actor.organization_id, status: FeatureStatus.ACTIVE },
    });
    if (!feature) throw new NotFoundException('Active feature definition not found');

    // Validate value type
    this.validateValue(value, feature.feature_type);

    let record = await this.valueRepo.findOne({
      where: { organization_id: actor.organization_id, feature_id, entity_id },
    });

    if (!record) {
      record = this.valueRepo.create({
        organization_id: actor.organization_id,
        feature_id,
        entity_id,
        value,
        computed_at: new Date(),
        expires_at: expiresAt,
      });
    } else {
      record.value = value;
      record.computed_at = new Date();
      record.expires_at = expiresAt;
    }

    const saved = await this.valueRepo.save(record);
    feature.usage_count += 1;
    feature.last_computed_at = new Date();
    await this.featureRepo.save(feature);

    return saved;
  }

  async getFeatureValue(organization_id: string, feature_id: string, entity_id: string): Promise<any> {
    const record = await this.valueRepo.findOne({
      where: { organization_id, feature_id, entity_id },
    });
    if (!record) return null;
    if (record.expires_at && new Date(record.expires_at) < new Date()) return null;
    return record.value;
  }

  async getFeatureVector(organization_id: string, entity_id: string, featureIds?: string[]): Promise<Record<string, any>> {
    let ids = featureIds;
    if (!ids || ids.length === 0) {
      const features = await this.featureRepo.find({
        where: { organization_id, status: FeatureStatus.ACTIVE },
      });
      ids = features.map(f => f.id);
    }

    const values = await this.valueRepo.find({
      where: { organization_id, entity_id, feature_id: In(ids) },
    });

    const result: Record<string, any> = {};
    for (const v of values) {
      if (v.expires_at && new Date(v.expires_at) < new Date()) continue;
      const feature = await this.featureRepo.findOne({ where: { id: v.feature_id } });
      if (feature) result[feature.name] = v.value;
    }
    return result;
  }

  async computeFeatureStatistics(organization_id: string, featureId: string): Promise<FeatureDefinition> {
    const feature = await this.getFeature(organization_id, featureId);
    const values = await this.valueRepo.find({
      where: { organization_id, feature_id: featureId },
      take: 10000,
    });

    const numericValues = values
      .map(v => v.value)
      .filter(v => typeof v === 'number')
      .map(v => Number(v));

    const allValues = values.map(v => v.value);
    const nullCount = allValues.filter(v => v === null || v === undefined).length;
    const distinct = new Set(allValues.map(v => JSON.stringify(v))).size;

    let statistics: any = {
      count: values.length,
      nullRate: values.length > 0 ? nullCount / values.length : 0,
      distinctCount: distinct,
    };

    if (numericValues.length > 0) {
      const mean = numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
      const variance = numericValues.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / numericValues.length;
      statistics = {
        ...statistics,
        mean,
        std: Math.sqrt(variance),
        min: Math.min(...numericValues),
        max: Math.max(...numericValues),
      };
    }

    feature.statistics = statistics;
    feature.last_computed_at = new Date();
    return this.featureRepo.save(feature);
  }

  private validateValue(value: any, type: FeatureType): void {
    switch (type) {
      case FeatureType.NUMERIC:
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new BadRequestException('Feature value must be a number');
        }
        break;
      case FeatureType.BOOLEAN:
        if (typeof value !== 'boolean') throw new BadRequestException('Feature value must be a boolean');
        break;
      case FeatureType.CATEGORICAL:
      case FeatureType.TEXT:
        if (typeof value !== 'string') throw new BadRequestException('Feature value must be a string');
        break;
      case FeatureType.EMBEDDING:
        if (!Array.isArray(value) || !value.every(v => typeof v === 'number')) {
          throw new BadRequestException('Feature value must be an array of numbers');
        }
        break;
    }
  }

  // ==================== TRAINING DATASETS ====================

  async createDataset(actor: Actor, data: any): Promise<TrainingDataset> {
    const dataset = this.datasetRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      version: data.version,
      description: data.description,
      feature_ids: data.feature_ids,
      entity_type: data.entity_type,
      filters: data.filters || {},
      status: DatasetStatus.BUILDING,
      created_by_id: actor.id,
    });

    const saved = await this.datasetRepo.save(dataset);
    this.buildDataset(saved.id).catch(err => this.logger.error(`Dataset build failed: ${err.message}`));

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_dataset_created',
      resource_type: 'ml_training_dataset',
      resource_id: saved.id,
      metadata: { name: data.name, featureCount: data.feature_ids?.length || 0 },
    });
    return saved;
  }

  private async buildDataset(datasetId: string): Promise<void> {
    const dataset = await this.datasetRepo.findOneByOrFail({ id: datasetId });
    const features = await this.featureRepo.find({ where: { id: In(dataset.feature_ids) } });

    const rows: Record<string, any>[] = [];
    const entityIds = dataset.filters.entityIds || [];

    for (const entityId of entityIds.slice(0, 10000)) {
      const row: Record<string, any> = { entity_id: entityId };
      for (const feature of features) {
        const value = await this.valueRepo.findOne({
          where: { organization_id: dataset.organization_id, feature_id: feature.id, entity_id: entityId },
        });
        row[feature.name] = value?.value ?? null;
      }
      rows.push(row);
    }

    const columnCount = features.length + 1;
    const missingValues: Record<string, number> = {};
    for (const feature of features) {
      missingValues[feature.name] = rows.filter(r => r[feature.name] === null).length;
    }

    dataset.status = DatasetStatus.READY;
    dataset.statistics = {
      rowCount: rows.length,
      columnCount,
      missingValues,
    };
    dataset.size_bytes = Buffer.byteLength(JSON.stringify(rows));
    dataset.checksum = BigInt(Date.now()).toString();
    await this.datasetRepo.save(dataset);

    this.eventEmitter.emit('ml.dataset.ready', { dataset, organization_id: dataset.organization_id });
  }

  async getDatasets(organization_id: string): Promise<TrainingDataset[]> {
    return this.datasetRepo.find({ where: { organization_id }, order: { created_at: 'DESC' } });
  }

  async getDataset(organization_id: string, datasetId: string): Promise<TrainingDataset> {
    const dataset = await this.datasetRepo.findOne({ where: { id: datasetId, organization_id } });
    if (!dataset) throw new NotFoundException('Training dataset not found');
    return dataset;
  }

  // ==================== MODEL REGISTRY ====================

  async registerModel(actor: Actor, data: any): Promise<ModelRegistry> {
    const existing = await this.modelRepo.findOne({
      where: { organization_id: actor.organization_id, name: data.name, version: data.version },
    });
    if (existing) throw new ConflictException('Model with this name and version already exists');

    const model = this.modelRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      version: data.version,
      description: data.description,
      framework: data.framework,
      model_type: data.model_type,
      dataset_id: data.dataset_id,
      feature_ids: data.feature_ids,
      stage: ModelStage.DEVELOPMENT,
      metrics: data.metrics || {},
      parameters: data.parameters,
      artifacts: data.artifacts,
      drift_config: data.drift_config,
      created_by_id: actor.id,
    });

    const saved = await this.modelRepo.save(model);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_model_registered',
      resource_type: 'ml_model_registry',
      resource_id: saved.id,
      metadata: { name: data.name, version: data.version },
    });
    return saved;
  }

  async transitionStage(actor: Actor, modelId: string, stage: ModelStage): Promise<ModelRegistry> {
    const model = await this.modelRepo.findOne({
      where: { id: modelId, organization_id: actor.organization_id },
    });
    if (!model) throw new NotFoundException('Model not found');

    const allowed: Record<string, ModelStage[]> = {
      [ModelStage.DEVELOPMENT]: [ModelStage.STAGING, ModelStage.ARCHIVED],
      [ModelStage.STAGING]: [ModelStage.PRODUCTION, ModelStage.DEVELOPMENT, ModelStage.ARCHIVED],
      [ModelStage.PRODUCTION]: [ModelStage.ARCHIVED],
      [ModelStage.ARCHIVED]: [ModelStage.DEVELOPMENT],
    };
    if (!allowed[model.stage].includes(stage)) {
      throw new BadRequestException(`Cannot transition from ${model.stage} to ${stage}`);
    }

    model.stage = stage;
    if (stage === ModelStage.PRODUCTION) {
      model.deployed_at = new Date();
      model.deployed_by_id = actor.id;
    }
    const saved = await this.modelRepo.save(model);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_model_stage_changed',
      resource_type: 'ml_model_registry',
      resource_id: modelId,
      metadata: { from: model.stage, to: stage },
    });
    this.eventEmitter.emit('ml.model.stage_changed', { model: saved, organization_id: actor.organization_id });
    return saved;
  }

  async getModels(organization_id: string, filters: any = {}): Promise<ModelRegistry[]> {
    const qb = this.modelRepo.createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organization_id });
    if (filters.stage) qb.andWhere('m.stage = :stage', { stage: filters.stage });
    if (filters.framework) qb.andWhere('m.framework = :framework', { framework: filters.framework });
    return qb.orderBy('m.created_at', 'DESC').getMany();
  }

  async getModel(organization_id: string, modelId: string): Promise<ModelRegistry> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organization_id } });
    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  // ==================== EXPERIMENT TRACKING ====================

  async startRun(actor: Actor, data: any): Promise<ExperimentRun> {
    const run = this.runRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      model_id: data.model_id,
      status: RunStatus.RUNNING,
      parameters: data.parameters || {},
      metrics: {},
      tags: data.tags || {},
      notes: data.notes,
      started_at: new Date(),
      created_by_id: actor.id,
    });
    return this.runRepo.save(run);
  }

  async logMetrics(actor: Actor, runId: string, metrics: Record<string, number>): Promise<ExperimentRun> {
    const run = await this.runRepo.findOne({
      where: { id: runId, organization_id: actor.organization_id },
    });
    if (!run) throw new NotFoundException('Experiment run not found');
    if (run.status !== RunStatus.RUNNING) throw new BadRequestException('Run is not active');

    run.metrics = { ...run.metrics, ...metrics };
    return this.runRepo.save(run);
  }

  async endRun(actor: Actor, runId: string, status: RunStatus = RunStatus.COMPLETED): Promise<ExperimentRun> {
    const run = await this.runRepo.findOne({
      where: { id: runId, organization_id: actor.organization_id },
    });
    if (!run) throw new NotFoundException('Experiment run not found');

    run.status = status;
    run.ended_at = new Date();
    if (run.started_at) {
      run.duration_seconds = Math.floor((run.ended_at.getTime() - new Date(run.started_at).getTime()) / 1000);
    }
    const saved = await this.runRepo.save(run);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'ml_experiment_ended',
      resource_type: 'ml_experiment_run',
      resource_id: runId,
      metadata: { status, metrics: run.metrics },
    });
    return saved;
  }

  async getRuns(organization_id: string, filters: any = {}): Promise<ExperimentRun[]> {
    const qb = this.runRepo.createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organization_id });
    if (filters.model_id) qb.andWhere('r.model_id = :modelId', { modelId: filters.model_id });
    if (filters.status) qb.andWhere('r.status = :status', { status: filters.status });
    return qb.orderBy('r.created_at', 'DESC').take(Math.min(filters.limit || 100, 200)).getMany();
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async cleanupExpiredValues(): Promise<void> {
    const result = await this.valueRepo.delete({
      expires_at: LessThan(new Date()),
    });
    this.logger.log(`Expired feature value sweep removed ${result.affected || 0} rows`);
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async refreshFeatureStatistics(): Promise<void> {
    const features = await this.featureRepo.find({ where: { status: FeatureStatus.ACTIVE } });
    for (const feature of features) {
      try {
        await this.computeFeatureStatistics(feature.organization_id, feature.id);
      } catch (error) {
        this.logger.warn(`Stats refresh failed for ${feature.id}: ${error.message}`);
      }
    }
  }
}