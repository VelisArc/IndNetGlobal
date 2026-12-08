import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, In, Between, LessThan, MoreThan, IsNull } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  FeatureStoreEntity,
  FeatureStoreType,
  FeatureStoreStatus,
  FeatureEntity,
  FeatureDataType,
  FeatureStatus,
  FeatureSourceType,
  FeatureSetEntity,
  FeatureSetType,
  FeatureSetStatus,
  FeatureViewEntity,
  FeatureViewType,
  FeatureViewStatus,
  FeatureValueEntity,
  FeatureValueSource,
  FeatureTransformationEntity,
  TransformationType,
  TransformationStatus,
  TransformationExecutionEntity,
} from '../entities';

import {
  CreateFeatureStoreDto,
  UpdateFeatureStoreDto,
  FeatureStoreQueryDto,
  CreateFeatureDto,
  UpdateFeatureDto,
  CreateFeatureSetDto,
  UpdateFeatureSetDto,
  CreateFeatureViewDto,
  UpdateFeatureViewDto,
  CreateTransformationDto,
  UpdateTransformationDto,
  OnlineFeatureRequestDto,
  BatchFeatureRequestDto,
  FeatureIngestionDto,
  BulkFeatureIngestionDto,
} from '../dto/feature-store.dto';

@Injectable()
export class FeatureStoreService {
  private readonly logger = new Logger(FeatureStoreService.name);

  constructor(
    @InjectRepository(FeatureStoreEntity)
    private readonly featureStoreRepository: Repository<FeatureStoreEntity>,
    @InjectRepository(FeatureEntity)
    private readonly featureRepository: Repository<FeatureEntity>,
    @InjectRepository(FeatureSetEntity)
    private readonly featureSetRepository: Repository<FeatureSetEntity>,
    @InjectRepository(FeatureViewEntity)
    private readonly featureViewRepository: Repository<FeatureViewEntity>,
    @InjectRepository(FeatureValueEntity)
    private readonly featureValueRepository: Repository<FeatureValueEntity>,
    @InjectRepository(FeatureTransformationEntity)
    private readonly transformationRepository: Repository<FeatureTransformationEntity>,
    @InjectRepository(TransformationExecutionEntity)
    private readonly executionRepository: Repository<TransformationExecutionEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== FEATURE STORE CRUD ====================

  async createFeatureStore(dto: CreateFeatureStoreDto): Promise<FeatureStoreEntity> {
    const existing = await this.featureStoreRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Feature store with name '${dto.name}' already exists`);
    }

    const featureStore = this.featureStoreRepository.create({
      ...dto,
      configuration: dto.configuration || {},
      metadata: dto.metadata || {},
      statistics: {},
      syncVersion: 0,
    });

    const saved = await this.featureStoreRepository.save(featureStore);

    this.eventEmitter.emit('featureStore.created', {
      featureStoreId: saved.id,
      name: saved.name,
      projectId: saved.projectId,
    });

    this.logger.log(`Created feature store: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getFeatureStore(id: string): Promise<FeatureStoreEntity> {
    const featureStore = await this.featureStoreRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['features', 'featureSets', 'featureViews'],
    });

    if (!featureStore) {
      throw new NotFoundException(`Feature store with id '${id}' not found`);
    }

    return featureStore;
  }

  async getFeatureStoreByName(name: string): Promise<FeatureStoreEntity> {
    const featureStore = await this.featureStoreRepository.findOne({
      where: { name, deletedAt: IsNull() },
    });

    if (!featureStore) {
      throw new NotFoundException(`Feature store with name '${name}' not found`);
    }

    return featureStore;
  }

