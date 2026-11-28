import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';

import {
  DigitalTwinEntity,
  DigitalTwinType,
  DigitalTwinStatus,
  SyncFrequency,
  DigitalTwinConfiguration,
  DigitalTwinMetadata,
} from './entities/digital-twin.entity';
import {
  DigitalTwinAssetEntity,
  AssetType,
  AssetStatus,
  AssetCriticality,
  AssetGeometry,
  AssetProperties,
  AssetConnectivity,
} from './entities/digital-twin-asset.entity';
import {
  DigitalTwinSimulationEntity,
  SimulationType,
  SimulationStatus,
  SimulationMode,
  SimulationParameters,
  SimulationResults,
  SimulationConfiguration,
} from './entities/digital-twin-simulation.entity';
import {
  DigitalTwinTelemetryEntity,
  TelemetryDataType,
  TelemetryQuality,
  DigitalTwinTelemetryAggregateEntity,
} from './entities/digital-twin-telemetry.entity';

interface CreateDigitalTwinDto {
  organizationId: string;
  name: string;
  type: DigitalTwinType;
  description?: string;
  configuration?: Partial<DigitalTwinConfiguration>;
  metadata?: Partial<DigitalTwinMetadata>;
  syncFrequency?: SyncFrequency;
  createdBy: string;
  isTemplate?: boolean;
  templateId?: string;
  parentTwinId?: string;
}

interface UpdateDigitalTwinDto {
  name?: string;
  status?: DigitalTwinStatus;
  configuration?: Partial<DigitalTwinConfiguration>;
  metadata?: Partial<DigitalTwinMetadata>;
  syncFrequency?: SyncFrequency;
  updatedBy: string;
  kpiDefinitions?: DigitalTwinEntity['kpiDefinitions'];
  alertRules?: DigitalTwinEntity['alertRules'];
}

interface CreateAssetDto {
  organizationId: string;
  digitalTwinId: string;
  externalId?: string;
  name: string;
  type: AssetType;
  criticality?: AssetCriticality;
  geometry?: AssetGeometry;
  properties?: AssetProperties;
  connectivity?: AssetConnectivity;
  parentAssetId?: string;
  locationX?: number;
  locationY?: number;
  locationZ?: number;
  zoneId?: string;
  createdBy: string;
}

interface CreateSimulationDto {
  organizationId: string;
  digitalTwinId: string;
  name: string;
  description?: string;
  type: SimulationType;
  mode?: SimulationMode;
  parameters: SimulationParameters;
  configuration?: SimulationConfiguration;
  createdBy: string;
  isTemplate?: boolean;
  templateId?: string;
  parentSimulationId?: string;
  tags?: string[];
}

interface IngestTelemetryDto {
  organizationId?: string;
  digitalTwinId: string;
  assetId: string;
  metricName: string;
  metricValue?: number;
  metricValueText?: string;
  metricValueJson?: Record<string, any>;
  dataType?: TelemetryDataType;
  unitOfMeasure?: string;
  quality?: TelemetryQuality;
  metadata?: Record<string, any>;
  timestamp: Date;
}

@Injectable()
export class DigitalTwinService {
  private readonly logger = new Logger(DigitalTwinService.name);

