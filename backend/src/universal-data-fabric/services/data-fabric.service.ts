import {
  Injectable,
  Logger,
  OnModuleInit,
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
import { CronJob } from 'cron';

import {
  DataSource,
  DataSourceSync,
  ConnectionStatus,
  DataSourceStatus as BasicDataSourceStatus,
  AuthType,
} from '../entities';
import {
  CreateDataSourceDto as BasicCreateDataSourceDto,
  UpdateDataSourceDto as BasicUpdateDataSourceDto,
  ListDataSourcesDto,
  DataSourceResponseDto,
} from '../dto';

import {
  DataSourceEntity,
  VirtualDatasetEntity,
  DataQualityRuleEntity,
  DataQualityResultEntity,
  DataLineageEntity,
  DataPolicyEntity,
  DataCatalogEntryEntity,
  DataSourceType,
  DataSourceStatus,
  ConnectionProtocol,
  VirtualDatasetStatus,
  DataQualityRuleType,
  DataQualitySeverity,
  SyncMode,
  PolicyType,
  DataFabricEntities,
} from '../entities/data-fabric.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface DataSourceFilters {
  type?: DataSourceType;
  status?: DataSourceStatus;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface VirtualDatasetFilters {
  status?: VirtualDatasetStatus;
  sourceId?: string;
  ownerId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface QualityRuleFilters {
  type?: DataQualityRuleType;
  severity?: DataQualitySeverity;
  datasetId?: string;
  sourceId?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface PolicyFilters {
  type?: PolicyType;
  scope?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class DataFabricService implements OnModuleInit {
  private readonly logger = new Logger(DataFabricService.name);
  private readonly queryEngineUrl: string;
  private readonly syncSchedulers: Map<string, CronJob> = new Map();
  private readonly qualitySchedulers: Map<string, CronJob> = new Map();
  private readonly materializationSchedulers: Map<string, CronJob> = new Map();

  constructor(
    @InjectRepository(DataSourceEntity)
    private readonly dataSourceRepository: Repository<DataSourceEntity>,
    @InjectRepository(VirtualDatasetEntity)
    private readonly virtualDatasetRepository: Repository<VirtualDatasetEntity>,
    @InjectRepository(DataQualityRuleEntity)
    private readonly qualityRuleRepository: Repository<DataQualityRuleEntity>,
    @InjectRepository(DataQualityResultEntity)
    private readonly qualityResultRepository: Repository<DataQualityResultEntity>,
    @InjectRepository(DataLineageEntity)
    private readonly lineageRepository: Repository<DataLineageEntity>,
    @InjectRepository(DataPolicyEntity)
    private readonly policyRepository: Repository<DataPolicyEntity>,
    @InjectRepository(DataCatalogEntryEntity)
    private readonly catalogRepository: Repository<DataCatalogEntryEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {
    this.queryEngineUrl = this.configService.get('DATA_FABRIC_QUERY_ENGINE_URL') || 'http://localhost:8003';
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.initializeSchedulers();
    } catch (error) {
      this.logger.warn(
        `Skipping initial data fabric scheduler load: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async initializeSchedulers(): Promise<void> {
    const sources = await this.dataSourceRepository.find({ where: { status: DataSourceStatus.ACTIVE } });
    for (const source of sources) {
      if (source.syncConfig?.scheduleCron) {
        this.scheduleSourceSync(source);
      }
    }

    const rules = await this.qualityRuleRepository.find({ where: { status: 'active' } });
    for (const rule of rules) {
      if (rule.scheduleCron) {
        this.scheduleQualityCheck(rule);
      }
    }

    const datasets = await this.virtualDatasetRepository.find({ where: { isMaterialized: true, status: VirtualDatasetStatus.ACTIVE } });
    for (const dataset of datasets) {
      if (dataset.materializationConfig?.scheduleCron) {
        this.scheduleMaterialization(dataset);
      }
    }
  }

  private scheduleSourceSync(source: DataSourceEntity): void {
    if (this.syncSchedulers.has(source.id)) {
      this.syncSchedulers.get(source.id)?.stop();
    }

    const task = new CronJob(source.syncConfig.scheduleCron, async () => {
      await this.syncDataSource(source.id);
    });

    task.start();
    this.syncSchedulers.set(source.id, task);
  }

  private scheduleQualityCheck(rule: DataQualityRuleEntity): void {
    if (this.qualitySchedulers.has(rule.id)) {
      this.qualitySchedulers.get(rule.id)?.stop();
    }

    const task = new CronJob(rule.scheduleCron, async () => {
      await this.runQualityCheck(rule.id);
    });

    task.start();
    this.qualitySchedulers.set(rule.id, task);
  }

  private scheduleMaterialization(dataset: VirtualDatasetEntity): void {
    if (this.materializationSchedulers.has(dataset.id)) {
      this.materializationSchedulers.get(dataset.id)?.stop();
    }

    const task = new CronJob(dataset.materializationConfig.scheduleCron, async () => {
      await this.materializeDataset(dataset.id);
    });

    task.start();
    this.materializationSchedulers.set(dataset.id, task);
  }

  async createDataSource(organizationId: string, userId: string, dto: any): Promise<DataSourceEntity> {
    const dataSource = this.dataSourceRepository.create({
      organizationId,
      name: dto.name,
      displayName: dto.displayName,
      description: dto.description,
      type: dto.type,
      subType: dto.subType,
      protocol: dto.protocol,
      connectionConfig: dto.connectionConfig,
      driverConfig: dto.driverConfig,
      capabilities: dto.capabilities || [],
      status: DataSourceStatus.INACTIVE,
      healthCheckConfig: dto.healthCheckConfig || { enabled: true, intervalSeconds: 300, timeoutSeconds: 30 },
      syncConfig: dto.syncConfig,
      tags: dto.tags || [],
      ownerId: dto.ownerId,
      stewardIds: dto.stewardIds || [],
      documentationUrl: dto.documentationUrl,
      slaConfig: dto.slaConfig,
      costConfig: dto.costConfig,
      createdBy: userId,
    });

    const savedSource = await this.dataSourceRepository.save(dataSource);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.source.create',
      resourceType: 'data_source',
      resourceId: savedSource.id,
      metadata: { name: dto.name, type: dto.type, protocol: dto.protocol },
    });

    this.eventEmitter.emit('data_fabric.source.created', {
      sourceId: savedSource.id,
      organizationId,
    });

    await this.testConnection(savedSource.id);

    if (savedSource.syncConfig?.scheduleCron) {
      this.scheduleSourceSync(savedSource);
    }

    return savedSource;
  }

  async testConnection(sourceId: string): Promise<{ success: boolean; error?: string; latencyMs?: number }> {
    const source = await this.dataSourceRepository.findOne({ where: { id: sourceId } });
    if (!source) {
      throw new NotFoundException('Data source not found');
    }

    const startTime = Date.now();
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.queryEngineUrl}/connections/test`, {
          sourceId,
          protocol: source.protocol,
          connectionConfig: source.connectionConfig,
          driverConfig: source.driverConfig,
        }, { timeout: 30000 }),
      );

      const latencyMs = Date.now() - startTime;
      source.status = DataSourceStatus.ACTIVE;
      source.lastHealthCheckAt = new Date();
      source.lastHealthCheckStatus = 'healthy';
      source.lastHealthCheckError = null;
      await this.dataSourceRepository.save(source);

      return { success: true, latencyMs };
    } catch (error) {
      source.status = DataSourceStatus.ERROR;
      source.lastHealthCheckAt = new Date();
      source.lastHealthCheckStatus = 'unhealthy';
      source.lastHealthCheckError = error.message;
      await this.dataSourceRepository.save(source);

      return { success: false, error: error.message, latencyMs: Date.now() - startTime };
    }
  }

  async getDataSource(organizationId: string, sourceId: string): Promise<DataSourceEntity> {
    const source = await this.dataSourceRepository.findOne({
      where: { id: sourceId, organizationId },
      relations: ['organization', 'owner', 'creator'],
    });
    if (!source) {
      throw new NotFoundException('Data source not found');
    }
    return source;
  }

  async listDataSources(organizationId: string, filters: DataSourceFilters): Promise<PaginatedResult<DataSourceEntity>> {
    const { type, status, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;

    const queryBuilder = this.dataSourceRepository.createQueryBuilder('source')
      .where('source.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('source.owner', 'owner')
      .leftJoinAndSelect('source.creator', 'creator');

    if (type) queryBuilder.andWhere('source.type = :type', { type });
    if (status) queryBuilder.andWhere('source.status = :status', { status });
    if (search) {
      queryBuilder.andWhere(
        '(source.name ILIKE :search OR source.displayName ILIKE :search OR source.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'type', 'status', 'lastSyncedAt'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`source.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateDataSource(organizationId: string, sourceId: string, userId: string, dto: any): Promise<DataSourceEntity> {
    const source = await this.getDataSource(organizationId, sourceId);

    if (dto.displayName !== undefined) source.displayName = dto.displayName;
    if (dto.description !== undefined) source.description = dto.description;
    if (dto.connectionConfig) source.connectionConfig = { ...source.connectionConfig, ...dto.connectionConfig };
    if (dto.driverConfig) source.driverConfig = { ...source.driverConfig, ...dto.driverConfig };
    if (dto.capabilities) source.capabilities = dto.capabilities;
    if (dto.healthCheckConfig) source.healthCheckConfig = { ...source.healthCheckConfig, ...dto.healthCheckConfig };
    if (dto.syncConfig) {
      const oldCron = source.syncConfig?.scheduleCron;
      source.syncConfig = { ...source.syncConfig, ...dto.syncConfig };
      if (oldCron !== source.syncConfig.scheduleCron) {
        this.scheduleSourceSync(source);
      }
    }
    if (dto.tags) source.tags = dto.tags;
    if (dto.ownerId !== undefined) source.ownerId = dto.ownerId;
    if (dto.stewardIds) source.stewardIds = dto.stewardIds;
    if (dto.documentationUrl !== undefined) source.documentationUrl = dto.documentationUrl;
    if (dto.slaConfig) source.slaConfig = { ...source.slaConfig, ...dto.slaConfig };
    if (dto.costConfig) source.costConfig = { ...source.costConfig, ...dto.costConfig };

    const updatedSource = await this.dataSourceRepository.save(source);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.source.update',
      resourceType: 'data_source',
      resourceId: sourceId,
      metadata: { changes: dto },
    });

    this.eventEmitter.emit('data_fabric.source.updated', {
      sourceId,
      organizationId,
    });

    return updatedSource;
  }

  async deleteDataSource(organizationId: string, sourceId: string, userId: string): Promise<void> {
    const source = await this.getDataSource(organizationId, sourceId);

    const task = this.syncSchedulers.get(sourceId);
    if (task) {
      task.stop();
      this.syncSchedulers.delete(sourceId);
    }

    await this.dataSourceRepository.remove(source);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.source.delete',
      resourceType: 'data_source',
      resourceId: sourceId,
    });
  }

  async syncDataSource(sourceId: string): Promise<{ success: boolean; recordsSynced: number; error?: string }> {
    const source = await this.dataSourceRepository.findOne({ where: { id: sourceId } });
    if (!source || source.status !== DataSourceStatus.ACTIVE) {
      return { success: false, recordsSynced: 0, error: 'Source not active' };
    }

    source.status = DataSourceStatus.SYNCING;
    await this.dataSourceRepository.save(source);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.queryEngineUrl}/sync/execute`, {
          sourceId,
          mode: source.syncConfig?.mode || SyncMode.INCREMENTAL,
          batchSize: source.syncConfig?.batchSize || 10000,
          parallelism: source.syncConfig?.parallelism || 4,
          watermarkColumn: source.syncConfig?.watermarkColumn,
          cdcConfig: source.syncConfig?.cdcConfig,
          conflictResolution: source.syncConfig?.conflictResolution,
        }, { timeout: 3600000 }),
      );

      source.status = DataSourceStatus.ACTIVE;
      source.lastSyncedAt = new Date();
      source.nextSyncAt = source.syncConfig?.scheduleCron ? this.calculateNextRun(source.syncConfig.scheduleCron) : null;
      await this.dataSourceRepository.save(source);

      this.eventEmitter.emit('data_fabric.source.synced', {
        sourceId,
        organizationId: source.organizationId,
        recordsSynced: response.data.recordsSynced,
      });

      return { success: true, recordsSynced: response.data.recordsSynced };
    } catch (error) {
      source.status = DataSourceStatus.ERROR;
      await this.dataSourceRepository.save(source);

      return { success: false, recordsSynced: 0, error: error.message };
    }
  }

  async discoverSchema(sourceId: string): Promise<any> {
    const source = await this.dataSourceRepository.findOne({ where: { id: sourceId } });
    if (!source) {
      throw new NotFoundException('Data source not found');
    }

    const response = await firstValueFrom(
      this.httpService.post(`${this.queryEngineUrl}/schema/discover`, {
        sourceId,
        protocol: source.protocol,
        connectionConfig: source.connectionConfig,
      }, { timeout: 120000 }),
    );

    source.schemaCache = {
      tables: response.data.tables,
      cachedAt: new Date(),
    };
    await this.dataSourceRepository.save(source);

    return response.data;
  }

  async getSampleData(sourceId: string, tableName: string, limit = 100): Promise<any[]> {
    const source = await this.dataSourceRepository.findOne({ where: { id: sourceId } });
    if (!source) {
      throw new NotFoundException('Data source not found');
    }

    const response = await firstValueFrom(
      this.httpService.post(`${this.queryEngineUrl}/data/sample`, {
        sourceId,
        tableName,
        limit,
      }, { timeout: 60000 }),
    );

    return response.data;
  }

  async createVirtualDataset(organizationId: string, userId: string, dto: any): Promise<VirtualDatasetEntity> {
    const dataset = this.virtualDatasetRepository.create({
      organizationId,
      name: dto.name,
      displayName: dto.displayName,
      description: dto.description,
      sourceId: dto.sourceId,
      sqlDefinition: dto.sqlDefinition,
      dialect: dto.dialect || 'ansi',
      status: VirtualDatasetStatus.DRAFT,
      schema: dto.schema,
      partitionConfig: dto.partitionConfig,
      cachingConfig: dto.cachingConfig,
      accessPolicyIds: dto.accessPolicyIds || [],
      qualityRuleIds: dto.qualityRuleIds || [],
      tags: dto.tags || [],
      ownerId: dto.ownerId,
      stewardIds: dto.stewardIds || [],
      isMaterialized: dto.isMaterialized || false,
      materializationConfig: dto.materializationConfig,
      documentation: dto.documentation,
      createdBy: userId,
    });

    const savedDataset = await this.virtualDatasetRepository.save(dataset);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.dataset.create',
      resourceType: 'virtual_dataset',
      resourceId: savedDataset.id,
      metadata: { name: dto.name, sourceId: dto.sourceId },
    });

    this.eventEmitter.emit('data_fabric.dataset.created', {
      datasetId: savedDataset.id,
      organizationId,
    });

    if (savedDataset.isMaterialized && savedDataset.materializationConfig?.scheduleCron) {
      this.scheduleMaterialization(savedDataset);
    }

    return savedDataset;
  }

  async getVirtualDataset(organizationId: string, datasetId: string): Promise<VirtualDatasetEntity> {
    const dataset = await this.virtualDatasetRepository.findOne({
      where: { id: datasetId, organizationId },
      relations: ['organization', 'source', 'owner', 'creator', 'publisher'],
    });
    if (!dataset) {
      throw new NotFoundException('Virtual dataset not found');
    }
    return dataset;
  }

  async listVirtualDatasets(organizationId: string, filters: VirtualDatasetFilters): Promise<PaginatedResult<VirtualDatasetEntity>> {
    const { status, sourceId, ownerId, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;

    const queryBuilder = this.virtualDatasetRepository.createQueryBuilder('dataset')
      .where('dataset.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('dataset.source', 'source')
      .leftJoinAndSelect('dataset.owner', 'owner')
      .leftJoinAndSelect('dataset.creator', 'creator');

    if (status) queryBuilder.andWhere('dataset.status = :status', { status });
    if (sourceId) queryBuilder.andWhere('dataset.sourceId = :sourceId', { sourceId });
    if (ownerId) queryBuilder.andWhere('dataset.ownerId = :ownerId', { ownerId });
    if (search) {
      queryBuilder.andWhere(
        '(dataset.name ILIKE :search OR dataset.displayName ILIKE :search OR dataset.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'status', 'lastMaterializedAt'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`dataset.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateVirtualDataset(organizationId: string, datasetId: string, userId: string, dto: any): Promise<VirtualDatasetEntity> {
    const dataset = await this.getVirtualDataset(organizationId, datasetId);

    if (dto.displayName !== undefined) dataset.displayName = dto.displayName;
    if (dto.description !== undefined) dataset.description = dto.description;
    if (dto.sqlDefinition) dataset.sqlDefinition = dto.sqlDefinition;
    if (dto.schema) dataset.schema = dto.schema;
    if (dto.partitionConfig) dataset.partitionConfig = dto.partitionConfig;
    if (dto.cachingConfig) dataset.cachingConfig = dto.cachingConfig;
    if (dto.accessPolicyIds) dataset.accessPolicyIds = dto.accessPolicyIds;
    if (dto.qualityRuleIds) dataset.qualityRuleIds = dto.qualityRuleIds;
    if (dto.tags) dataset.tags = dto.tags;
    if (dto.ownerId !== undefined) dataset.ownerId = dto.ownerId;
    if (dto.stewardIds) dataset.stewardIds = dto.stewardIds;
    if (dto.isMaterialized !== undefined) {
      const wasMaterialized = dataset.isMaterialized;
      dataset.isMaterialized = dto.isMaterialized;
      if (!wasMaterialized && dto.isMaterialized && dto.materializationConfig?.scheduleCron) {
        this.scheduleMaterialization(dataset);
      } else if (wasMaterialized && !dto.isMaterialized) {
        const task = this.materializationSchedulers.get(datasetId);
        if (task) {
          task.stop();
          this.materializationSchedulers.delete(datasetId);
        }
      }
    }
    if (dto.materializationConfig) dataset.materializationConfig = dto.materializationConfig;
    if (dto.documentation !== undefined) dataset.documentation = dto.documentation;

    dataset.version += 1;

    const updatedDataset = await this.virtualDatasetRepository.save(dataset);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.dataset.update',
      resourceType: 'virtual_dataset',
      resourceId: datasetId,
      metadata: { changes: dto, version: dataset.version },
    });

    this.eventEmitter.emit('data_fabric.dataset.updated', {
      datasetId,
      organizationId,
    });

    return updatedDataset;
  }

  async publishVirtualDataset(organizationId: string, datasetId: string, userId: string): Promise<VirtualDatasetEntity> {
    const dataset = await this.getVirtualDataset(organizationId, datasetId);

    if (dataset.status !== VirtualDatasetStatus.DRAFT) {
      throw new BadRequestException('Only draft datasets can be published');
    }

    dataset.status = VirtualDatasetStatus.ACTIVE;
    dataset.publishedAt = new Date();
    dataset.publishedBy = userId;

    const publishedDataset = await this.virtualDatasetRepository.save(dataset);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.dataset.publish',
      resourceType: 'virtual_dataset',
      resourceId: datasetId,
    });

    this.eventEmitter.emit('data_fabric.dataset.published', {
      datasetId,
      organizationId,
    });

    return publishedDataset;
  }

  async executeQuery(organizationId: string, datasetId: string, query: string, params?: any[]): Promise<any> {
    const dataset = await this.getVirtualDataset(organizationId, datasetId);

    const response = await firstValueFrom(
      this.httpService.post(`${this.queryEngineUrl}/query/execute`, {
        datasetId,
        sql: query,
        params,
        dialect: dataset.dialect,
        cachingConfig: dataset.cachingConfig,
      }, { timeout: 300000 }),
    );

    dataset.queryStats = {
      totalQueries: (dataset.queryStats?.totalQueries || 0) + 1,
      avgLatencyMs: response.data.latencyMs,
      p50LatencyMs: response.data.p50LatencyMs,
      p95LatencyMs: response.data.p95LatencyMs,
      p99LatencyMs: response.data.p99LatencyMs,
      errorRate: response.data.errorRate,
      lastQueriedAt: new Date(),
    };
    await this.virtualDatasetRepository.save(dataset);

    return response.data;
  }

  async materializeDataset(datasetId: string): Promise<{ success: boolean; rowCount: number; sizeBytes: number; error?: string }> {
    const dataset = await this.virtualDatasetRepository.findOne({ where: { id: datasetId } });
    if (!dataset || !dataset.isMaterialized) {
      return { success: false, rowCount: 0, sizeBytes: 0, error: 'Dataset not materialized' };
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.queryEngineUrl}/materialize/execute`, {
          datasetId,
          sqlDefinition: dataset.sqlDefinition,
          dialect: dataset.dialect,
          storageLocation: dataset.materializationConfig?.storageLocation,
          incrementalColumn: dataset.materializationConfig?.incrementalColumn,
          partitionColumns: dataset.materializationConfig?.partitionColumns,
        }, { timeout: 3600000 }),
      );

      dataset.lastMaterializedAt = new Date();
      dataset.rowCount = response.data.rowCount;
      dataset.sizeBytes = response.data.sizeBytes;
      await this.virtualDatasetRepository.save(dataset);

      this.eventEmitter.emit('data_fabric.dataset.materialized', {
        datasetId,
        organizationId: dataset.organizationId,
        rowCount: response.data.rowCount,
      });

      return { success: true, rowCount: response.data.rowCount, sizeBytes: response.data.sizeBytes };
    } catch (error) {
      return { success: false, rowCount: 0, sizeBytes: 0, error: error.message };
    }
  }

  async createQualityRule(organizationId: string, userId: string, dto: any): Promise<DataQualityRuleEntity> {
    const rule = this.qualityRuleRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      severity: dto.severity,
      datasetId: dto.datasetId,
      sourceId: dto.sourceId,
      ruleDefinition: dto.ruleDefinition,
      scheduleCron: dto.scheduleCron,
      status: 'active',
      notificationConfig: dto.notificationConfig,
      remediationConfig: dto.remediationConfig,
      createdBy: userId,
    });

    const savedRule = await this.qualityRuleRepository.save(rule);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.quality_rule.create',
      resourceType: 'data_quality_rule',
      resourceId: savedRule.id,
      metadata: { name: dto.name, type: dto.type, datasetId: dto.datasetId, sourceId: dto.sourceId },
    });

    if (savedRule.scheduleCron) {
      this.scheduleQualityCheck(savedRule);
    }

    return savedRule;
  }

  async getQualityRule(organizationId: string, ruleId: string): Promise<DataQualityRuleEntity> {
    const rule = await this.qualityRuleRepository.findOne({
      where: { id: ruleId, organizationId },
      relations: ['organization', 'dataset', 'source', 'creator'],
    });
    if (!rule) {
      throw new NotFoundException('Quality rule not found');
    }
    return rule;
  }

  async listQualityRules(organizationId: string, filters: QualityRuleFilters): Promise<PaginatedResult<DataQualityRuleEntity>> {
    const { type, severity, datasetId, sourceId, status, page = 1, limit = 20 } = filters;

    const queryBuilder = this.qualityRuleRepository.createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('rule.dataset', 'dataset')
      .leftJoinAndSelect('rule.source', 'source')
      .leftJoinAndSelect('rule.creator', 'creator');

    if (type) queryBuilder.andWhere('rule.type = :type', { type });
    if (severity) queryBuilder.andWhere('rule.severity = :severity', { severity });
    if (datasetId) queryBuilder.andWhere('rule.datasetId = :datasetId', { datasetId });
    if (sourceId) queryBuilder.andWhere('rule.sourceId = :sourceId', { sourceId });
    if (status) queryBuilder.andWhere('rule.status = :status', { status });

    queryBuilder.orderBy('rule.createdAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async runQualityCheck(ruleId: string): Promise<DataQualityResultEntity> {
    const rule = await this.qualityRuleRepository.findOne({ where: { id: ruleId } });
    if (!rule || rule.status !== 'active') {
      throw new BadRequestException('Rule not active');
    }

    const startTime = Date.now();

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${this.queryEngineUrl}/quality/check`, {
          ruleId,
          ruleDefinition: rule.ruleDefinition,
          datasetId: rule.datasetId,
          sourceId: rule.sourceId,
        }, { timeout: 180000 }),
      );

      const result = this.qualityResultRepository.create({
        organizationId: rule.organizationId,
        ruleId: rule.id,
        datasetId: rule.datasetId,
        sourceId: rule.sourceId,
        passed: response.data.passed,
        score: response.data.score,
        recordsChecked: response.data.recordsChecked,
        recordsPassed: response.data.recordsPassed,
        recordsFailed: response.data.recordsFailed,
        details: response.data.details,
        executionTimeMs: Date.now() - startTime,
        triggeredBy: 'scheduled',
      });

      const savedResult = await this.qualityResultRepository.save(result);

      rule.lastRunAt = new Date();
      rule.lastRunStatus = response.data.passed ? 'passed' : 'failed';
      rule.lastRunResult = response.data;
      await this.qualityRuleRepository.save(rule);

      if (!response.data.passed && rule.notificationConfig?.enabled) {
        await this.notificationsService.createNotification({
          userId: rule.createdBy,
          type: 'quality_check_failed',
          title: `Quality Check Failed: ${rule.name}`,
          body: `Quality rule "${rule.name}" failed with score ${response.data.score.toFixed(2)}%`,
          action_data: { ruleId, resultId: savedResult.id },
        });
      }

      if (!response.data.passed && rule.remediationConfig?.autoRemediate) {
        await this.remediateQualityIssue(savedResult.id, rule.remediationConfig);
      }

      this.eventEmitter.emit('data_fabric.quality.check_completed', {
        ruleId,
        resultId: savedResult.id,
        organizationId: rule.organizationId,
        passed: response.data.passed,
        score: response.data.score,
      });

      return savedResult;
    } catch (error) {
      rule.lastRunAt = new Date();
      rule.lastRunStatus = 'error';
      rule.lastRunResult = {
        passed: 0,
        failed: 0,
        total: 0,
        score: 0,
        details: [],
        error: error.message,
      };
      await this.qualityRuleRepository.save(rule);
      throw error;
    }
  }

  private async remediateQualityIssue(resultId: string, remediationConfig: any): Promise<void> {
    // Implementation for auto-remediation
    this.eventEmitter.emit('data_fabric.quality.remediation_triggered', {
      resultId,
      action: remediationConfig.action,
    });
  }

  async getQualityResults(organizationId: string, ruleId: string, page = 1, limit = 20): Promise<PaginatedResult<DataQualityResultEntity>> {
    const [data, total] = await this.qualityResultRepository.findAndCount({
      where: { organizationId, ruleId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getLineage(organizationId: string, dto: any): Promise<any> {
    const { entityId, entityType, direction, depth = 3, includeColumnLineage = false } = dto;

    const visited = new Set<string>();
    const nodes: any[] = [];
    const edges: any[] = [];

    const traverse = async (currentId: string, currentType: string, currentDepth: number, isUpstream: boolean) => {
      if (currentDepth > depth || visited.has(currentId)) return;
      visited.add(currentId);

      const entity = await this.getEntityByType(currentId, currentType);
      if (entity) {
        nodes.push({
          id: currentId,
          type: currentType,
          name: entity.name || entity.displayName || currentId,
          metadata: { ...entity },
        });
      }

      const whereCondition: any = isUpstream
        ? { targetEntityId: currentId, targetEntityType: currentType }
        : { sourceEntityId: currentId, sourceEntityType: currentType };

      const lineage = await this.lineageRepository.find({
        where: { organizationId, ...whereCondition },
      });

      for (const link of lineage) {
        const nextId = isUpstream ? link.sourceEntityId : link.targetEntityId;
        const nextType = isUpstream ? link.sourceEntityType : link.targetEntityType;

        edges.push({
          source: isUpstream ? nextId : currentId,
          target: isUpstream ? currentId : nextId,
          relationshipType: link.relationshipType,
          transformationLogic: link.transformationLogic,
          columnMappings: link.columnMappings,
          confidence: link.confidence,
        });

        await traverse(nextId, nextType, currentDepth + 1, isUpstream);
      }
    };

    if (direction === 'upstream' || direction === 'both') {
      await traverse(entityId, entityType, 0, true);
    }
    if (direction === 'downstream' || direction === 'both') {
      await traverse(entityId, entityType, 0, false);
    }

    return { nodes, edges };
  }

  private async getEntityByType(id: string, type: string): Promise<any> {
    switch (type) {
      case 'data_source':
        return this.dataSourceRepository.findOne({ where: { id } });
      case 'virtual_dataset':
        return this.virtualDatasetRepository.findOne({ where: { id } });
      default:
        return null;
    }
  }

  async createLineage(organizationId: string, userId: string, dto: any): Promise<DataLineageEntity> {
    const lineage = this.lineageRepository.create({
      organizationId,
      sourceEntityId: dto.sourceEntityId,
      sourceEntityType: dto.sourceEntityType,
      targetEntityId: dto.targetEntityId,
      targetEntityType: dto.targetEntityType,
      relationshipType: dto.relationshipType,
      transformationLogic: dto.transformationLogic,
      columnMappings: dto.columnMappings || [],
      confidence: dto.confidence || 1.0,
      isAutomated: dto.isAutomated || false,
      discoveredAt: dto.isAutomated ? new Date() : null,
    });

    const savedLineage = await this.lineageRepository.save(lineage);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.lineage.create',
      resourceType: 'data_lineage',
      resourceId: savedLineage.id,
      metadata: { source: dto.sourceEntityId, target: dto.targetEntityId, type: dto.relationshipType },
    });

    return savedLineage;
  }

  async discoverLineage(organizationId: string, sourceId?: string, datasetId?: string): Promise<number> {
    const response = await firstValueFrom(
      this.httpService.post(`${this.queryEngineUrl}/lineage/discover`, {
        organizationId,
        sourceId,
        datasetId,
      }, { timeout: 600000 }),
    );

    let count = 0;
    for (const link of response.data.lineage) {
      const existing = await this.lineageRepository.findOne({
        where: {
          organizationId,
          sourceEntityId: link.sourceEntityId,
          sourceEntityType: link.sourceEntityType,
          targetEntityId: link.targetEntityId,
          targetEntityType: link.targetEntityType,
        },
      });

      if (!existing) {
        await this.lineageRepository.save(this.lineageRepository.create({
          organizationId,
          ...link,
          isAutomated: true,
          discoveredAt: new Date(),
        }));
        count++;
      }
    }

    return count;
  }

  async createPolicy(organizationId: string, userId: string, dto: any): Promise<DataPolicyEntity> {
    const policy = this.policyRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      scope: dto.scope,
      scopeConfig: dto.scopeConfig,
      policyDefinition: dto.policyDefinition,
      enforcementMode: dto.enforcementMode || 'monitor',
      status: 'active',
      priority: dto.priority || 100,
      tags: dto.tags || [],
      createdBy: userId,
    });

    const savedPolicy = await this.policyRepository.save(policy);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'data_fabric.policy.create',
      resourceType: 'data_policy',
      resourceId: savedPolicy.id,
      metadata: { name: dto.name, type: dto.type, scope: dto.scope },
    });

    this.eventEmitter.emit('data_fabric.policy.created', {
      policyId: savedPolicy.id,
      organizationId,
    });

    return savedPolicy;
  }

  async getPolicy(organizationId: string, policyId: string): Promise<DataPolicyEntity> {
    const policy = await this.policyRepository.findOne({
      where: { id: policyId, organizationId },
      relations: ['organization', 'creator'],
    });
    if (!policy) {
      throw new NotFoundException('Policy not found');
    }
    return policy;
  }

  async listPolicies(organizationId: string, filters: PolicyFilters): Promise<PaginatedResult<DataPolicyEntity>> {
    const { type, scope, status, page = 1, limit = 20 } = filters;

    const queryBuilder = this.policyRepository.createQueryBuilder('policy')
      .where('policy.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('policy.creator', 'creator');

    if (type) queryBuilder.andWhere('policy.type = :type', { type });
    if (scope) queryBuilder.andWhere('policy.scope = :scope', { scope });
    if (status) queryBuilder.andWhere('policy.status = :status', { status });

    queryBuilder.orderBy('policy.priority', 'ASC').addOrderBy('policy.createdAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async evaluatePolicies(organizationId: string, entityId: string, entityType: string, action: string, context: any): Promise<any[]> {
    const policies = await this.policyRepository.find({
      where: { organizationId, status: 'active' },
      order: { priority: 'ASC' },
    });

    const results = [];
    for (const policy of policies) {
      const inScope = this.checkPolicyScope(policy, entityId, entityType);
      if (!inScope) continue;

      const response = await firstValueFrom(
        this.httpService.post(`${this.queryEngineUrl}/policies/evaluate`, {
          policyId: policy.id,
          policyDefinition: policy.policyDefinition,
          entityId,
          entityType,
          action,
          context,
        }, { timeout: 10000 }),
      );

      results.push({
        policyId: policy.id,
        policyName: policy.name,
        allowed: response.data.allowed,
        reason: response.data.reason,
        actions: response.data.actions,
      });
    }

    return results;
  }

  private checkPolicyScope(policy: DataPolicyEntity, entityId: string, entityType: string): boolean {
    const scopeConfig = policy.scopeConfig;
    if (scopeConfig.datasetIds?.includes(entityId)) return true;
    if (scopeConfig.sourceIds?.includes(entityId)) return true;
    if (scopeConfig.piiOnly && entityType === 'column') {
      // Would need to check if column has PII tag
      return true;
    }
    return false;
  }

  async syncCatalog(organizationId: string): Promise<number> {
    const sources = await this.dataSourceRepository.find({ where: { organizationId, status: DataSourceStatus.ACTIVE } });
    let count = 0;

    for (const source of sources) {
      if (!source.schemaCache?.tables) continue;

      for (const table of source.schemaCache.tables) {
        const existing = await this.catalogRepository.findOne({
          where: { organizationId, sourceId: source.id, name: table.name },
        });

        if (!existing) {
          const entry = this.catalogRepository.create({
            organizationId,
            name: table.name,
            displayName: table.name,
            description: `Table from ${source.name}`,
            type: 'table',
            sourceId: source.id,
            classification: 'internal',
            tags: source.tags,
            technicalMetadata: { columns: table.columns, rowCount: table.rowCount, sizeBytes: table.sizeBytes },
            ownerId: source.ownerId,
            stewardIds: source.stewardIds,
            status: 'active',
            createdBy: source.createdBy,
          });
          await this.catalogRepository.save(entry);
          count++;
        }
      }
    }

    return count;
  }

  async searchCatalog(organizationId: string, query: string, filters: any = {}): Promise<DataCatalogEntryEntity[]> {
    const queryBuilder = this.catalogRepository.createQueryBuilder('entry')
      .where('entry.organizationId = :organizationId', { organizationId });

    if (query) {
      queryBuilder.andWhere(
        '(entry.name ILIKE :query OR entry.displayName ILIKE :query OR entry.description ILIKE :query OR :query = ANY(entry.tags))',
        { query: `%${query}%` },
      );
    }

    if (filters.type) queryBuilder.andWhere('entry.type = :type', { type: filters.type });
    if (filters.classification) queryBuilder.andWhere('entry.classification = :classification', { classification: filters.classification });
    if (filters.tags?.length) queryBuilder.andWhere('entry.tags && :tags', { tags: filters.tags });

    queryBuilder.orderBy('entry.usageStats->>\'viewCount\'', 'DESC').addOrderBy('entry.updatedAt', 'DESC');

    return queryBuilder.limit(filters.limit || 50).getMany();
  }

  async getStatistics(organizationId: string): Promise<any> {
    const [
      totalSources,
      activeSources,
      totalDatasets,
      activeDatasets,
      materializedDatasets,
      totalQualityRules,
      activeQualityRules,
      totalPolicies,
      activePolicies,
      catalogEntries,
    ] = await Promise.all([
      this.dataSourceRepository.count({ where: { organizationId } }),
      this.dataSourceRepository.count({ where: { organizationId, status: DataSourceStatus.ACTIVE } }),
      this.virtualDatasetRepository.count({ where: { organizationId } }),
      this.virtualDatasetRepository.count({ where: { organizationId, status: VirtualDatasetStatus.ACTIVE } }),
      this.virtualDatasetRepository.count({ where: { organizationId, isMaterialized: true } }),
      this.qualityRuleRepository.count({ where: { organizationId } }),
      this.qualityRuleRepository.count({ where: { organizationId, status: 'active' } }),
      this.policyRepository.count({ where: { organizationId } }),
      this.policyRepository.count({ where: { organizationId, status: 'active' } }),
      this.catalogRepository.count({ where: { organizationId } }),
    ]);

    const sourcesByType = await this.dataSourceRepository
      .createQueryBuilder('source')
      .select('source.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('source.organizationId = :organizationId', { organizationId })
      .groupBy('source.type')
      .getRawMany();

    const datasetsByStatus = await this.virtualDatasetRepository
      .createQueryBuilder('dataset')
      .select('dataset.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('dataset.organizationId = :organizationId', { organizationId })
      .groupBy('dataset.status')
      .getRawMany();

    const qualityResults = await this.qualityResultRepository
      .createQueryBuilder('result')
      .select('AVG(result.score)', 'avgScore')
      .where('result.organizationId = :organizationId', { organizationId })
      .andWhere('result.createdAt >= :date', { date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .getRawOne();

    return {
      sources: { total: totalSources, active: activeSources, byType: sourcesByType },
      datasets: { total: totalDatasets, active: activeDatasets, materialized: materializedDatasets, byStatus: datasetsByStatus },
      quality: { totalRules: totalQualityRules, activeRules: activeQualityRules, avgScoreLast30Days: parseFloat(qualityResults?.avgScore || '0') },
      policies: { total: totalPolicies, active: activePolicies },
      catalog: { entries: catalogEntries },
    };
  }

  private calculateNextRun(cronExpression: string): Date {
    const now = new Date();
    return new Date(now.getTime() + 60 * 60 * 1000); // Simplified - 1 hour
  }
}

@Injectable()
export class UniversalDataFabricService {
  constructor(
    @InjectRepository(DataSource)
    private readonly dataSourceRepo: Repository<DataSource>,
    @InjectRepository(DataSourceSync)
    private readonly syncRepo: Repository<DataSourceSync>,
  ) {}

  async createDataSource(
    dto: BasicCreateDataSourceDto,
    organizationId: string,
    userId?: string,
  ): Promise<DataSourceResponseDto> {
    const entity = this.dataSourceRepo.create({
      organization_id: organizationId,
      created_by_id: userId,
      source_name: dto.source_name,
      description: dto.description,
      source_type: dto.source_type,
      status: dto.status ?? BasicDataSourceStatus.DRAFT,
      connection_status: ConnectionStatus.DISCONNECTED,
      connection_config: dto.connection_config ?? {},
      auth_type: dto.auth_type ?? AuthType.NONE,
      auth_config: dto.auth_config ?? {},
      sync_config: dto.sync_config ?? {},
      tags: dto.tags ?? [],
      owner_team: dto.owner_team,
      steward_team: dto.steward_team,
      endpoint_url: dto.endpoint_url,
      sync_frequency_minutes: dto.sync_frequency_minutes ?? 0,
    });
    const saved = await this.dataSourceRepo.save(entity);
    return this.toResponse(saved);
  }

  async listDataSources(
    dto: ListDataSourcesDto,
    organizationId: string,
  ): Promise<{ data: DataSourceResponseDto[]; total: number; page: number; limit: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const qb = this.dataSourceRepo
      .createQueryBuilder('ds')
      .where('ds.organization_id = :organizationId', { organizationId });

    if (dto.source_type) {
      qb.andWhere('ds.source_type = :source_type', { source_type: dto.source_type });
    }
    if (dto.status) {
      qb.andWhere('ds.status = :status', { status: dto.status });
    }
    if (dto.search) {
      qb.andWhere('(ds.source_name ILIKE :search OR ds.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('ds.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items.map((item) => this.toResponse(item)),
      total,
      page,
      limit,
    };
  }

  async getDataSource(id: string, organizationId: string): Promise<DataSourceResponseDto> {
    const ds = await this.findOrThrow(id, organizationId);
    return this.toResponse(ds);
  }

  async updateDataSource(
    id: string,
    dto: BasicUpdateDataSourceDto,
    organizationId: string,
  ): Promise<DataSourceResponseDto> {
    const ds = await this.findOrThrow(id, organizationId);
    Object.assign(ds, dto);
    const saved = await this.dataSourceRepo.save(ds);
    return this.toResponse(saved);
  }

  async deleteDataSource(id: string, organizationId: string): Promise<void> {
    const ds = await this.findOrThrow(id, organizationId);
    await this.dataSourceRepo.remove(ds);
  }

  async connectDataSource(id: string, organizationId: string): Promise<{ connected: boolean; status: ConnectionStatus }> {
    const ds = await this.findOrThrow(id, organizationId);
    ds.connection_status = ConnectionStatus.CONNECTED;
    ds.status = BasicDataSourceStatus.ACTIVE;
    ds.last_connected_at = new Date();
    await this.dataSourceRepo.save(ds);
    return { connected: true, status: ds.connection_status };
  }

  async syncDataSource(id: string, organizationId: string, userId?: string): Promise<DataSourceSync> {
    const ds = await this.findOrThrow(id, organizationId);
    const sync = this.syncRepo.create({
      organization_id: organizationId,
      source_id: ds.id,
      triggered_by_id: userId,
      status: 'completed',
      sync_config: ds.sync_config ?? {},
      started_at: new Date(),
      completed_at: new Date(),
    });
    const savedSync = await this.syncRepo.save(sync);
    ds.last_synced_at = new Date();
    ds.total_syncs += 1;
    await this.dataSourceRepo.save(ds);
    return savedSync;
  }

  async getStats(organizationId: string): Promise<{
    total_sources: number;
    connected_sources: number;
    active_sources: number;
    total_syncs: number;
  }> {
    const sources = await this.dataSourceRepo.find({ where: { organization_id: organizationId } });
    return {
      total_sources: sources.length,
      connected_sources: sources.filter((s) => s.connection_status === ConnectionStatus.CONNECTED).length,
      active_sources: sources.filter((s) => s.status === BasicDataSourceStatus.ACTIVE).length,
      total_syncs: sources.reduce((sum, s) => sum + (s.total_syncs || 0), 0),
    };
  }

  private async findOrThrow(id: string, organizationId: string): Promise<DataSource> {
    const ds = await this.dataSourceRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!ds) {
      throw new NotFoundException(`Data source ${id} not found`);
    }
    return ds;
  }

  private toResponse(ds: DataSource): DataSourceResponseDto {
    return {
      id: ds.id,
      organization_id: ds.organization_id,
      created_by_id: ds.created_by_id,
      source_name: ds.source_name,
      description: ds.description,
      source_type: ds.source_type,
      status: ds.status,
      connection_status: ds.connection_status,
      connection_config: ds.connection_config,
      auth_type: ds.auth_type,
      auth_config: ds.auth_config,
      schema_info: ds.schema_info,
      tables: ds.tables,
      views: ds.views,
      sync_config: ds.sync_config,
      tags: ds.tags,
      owner_team: ds.owner_team,
      steward_team: ds.steward_team,
      endpoint_url: ds.endpoint_url,
      total_records: ds.total_records,
      size_mb: Number(ds.size_mb),
      last_connected_at: ds.last_connected_at,
      last_synced_at: ds.last_synced_at,
      next_sync_due: ds.next_sync_due,
      sync_frequency_minutes: ds.sync_frequency_minutes,
      total_syncs: ds.total_syncs,
      failed_syncs: ds.failed_syncs,
      created_at: ds.created_at,
      updated_at: ds.updated_at,
    };
  }
}