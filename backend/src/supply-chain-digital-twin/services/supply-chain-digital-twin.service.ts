import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not, DeepPartial, FindOptionsWhere, FindOptionsOrder } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  DigitalTwin,
  DigitalTwinStatus,
  DigitalTwinType,
  SimulationRun,
  SimulationStatus,
  TwinEntity,
  TwinRelationship,
  OptimizationScenario,
  OptimizationResult,
} from '../entities';

@Injectable()
export class SupplyChainDigitalTwinService {
  private readonly logger = new Logger(SupplyChainDigitalTwinService.name);

  constructor(
    @InjectRepository(DigitalTwin)
    private readonly digitalTwinRepo: Repository<DigitalTwin>,
    @InjectRepository(SimulationRun)
    private readonly simulationRunRepo: Repository<SimulationRun>,
    @InjectRepository(TwinEntity)
    private readonly twinEntityRepo: Repository<TwinEntity>,
    @InjectRepository(TwinRelationship)
    private readonly twinRelationshipRepo: Repository<TwinRelationship>,
    @InjectRepository(OptimizationScenario)
    private readonly optimizationScenarioRepo: Repository<OptimizationScenario>,
    @InjectRepository(OptimizationResult)
    private readonly optimizationResultRepo: Repository<OptimizationResult>,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  // ============================================================
  // Digital Twin Management
  // ============================================================

  async createDigitalTwin(
    organizationId: string,
    createdBy: string,
    data: Partial<DigitalTwin>,
  ): Promise<DigitalTwin> {
    const twin = this.digitalTwinRepo.create({
      ...data,
      organizationId,
      createdBy,
      status: data.status || DigitalTwinStatus.DRAFT,
    });
    return this.digitalTwinRepo.save(twin);
  }

  async findDigitalTwin(id: string, organizationId: string): Promise<DigitalTwin> {
    const twin = await this.digitalTwinRepo.findOne({
      where: { id, organizationId },
    });
    if (!twin) {
      throw new NotFoundException(`Digital twin ${id} not found`);
    }
    return twin;
  }

  async listDigitalTwins(
    organizationId: string,
    filters: { status?: DigitalTwinStatus; type?: DigitalTwinType; page?: number; limit?: number } = {},
  ): Promise<{ data: DigitalTwin[]; total: number }> {
    const query = this.digitalTwinRepo.createQueryBuilder('twin')
      .where('twin.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('twin.status = :status', { status: filters.status });
    }
    if (filters.type) {
      query.andWhere('twin.type = :type', { type: filters.type });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('twin.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateDigitalTwin(
    id: string,
    organizationId: string,
    data: Partial<DigitalTwin>,
  ): Promise<DigitalTwin> {
    const twin = await this.findDigitalTwin(id, organizationId);
    Object.assign(twin, data);
    return this.digitalTwinRepo.save(twin);
  }

  async deleteDigitalTwin(id: string, organizationId: string): Promise<void> {
    const twin = await this.findDigitalTwin(id, organizationId);
    twin.status = DigitalTwinStatus.ARCHIVED;
    await this.digitalTwinRepo.save(twin);
  }

  // ============================================================
  // Twin Entities
  // ============================================================

  async createTwinEntity(
    twinId: string,
    organizationId: string,
    data: Partial<TwinEntity>,
  ): Promise<TwinEntity> {
    const twin = await this.findDigitalTwin(twinId, organizationId);
    const entity = this.twinEntityRepo.create({
      ...data,
      twinId,
      organizationId,
    });
    return this.twinEntityRepo.save(entity);
  }

  async findTwinEntity(id: string, organizationId: string): Promise<TwinEntity> {
    const entity = await this.twinEntityRepo.findOne({
      where: { id },
      relations: ['twin'],
    });
    if (!entity || entity.twin.organizationId !== organizationId) {
      throw new NotFoundException(`Twin entity ${id} not found`);
    }
    return entity;
  }

  async listTwinEntities(
    twinId: string,
    organizationId: string,
    filters: { entityType?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: TwinEntity[]; total: number }> {
    const query = this.twinEntityRepo.createQueryBuilder('entity')
      .where('entity.twinId = :twinId', { twinId });

    if (filters.entityType) {
      query.andWhere('entity.entityType = :entityType', { entityType: filters.entityType });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('entity.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Twin Relationships
  // ============================================================

  async createTwinRelationship(
    twinId: string,
    organizationId: string,
    data: Partial<TwinRelationship>,
  ): Promise<TwinRelationship> {
    const twin = await this.findDigitalTwin(twinId, organizationId);
    const relationship = this.twinRelationshipRepo.create({
      ...data,
      twinId,
      organizationId,
    });
    return this.twinRelationshipRepo.save(relationship);
  }

  // ============================================================
  // Simulation Runs
  // ============================================================

  async createSimulationRun(
    twinId: string,
    organizationId: string,
    createdBy: string,
    data: Partial<SimulationRun>,
  ): Promise<SimulationRun> {
    const twin = await this.findDigitalTwin(twinId, organizationId);
    const run = this.simulationRunRepo.create({
      ...data,
      twinId,
      organizationId,
      createdBy,
      status: SimulationStatus.PENDING,
    });
    return this.simulationRunRepo.save(run);
  }

  async findSimulationRun(id: string, organizationId: string): Promise<SimulationRun> {
    const run = await this.simulationRunRepo.findOne({
      where: { id },
      relations: ['twin'],
    });
    if (!run || run.twin.organizationId !== organizationId) {
      throw new NotFoundException(`Simulation run ${id} not found`);
    }
    return run;
  }

  async listSimulationRuns(
    twinId: string,
    organizationId: string,
    filters: { status?: SimulationStatus; page?: number; limit?: number } = {},
  ): Promise<{ data: SimulationRun[]; total: number }> {
    const query = this.simulationRunRepo.createQueryBuilder('run')
      .where('run.twinId = :twinId', { twinId });

    if (filters.status) {
      query.andWhere('run.status = :status', { status: filters.status });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('run.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateSimulationRunStatus(
    id: string,
    organizationId: string,
    status: SimulationStatus,
    results?: any,
  ): Promise<SimulationRun> {
    const run = await this.findSimulationRun(id, organizationId);
    run.status = status;
    if (results) {
      run.results = results;
    }
    if (status === SimulationStatus.RUNNING && !run.startedAt) {
      run.startedAt = new Date();
    }
    if (status === SimulationStatus.COMPLETED || status === SimulationStatus.FAILED) {
      run.completedAt = new Date();
    }
    return this.simulationRunRepo.save(run);
  }

  // ============================================================
  // Optimization Scenarios
  // ============================================================

  async createOptimizationScenario(
    twinId: string,
    organizationId: string,
    createdBy: string,
    data: Partial<OptimizationScenario>,
  ): Promise<OptimizationScenario> {
    const twin = await this.findDigitalTwin(twinId, organizationId);
    const scenario = this.optimizationScenarioRepo.create({
      ...data,
      twinId,
      organizationId,
      createdBy,
    });
    return this.optimizationScenarioRepo.save(scenario);
  }

  async findOptimizationScenario(id: string, organizationId: string): Promise<OptimizationScenario> {
    const scenario = await this.optimizationScenarioRepo.findOne({
      where: { id },
      relations: ['twin'],
    });
    if (!scenario || scenario.twin.organizationId !== organizationId) {
      throw new NotFoundException(`Optimization scenario ${id} not found`);
    }
    return scenario;
  }

  async listOptimizationScenarios(
    twinId: string,
    organizationId: string,
    filters: { page?: number; limit?: number } = {},
  ): Promise<{ data: OptimizationScenario[]; total: number }> {
    const query = this.optimizationScenarioRepo.createQueryBuilder('scenario')
      .where('scenario.twinId = :twinId', { twinId });

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('scenario.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Optimization Results
  // ============================================================

  async createOptimizationResult(
    scenarioId: string,
    organizationId: string,
    data: Partial<OptimizationResult>,
  ): Promise<OptimizationResult> {
    const scenario = await this.findOptimizationScenario(scenarioId, organizationId);
    const result = this.optimizationResultRepo.create({
      ...data,
      scenarioId,
      organizationId,
    });
    return this.optimizationResultRepo.save(result);
  }

  // ============================================================
  // Scheduled Jobs
  // ============================================================

  @Cron('*/15 * * * *')
  async checkSimulationStatus(): Promise<void> {
    this.logger.debug('Checking simulation statuses...');
    // Implementation for checking running simulations
  }
}