  constructor(
    @InjectRepository(DigitalTwinEntity)
    private readonly twinRepo: Repository<DigitalTwinEntity>,
    @InjectRepository(DigitalTwinAssetEntity)
    private readonly assetRepo: Repository<DigitalTwinAssetEntity>,
    @InjectRepository(DigitalTwinSimulationEntity)
    private readonly simulationRepo: Repository<DigitalTwinSimulationEntity>,
    @InjectRepository(DigitalTwinTelemetryEntity)
    private readonly telemetryRepo: Repository<DigitalTwinTelemetryEntity>,
    @InjectRepository(DigitalTwinTelemetryAggregateEntity)
    private readonly aggregateRepo: Repository<DigitalTwinTelemetryAggregateEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // Digital Twin CRUD
  // ============================================================

  async createDigitalTwin(dto: CreateDigitalTwinDto): Promise<DigitalTwinEntity> {
    if (dto.parentTwinId) {
      const parent = await this.twinRepo.findOne({
        where: { id: dto.parentTwinId, organization_id: dto.organizationId },
      });
      if (!parent) throw new NotFoundException('Parent digital twin not found');
    }
    const twin = this.twinRepo.create({
      twin_code: `DT-${randomBytes(5).toString('hex').toUpperCase()}`,
      organization_id: dto.organizationId,
      name: dto.name,
      description: dto.description,
      twin_type: dto.type,
      status: DigitalTwinStatus.DESIGN,
      topology: dto.configuration as DigitalTwinConfiguration,
      synchronization_config: { frequency: dto.syncFrequency || SyncFrequency.HOURLY },
      sync_frequency: dto.syncFrequency || SyncFrequency.HOURLY,
      next_sync_at: this.calculateNextSync(dto.syncFrequency || SyncFrequency.HOURLY),
      isTemplate: dto.isTemplate || false,
      templateId: dto.templateId,
      createdBy: dto.createdBy,
      kpiDefinitions: [],
      alertRules: [],
      metadata: {
        description: dto.description,
        version: '1.0.0',
        author: dto.createdBy,
        units: 'metric',
        isTemplate: dto.isTemplate || false,
        templateId: dto.templateId,
        syncFrequency: dto.syncFrequency || SyncFrequency.HOURLY,
        kpiDefinitions: [],
        alertRules: [],
        ...dto.metadata,
      } as DigitalTwinMetadata,
      parent_twin_id: dto.parentTwinId,
    });

    const saved = await this.twinRepo.save(twin);
    this.eventEmitter.emit('digital_twin.created', { twin: saved });
    return saved;
  }

  async getDigitalTwin(organizationId: string, twinId: string): Promise<DigitalTwinEntity> {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: organizationId },
      relations: ['assets', 'simulations', 'child_twins'],
    });
    if (!twin) throw new NotFoundException('Digital twin not found');
    return twin;
  }

  async listDigitalTwins(
    organizationId: string,
    filters: {
      type?: DigitalTwinType;
      status?: DigitalTwinStatus;
      isTemplate?: boolean;
      parentTwinId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: DigitalTwinEntity[]; total: number }> {
    const { type, status, isTemplate, parentTwinId, page = 1, limit = 20 } = filters;
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || !Number.isSafeInteger(limitNumber) || limitNumber < 1 || limitNumber > 1000) {
      throw new BadRequestException('Digital twin pagination values are invalid');
    }
    const qb = this.twinRepo
      .createQueryBuilder('twin')
      .where('twin.organization_id = :orgId', { orgId: organizationId });

    if (type) qb.andWhere('twin.twin_type = :type', { type });
    if (status) qb.andWhere('twin.status = :status', { status });
    if (isTemplate !== undefined) qb.andWhere('twin.isTemplate = :isTemplate', { isTemplate });
    if (parentTwinId) qb.andWhere('twin.parent_twin_id = :parentTwinId', { parentTwinId });

    qb.orderBy('twin.created_at', 'DESC')
      .skip((pageNumber - 1) * limitNumber)
      .take(limitNumber);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateDigitalTwin(
    organizationId: string,
    twinId: string,
    dto: UpdateDigitalTwinDto,
  ): Promise<DigitalTwinEntity> {
    const twin = await this.getDigitalTwin(organizationId, twinId);
    if (dto.name !== undefined) twin.name = dto.name;
    if (dto.status !== undefined) twin.status = dto.status;
    if (dto.configuration !== undefined) twin.topology = dto.configuration as DigitalTwinConfiguration;
    if (dto.syncFrequency !== undefined) {
      twin.synchronization_config = { ...twin.synchronization_config, frequency: dto.syncFrequency };
      twin.sync_frequency = dto.syncFrequency;
    }
    if (dto.kpiDefinitions !== undefined) twin.kpiDefinitions = dto.kpiDefinitions;
    if (dto.alertRules !== undefined) twin.alertRules = dto.alertRules;
    twin.metadata = {
      ...twin.metadata,
      ...(dto.metadata || {}),
      ...(dto.syncFrequency ? { syncFrequency: dto.syncFrequency } : {}),
      updatedBy: dto.updatedBy,
    };
    const saved = await this.twinRepo.save(twin);
    this.eventEmitter.emit('digital_twin.updated', { twin: saved });
    return saved;
  }

  async deleteDigitalTwin(organizationId: string, twinId: string): Promise<void> {
    const twin = await this.getDigitalTwin(organizationId, twinId);
    twin.metadata = { ...twin.metadata, deletedAt: new Date().toISOString() };
    twin.status = DigitalTwinStatus.ARCHIVED;
    await this.twinRepo.save(twin);
    this.eventEmitter.emit('digital_twin.deleted', { twinId, organizationId });
  }

  async activateDigitalTwin(organizationId: string, twinId: string, userId: string): Promise<DigitalTwinEntity> {
    const twin = await this.getDigitalTwin(organizationId, twinId);
    if (twin.status === DigitalTwinStatus.ACTIVE) {
      throw new BadRequestException('Digital twin is already active');
    }
    twin.status = DigitalTwinStatus.ACTIVE;
    twin.next_sync_at = this.calculateNextSync(twin.sync_frequency);
    twin.metadata = { ...twin.metadata, updatedBy: userId };
    const saved = await this.twinRepo.save(twin);
    this.eventEmitter.emit('digital_twin.activated', { twin: saved });
    return saved;
  }

  async pauseDigitalTwin(organizationId: string, twinId: string, userId: string): Promise<DigitalTwinEntity> {
    const twin = await this.getDigitalTwin(organizationId, twinId);
    twin.status = DigitalTwinStatus.PAUSED;
    twin.metadata = { ...twin.metadata, updatedBy: userId };
    const saved = await this.twinRepo.save(twin);
    this.eventEmitter.emit('digital_twin.paused', { twin: saved });
    return saved;
  }

  // ============================================================
  // Asset Management
  // ============================================================

  async createAsset(dto: CreateAssetDto): Promise<DigitalTwinAssetEntity> {
    const twin = await this.twinRepo.findOne({
      where: { id: dto.digitalTwinId, organization_id: dto.organizationId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    if (dto.parentAssetId) {
      const parent = await this.assetRepo.findOne({ where: { id: dto.parentAssetId, digitalTwinId: dto.digitalTwinId } });
      if (!parent) throw new NotFoundException('Parent asset not found');
    }

    const asset = this.assetRepo.create({
      digitalTwinId: dto.digitalTwinId,
      externalId: dto.externalId,
      name: dto.name,
      type: dto.type,
      status: AssetStatus.ACTIVE,
      criticality: dto.criticality || AssetCriticality.MEDIUM,
      geometry: dto.geometry,
      properties: dto.properties,
      connectivity: dto.connectivity,
      parentAssetId: dto.parentAssetId,
      locationX: dto.locationX,
      locationY: dto.locationY,
      locationZ: dto.locationZ,
      zoneId: dto.zoneId,
      createdBy: dto.createdBy,
    });

    const saved = await this.assetRepo.save(asset);
    this.eventEmitter.emit('digital_twin.asset_created', { asset: saved, twinId: dto.digitalTwinId });
    return saved;
  }

  async getAsset(organizationId: string, twinId: string, assetId: string): Promise<DigitalTwinAssetEntity> {
    if (organizationId) {
      const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
      if (!twin) throw new NotFoundException('Digital twin not found');
    }
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, digitalTwinId: twinId },
      relations: ['childAssets', 'telemetry'],
    });
    if (!asset) throw new NotFoundException('Asset not found');
    return asset;
  }

  async listAssets(
    twinId: string,
    filters: {
      type?: AssetType;
      status?: AssetStatus;
      zoneId?: string;
      parentAssetId?: string;
      page?: number;
      limit?: number;
    } = {},
    organizationId?: string,
  ): Promise<{ items: DigitalTwinAssetEntity[]; total: number }> {
    if (organizationId) {
      const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
      if (!twin) throw new NotFoundException('Digital twin not found');
    }
    const { type, status, zoneId, parentAssetId, page = 1, limit = 50 } = filters;
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || !Number.isSafeInteger(limitNumber) || limitNumber < 1 || limitNumber > 1000) {
      throw new BadRequestException('Asset pagination values are invalid');
    }
    const qb = this.assetRepo
      .createQueryBuilder('asset')
      .where('asset.digitalTwinId = :twinId', { twinId });

    if (type) qb.andWhere('asset.type = :type', { type });
    if (status) qb.andWhere('asset.status = :status', { status });
    if (zoneId) qb.andWhere('asset.zoneId = :zoneId', { zoneId });
    if (parentAssetId) qb.andWhere('asset.parentAssetId = :parentAssetId', { parentAssetId });

    qb.orderBy('asset.createdAt', 'DESC')
      .skip((pageNumber - 1) * limitNumber)
      .take(limitNumber);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateAsset(
    twinId: string,
    assetId: string,
    data: Partial<DigitalTwinAssetEntity>,
    updatedBy: string,
    organizationId?: string,
  ): Promise<DigitalTwinAssetEntity> {
    const asset = await this.getAsset(organizationId || '', twinId, assetId);
    const patch: Partial<DigitalTwinAssetEntity> = {};
    const input = data as Partial<DigitalTwinAssetEntity> & Record<string, any>;
    const fieldAliases: Array<[keyof DigitalTwinAssetEntity, string[]]> = [
      ['name', ['name']],
      ['type', ['type']],
      ['status', ['status']],
      ['criticality', ['criticality']],
      ['geometry', ['geometry']],
      ['properties', ['properties']],
      ['connectivity', ['connectivity']],
      ['currentState', ['currentState', 'current_state']],
      ['zoneId', ['zoneId', 'zone_id']],
      ['locationX', ['locationX', 'location_x']],
      ['locationY', ['locationY', 'location_y']],
      ['locationZ', ['locationZ', 'location_z']],
    ];
    for (const [field, aliases] of fieldAliases) {
      const key = aliases.find((alias) => input[alias] !== undefined);
      if (key) (patch as any)[field] = input[key];
    }
    const parentAssetId = input.parentAssetId ?? input.parent_asset_id;
    if (parentAssetId !== undefined) {
      if (parentAssetId !== null) {
        let parent = await this.assetRepo.findOne({ where: { id: parentAssetId, digitalTwinId: twinId } });
        if (!parent) throw new NotFoundException('Parent asset not found');
        const visited = new Set<string>();
        while (parent) {
          if (parent.id === assetId || visited.has(parent.id)) {
            throw new BadRequestException('Asset hierarchy cannot contain a cycle');
          }
          visited.add(parent.id);
          if (!parent.parentAssetId) break;
          parent = await this.assetRepo.findOne({
            where: { id: parent.parentAssetId, digitalTwinId: twinId },
          });
        }
      }
      patch.parentAssetId = parentAssetId;
    }
    Object.assign(asset, patch, { updatedBy });
    const saved = await this.assetRepo.save(asset);
    this.eventEmitter.emit('digital_twin.asset_updated', { asset: saved });
    return saved;
  }

  async deleteAsset(twinId: string, assetId: string, organizationId?: string): Promise<void> {
    const asset = await this.getAsset(organizationId || '', twinId, assetId);
    asset.deletedAt = new Date();
    asset.status = AssetStatus.DECOMMISSIONED;
    await this.assetRepo.save(asset);
    this.eventEmitter.emit('digital_twin.asset_deleted', { assetId, twinId });
  }

  // ============================================================
  // Simulation Management
  // ============================================================

  async createSimulation(dto: CreateSimulationDto): Promise<DigitalTwinSimulationEntity> {
    const parameters = dto.parameters;
    if (
      !parameters ||
      !Number.isFinite(parameters.startTime) ||
      !Number.isFinite(parameters.endTime) ||
      !Number.isFinite(parameters.timeStep) ||
      parameters.endTime < parameters.startTime ||
      parameters.timeStep <= 0 ||
      (parameters.replications !== undefined &&
        (!Number.isInteger(parameters.replications) || parameters.replications < 1)) ||
      (parameters.confidenceLevel !== undefined &&
        (parameters.confidenceLevel <= 0 || parameters.confidenceLevel >= 1))
    ) {
      throw new BadRequestException('Simulation parameters are invalid');
    }
    const twin = await this.twinRepo.findOne({
      where: { id: dto.digitalTwinId, organization_id: dto.organizationId },
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    const simulation = this.simulationRepo.create({
      digitalTwinId: dto.digitalTwinId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      status: SimulationStatus.PENDING,
      mode: dto.mode || SimulationMode.BATCH,
      parameters: dto.parameters,
      configuration: dto.configuration,
      createdBy: dto.createdBy,
      isTemplate: dto.isTemplate || false,
      templateId: dto.templateId,
      parentSimulationId: dto.parentSimulationId,
      tags: dto.tags || [],
    });

    const saved = await this.simulationRepo.save(simulation);
    this.eventEmitter.emit('digital_twin.simulation_created', { simulation: saved });
    return saved;
  }

  async getSimulation(organizationId: string, twinId: string, simulationId: string): Promise<DigitalTwinSimulationEntity> {
    const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
    if (!twin) throw new NotFoundException('Digital twin not found');
    const simulation = await this.simulationRepo.findOne({
      where: { id: simulationId, digitalTwinId: twinId },
    });
    if (!simulation) throw new NotFoundException('Simulation not found');
    return simulation;
  }

  async listSimulations(
    twinId: string,
    filters: {
      type?: SimulationType;
      status?: SimulationStatus;
      isTemplate?: boolean;
      page?: number;
      limit?: number;
    } = {},
    organizationId?: string,
  ): Promise<{ items: DigitalTwinSimulationEntity[]; total: number }> {
    if (organizationId) {
      const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
      if (!twin) throw new NotFoundException('Digital twin not found');
    }
    const { type, status, isTemplate, page = 1, limit = 20 } = filters;
    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || !Number.isSafeInteger(limitNumber) || limitNumber < 1 || limitNumber > 1000) {
      throw new BadRequestException('Simulation pagination values are invalid');
    }
    const qb = this.simulationRepo
      .createQueryBuilder('sim')
      .where('sim.digitalTwinId = :twinId', { twinId });

    if (type) qb.andWhere('sim.type = :type', { type });
    if (status) qb.andWhere('sim.status = :status', { status });
    if (isTemplate !== undefined) qb.andWhere('sim.isTemplate = :isTemplate', { isTemplate });

    qb.orderBy('sim.createdAt', 'DESC')
      .skip((pageNumber - 1) * limitNumber)
      .take(limitNumber);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async runSimulation(organizationId: string, twinId: string, simulationId: string, userId: string): Promise<DigitalTwinSimulationEntity> {
    const simulation = await this.getSimulation(organizationId, twinId, simulationId);
    const queued = await this.simulationRepo.update(
      {
        id: simulationId,
        digitalTwinId: twinId,
        status: In([
          SimulationStatus.PENDING,
          SimulationStatus.FAILED,
          SimulationStatus.CANCELLED,
          SimulationStatus.COMPLETED,
        ]),
      },
      {
        status: SimulationStatus.QUEUED,
        progressPercent: 0,
        currentStep: 0,
        totalSteps: null,
        startedAt: null,
        completedAt: null,
        executionTimeSeconds: null,
        errorMessage: null,
        results: null,
        updatedBy: userId,
      } as any,
    );
    if (!queued.affected) {
      throw new BadRequestException(`Simulation cannot run from status ${simulation.status}`);
    }
    const queuedSimulation = await this.getSimulation(organizationId, twinId, simulationId);

    // Queue simulation job (in production, this would go to a job queue like BullMQ)
    void this.executeSimulationAsync(queuedSimulation.id, userId).catch((error) => {
      this.logger.error(`Simulation ${queuedSimulation.id} worker failed:`, error);
    });

    return queuedSimulation;
  }

  private async executeSimulationAsync(simulationId: string, userId: string): Promise<void> {
    const startedAt = new Date();
    const started = await this.simulationRepo.update(
      { id: simulationId, status: SimulationStatus.QUEUED },
      { status: SimulationStatus.RUNNING, startedAt, updatedBy: userId },
    );
    if (!started.affected) return;
    const simulation = await this.simulationRepo.findOne({ where: { id: simulationId } });
    if (!simulation) return;

    try {
      const results = await this.executeSimulation(simulation);

      const latest = await this.simulationRepo.findOne({ where: { id: simulationId } });
      if (!latest || latest.status !== SimulationStatus.RUNNING) return;
      Object.assign(simulation, latest);

      const completedAt = new Date();
      const executionTimeSeconds = Math.floor((completedAt.getTime() - startedAt.getTime()) / 1000);
      simulation.executionTimeSeconds = executionTimeSeconds;
      simulation.progressPercent = 100;
      simulation.results = results;
      const completed = await this.simulationRepo.update(
        { id: simulationId, status: SimulationStatus.RUNNING },
        {
          status: SimulationStatus.COMPLETED,
          completedAt,
          executionTimeSeconds,
          progressPercent: 100,
          results: simulation.results,
          updatedBy: userId,
        },
      );
      if (!completed.affected) return;
    } catch (error) {
      const failed = await this.simulationRepo.update(
        { id: simulationId, status: SimulationStatus.RUNNING },
        {
          status: SimulationStatus.FAILED,
          errorMessage: error instanceof Error ? error.message : String(error),
          completedAt: new Date(),
          updatedBy: userId,
        },
      );
      this.logger.error(`Simulation ${simulationId} failed:`, error);
      if (failed.affected) {
        const failedSimulation = await this.simulationRepo.findOne({ where: { id: simulationId } });
        if (failedSimulation?.status === SimulationStatus.FAILED) {
          this.eventEmitter.emit('digital_twin.simulation_failed', { simulation: failedSimulation });
        }
      }
      return;
    }

    const completedSimulation = await this.simulationRepo.findOne({ where: { id: simulationId } });
    if (completedSimulation?.status === SimulationStatus.COMPLETED) {
      this.eventEmitter.emit('digital_twin.simulation_completed', { simulation: completedSimulation });
    }
  }

  private async executeSimulation(_simulation: DigitalTwinSimulationEntity): Promise<SimulationResults> {
    throw new Error('No digital twin simulation engine adapter is configured');
  }

  async cancelSimulation(organizationId: string, twinId: string, simulationId: string): Promise<DigitalTwinSimulationEntity> {
    const simulation = await this.getSimulation(organizationId, twinId, simulationId);

    if (simulation.status === SimulationStatus.COMPLETED ||
        simulation.status === SimulationStatus.FAILED ||
        simulation.status === SimulationStatus.CANCELLED) {
      throw new BadRequestException('Cannot cancel simulation in terminal state');
    }

    const cancelledAt = new Date();
    const result = await this.simulationRepo.update(
      { id: simulationId, digitalTwinId: twinId, status: In([
        SimulationStatus.PENDING,
        SimulationStatus.QUEUED,
        SimulationStatus.RUNNING,
        SimulationStatus.PAUSED,
        SimulationStatus.VALIDATING,
      ]) },
      { status: SimulationStatus.CANCELLED, completedAt: cancelledAt },
    );
    if (!result.affected) throw new BadRequestException('Cannot cancel simulation in terminal state');
    const cancelled = await this.simulationRepo.findOne({ where: { id: simulationId, digitalTwinId: twinId } });
    if (!cancelled) throw new NotFoundException('Simulation not found');
    this.eventEmitter.emit('digital_twin.simulation_cancelled', { simulation: cancelled });
    return cancelled;
  }

  // ============================================================
  // Telemetry Ingestion & Querying
  // ============================================================

  async ingestTelemetry(dto: IngestTelemetryDto): Promise<DigitalTwinTelemetryEntity> {
    this.validateTelemetryInput(dto);
    await this.assertTwinOrganization(dto.digitalTwinId, dto.organizationId);
    const asset = await this.assetRepo.findOne({
      where: { id: dto.assetId, digitalTwinId: dto.digitalTwinId },
    });
    if (!asset) throw new NotFoundException('Asset not found');

    const telemetry = this.telemetryRepo.create({
      digitalTwinId: dto.digitalTwinId,
      assetId: dto.assetId,
      metricName: dto.metricName.trim(),
      metricValue: dto.metricValue,
      metricValueText: dto.metricValueText,
      metricValueJson: dto.metricValueJson,
      dataType: this.resolveTelemetryDataType(dto),
      unitOfMeasure: dto.unitOfMeasure,
      quality: dto.quality || TelemetryQuality.GOOD,
      metadata: dto.metadata,
      timestamp: dto.timestamp,
      receivedAt: new Date(),
    });

    const saved = await this.telemetryRepo.save(telemetry);

    // Update asset last telemetry
    asset.lastTelemetryAt = dto.timestamp;
    asset.telemetryCount += 1;
    asset.currentState = asset.currentState || {};
    asset.currentState[dto.metricName.trim()] = dto.metricValue ?? dto.metricValueText ?? dto.metricValueJson;
    await this.assetRepo.save(asset);

    // Check for anomalies
    await this.checkAnomalies(saved, asset);

    this.eventEmitter.emit('digital_twin.telemetry_ingested', { telemetry: saved });
    return saved;
  }

  private validateTelemetryInput(dto: IngestTelemetryDto): void {
    if (!dto.digitalTwinId || !dto.assetId || !dto.metricName?.trim()) {
      throw new BadRequestException('Digital twin, asset, and metric name are required');
    }
    if (!Number.isFinite(dto.timestamp?.getTime())) {
      throw new BadRequestException('Telemetry timestamp must be a valid date');
    }
    if (dto.metricValue !== undefined && !Number.isFinite(dto.metricValue)) {
      throw new BadRequestException('Numeric telemetry values must be finite numbers');
    }
    if (dto.metricValue === undefined && dto.metricValueText === undefined && dto.metricValueJson === undefined) {
      throw new BadRequestException('Telemetry must include a metric value');
    }
    if (dto.dataType && !Object.values(TelemetryDataType).includes(dto.dataType)) {
      throw new BadRequestException('Telemetry data type is invalid');
    }
    if (dto.quality && !Object.values(TelemetryQuality).includes(dto.quality)) {
      throw new BadRequestException('Telemetry quality is invalid');
    }
    const dataType = this.resolveTelemetryDataType(dto);
    if (dataType === TelemetryDataType.NUMERIC && dto.metricValue === undefined) {
      throw new BadRequestException('Numeric telemetry requires metricValue');
    }
    if (dataType === TelemetryDataType.STRING && dto.metricValueText === undefined) {
      throw new BadRequestException('String telemetry requires metricValueText');
    }
    if ([TelemetryDataType.BOOLEAN, TelemetryDataType.JSON, TelemetryDataType.ARRAY, TelemetryDataType.GEOPOINT].includes(dataType) &&
        dto.metricValueJson === undefined) {
      throw new BadRequestException(`${dataType} telemetry requires metricValueJson`);
    }
  }

  private resolveTelemetryDataType(dto: IngestTelemetryDto): TelemetryDataType {
    if (dto.dataType) return dto.dataType;
    if (dto.metricValueJson !== undefined) {
      return Array.isArray(dto.metricValueJson) ? TelemetryDataType.ARRAY : TelemetryDataType.JSON;
    }
    if (dto.metricValueText !== undefined) return TelemetryDataType.STRING;
    return TelemetryDataType.NUMERIC;
  }

  async ingestTelemetryBatch(dtOS: IngestTelemetryDto[]): Promise<DigitalTwinTelemetryEntity[]> {
    if (dtOS.length === 0) return [];
    if (dtOS.length > 5000) throw new BadRequestException('Telemetry batch cannot exceed 5000 items');
    for (const dto of dtOS) this.validateTelemetryInput(dto);

    const organizationIds = new Set(dtOS.map((dto) => dto.organizationId).filter(Boolean));
    if (organizationIds.size > 1) {
      throw new BadRequestException('A telemetry batch can only target one organization');
    }
    const organizationId = [...organizationIds][0];
    if (organizationId) {
      const twinIds = [...new Set(dtOS.map((dto) => dto.digitalTwinId))];
      const twins = await this.twinRepo.find({ where: { id: In(twinIds) } });
      const twinsById = new Map(twins.map((twin) => [twin.id, twin]));
      for (const twinId of twinIds) {
        if (twinsById.get(twinId)?.organization_id !== organizationId) {
          throw new NotFoundException(`Digital twin ${twinId} not found`);
        }
      }
    }

    const assetIds = [...new Set(dtOS.map((dto) => dto.assetId))];
    const assets = await this.assetRepo.find({ where: { id: In(assetIds) } });
    const assetById = new Map(assets.map((asset) => [asset.id, asset]));
    for (const dto of dtOS) {
      const asset = assetById.get(dto.assetId);
      if (!asset || asset.digitalTwinId !== dto.digitalTwinId) {
        throw new NotFoundException(`Asset ${dto.assetId} not found in digital twin ${dto.digitalTwinId}`);
      }
    }

    const telemetryEntities = dtOS.map(dto => {
      const telemetry = this.telemetryRepo.create({
        digitalTwinId: dto.digitalTwinId,
        assetId: dto.assetId,
        metricName: dto.metricName.trim(),
        metricValue: dto.metricValue,
        metricValueText: dto.metricValueText,
        metricValueJson: dto.metricValueJson,
        dataType: this.resolveTelemetryDataType(dto),
        unitOfMeasure: dto.unitOfMeasure,
        quality: dto.quality || TelemetryQuality.GOOD,
        metadata: dto.metadata,
        timestamp: dto.timestamp,
        receivedAt: new Date(),
      });
      return telemetry;
    });

    const saved = await this.telemetryRepo.save(telemetryEntities);

    const assetUpdates = new Map<string, DigitalTwinAssetEntity>();
    for (const dto of dtOS) {
      const asset = assetById.get(dto.assetId)!;
      const existing = assetUpdates.get(asset.id) || asset;
      if (!existing.lastTelemetryAt || dto.timestamp > existing.lastTelemetryAt) {
        existing.lastTelemetryAt = dto.timestamp;
      }
      existing.telemetryCount = Number(existing.telemetryCount || 0) + 1;
      existing.currentState = {
        ...(existing.currentState || {}),
        [dto.metricName.trim()]: dto.metricValue ?? dto.metricValueText ?? dto.metricValueJson,
      };
      assetUpdates.set(asset.id, existing);
    }
    await this.assetRepo.save([...assetUpdates.values()]);

    for (let i = 0; i < saved.length; i++) {
      await this.checkAnomalies(saved[i], assetById.get(saved[i].assetId)!);
    }

    this.eventEmitter.emit('digital_twin.telemetry_batch_ingested', { count: saved.length });
    return saved;
  }

  async queryTelemetry(
    twinId: string,
    filters: {
      assetIds?: string[];
      metricNames?: string[];
      from: Date;
      to: Date;
      quality?: TelemetryQuality;
      limit?: number;
      offset?: number;
      order?: 'ASC' | 'DESC';
    },
    organizationId?: string,
  ): Promise<DigitalTwinTelemetryEntity[]> {
    await this.assertTwinOrganization(twinId, organizationId);
    const { assetIds, metricNames, from, to, quality, limit = 1000, offset = 0, order = 'DESC' } = filters;
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
      throw new BadRequestException('Telemetry time range is invalid');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000 || !Number.isInteger(offset) || offset < 0) {
      throw new BadRequestException('Telemetry pagination values are invalid');
    }

    const qb = this.telemetryRepo
      .createQueryBuilder('tel')
      .where('tel.digitalTwinId = :twinId', { twinId })
      .andWhere('tel.timestamp BETWEEN :from AND :to', { from, to });

    if (assetIds?.length) qb.andWhere('tel.assetId IN (:...assetIds)', { assetIds });
    if (metricNames?.length) qb.andWhere('tel.metricName IN (:...metricNames)', { metricNames });
    if (quality) qb.andWhere('tel.quality = :quality', { quality });

    qb.orderBy('tel.timestamp', order)
      .skip(offset)
      .take(limit);

    return qb.getMany();
  }

  async getLatestTelemetry(
    twinId: string,
    assetIds?: string[],
    metricNames?: string[],
    organizationId?: string,
  ): Promise<DigitalTwinTelemetryEntity[]> {
    await this.assertTwinOrganization(twinId, organizationId);
    const qb = this.telemetryRepo
      .createQueryBuilder('tel')
      .where('tel.digitalTwinId = :twinId', { twinId });

    if (assetIds?.length) qb.andWhere('tel.assetId IN (:...assetIds)', { assetIds });
    if (metricNames?.length) qb.andWhere('tel.metricName IN (:...metricNames)', { metricNames });

    // Get latest per asset/metric combination
    qb.select('DISTINCT ON (tel.assetId, tel.metricName) tel')
      .orderBy('tel.assetId')
      .addOrderBy('tel.metricName')
      .addOrderBy('tel.timestamp', 'DESC');

    return qb.getMany();
  }

  async getTelemetryAggregates(
    twinId: string,
    assetId: string,
    metricName: string,
    windowType: '1m' | '5m' | '15m' | '1h' | '1d',
    from: Date,
    to: Date,
    organizationId?: string,
  ): Promise<DigitalTwinTelemetryAggregateEntity[]> {
    await this.assertTwinOrganization(twinId, organizationId);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
      throw new BadRequestException('Telemetry aggregate time range is invalid');
    }
    return this.aggregateRepo.find({
      where: {
        digitalTwinId: twinId,
        assetId,
        metricName,
        windowType,
        windowStart: MoreThanOrEqual(from),
        windowEnd: LessThanOrEqual(to),
      },
      order: { windowStart: 'ASC' },
    });
  }

  // ============================================================
  // Anomaly Detection
  // ============================================================

  private async checkAnomalies(
    telemetry: DigitalTwinTelemetryEntity,
    asset: DigitalTwinAssetEntity,
  ): Promise<void> {
    if (!asset.properties?.operatingParameters) return;

    const params = asset.properties.operatingParameters[telemetry.metricName];
    if (!params) return;

    const value = telemetry.metricValue;
    if (value === null || value === undefined) return;

    let isAnomaly = false;
    let anomalyScore = 0;
    const details: Record<string, any> = {};

    if (value < params.min) {
      isAnomaly = true;
      anomalyScore = Math.max(0, Math.min(1, (params.min - value) / Math.max(Math.abs(params.min), Number.EPSILON)));
      details.type = 'below_minimum';
      details.threshold = params.min;
    } else if (value > params.max) {
      isAnomaly = true;
      anomalyScore = Math.max(0, Math.min(1, (value - params.max) / Math.max(Math.abs(params.max), Number.EPSILON)));
      details.type = 'above_maximum';
      details.threshold = params.max;
    }

    if (isAnomaly) {
      telemetry.isAnomaly = true;
      telemetry.anomalyScore = anomalyScore;
      telemetry.anomalyDetails = details;
      await this.telemetryRepo.save(telemetry);

      this.eventEmitter.emit('digital_twin.anomaly_detected', {
        telemetry,
        asset,
        severity: anomalyScore > 0.5 ? 'critical' : 'warning',
      });
    }
  }

  // ============================================================
  // Sync & Scheduling
  // ============================================================

  @Cron('*/30 * * * * *')
  async syncDueTwins(): Promise<void> {
    const now = new Date();
    const twins = await this.twinRepo.find({
      where: { status: DigitalTwinStatus.ACTIVE, next_sync_at: LessThanOrEqual(now) },
    });

    for (const twin of twins) {
      try {
        await this.syncTwin(twin.id);
      } catch (error) {
        this.logger.error(`Failed to sync twin ${twin.id}:`, error);
      }
    }
  }

  async syncTwin(twinId: string, organizationId?: string): Promise<{ synced: number; errors: string[] }> {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, ...(organizationId ? { organization_id: organizationId } : {}) },
      relations: ['assets'],
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    const errors: string[] = [];
    let synced = 0;

    for (const asset of twin.assets) {
      if (!asset.connectivity) continue;

      try {
        await this.syncAsset(asset);
        synced++;
      } catch (error) {
        errors.push(`Asset ${asset.id}: ${error.message}`);
      }
    }

    const lastSyncAt = new Date();
    twin.last_sync_at = lastSyncAt;
    twin.next_sync_at = this.calculateNextSync(twin.sync_frequency);
    twin.sync_status = errors.length === 0 ? 'success' : 'partial';
    twin.sync_error = errors.length > 0 ? errors.join('; ') : null;
    await this.twinRepo.save(twin);

    this.eventEmitter.emit('digital_twin.synced', { twinId, synced, errors });
    return { synced, errors };
  }

  private async syncAsset(asset: DigitalTwinAssetEntity): Promise<void> {
    if (!asset.connectivity) return;
    throw new Error(
      `No polling adapter is configured for ${asset.connectivity.protocol}; ingest device telemetry through the IoT integration`,
    );
  }

  private calculateNextSync(frequency: SyncFrequency): Date | null {
    const now = new Date();
    switch (frequency) {
      case SyncFrequency.REAL_TIME:
      case SyncFrequency.NEAR_REAL_TIME:
        return new Date(now.getTime() + 30000); // 30 seconds
      case SyncFrequency.HOURLY:
        return new Date(now.getTime() + 3600000);
      case SyncFrequency.DAILY:
        return new Date(now.getTime() + 86400000);
      case SyncFrequency.WEEKLY:
        return new Date(now.getTime() + 604800000);
      case SyncFrequency.ON_DEMAND:
        return null;
      default:
        return new Date(now.getTime() + 86400000); // Default to daily
    }
  }

  // ============================================================
  // KPI & Analytics
  // ============================================================

  async calculateKPIs(
    twinId: string,
    timeRange?: { from: Date; to: Date },
    organizationId?: string,
  ): Promise<Record<string, any>> {
    await this.assertTwinOrganization(twinId, organizationId);
    const twin = await this.twinRepo.findOne({ where: { id: twinId } });
    const kpiDefinitions = twin?.kpiDefinitions as Array<{
      id?: string;
      name: string;
      unit?: string;
      target?: number;
      metricName?: string;
      metric_name?: string;
      aggregation?: 'avg' | 'mean' | 'sum' | 'min' | 'max' | 'count' | 'last';
      lowerIsBetter?: boolean;
    }> | undefined;
    if (!kpiDefinitions?.length) return {};

    const results: Record<string, any> = {};
    const from = timeRange?.from || new Date(Date.now() - 86400000); // Last 24h
    const to = timeRange?.to || new Date();
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
      throw new BadRequestException('KPI time range is invalid');
    }

    for (const kpi of kpiDefinitions) {
      try {
        const resultKey = kpi.id || kpi.name;
        const metricName = kpi.metricName || kpi.metric_name;
        if (!metricName) {
          results[resultKey] = {
            name: kpi.name,
            value: null,
            unit: kpi.unit,
            target: kpi.target,
            status: 'unavailable',
            error: 'KPI definition requires metricName to read telemetry',
          };
          continue;
        }

        const aggregate = await this.telemetryRepo
          .createQueryBuilder('tel')
          .select('COUNT(tel.metricValue)', 'count')
          .addSelect('AVG(tel.metricValue)', 'average')
          .addSelect('SUM(tel.metricValue)', 'total')
          .addSelect('MIN(tel.metricValue)', 'minimum')
          .addSelect('MAX(tel.metricValue)', 'maximum')
          .where('tel.digitalTwinId = :twinId', { twinId })
          .andWhere('tel.metricName = :metricName', { metricName })
          .andWhere('tel.timestamp BETWEEN :from AND :to', { from, to })
          .andWhere('tel.quality = :quality', { quality: TelemetryQuality.GOOD })
          .getRawOne();
        const count = Number(aggregate?.count || 0);
        if (count === 0) {
          results[resultKey] = {
            name: kpi.name,
            value: null,
            unit: kpi.unit,
            target: kpi.target,
            status: 'unavailable',
            error: 'No numeric telemetry is available for this metric in the selected range',
          };
          continue;
        }

        const first = await this.telemetryRepo.findOne({
          where: {
            digitalTwinId: twinId,
            metricName,
            quality: TelemetryQuality.GOOD,
            metricValue: Not(IsNull()),
            timestamp: Between(from, to),
          },
          order: { timestamp: 'ASC' },
        });
        const last = await this.telemetryRepo.findOne({
          where: {
            digitalTwinId: twinId,
            metricName,
            quality: TelemetryQuality.GOOD,
            metricValue: Not(IsNull()),
            timestamp: Between(from, to),
          },
          order: { timestamp: 'DESC' },
        });
        const aggregation = kpi.aggregation || 'avg';
        const values: Record<string, number> = {
          avg: Number(aggregate.average),
          mean: Number(aggregate.average),
          sum: Number(aggregate.total),
          min: Number(aggregate.minimum),
          max: Number(aggregate.maximum),
          count,
          last: Number(last?.metricValue),
        };
        const value = values[aggregation];
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          results[resultKey] = {
            name: kpi.name,
            value: null,
            unit: kpi.unit,
            target: kpi.target,
            status: 'unavailable',
            error: `Unsupported KPI aggregation: ${aggregation}`,
          };
          continue;
        }
        let status: 'good' | 'warning' | 'critical' | 'unavailable' = 'good';
        if (kpi.target !== undefined) {
          if (kpi.lowerIsBetter) {
            status = value <= kpi.target ? 'good' : value <= kpi.target * 1.1 ? 'warning' : 'critical';
          } else {
            status = value >= kpi.target ? 'good' : value >= kpi.target * 0.9 ? 'warning' : 'critical';
          }
        }
        const firstValue = Number(first?.metricValue);
        const lastValue = Number(last?.metricValue);
        results[resultKey] = {
          name: kpi.name,
          value,
          unit: kpi.unit,
          target: kpi.target,
          sampleCount: count,
          status,
          trend: lastValue > firstValue ? 'up' : lastValue < firstValue ? 'down' : 'stable',
        };
      } catch (error) {
        results[kpi.id || kpi.name] = {
          name: kpi.name,
          value: null,
          status: 'unavailable',
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }

    return results;
  }

  async getTwinOverview(twinId: string, organizationId: string): Promise<{
    twin: DigitalTwinEntity;
    assetCount: number;
    assetStatusCounts: Record<AssetStatus, number>;
    simulationCount: number;
    activeSimulations: number;
    telemetryRate: number;
    anomalyCount: number;
    kpis: Record<string, any>;
  }> {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, organization_id: organizationId },
      relations: ['assets', 'simulations', 'child_twins'],
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    const [assetCount, simulations, telemetryRate, anomalyCount] = await Promise.all([
      this.assetRepo.count({ where: { digitalTwinId: twinId } }),
      this.simulationRepo.find({ where: { digitalTwinId: twinId } }),
      this.getTelemetryRate(twinId),
      this.getAnomalyCount(twinId),
    ]);

    const assetStatusCounts = await this.assetRepo
      .createQueryBuilder('asset')
      .select('asset.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('asset.digitalTwinId = :twinId', { twinId })
      .groupBy('asset.status')
      .getRawMany();

    const statusMap: Record<AssetStatus, number> = {
      [AssetStatus.ACTIVE]: 0,
      [AssetStatus.INACTIVE]: 0,
      [AssetStatus.MAINTENANCE]: 0,
      [AssetStatus.FAULT]: 0,
      [AssetStatus.DECOMMISSIONED]: 0,
      [AssetStatus.COMMISSIONING]: 0,
      [AssetStatus.TESTING]: 0,
    };

    for (const row of assetStatusCounts) {
      statusMap[row.status as AssetStatus] = parseInt(row.count, 10);
    }

    const kpis = await this.calculateKPIs(twinId);

    return {
      twin,
      assetCount,
      assetStatusCounts: statusMap,
      simulationCount: simulations.length,
      activeSimulations: simulations.filter(s => s.status === SimulationStatus.RUNNING).length,
      telemetryRate,
      anomalyCount,
      kpis,
    };
  }

  private async getTelemetryRate(twinId: string): Promise<number> {
    const oneMinuteAgo = new Date(Date.now() - 60000);
    const count = await this.telemetryRepo
      .createQueryBuilder('tel')
      .where('tel.digitalTwinId = :twinId', { twinId })
      .andWhere('tel.receivedAt >= :since', { since: oneMinuteAgo })
      .getCount();
    return count;
  }

  private async getAnomalyCount(twinId: string): Promise<number> {
    const oneHourAgo = new Date(Date.now() - 3600000);
    return this.telemetryRepo
      .createQueryBuilder('tel')
      .where('tel.digitalTwinId = :twinId', { twinId })
      .andWhere('tel.isAnomaly = true')
      .andWhere('tel.timestamp >= :since', { since: oneHourAgo })
      .getCount();
  }

  private async assertTwinOrganization(twinId: string, organizationId?: string): Promise<void> {
    if (!organizationId) return;
    const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
    if (!twin) throw new NotFoundException('Digital twin not found');
  }

  // ============================================================
  // Templates
  // ============================================================

  async getTemplates(type?: DigitalTwinType): Promise<DigitalTwinEntity[]> {
    const qb = this.twinRepo
      .createQueryBuilder('twin')
      .where('twin.isTemplate = true');

    if (type) qb.andWhere('twin.twin_type = :type', { type });

    return qb.getMany();
  }

  async createFromTemplate(
    templateId: string,
    organizationId: string,
    name: string,
    createdBy: string,
    overrides?: Partial<CreateDigitalTwinDto>,
  ): Promise<DigitalTwinEntity> {
    const template = await this.twinRepo.findOne({ where: { id: templateId, isTemplate: true } });
    if (!template) throw new NotFoundException('Template not found');

    return this.createDigitalTwin({
      ...overrides,
      organizationId,
      name,
      type: template.twin_type,
      configuration: overrides?.configuration ?? template.topology,
      metadata: overrides?.metadata ?? template.metadata,
      syncFrequency: overrides?.syncFrequency ?? template.sync_frequency,
      createdBy,
      isTemplate: false,
      templateId: template.id,
    });
  }

  // ============================================================
  // Hierarchy & Relationships
  // ============================================================

  async getTwinHierarchy(twinId: string, organizationId?: string): Promise<DigitalTwinEntity> {
    const twin = await this.twinRepo.findOne({
      where: { id: twinId, ...(organizationId ? { organization_id: organizationId } : {}) },
      relations: ['child_twins', 'parent_twin', 'assets'],
    });
    if (!twin) throw new NotFoundException('Digital twin not found');

    // Recursively load children
    for (const child of twin.child_twins || []) {
      child.child_twins = await this.getTwinHierarchy(child.id, organizationId).then(t => t.child_twins);
    }

    return twin;
  }

  async getAssetHierarchy(
    twinId: string,
    rootAssetId?: string,
    organizationId?: string,
  ): Promise<DigitalTwinAssetEntity[]> {
    if (organizationId) {
      const twin = await this.twinRepo.findOne({ where: { id: twinId, organization_id: organizationId } });
      if (!twin) throw new NotFoundException('Digital twin not found');
    }
    const roots = rootAssetId
      ? [await this.assetRepo.findOne({ where: { id: rootAssetId, digitalTwinId: twinId } })].filter(Boolean)
      : await this.assetRepo.find({
          where: { digitalTwinId: twinId, parentAssetId: null },
        });

    const buildTree = async (asset: DigitalTwinAssetEntity): Promise<DigitalTwinAssetEntity> => {
      const children = await this.assetRepo.find({ where: { digitalTwinId: twinId, parentAssetId: asset.id } });
      asset.childAssets = await Promise.all(children.map(buildTree));
      return asset;
    };

    return Promise.all(roots.map(buildTree));
  }
}
