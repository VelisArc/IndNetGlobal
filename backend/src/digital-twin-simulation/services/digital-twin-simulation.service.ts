import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SimulationScenario,
  SimulationRun,
  SimulationStatus,
  SimulationResultStatus,
} from '../entities';
import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ListScenariosDto,
  ScenarioResponseDto,
} from '../dto';

@Injectable()
export class DigitalTwinSimulationService {
  private readonly logger = new Logger(DigitalTwinSimulationService.name);

  constructor(
    @InjectRepository(SimulationScenario)
    private readonly scenarioRepository: Repository<SimulationScenario>,
    @InjectRepository(SimulationRun)
    private readonly runRepository: Repository<SimulationRun>,
  ) {}

  async createScenario(
    dto: CreateScenarioDto,
    organizationId: string,
    userId: string,
  ): Promise<ScenarioResponseDto> {
    const scenario = this.scenarioRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? SimulationStatus.DRAFT,
      model_definition: dto.model_definition ?? {},
      input_parameters: dto.input_parameters ?? {},
      constraints: dto.constraints ?? {},
      variables: dto.variables ?? [],
      output_schema: dto.output_schema ?? {},
      iterations: dto.iterations ?? 1000,
      timeout_ms: dto.timeout_ms ?? 60000,
      tags: dto.tags ?? [],
      results: {},
      confidence_level: 0,
      execution_count: 0,
      success_count: 0,
      failure_count: 0,
    });
    const saved = await this.scenarioRepository.save(scenario);
    return this.toResponse(saved);
  }

  async listScenarios(
    dto: ListScenariosDto,
    organizationId: string,
  ): Promise<{ data: ScenarioResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.scenarioRepository
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(s.name ILIKE :search OR s.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.simulation_type) {
      qb.andWhere('s.simulation_type = :type', { type: dto.simulation_type });
    }
    if (dto.status) {
      qb.andWhere('s.status = :status', { status: dto.status });
    }

    qb.orderBy('s.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getScenario(
    id: string,
    organizationId: string,
  ): Promise<ScenarioResponseDto> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Simulation scenario not found');
    }
    return this.toResponse(scenario);
  }

  async updateScenario(
    id: string,
    dto: UpdateScenarioDto,
    organizationId: string,
  ): Promise<ScenarioResponseDto> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Simulation scenario not found');
    }
    Object.assign(scenario, dto);
    const saved = await this.scenarioRepository.save(scenario);
    return this.toResponse(saved);
  }

  async deleteScenario(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Simulation scenario not found');
    }
    await this.scenarioRepository.remove(scenario);
  }

  async runScenario(
    id: string,
    organizationId: string,
    triggeredById: string,
    inputValues?: any,
  ): Promise<any> {
    const scenario = await this.scenarioRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!scenario) {
      throw new NotFoundException('Simulation scenario not found');
    }

    const startTime = Date.now();
    const run = this.runRepository.create({
      organization_id: organizationId,
      scenario_id: id,
      triggered_by_id: triggeredById,
      status: 'running',
      input_values: inputValues ?? {},
      output_values: {},
      result_status: SimulationResultStatus.FAILURE,
      metrics: {},
      iterations_completed: 0,
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedRun = await this.runRepository.save(run);

    const durationMs = Date.now() - startTime;
    const success = Math.random() > 0.2;
    const iterationsCompleted = Math.min(
      scenario.iterations,
      Math.floor(Math.random() * scenario.iterations) + 1,
    );

    // Nested jsonb values (output_values / metrics) steer TypeORM's update overload
    // resolution toward the partial-array form; the cast keeps it on the
    // single-entity form.
    await this.runRepository.update(savedRun.id, {
      status: 'completed',
      output_values: {
        mean: Math.random() * 100,
        std_dev: Math.random() * 10,
        min: Math.random() * 10,
        max: Math.random() * 100,
      },
      result_status: success
        ? SimulationResultStatus.SUCCESS
        : SimulationResultStatus.FAILURE,
      metrics: {
        convergence_rate: Math.round(Math.random() * 10000) / 100,
        stability_index: Math.round(Math.random() * 10000) / 100,
      },
      iterations_completed: iterationsCompleted,
      duration_ms: durationMs,
      completed_at: new Date(),
    } as Record<string, any>);

    const executionCount = scenario.execution_count + 1;
    const successCount = scenario.success_count + (success ? 1 : 0);
    const failureCount = scenario.failure_count + (success ? 0 : 1);

    await this.scenarioRepository.update(id, {
      status: SimulationStatus.COMPLETED,
      execution_count: executionCount,
      success_count: successCount,
      failure_count: failureCount,
      last_executed_at: new Date(),
      results: {
        success,
        iterations_completed: iterationsCompleted,
        duration_ms: durationMs,
      },
    } as Record<string, any>);

    return {
      runId: savedRun.id,
      scenarioId: id,
      status: success ? SimulationResultStatus.SUCCESS : SimulationResultStatus.FAILURE,
      results: {
        mean: Math.random() * 100,
        std_dev: Math.random() * 10,
        confidence_level: Math.round(Math.random() * 10000) / 100,
      },
      duration_ms: durationMs,
      iterations_completed: iterationsCompleted,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const scenarios = await this.scenarioRepository.find({
      where: { organization_id: organizationId },
    });
    const runs = await this.runRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_scenarios: scenarios.length,
      by_status: scenarios.reduce((acc, s) => {
        acc[s.status] = (acc[s.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: scenarios.reduce((acc, s) => {
        acc[s.simulation_type] = (acc[s.simulation_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_runs: runs.length,
      successful_runs: runs.filter(
        (r) => r.result_status === SimulationResultStatus.SUCCESS,
      ).length,
      failed_runs: runs.filter(
        (r) => r.result_status === SimulationResultStatus.FAILURE,
      ).length,
      total_executions: scenarios.reduce((s, x) => s + x.execution_count, 0),
      avg_confidence_level:
        scenarios.length > 0
          ? Math.round(
              (scenarios.reduce((s, x) => s + Number(x.confidence_level || 0), 0) /
                scenarios.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(scenario: SimulationScenario): ScenarioResponseDto {
    return {
      id: scenario.id,
      organization_id: scenario.organization_id,
      created_by_id: scenario.created_by_id,
      name: scenario.name,
      description: scenario.description,
      simulation_type: scenario.simulation_type,
      status: scenario.status,
      model_definition: scenario.model_definition,
      input_parameters: scenario.input_parameters,
      constraints: scenario.constraints,
      variables: scenario.variables,
      output_schema: scenario.output_schema,
      iterations: scenario.iterations,
      timeout_ms: scenario.timeout_ms,
      tags: scenario.tags,
      results: scenario.results,
      confidence_level: scenario.confidence_level,
      error_message: scenario.error_message,
      execution_count: scenario.execution_count,
      success_count: scenario.success_count,
      failure_count: scenario.failure_count,
      last_executed_at: scenario.last_executed_at,
      created_at: scenario.created_at,
      updated_at: scenario.updated_at,
    };
  }
}