  async listFeatureStores(query: FeatureStoreQueryDto): Promise<{ items: FeatureStoreEntity[]; total: number }> {
    const qb = this.featureStoreRepository.createQueryBuilder('fs')
      .where('fs.deletedAt IS NULL');

    if (query.projectId) {
      qb.andWhere('fs.projectId = :projectId', { projectId: query.projectId });
    }

    if (query.environment) {
      qb.andWhere('fs.environment = :environment', { environment: query.environment });
    }

    if (query.type) {
      qb.andWhere('fs.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('fs.status = :status', { status: query.status });
    }

    if (query.search) {
      qb.andWhere('(fs.name ILIKE :search OR fs.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    const sortDirection: 'ASC' | 'DESC' =
      (query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const items = await qb
      .orderBy(`fs.${query.sortBy || 'createdAt'}`, sortDirection)
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateFeatureStore(id: string, dto: UpdateFeatureStoreDto): Promise<FeatureStoreEntity> {
    const featureStore = await this.getFeatureStore(id);

    Object.assign(featureStore, dto);

    if (dto.configuration) {
      featureStore.configuration = { ...featureStore.configuration, ...dto.configuration };
    }

    if (dto.metadata) {
      featureStore.metadata = { ...featureStore.metadata, ...dto.metadata };
    }

    const saved = await this.featureStoreRepository.save(featureStore);

    this.eventEmitter.emit('featureStore.updated', {
      featureStoreId: saved.id,
      changes: dto,
    });

    this.logger.log(`Updated feature store: ${saved.name} (${saved.id})`);
    return saved;
  }

  async deleteFeatureStore(id: string, hardDelete = false): Promise<void> {
    const featureStore = await this.getFeatureStore(id);

    if (hardDelete) {
      await this.featureStoreRepository.remove(featureStore);
    } else {
      featureStore.deletedAt = new Date();
      featureStore.status = FeatureStoreStatus.ARCHIVED;
      await this.featureStoreRepository.save(featureStore);
    }

    this.eventEmitter.emit('featureStore.deleted', {
      featureStoreId: id,
      hardDelete,
    });

    this.logger.log(`Deleted feature store: ${featureStore.name} (${id})`);
  }

  // ==================== FEATURE CRUD ====================

  async createFeature(dto: CreateFeatureDto): Promise<FeatureEntity> {
    const featureStore = await this.getFeatureStore(dto.featureStoreId);

    const existing = await this.featureRepository.findOne({
      where: { featureStoreId: dto.featureStoreId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Feature with name '${dto.name}' already exists in this feature store`);
    }

    const feature = this.featureRepository.create({
      ...dto,
      featureStoreId: dto.featureStoreId,
      validationRules: dto.validationRules || {},
      servingConfig: dto.servingConfig || { onlineEnabled: true, offlineEnabled: true },
      metadata: dto.metadata || {},
      statistics: {},
      version: 1,
    });

    const saved = await this.featureRepository.save(feature);

    this.eventEmitter.emit('feature.created', {
      featureId: saved.id,
      featureStoreId: saved.featureStoreId,
      name: saved.name,
      entityType: saved.entityType,
    });

    this.logger.log(`Created feature: ${saved.name} (${saved.id}) in store ${featureStore.name}`);
    return saved;
  }

  async getFeature(id: string): Promise<FeatureEntity> {
    const feature = await this.featureRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['featureStore', 'featureSet'],
    });

    if (!feature) {
      throw new NotFoundException(`Feature with id '${id}' not found`);
    }

    return feature;
  }

  async listFeatures(featureStoreId: string, filters?: {
    entityType?: string;
    status?: FeatureStatus;
    sourceType?: FeatureSourceType;
    tags?: string[];
  }): Promise<FeatureEntity[]> {
    const qb = this.featureRepository.createQueryBuilder('f')
      .where('f.featureStoreId = :featureStoreId', { featureStoreId })
      .andWhere('f.deletedAt IS NULL');

    if (filters?.entityType) {
      qb.andWhere('f.entityType = :entityType', { entityType: filters.entityType });
    }

    if (filters?.status) {
      qb.andWhere('f.status = :status', { status: filters.status });
    }

    if (filters?.sourceType) {
      qb.andWhere('f.sourceType = :sourceType', { sourceType: filters.sourceType });
    }

    if (filters?.tags?.length) {
      qb.andWhere('f.metadata->\'tags\' @> :tags', { tags: JSON.stringify(filters.tags) });
    }

    return qb.orderBy('f.createdAt', 'DESC').getMany();
  }

  async updateFeature(id: string, dto: UpdateFeatureDto): Promise<FeatureEntity> {
    const feature = await this.getFeature(id);

    Object.assign(feature, dto);
    feature.version += 1;

    const saved = await this.featureRepository.save(feature);

    this.eventEmitter.emit('feature.updated', {
      featureId: saved.id,
      version: saved.version,
      changes: dto,
    });

    this.logger.log(`Updated feature: ${saved.name} (${saved.id}) to version ${saved.version}`);
    return saved;
  }

  async deleteFeature(id: string, hardDelete = false): Promise<void> {
    const feature = await this.getFeature(id);

    if (hardDelete) {
      await this.featureRepository.remove(feature);
    } else {
      feature.deletedAt = new Date();
      feature.status = FeatureStatus.ARCHIVED;
      await this.featureRepository.save(feature);
    }

    this.eventEmitter.emit('feature.deleted', {
      featureId: id,
      hardDelete,
    });

    this.logger.log(`Deleted feature: ${feature.name} (${id})`);
  }

  // ==================== FEATURE SET CRUD ====================

  async createFeatureSet(dto: CreateFeatureSetDto): Promise<FeatureSetEntity> {
    const featureStore = await this.getFeatureStore(dto.featureStoreId);

    const existing = await this.featureSetRepository.findOne({
      where: { featureStoreId: dto.featureStoreId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Feature set with name '${dto.name}' already exists in this feature store`);
    }

    // Validate feature IDs if provided
    if (dto.featureIds?.length) {
      const features = await this.featureRepository.findByIds(dto.featureIds);
      if (features.length !== dto.featureIds.length) {
        throw new BadRequestException('One or more feature IDs are invalid');
      }
    }

    const featureSet = this.featureSetRepository.create({
      ...dto,
      featureStoreId: dto.featureStoreId,
      featureSelection: dto.featureSelection || { includedFeatures: dto.featureIds || [] },
      entitySpecification: dto.entitySpecification || { entityIdColumn: 'entity_id', timestampColumn: 'event_timestamp' },
      materializationConfig: dto.materializationConfig || { enabled: false },
      servingConfig: dto.servingConfig || { onlineServingEnabled: true, offlineServingEnabled: true },
      monitoringConfig: dto.monitoringConfig || { enabled: true },
      metadata: dto.metadata || {},
      statistics: {},
      version: 1,
    });

    const saved = await this.featureSetRepository.save(featureSet);

    // Associate features if provided
    if (dto.featureIds?.length) {
      await this.featureSetRepository
        .createQueryBuilder()
        .relation(FeatureSetEntity, 'features')
        .of(saved.id)
        .add(dto.featureIds);
    }

    this.eventEmitter.emit('featureSet.created', {
      featureSetId: saved.id,
      featureStoreId: saved.featureStoreId,
      name: saved.name,
      entityType: saved.entityType,
    });

    this.logger.log(`Created feature set: ${saved.name} (${saved.id}) in store ${featureStore.name}`);
    return saved;
  }

  async getFeatureSet(id: string): Promise<FeatureSetEntity> {
    const featureSet = await this.featureSetRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['featureStore', 'features', 'featureViews'],
    });

    if (!featureSet) {
      throw new NotFoundException(`Feature set with id '${id}' not found`);
    }

    return featureSet;
  }

  async listFeatureSets(featureStoreId: string, filters?: {
    entityType?: string;
    type?: FeatureSetType;
    status?: FeatureSetStatus;
  }): Promise<FeatureSetEntity[]> {
    const qb = this.featureSetRepository.createQueryBuilder('fs')
      .where('fs.featureStoreId = :featureStoreId', { featureStoreId })
      .andWhere('fs.deletedAt IS NULL');

    if (filters?.entityType) {
      qb.andWhere('fs.entityType = :entityType', { entityType: filters.entityType });
    }

    if (filters?.type) {
      qb.andWhere('fs.type = :type', { type: filters.type });
    }

    if (filters?.status) {
      qb.andWhere('fs.status = :status', { status: filters.status });
    }

    return qb.orderBy('fs.createdAt', 'DESC').getMany();
  }

  async updateFeatureSet(id: string, dto: UpdateFeatureSetDto): Promise<FeatureSetEntity> {
    const featureSet = await this.getFeatureSet(id);

    Object.assign(featureSet, dto);
    featureSet.version += 1;

    const saved = await this.featureSetRepository.save(featureSet);

    this.eventEmitter.emit('featureSet.updated', {
      featureSetId: saved.id,
      version: saved.version,
      changes: dto,
    });

    this.logger.log(`Updated feature set: ${saved.name} (${saved.id}) to version ${saved.version}`);
    return saved;
  }

  async addFeaturesToFeatureSet(featureSetId: string, featureIds: string[]): Promise<FeatureSetEntity> {
    const featureSet = await this.getFeatureSet(featureSetId);
    const features = await this.featureRepository.findByIds(featureIds);

    if (features.length !== featureIds.length) {
      throw new BadRequestException('One or more feature IDs are invalid');
    }

    await this.featureSetRepository
      .createQueryBuilder()
      .relation(FeatureSetEntity, 'features')
      .of(featureSetId)
      .add(featureIds);

    // Update feature selection config
    const currentSelection = featureSet.featureSelection || { includedFeatures: [] };
    const newIncludedFeatures = [...new Set([...(currentSelection.includedFeatures || []), ...featureIds])];
    featureSet.featureSelection = { ...currentSelection, includedFeatures: newIncludedFeatures };
    await this.featureSetRepository.save(featureSet);

    this.eventEmitter.emit('featureSet.featuresAdded', {
      featureSetId,
      featureIds,
    });

    return this.getFeatureSet(featureSetId);
  }

  async removeFeaturesFromFeatureSet(featureSetId: string, featureIds: string[]): Promise<FeatureSetEntity> {
    await this.featureSetRepository
      .createQueryBuilder()
      .relation(FeatureSetEntity, 'features')
      .of(featureSetId)
      .remove(featureIds);

    const featureSet = await this.getFeatureSet(featureSetId);
    const currentSelection = featureSet.featureSelection || { includedFeatures: [] };
    const newIncludedFeatures = (currentSelection.includedFeatures || []).filter(
      (id) => !featureIds.includes(id)
    );
    featureSet.featureSelection = { ...currentSelection, includedFeatures: newIncludedFeatures };
    await this.featureSetRepository.save(featureSet);

    this.eventEmitter.emit('featureSet.featuresRemoved', {
      featureSetId,
      featureIds,
    });

    return this.getFeatureSet(featureSetId);
  }

  async deleteFeatureSet(id: string, hardDelete = false): Promise<void> {
    const featureSet = await this.getFeatureSet(id);

    if (hardDelete) {
      await this.featureSetRepository.remove(featureSet);
    } else {
      featureSet.deletedAt = new Date();
      featureSet.status = FeatureSetStatus.ARCHIVED;
      await this.featureSetRepository.save(featureSet);
    }

    this.eventEmitter.emit('featureSet.deleted', {
      featureSetId: id,
      hardDelete,
    });

    this.logger.log(`Deleted feature set: ${featureSet.name} (${id})`);
  }

  // ==================== FEATURE VIEW CRUD ====================

  async createFeatureView(dto: CreateFeatureViewDto): Promise<FeatureViewEntity> {
    const featureStore = await this.getFeatureStore(dto.featureStoreId);
    const featureSet = await this.getFeatureSet(dto.featureSetId);

    if (featureSet.featureStoreId !== featureStore.id) {
      throw new BadRequestException('Feature set does not belong to the specified feature store');
    }

    const existing = await this.featureViewRepository.findOne({
      where: { featureStoreId: dto.featureStoreId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Feature view with name '${dto.name}' already exists in this feature store`);
    }

    const featureView = this.featureViewRepository.create({
      ...dto,
      featureStoreId: dto.featureStoreId,
      featureSetId: dto.featureSetId,
      featureSelection: dto.featureSelection || { featureIds: [] },
      joinConfiguration: dto.joinConfiguration || {},
      servingSpec: dto.servingSpec || { entityKeys: [], featureNames: [], onlineEnabled: true, offlineEnabled: true },
      performanceConfig: dto.performanceConfig || {},
      metadata: dto.metadata || {},
      statistics: {},
      version: 1,
    });

    const saved = await this.featureViewRepository.save(featureView);

    this.eventEmitter.emit('featureView.created', {
      featureViewId: saved.id,
      featureStoreId: saved.featureStoreId,
      featureSetId: saved.featureSetId,
      name: saved.name,
    });

    this.logger.log(`Created feature view: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getFeatureView(id: string): Promise<FeatureViewEntity> {
    const featureView = await this.featureViewRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['featureStore', 'featureSet'],
    });

    if (!featureView) {
      throw new NotFoundException(`Feature view with id '${id}' not found`);
    }

    return featureView;
  }

  async listFeatureViews(featureSetId: string, filters?: {
    type?: FeatureViewType;
    status?: FeatureViewStatus;
  }): Promise<FeatureViewEntity[]> {
    const qb = this.featureViewRepository.createQueryBuilder('fv')
      .where('fv.featureSetId = :featureSetId', { featureSetId })
      .andWhere('fv.deletedAt IS NULL');

    if (filters?.type) {
      qb.andWhere('fv.type = :type', { type: filters.type });
    }

    if (filters?.status) {
      qb.andWhere('fv.status = :status', { status: filters.status });
    }

    return qb.orderBy('fv.createdAt', 'DESC').getMany();
  }

  async updateFeatureView(id: string, dto: UpdateFeatureViewDto): Promise<FeatureViewEntity> {
    const featureView = await this.getFeatureView(id);

    Object.assign(featureView, dto);
    featureView.version += 1;

    const saved = await this.featureViewRepository.save(featureView);

    this.eventEmitter.emit('featureView.updated', {
      featureViewId: saved.id,
      version: saved.version,
      changes: dto,
    });

    this.logger.log(`Updated feature view: ${saved.name} (${saved.id}) to version ${saved.version}`);
    return saved;
  }

  async deleteFeatureView(id: string, hardDelete = false): Promise<void> {
    const featureView = await this.getFeatureView(id);

    if (hardDelete) {
      await this.featureViewRepository.remove(featureView);
    } else {
      featureView.deletedAt = new Date();
      featureView.status = FeatureViewStatus.ARCHIVED;
      await this.featureViewRepository.save(featureView);
    }

    this.eventEmitter.emit('featureView.deleted', {
      featureViewId: id,
      hardDelete,
    });

    this.logger.log(`Deleted feature view: ${featureView.name} (${id})`);
  }

  // ==================== ONLINE/BATCH SERVING ====================

  async getOnlineFeatures(dto: OnlineFeatureRequestDto): Promise<Record<string, any>> {
    const featureView = await this.getFeatureView(dto.featureViewId);

    if (!featureView.servingSpec?.onlineEnabled) {
      throw new BadRequestException('Online serving is not enabled for this feature view');
    }

    // Build entity key filter
    const entityKeys = dto.entityKeys;
    const requiredKeys = featureView.servingSpec.entityKeys || [];

    for (const key of requiredKeys) {
      if (!(key in entityKeys)) {
        throw new BadRequestException(`Missing required entity key: ${key}`);
      }
    }

    // Query online store (Redis/cached)
    // This is a simplified implementation - in production, this would query the actual online store
    const featureIds = dto.featureNames || featureView.featureSelection?.featureIds || [];

    // Get latest feature values for the entity
    const values = await this.featureValueRepository
      .createQueryBuilder('fv')
      .where('fv.entityId = :entityId', { entityId: entityKeys[requiredKeys[0]] })
      .andWhere('fv.entityType = :entityType', { entityType: featureView.featureSet.entityType })
      .andWhere('fv.featureId IN (:...featureIds)', { featureIds })
      .andWhere('fv.expiryTimestamp IS NULL OR fv.expiryTimestamp > NOW()')
      .orderBy('fv.eventTimestamp', 'DESC')
      .getMany();

    const result: Record<string, any> = {};

    // Apply defaults for missing features
    const defaults = dto.defaultValues || featureView.servingSpec.defaultValues || {};

    for (const featureId of featureIds) {
      const value = values.find(v => v.featureId === featureId);
      if (value) {
        result[featureId] = value.value;
      } else if (featureId in defaults) {
        result[featureId] = defaults[featureId];
      } else {
        result[featureId] = null;
      }
    }

    // Record metrics
    this.eventEmitter.emit('features.served.online', {
      featureViewId: dto.featureViewId,
      entityKeys,
      featureCount: Object.keys(result).length,
      latencyMs: 0, // Would be measured in real implementation
    });

    return result;
  }

  async getBatchFeatures(dto: BatchFeatureRequestDto): Promise<Array<Record<string, any>>> {
    const featureView = await this.getFeatureView(dto.featureViewId);

    if (!featureView.servingSpec?.offlineEnabled) {
      throw new BadRequestException('Offline serving is not enabled for this feature view');
    }

    const results: Array<Record<string, any>> = [];
    const featureIds = dto.featureNames || featureView.featureSelection?.featureIds || [];
    const defaults = dto.defaultValues || featureView.servingSpec.defaultValues || {};

    // Process in batches
    const batchSize = featureView.performanceConfig?.batchSize || 1000;

    for (let i = 0; i < dto.entityRows.length; i += batchSize) {
      const batch = dto.entityRows.slice(i, i + batchSize);
      const entityIds = batch.map(row => row[featureView.featureSet.entitySpecification.entityIdColumn]).filter(Boolean);

      if (entityIds.length === 0) continue;

      const values = await this.featureValueRepository
        .createQueryBuilder('fv')
        .where('fv.entityId IN (:...entityIds)', { entityIds })
        .andWhere('fv.entityType = :entityType', { entityType: featureView.featureSet.entityType })
        .andWhere('fv.featureId IN (:...featureIds)', { featureIds })
        .andWhere('fv.expiryTimestamp IS NULL OR fv.expiryTimestamp > NOW()')
        .orderBy('fv.eventTimestamp', 'DESC')
        .getMany();

      // Group by entity
      const valuesByEntity = new Map<string, Map<string, any>>();
      for (const value of values) {
        if (!valuesByEntity.has(value.entityId)) {
          valuesByEntity.set(value.entityId, new Map());
        }
        // Only keep the latest value per feature per entity
        if (!valuesByEntity.get(value.entityId)!.has(value.featureId)) {
          valuesByEntity.get(value.entityId)!.set(value.featureId, value.value);
        }
      }

      // Build results for this batch
      for (const row of batch) {
        const entityId = row[featureView.featureSet.entitySpecification.entityIdColumn];
        const entityValues = valuesByEntity.get(entityId) || new Map();

        const result: Record<string, any> = {};
        for (const featureId of featureIds) {
          if (entityValues.has(featureId)) {
            result[featureId] = entityValues.get(featureId);
          } else if (featureId in defaults) {
            result[featureId] = defaults[featureId];
          } else {
            result[featureId] = null;
          }
        }

        results.push(result);
      }
    }

    this.eventEmitter.emit('features.served.batch', {
      featureViewId: dto.featureViewId,
      entityCount: dto.entityRows.length,
      featureCount: featureIds.length,
    });

    return results;
  }

  // ==================== FEATURE INGESTION ====================

  async ingestFeature(dto: FeatureIngestionDto): Promise<FeatureValueEntity> {
    const feature = await this.getFeature(dto.featureId);

    if (feature.featureStoreId !== dto.featureId.split('-')[0]) {
      // This is a simplified check - in reality, you'd verify the feature belongs to the right store
    }

    const value = this.featureValueRepository.create({
      featureId: dto.featureId,
      entityId: dto.entityId,
      entityType: dto.entityType,
      value: dto.value,
      eventTimestamp: dto.eventTimestamp,
      createdTimestamp: dto.createdTimestamp,
      source: FeatureValueSource.COMPUTED,
      metadata: dto.metadata || {},
    });

    const saved = await this.featureValueRepository.save(value);

    // Update feature statistics
    await this.updateFeatureStatistics(dto.featureId);

    this.eventEmitter.emit('feature.ingested', {
      featureId: dto.featureId,
      entityId: dto.entityId,
      value: dto.value,
    });

    return saved;
  }

  async bulkIngestFeatures(dto: BulkFeatureIngestionDto): Promise<{ success: number; failed: number; errors: string[] }> {
    const errors: string[] = [];
    let success = 0;
    let failed = 0;

    const batchSize = 1000;

    for (let i = 0; i < dto.features.length; i += batchSize) {
      const batch = dto.features.slice(i, i + batchSize);

      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();

      try {
        for (const featureDto of batch) {
          try {
            const feature = await this.getFeature(featureDto.featureId);

            const value = this.featureValueRepository.create({
              featureId: featureDto.featureId,
              entityId: featureDto.entityId,
              entityType: featureDto.entityType,
              value: featureDto.value,
              eventTimestamp: featureDto.eventTimestamp,
              createdTimestamp: featureDto.createdTimestamp,
              source: FeatureValueSource.COMPUTED,
              metadata: featureDto.metadata || {},
            });

            await queryRunner.manager.save(value);
            success++;
          } catch (error) {
            failed++;
            errors.push(`Feature ${featureDto.featureId}, Entity ${featureDto.entityId}: ${error.message}`);
          }
        }

        await queryRunner.commitTransaction();
      } catch (error) {
        await queryRunner.rollbackTransaction();
        failed += batch.length;
        errors.push(`Batch failed: ${error.message}`);
      } finally {
        await queryRunner.release();
      }
    }

    this.eventEmitter.emit('features.bulkIngested', {
      total: dto.features.length,
      success,
      failed,
    });

    return { success, failed, errors };
  }

  // ==================== TRANSFORMATIONS ====================

  async createTransformation(dto: CreateTransformationDto): Promise<FeatureTransformationEntity> {
    const outputFeature = await this.getFeature(dto.outputFeatureId);

    const transformation = this.transformationRepository.create({
      ...dto,
      outputFeatureId: dto.outputFeatureId,
      inputSchema: dto.inputSchema || { features: [] },
      outputSchema: dto.outputSchema || { featureName: outputFeature.name, dataType: outputFeature.dataType },
      executionConfig: dto.executionConfig || { engine: 'postgresql', timeoutSeconds: 300 },
      schedulingConfig: dto.schedulingConfig || { enabled: false },
      qualityConfig: dto.qualityConfig || {},
      monitoringConfig: dto.monitoringConfig || { enabled: true },
      metadata: dto.metadata || {},
      statistics: {},
      version: 1,
    });

    const saved = await this.transformationRepository.save(transformation);

    this.eventEmitter.emit('transformation.created', {
      transformationId: saved.id,
      outputFeatureId: saved.outputFeatureId,
      name: saved.name,
    });

    this.logger.log(`Created transformation: ${saved.name} (${saved.id}) for feature ${outputFeature.name}`);
    return saved;
  }

  async getTransformation(id: string): Promise<FeatureTransformationEntity> {
    const transformation = await this.transformationRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['outputFeature'],
    });

    if (!transformation) {
      throw new NotFoundException(`Transformation with id '${id}' not found`);
    }

    return transformation;
  }

  async listTransformations(filters?: {
    outputFeatureId?: string;
    type?: TransformationType;
    status?: TransformationStatus;
  }): Promise<FeatureTransformationEntity[]> {
    const qb = this.transformationRepository.createQueryBuilder('t')
      .where('t.deletedAt IS NULL');

    if (filters?.outputFeatureId) {
      qb.andWhere('t.outputFeatureId = :outputFeatureId', { outputFeatureId: filters.outputFeatureId });
    }

    if (filters?.type) {
      qb.andWhere('t.type = :type', { type: filters.type });
    }

    if (filters?.status) {
      qb.andWhere('t.status = :status', { status: filters.status });
    }

    return qb.orderBy('t.createdAt', 'DESC').getMany();
  }

  async executeTransformation(transformationId: string, parameters?: Record<string, any>, triggeredBy = 'manual'): Promise<TransformationExecutionEntity> {
    const transformation = await this.getTransformation(transformationId);

    if (transformation.status !== TransformationStatus.ACTIVE) {
      throw new BadRequestException(`Transformation is not active (status: ${transformation.status})`);
    }

    const execution = this.executionRepository.create({
      transformationId,
      status: 'running',
      inputParameters: parameters || {},
      startedAt: new Date(),
      triggeredBy,
    });

    await this.executionRepository.save(execution);

    try {
      // Execute the transformation logic
      // This is a simplified implementation - in production, this would use the appropriate engine
      const result = await this.runTransformationLogic(transformation, parameters);

      execution.status = 'completed';
      execution.completedAt = new Date();
      execution.durationMs = execution.completedAt.getTime() - execution.startedAt.getTime();
      execution.outputSummary = result;

      await this.executionRepository.save(execution);

      // Update transformation statistics
      await this.updateTransformationStatistics(transformationId);

      this.eventEmitter.emit('transformation.executed', {
        transformationId,
        executionId: execution.id,
        status: 'completed',
        durationMs: execution.durationMs,
      });

      return execution;
    } catch (error) {
      execution.status = 'failed';
      execution.completedAt = new Date();
      execution.durationMs = execution.completedAt.getTime() - execution.startedAt.getTime();
      execution.errorInfo = {
        message: error.message,
        stackTrace: error.stack,
      };

      await this.executionRepository.save(execution);

      this.eventEmitter.emit('transformation.failed', {
        transformationId,
        executionId: execution.id,
        error: error.message,
      });

      throw error;
    }
  }

  private async runTransformationLogic(
    transformation: FeatureTransformationEntity,
    parameters: Record<string, any>
  ): Promise<any> {
    // This is a placeholder for the actual transformation execution
    // In production, this would:
    // 1. Parse the logic based on type (SQL, Python, JavaScript, etc.)
    // 2. Execute using the appropriate engine
    // 3. Return results

    this.logger.log(`Executing transformation ${transformation.id} with type ${transformation.type}`);

    // Simulate execution
    await new Promise(resolve => setTimeout(resolve, 100));

    return {
      rowsProcessed: 1000,
      rowsOutput: 1000,
      bytesProcessed: 1024 * 1024,
      bytesOutput: 512 * 1024,
      qualityMetrics: {
        completeness: 0.99,
        validity: 0.98,
      },
    };
  }

  async updateTransformation(id: string, dto: UpdateTransformationDto): Promise<FeatureTransformationEntity> {
    const transformation = await this.getTransformation(id);

    Object.assign(transformation, dto);
    transformation.version += 1;

    const saved = await this.transformationRepository.save(transformation);

    this.eventEmitter.emit('transformation.updated', {
      transformationId: saved.id,
      version: saved.version,
      changes: dto,
    });

    this.logger.log(`Updated transformation: ${saved.name} (${saved.id}) to version ${saved.version}`);
    return saved;
  }

  // ==================== STATISTICS & MONITORING ====================

  private async updateFeatureStatistics(featureId: string): Promise<void> {
    const feature = await this.getFeature(featureId);

    // Calculate statistics from recent values
    const recentValues = await this.featureValueRepository
      .createQueryBuilder('fv')
      .where('fv.featureId = :featureId', { featureId })
      .andWhere('fv.eventTimestamp > :since', { since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .getMany();

    const values = recentValues.map(v => v.value).filter(v => v !== null && v !== undefined);
    const nullCount = recentValues.length - values.length;

    let statistics: any = {
      totalValues: recentValues.length,
      nullCount,
      nullPercentage: recentValues.length > 0 ? (nullCount / recentValues.length) * 100 : 0,
      lastComputedAt: new Date(),
    };

    if (values.length > 0 && typeof values[0] === 'number') {
      const numericValues = values as number[];
      statistics = {
        ...statistics,
        uniqueValues: new Set(numericValues).size,
        minValue: Math.min(...numericValues),
        maxValue: Math.max(...numericValues),
        meanValue: numericValues.reduce((a, b) => a + b, 0) / numericValues.length,
        stdDevValue: Math.sqrt(
          numericValues.reduce((sum, val) => sum + Math.pow(val - statistics.meanValue, 2), 0) / numericValues.length
        ),
      };
    }

    feature.statistics = { ...feature.statistics, ...statistics };
    feature.lastComputedAt = new Date();
    await this.featureRepository.save(feature);
  }

  private async updateTransformationStatistics(transformationId: string): Promise<void> {
    const transformation = await this.getTransformation(transformationId);

    const executions = await this.executionRepository
      .createQueryBuilder('e')
      .where('e.transformationId = :transformationId', { transformationId })
      .andWhere('e.startedAt > :since', { since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .getMany();

    const completed = executions.filter(e => e.status === 'completed');
    const failed = executions.filter(e => e.status === 'failed');

    const statistics = {
      totalExecutions: executions.length,
      successfulExecutions: completed.length,
      failedExecutions: failed.length,
      avgExecutionTimeMs: completed.length > 0
        ? completed.reduce((sum, e) => sum + (e.durationMs || 0), 0) / completed.length
        : 0,
      p99ExecutionTimeMs: completed.length > 0
        ? this.percentile(completed.map(e => e.durationMs || 0).sort((a, b) => a - b), 99)
        : 0,
      lastExecutedAt: executions.length > 0 ? executions[0].startedAt : null,
      lastSuccessAt: completed.length > 0 ? completed[0].completedAt : null,
      lastFailureAt: failed.length > 0 ? failed[0].completedAt : null,
      errorRate: executions.length > 0 ? (failed.length / executions.length) * 100 : 0,
    };

    transformation.statistics = { ...transformation.statistics, ...statistics };
    await this.transformationRepository.save(transformation);
  }

  private percentile(arr: number[], p: number): number {
    if (arr.length === 0) return 0;
    const index = Math.ceil(p / 100 * arr.length) - 1;
    return arr[Math.max(0, index)];
  }

  async getFeatureStoreStatistics(featureStoreId: string): Promise<any> {
    const featureStore = await this.getFeatureStore(featureStoreId);

    const [
      totalFeatures,
      activeFeatures,
      totalFeatureSets,
      totalFeatureViews,
      transformations,
    ] = await Promise.all([
      this.featureRepository.count({ where: { featureStoreId, deletedAt: IsNull() } }),
      this.featureRepository.count({ where: { featureStoreId, status: FeatureStatus.ACTIVE, deletedAt: IsNull() } }),
      this.featureSetRepository.count({ where: { featureStoreId, deletedAt: IsNull() } }),
      this.featureViewRepository.count({ where: { featureStoreId, deletedAt: IsNull() } }),
      this.transformationRepository.find({
        where: { outputFeature: { featureStoreId }, deletedAt: IsNull() },
        select: ['id'],
      }),
    ]);

    const totalTransformations = transformations.length;
    const transformationIds = transformations.map((t) => t.id);
    const recentExecutions =
      transformationIds.length > 0
        ? await this.executionRepository.count({
            where: {
              transformationId: In(transformationIds),
              startedAt: MoreThan(new Date(Date.now() - 24 * 60 * 60 * 1000)),
            },
          })
        : 0;

    return {
      featureStoreId,
      name: featureStore.name,
      totals: {
        features: totalFeatures,
        activeFeatures,
        featureSets: totalFeatureSets,
        featureViews: totalFeatureViews,
        transformations: totalTransformations,
      },
      activity: {
        executionsLast24h: recentExecutions,
      },
      storage: featureStore.statistics,
      lastSyncAt: featureStore.lastSyncAt,
      syncVersion: featureStore.syncVersion,
    };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async syncFeatureStoreStatistics(): Promise<void> {
    this.logger.debug('Running hourly feature store statistics sync');

    const stores = await this.featureStoreRepository.find({
      where: { status: FeatureStoreStatus.ACTIVE, deletedAt: IsNull() },
    });

    for (const store of stores) {
      try {
        const stats = await this.getFeatureStoreStatistics(store.id);
        store.statistics = stats;
        store.lastSyncAt = new Date();
        store.syncVersion += 1;
        await this.featureStoreRepository.save(store);
      } catch (error) {
        this.logger.error(`Failed to sync statistics for store ${store.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupExpiredFeatureValues(): Promise<void> {
    this.logger.debug('Running daily expired feature values cleanup');

    const result = await this.featureValueRepository
      .createQueryBuilder()
      .delete()
      .where('expiryTimestamp IS NOT NULL')
      .andWhere('expiryTimestamp < NOW()')
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} expired feature values`);
  }
}