import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  DataAssetEntity,
  DataAssetType,
  QualityRuleEntity,
  DataQualityDimension,
  RuleType,
  QualityCheckResultEntity,
  CheckStatus,
  DataLineageEntity,
  LineageDirection,
  DataQualityIncidentEntity,
  AnomalyDetectionModelEntity,
  DataContractEntity,
  QualityDashboardEntity,
} from '../entities/data-quality.entity';

import {
  CreateDataAssetDto,
  CreateQualityRuleDto,
  CreateLineageDto,
  CreateIncidentDto,
  CreateAnomalyModelDto,
  CreateDataContractDto,
  CreateDashboardDto,
  DataAssetQueryDto,
  QualityCheckQueryDto,
  LineageQueryDto,
} from '../dto/data-quality.dto';

@Injectable()
export class DataQualityService {
  private readonly logger = new Logger(DataQualityService.name);

  constructor(
    @InjectRepository(DataAssetEntity)
    private readonly assetRepository: Repository<DataAssetEntity>,
    @InjectRepository(QualityRuleEntity)
    private readonly ruleRepository: Repository<QualityRuleEntity>,
    @InjectRepository(QualityCheckResultEntity)
    private readonly checkResultRepository: Repository<QualityCheckResultEntity>,
    @InjectRepository(DataLineageEntity)
    private readonly lineageRepository: Repository<DataLineageEntity>,
    @InjectRepository(DataQualityIncidentEntity)
    private readonly incidentRepository: Repository<DataQualityIncidentEntity>,
    @InjectRepository(AnomalyDetectionModelEntity)
    private readonly anomalyModelRepository: Repository<AnomalyDetectionModelEntity>,
    @InjectRepository(DataContractEntity)
    private readonly contractRepository: Repository<DataContractEntity>,
    @InjectRepository(QualityDashboardEntity)
    private readonly dashboardRepository: Repository<QualityDashboardEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== DATA ASSET MANAGEMENT ====================

  async createDataAsset(dto: CreateDataAssetDto): Promise<DataAssetEntity> {
    const existing = await this.assetRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Data asset with name '${dto.name}' already exists`);
    }

    const asset = this.assetRepository.create({
      ...dto,
      columns: dto.columns || [],
      metadata: dto.metadata || {},
      statistics: {},
    });

    const saved = await this.assetRepository.save(asset);

    this.eventEmitter.emit('dataAsset.created', {
      assetId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    this.logger.log(`Created data asset: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getDataAsset(id: string): Promise<DataAssetEntity> {
    const asset = await this.assetRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['rules', 'checkResults', 'downstreamLineage', 'upstreamLineage', 'incidents'],
    });

    if (!asset) {
      throw new NotFoundException(`Data asset with id '${id}' not found`);
    }

    return asset;
  }

