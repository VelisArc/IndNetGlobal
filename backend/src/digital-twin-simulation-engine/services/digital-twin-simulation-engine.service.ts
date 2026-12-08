import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SimulationEngine,
  SimulationEngineExecution,
  SimulationEngineStatus,
  ExecutionMode,
} from '../entities';
import {
  CreateEngineDto,
  UpdateEngineDto,
  ListEnginesDto,
  EngineResponseDto,
} from '../dto';

@Injectable()
export class DigitalTwinSimulationEngineService {
  private readonly logger = new Logger(
    DigitalTwinSimulationEngineService.name,
  );

  constructor(
    @InjectRepository(SimulationEngine)
    private readonly engineRepository: Repository<SimulationEngine>,
    @InjectRepository(SimulationEngineExecution)
    private readonly executionRepository: Repository<SimulationEngineExecution>,
  ) {}

  async createEngine(
    dto: CreateEngineDto,
    organizationId: string,
    userId: string,
  ): Promise<EngineResponseDto> {
    const engine = this.engineRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? SimulationEngineStatus.DRAFT,
      execution_mode: dto.execution_mode ?? ExecutionMode.ON_DEMAND,
      engine_config: dto.engine_config ?? {},
      resource_requirements: dto.resource_requirements ?? {},
      scaling_config: dto.scaling_config ?? {},
      supported_model_types: dto.supported_model_types ?? [],
      integrations: dto.integrations ?? [],
      max_concurrent_simulations: dto.max_concurrent_simulations ?? 10,
      active_simulations: 0,
      total_simulations_run: 0,
      successful_simulations: 0,
      failed_simulations: 0,
      avg_execution_time_ms: 0,
      success_rate: 0,
    });
    const saved = await this.engineRepository.save(engine);
    return this.toResponse(saved);
  }

  async listEngines(
    dto: ListEnginesDto,
    organizationId: string,
  ): Promise<{ data: EngineResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.engineRepository
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(e.name ILIKE :search OR e.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.engine_type) {
      qb.andWhere('e.engine_type = :type', { type: dto.engine_type });
    }
    if (dto.status) {
      qb.andWhere('e.status = :status', { status: dto.status });
    }

    qb.orderBy('e.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getEngine(
    id: string,
    organizationId: string,
  ): Promise<EngineResponseDto> {
    const engine = await this.engineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!engine) {
      throw new NotFoundException('Simulation engine not found');
    }
    return this.toResponse(engine);
  }

  async updateEngine(
    id: string,
    dto: UpdateEngineDto,
    organizationId: string,
  ): Promise<EngineResponseDto> {
    const engine = await this.engineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!engine) {
      throw new NotFoundException('Simulation engine not found');
    }
    Object.assign(engine, dto);
    const saved = await this.engineRepository.save(engine);
    return this.toResponse(saved);
  }

  async deleteEngine(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const engine = await this.engineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!engine) {
      throw new NotFoundException('Simulation engine not found');
    }
    await this.engineRepository.remove(engine);
  }

  async runSimulation(
    id: string,
    organizationId: string,
    triggeredById: string,
    inputData?: any,
  ): Promise<any> {
    const engine = await this.engineRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!engine) {
      throw new NotFoundException('Simulation engine not found');
    }
    if (engine.status !== SimulationEngineStatus.ACTIVE) {
      throw new BadRequestException('Engine is not active');
    }
    if (engine.active_simulations >= engine.max_concurrent_simulations) {
      throw new BadRequestException(
        'Maximum concurrent simulations reached',
      );
    }

    const startTime = Date.now();
    const execution = this.executionRepository.create({
      organization_id: organizationId,
      engine_id: id,
      triggered_by_id: triggeredById,
      status: 'running',
      input_data: inputData ?? {},
      output_data: {},
      metrics: {},
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    await this.engineRepository.increment({ id }, 'active_simulations', 1);

    const durationMs = Date.now() - startTime;
    const success = Math.random() > 0.15;

    savedExecution.status = 'completed';
    savedExecution.output_data = {
      result: success ? 'completed' : 'failed',
      metrics: {
        throughput: Math.random() * 1000,
        latency: Math.random() * 500,
      },
    };
    savedExecution.metrics = {
      cpu_usage: Math.round(Math.random() * 10000) / 100,
      memory_usage: Math.round(Math.random() * 10000) / 100,
    };
    savedExecution.duration_ms = durationMs;
    savedExecution.completed_at = new Date();
    await this.executionRepository.save(savedExecution);

    const totalRuns = engine.total_simulations_run + 1;
    const successfulRuns = engine.successful_simulations + (success ? 1 : 0);
    const failedRuns = engine.failed_simulations + (success ? 0 : 1);
    const successRate = Math.round((successfulRuns / totalRuns) * 10000) / 100;
    const avgTime = Math.round(
      ((engine.avg_execution_time_ms * engine.total_simulations_run + durationMs) / totalRuns) * 100
    ) / 100;

    await this.engineRepository.update(id, {
      active_simulations: Math.max(0, engine.active_simulations - 1),
      total_simulations_run: totalRuns,
      successful_simulations: successfulRuns,
      failed_simulations: failedRuns,
      avg_execution_time_ms: avgTime,
      success_rate: successRate,
      last_health_check: new Date(),
      health_status: success ? 'healthy' : 'degraded',
    });

    return {
      executionId: savedExecution.id,
      engineId: id,
      status: success ? 'completed' : 'failed',
      results: { success, throughput: Math.random() * 1000 },
      duration_ms: durationMs,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const engines = await this.engineRepository.find({
      where: { organization_id: organizationId },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_engines: engines.length,
      active_engines: engines.filter(
        (e) => e.status === SimulationEngineStatus.ACTIVE,
      ).length,
      by_type: engines.reduce((acc, e) => {
        acc[e.engine_type] = (acc[e.engine_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: engines.reduce((acc, e) => {
        acc[e.status] = (acc[e.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_simulations_run: engines.reduce(
        (s, e) => s + e.total_simulations_run,
        0,
      ),
      total_successful: engines.reduce(
        (s, e) => s + e.successful_simulations,
        0,
      ),
      total_failed: engines.reduce((s, e) => s + e.failed_simulations, 0),
      avg_success_rate:
        engines.length > 0
          ? Math.round(
              (engines.reduce((s, e) => s + Number(e.success_rate || 0), 0) /
                engines.length) *
                100,
            ) / 100
          : 0,
      total_executions: executions.length,
    };
  }

  private toResponse(engine: SimulationEngine): EngineResponseDto {
    return {
      id: engine.id,
      organization_id: engine.organization_id,
      created_by_id: engine.created_by_id,
      name: engine.name,
      description: engine.description,
      engine_type: engine.engine_type,
      status: engine.status,
      execution_mode: engine.execution_mode,
      engine_config: engine.engine_config,
      resource_requirements: engine.resource_requirements,
      scaling_config: engine.scaling_config,
      supported_model_types: engine.supported_model_types,
      integrations: engine.integrations,
      max_concurrent_simulations: engine.max_concurrent_simulations,
      active_simulations: engine.active_simulations,
      total_simulations_run: engine.total_simulations_run,
      successful_simulations: engine.successful_simulations,
      failed_simulations: engine.failed_simulations,
      avg_execution_time_ms: engine.avg_execution_time_ms,
      success_rate: engine.success_rate,
      last_health_check: engine.last_health_check,
      health_status: engine.health_status,
      created_at: engine.created_at,
      updated_at: engine.updated_at,
    };
  }
}