  async listDataAssets(query: DataAssetQueryDto): Promise<{ items: DataAssetEntity[]; total: number }> {
    const qb = this.assetRepository.createQueryBuilder('a')
      .where('a.deletedAt IS NULL');

    if (query.search) {
      qb.andWhere('(a.name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.type) {
      qb.andWhere('a.type = :type', { type: query.type });
    }

    if (query.connectionId) {
      qb.andWhere('a.connectionId = :connectionId', { connectionId: query.connectionId });
    }

    if (query.domain) {
      qb.andWhere('a.metadata->>\'domain\' = :domain', { domain: query.domain });
    }

    if (query.team) {
      qb.andWhere('a.metadata->>\'team\' = :team', { team: query.team });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('a.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 20)
      .getMany();

    return { items, total };
  }

  async profileDataAsset(assetId: string): Promise<DataAssetEntity> {
    const asset = await this.getDataAsset(assetId);

    // In production, connect to the data source and profile
    // For now, simulate profiling
    const mockStats = this.generateMockStatistics(asset);

    asset.statistics = {
      ...asset.statistics,
      ...mockStats,
      lastProfiledAt: new Date(),
    };
    asset.lastProfiledAt = new Date();

    const saved = await this.assetRepository.save(asset);

    this.eventEmitter.emit('dataAsset.profiled', {
      assetId: saved.id,
      statistics: saved.statistics,
    });

    return saved;
  }

  private generateMockStatistics(asset: DataAssetEntity): any {
    const columnStats: Record<string, any> = {};

    if (asset.columns) {
      for (const column of asset.columns) {
        columnStats[column.name] = {
          nullCount: Math.floor(Math.random() * 100),
          distinctCount: Math.floor(Math.random() * 10000),
          minValue: column.type.includes('int') ? Math.floor(Math.random() * 100) : 'A',
          maxValue: column.type.includes('int') ? Math.floor(Math.random() * 10000) : 'Z',
          meanValue: column.type.includes('int') ? Math.random() * 5000 : null,
          stdDev: column.type.includes('int') ? Math.random() * 1000 : null,
          topValues: [
            { value: 'value1', count: Math.floor(Math.random() * 1000) },
            { value: 'value2', count: Math.floor(Math.random() * 500) },
          ],
        };
      }
    }

    return {
      rowCount: Math.floor(Math.random() * 1000000),
      sizeBytes: Math.floor(Math.random() * 1000000000),
      lastRefreshedAt: new Date(),
      columnStats,
    };
  }

  // ==================== QUALITY RULES ====================

  async createQualityRule(dto: CreateQualityRuleDto): Promise<QualityRuleEntity> {
    const asset = await this.getDataAsset(dto.dataAssetId);

    const existing = await this.ruleRepository.findOne({
      where: { dataAssetId: dto.dataAssetId, name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Quality rule with name '${dto.name}' already exists for this asset`);
    }

    const rule = this.ruleRepository.create({
      ...dto,
      dataAssetId: dto.dataAssetId,
      parameters: dto.parameters?.parameters || {},
      thresholds: dto.thresholds || {},
      schedule: dto.schedule || { frequency: '0 * * * *', timezone: 'UTC', enabled: true },
      metadata: dto.metadata || {},
      status: 'active',
      statistics: {},
    });

    const saved = await this.ruleRepository.save(rule);

    this.eventEmitter.emit('qualityRule.created', {
      ruleId: saved.id,
      assetId: dto.dataAssetId,
      dimension: dto.dimension,
    });

    return saved;
  }

  async getQualityRule(id: string): Promise<QualityRuleEntity> {
    const rule = await this.ruleRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['dataAsset', 'checkResults'],
    });

    if (!rule) {
      throw new NotFoundException(`Quality rule with id '${id}' not found`);
    }

    return rule;
  }

  async listQualityRules(dataAssetId: string, filters?: {
    dimension?: DataQualityDimension;
    status?: string;
  }): Promise<QualityRuleEntity[]> {
    const qb = this.ruleRepository.createQueryBuilder('r')
      .where('r.dataAssetId = :dataAssetId', { dataAssetId })
      .andWhere('r.deletedAt IS NULL');

    if (filters?.dimension) {
      qb.andWhere('r.dimension = :dimension', { dimension: filters.dimension });
    }

    if (filters?.status) {
      qb.andWhere('r.status = :status', { status: filters.status });
    }

    return qb.orderBy('r.createdAt', 'DESC').getMany();
  }

  async runQualityCheck(ruleId: string, triggeredBy = 'manual'): Promise<QualityCheckResultEntity> {
    const rule = await this.getQualityRule(ruleId);

    if (rule.status !== 'active') {
      throw new BadRequestException('Rule is not active');
    }

    const startTime = Date.now();

    try {
      // Execute rule based on type
      const result = await this.executeRule(rule);

      const checkResult = this.checkResultRepository.create({
        dataAssetId: rule.dataAssetId,
        ruleId: rule.id,
        status: result.value <= (rule.thresholds?.critical || Infinity) ? CheckStatus.PASSED : CheckStatus.FAILED,
        result: {
          value: result.value,
          threshold: rule.thresholds?.critical,
          operator: rule.thresholds?.operator,
          details: result.details,
          sampleData: result.sampleData,
          rowCount: result.rowCount,
          failedRowCount: result.failedRowCount,
        },
        execution: {
          startedAt: new Date(startTime),
          completedAt: new Date(),
          durationMs: Date.now() - startTime,
          executedBy: triggeredBy,
        },
        metadata: {
          triggeredBy: triggeredBy as any,
        },
        executedAt: new Date(),
      });

      const saved = await this.checkResultRepository.save(checkResult);

      // Update rule statistics
      await this.updateRuleStatistics(rule.id, saved.status === CheckStatus.PASSED);

      // Check for incidents
      if (saved.status === CheckStatus.FAILED) {
        await this.createIncidentFromFailure(saved, rule);
      }

      this.eventEmitter.emit('qualityCheck.completed', {
        checkResultId: saved.id,
        ruleId: rule.id,
        status: saved.status,
        value: result.value,
      });

      return saved;
    } catch (error) {
      const checkResult = this.checkResultRepository.create({
        dataAssetId: rule.dataAssetId,
        ruleId: rule.id,
        status: CheckStatus.ERROR,
        result: { value: 0 },
        execution: {
          startedAt: new Date(startTime),
          completedAt: new Date(),
          durationMs: Date.now() - startTime,
          error: error.message,
          executedBy: triggeredBy,
        },
        metadata: { triggeredBy: triggeredBy as any },
        executedAt: new Date(),
      });

      await this.checkResultRepository.save(checkResult);

      throw error;
    }
  }

  private async executeRule(rule: QualityRuleEntity): Promise<any> {
    // In production, execute the rule based on type
    // For now, simulate
    await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 500));

    const mockValue = Math.random() * 100;
    const threshold = rule.thresholds?.critical || 100;

    return {
      value: mockValue,
      threshold,
      operator: rule.thresholds?.operator || 'lt',
      details: { mock: true },
      sampleData: [],
      rowCount: 1000,
      failedRowCount: mockValue > threshold ? Math.floor(mockValue / threshold * 10) : 0,
    };
  }

  private async updateRuleStatistics(ruleId: string, passed: boolean): Promise<void> {
    const rule = await this.getQualityRule(ruleId);

    rule.statistics = {
      ...rule.statistics,
      totalRuns: (rule.statistics?.totalRuns || 0) + 1,
      passedRuns: (rule.statistics?.passedRuns || 0) + (passed ? 1 : 0),
      failedRuns: (rule.statistics?.failedRuns || 0) + (passed ? 0 : 1),
      lastRunAt: new Date(),
    };

    if (passed) {
      rule.lastPassedAt = new Date();
    } else {
      rule.lastFailedAt = new Date();
    }

    rule.lastRunAt = new Date();
    rule.statistics.passRate = rule.statistics.totalRuns > 0
      ? rule.statistics.passedRuns / rule.statistics.totalRuns
      : 0;

    await this.ruleRepository.save(rule);
  }

  private async createIncidentFromFailure(checkResult: QualityCheckResultEntity, rule: QualityRuleEntity): Promise<void> {
    const asset = await this.getDataAsset(rule.dataAssetId);

    const incident = this.incidentRepository.create({
      dataAssetId: rule.dataAssetId,
      title: `Quality rule failed: ${rule.name}`,
      description: `Rule "${rule.name}" on asset "${asset.name}" failed with value ${checkResult.result?.value}`,
      type: 'rule_violation',
      severity: rule.metadata?.severity === 'critical' ? 'critical' : 'warning',
      status: 'open',
      detection: {
        method: 'scheduled_check',
        ruleId: rule.id,
        checkResultId: checkResult.id,
        detectedAt: new Date(),
        detectedBy: 'system',
      },
      impact: {
        affectedAssets: [asset.name],
        downstreamSystems: [],
        businessImpact: 'Data quality degradation detected',
      },
      metadata: {
        assignedTo: rule.metadata?.owner,
      },
    });

    await this.incidentRepository.save(incident);

    this.eventEmitter.emit('qualityIncident.created', {
      incidentId: incident.id,
      ruleId: rule.id,
      severity: incident.severity,
    });
  }

  // ==================== DATA LINEAGE ====================

  async createLineage(dto: CreateLineageDto): Promise<DataLineageEntity> {
    const sourceAsset = await this.getDataAsset(dto.sourceAssetId);
    const targetAsset = await this.getDataAsset(dto.targetAssetId);

    const existing = await this.lineageRepository.findOne({
      where: { sourceAssetId: dto.sourceAssetId, targetAssetId: dto.targetAssetId },
    });

    if (existing) {
      throw new ConflictException('Lineage relationship already exists between these assets');
    }

    const lineage = this.lineageRepository.create({
      ...dto,
      transformation: dto.transformation || {},
      columnMapping: dto.columnMapping || [],
      metadata: {
        discoveredBy: 'manual',
        confidence: 1.0,
        ...dto.transformation?.metadata,
      },
    });

    const saved = await this.lineageRepository.save(lineage);

    this.eventEmitter.emit('lineage.created', {
      lineageId: saved.id,
      sourceAssetId: dto.sourceAssetId,
      targetAssetId: dto.targetAssetId,
    });

    return saved;
  }

  async getLineage(query: LineageQueryDto): Promise<any> {
    const asset = await this.getDataAsset(query.assetId);

    const visited = new Set<string>();
    const nodes: any[] = [];
    const edges: any[] = [];

    const traverse = async (assetId: string, direction: LineageDirection, depth: number) => {
      if (depth > query.depth || visited.has(assetId)) return;
      visited.add(assetId);

      const currentAsset = await this.getDataAsset(assetId);
      nodes.push({
        id: currentAsset.id,
        name: currentAsset.name,
        type: currentAsset.type,
        schema: currentAsset.schemaName,
      });

      let relationships: DataLineageEntity[] = [];

      if (direction === LineageDirection.UPSTREAM || direction === LineageDirection.BOTH) {
        const upstream = await this.lineageRepository.find({
          where: { targetAssetId: assetId, deletedAt: IsNull() },
        });
        relationships.push(...upstream);
      }

      if (direction === LineageDirection.DOWNSTREAM || direction === LineageDirection.BOTH) {
        const downstream = await this.lineageRepository.find({
          where: { sourceAssetId: assetId, deletedAt: IsNull() },
        });
        relationships.push(...downstream);
      }

      for (const rel of relationships) {
        const nextAssetId = direction === LineageDirection.UPSTREAM ? rel.sourceAssetId : rel.targetAssetId;

        edges.push({
          id: rel.id,
          source: rel.sourceAssetId,
          target: rel.targetAssetId,
          type: rel.relationshipType,
          columnMapping: query.includeColumnMapping ? rel.columnMapping : undefined,
        });

        await traverse(nextAssetId, direction, depth + 1);
      }
    };

    await traverse(query.assetId, query.direction, 0);

    return { nodes, edges };
  }

  // ==================== INCIDENTS ====================

  async createIncident(dto: CreateIncidentDto): Promise<DataQualityIncidentEntity> {
    const asset = await this.getDataAsset(dto.dataAssetId);

    const allowedMethods = [
      'scheduled_check',
      'anomaly_detection',
      'manual_report',
      'downstream_impact',
      'schema_monitoring',
    ] as const;
    type DetectionMethod = (typeof allowedMethods)[number];
    const rawMethod = dto.detection?.method;
    const detectionMethod: DetectionMethod =
      rawMethod && (allowedMethods as readonly string[]).includes(rawMethod)
        ? (rawMethod as DetectionMethod)
        : 'manual_report';

    const incident = this.incidentRepository.create({
      dataAssetId: dto.dataAssetId,
      title: dto.title,
      description: dto.description,
      type: dto.type,
      severity: dto.severity || 'warning',
      status: 'open',
      detection: {
        method: detectionMethod,
        detectedAt: dto.detection?.detectedAt || new Date(),
        detectedBy: dto.detection?.detectedBy || 'user',
        ruleId: dto.detection?.ruleId,
      },
      impact: dto.impact || {
        affectedAssets: [asset.name],
        downstreamSystems: [],
        businessImpact: 'To be assessed',
      },
      rootCause: dto.rootCause || {
        category: 'unknown',
        description: 'Under investigation',
        evidence: [],
        confidence: 0,
      },
      resolution: dto.resolution
        ? {
            action: dto.resolution.action,
            resolvedBy: dto.resolution.resolvedBy,
            resolvedAt: dto.resolution.resolvedAt,
            verificationMethod: dto.resolution.verificationMethod,
            preventiveMeasures: dto.resolution.preventiveMeasures ?? [],
          }
        : undefined,
      metadata: dto.metadata || {},
    });

    const saved = await this.incidentRepository.save(incident);

    this.eventEmitter.emit('incident.created', {
      incidentId: saved.id,
      assetId: dto.dataAssetId,
      severity: dto.severity,
    });

    return saved;
  }

  async resolveIncident(incidentId: string, resolution: any): Promise<DataQualityIncidentEntity> {
    const incident = await this.incidentRepository.findOne({
      where: { id: incidentId, deletedAt: IsNull() },
    });

    if (!incident) {
      throw new NotFoundException(`Incident with id '${incidentId}' not found`);
    }

    incident.status = 'resolved';
    incident.resolution = resolution;
    incident.rootCause = incident.rootCause || {
      category: 'resolved',
      description: resolution.action,
      evidence: [],
      confidence: 0.8,
    };

    const saved = await this.incidentRepository.save(incident);

    this.eventEmitter.emit('incident.resolved', {
      incidentId: saved.id,
      resolvedBy: resolution.resolvedBy,
    });

    return saved;
  }

  // ==================== ANOMALY DETECTION ====================

  async createAnomalyModel(dto: CreateAnomalyModelDto): Promise<AnomalyDetectionModelEntity> {
    const asset = await this.getDataAsset(dto.dataAssetId);

    const model = this.anomalyModelRepository.create({
      ...dto,
      dataAssetId: dto.dataAssetId,
      configuration: dto.configuration,
      status: 'training',
      training: {
        datasetSize: 0,
        trainTestSplit: 0.8,
        trainingDurationMs: 0,
        startedAt: new Date(),
      },
      performance: {},
      metadata: dto.configuration?.metadata || {},
    });

    const saved = await this.anomalyModelRepository.save(model);

    // Train model asynchronously
    this.trainAnomalyModel(saved.id);

    return saved;
  }

  private async trainAnomalyModel(modelId: string): Promise<void> {
    const model = await this.anomalyModelRepository.findOne({ where: { id: modelId } });
    if (!model) return;

    try {
      model.status = 'training';
      await this.anomalyModelRepository.save(model);

      // Simulate training
      await new Promise(resolve => setTimeout(resolve, 5000));

      model.status = 'validated';
      model.training = {
        ...model.training,
        datasetSize: 10000,
        trainTestSplit: 0.8,
        trainingDurationMs: 5000,
        completedAt: new Date(),
      };
      model.performance = {
        mae: Math.random() * 10,
        mse: Math.random() * 100,
        rmse: Math.random() * 10,
        mape: Math.random() * 20,
        precision: 0.8 + Math.random() * 0.2,
        recall: 0.8 + Math.random() * 0.2,
        f1Score: 0.8 + Math.random() * 0.2,
        falsePositiveRate: Math.random() * 0.1,
      };

      await this.anomalyModelRepository.save(model);

      this.eventEmitter.emit('anomalyModel.trained', {
        modelId: model.id,
        performance: model.performance,
      });
    } catch (error) {
      model.status = 'failed';
      model.training = {
        ...model.training,
        error: error.message,
      };
      await this.anomalyModelRepository.save(model);
    }
  }

  async detectAnomalies(modelId: string, data: any[]): Promise<any[]> {
    const model = await this.anomalyModelRepository.findOne({
      where: { id: modelId, deletedAt: IsNull() },
    });

    if (!model || model.status !== 'validated') {
      throw new BadRequestException('Model not ready for inference');
    }

    // In production, run inference
    // For now, return mock anomalies
    return data.map((record, index) => ({
      recordIndex: index,
      anomalyScore: Math.random(),
      isAnomaly: Math.random() > 0.95,
      expectedValue: record[model.metric] || 0,
      actualValue: record[model.metric] || 0,
    }));
  }

  // ==================== DATA CONTRACTS ====================

  async createDataContract(dto: CreateDataContractDto): Promise<DataContractEntity> {
    const producer = await this.getDataAsset(dto.producerAssetId);
    const consumer = await this.getDataAsset(dto.consumerAssetId);

    const contract = this.contractRepository.create({
      ...dto,
      schema: dto.schema,
      sla: dto.sla || {
        freshness: '24h',
        availability: 0.99,
      },
      status: 'draft',
      metadata: dto.metadata || {},
    });

    const saved = await this.contractRepository.save(contract);

    this.eventEmitter.emit('dataContract.created', {
      contractId: saved.id,
      producerAssetId: dto.producerAssetId,
      consumerAssetId: dto.consumerAssetId,
    });

    return saved;
  }

  async validateDataContract(contractId: string): Promise<{ valid: boolean; violations: any[] }> {
    const contract = await this.contractRepository.findOne({
      where: { id: contractId, deletedAt: IsNull() },
    });

    if (!contract) {
      throw new NotFoundException(`Data contract with id '${contractId}' not found`);
    }

    // In production, validate producer data against contract schema
    // For now, return mock validation
    return {
      valid: true,
      violations: [],
    };
  }

  // ==================== DASHBOARDS ====================

  async createDashboard(dto: CreateDashboardDto): Promise<QualityDashboardEntity> {
    const dashboard = this.dashboardRepository.create({
      ...dto,
      layout: dto.layout,
      filters: dto.filters || {},
      metadata: {
        ...dto.metadata,
        isPublic: false,
        refreshIntervalSeconds: 300,
      },
    });

    const saved = await this.dashboardRepository.save(dashboard);
    return saved;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runScheduledQualityChecks(): Promise<void> {
    this.logger.debug('Running scheduled quality checks');

    const rules = await this.ruleRepository
      .createQueryBuilder('r')
      .where('r.status = :status', { status: 'active' })
      .andWhere('r.schedule.enabled = :enabled', { enabled: true })
      .andWhere('r.deletedAt IS NULL')
      .getMany();

    for (const rule of rules) {
      // In production, check cron schedule
      try {
        await this.runQualityCheck(rule.id, 'scheduled');
      } catch (error) {
        this.logger.error(`Scheduled check for rule ${rule.id} failed: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateAssetStatistics(): Promise<void> {
    this.logger.debug('Updating asset statistics');

    // In production, update statistics for recently accessed assets
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async retrainAnomalyModels(): Promise<void> {
    this.logger.debug('Checking for anomaly model retraining');

    const models = await this.anomalyModelRepository.find({
      where: { status: 'deployed', deletedAt: IsNull() },
    });

    for (const model of models) {
      if (model.lastRetrainedAt) {
        const daysSinceRetrain = (Date.now() - model.lastRetrainedAt.getTime()) / (24 * 60 * 60 * 1000);
        if (daysSinceRetrain > 7) {
          this.logger.log(`Retraining anomaly model ${model.id}`);
          await this.trainAnomalyModel(model.id);
        }
      }
    }
  }
}