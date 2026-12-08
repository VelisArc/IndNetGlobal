import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DigitalTwin,
  DigitalTwinSimulation,
  DigitalTwinStatus,
  TwinConnectionStatus,
} from '../entities';
import {
  CreateTwinDto,
  UpdateTwinDto,
  ListTwinsDto,
  TwinResponseDto,
} from '../dto';

@Injectable()
export class DigitalTwinOrchestratorService {
  private readonly logger = new Logger(DigitalTwinOrchestratorService.name);

  constructor(
    @InjectRepository(DigitalTwin)
    private readonly twinRepository: Repository<DigitalTwin>,
    @InjectRepository(DigitalTwinSimulation)
    private readonly simulationRepository: Repository<DigitalTwinSimulation>,
  ) {}

  async createTwin(
    dto: CreateTwinDto,
    organizationId: string,
    userId: string,
  ): Promise<TwinResponseDto> {
    const twin = this.twinRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? DigitalTwinStatus.DRAFT,
      model_schema: dto.model_schema ?? {},
      properties: dto.properties ?? {},
      real_time_state: {},
      telemetry_channels: dto.telemetry_channels ?? [],
      simulation_config: dto.simulation_config ?? {},
      alerts: [],
      connection_status: TwinConnectionStatus.DISCONNECTED,
      health_score: 0,
      simulation_count: 0,
      alert_count: 0,
    });
    const saved = await this.twinRepository.save(twin);
    return this.toResponse(saved);
  }

  async listTwins(
    dto: ListTwinsDto,
    organizationId: string,
  ): Promise<{ data: TwinResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.twinRepository
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(t.name ILIKE :search OR t.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.twin_type) {
      qb.andWhere('t.twin_type = :type', { type: dto.twin_type });
    }
    if (dto.status) {
      qb.andWhere('t.status = :status', { status: dto.status });
    }

    qb.orderBy('t.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getTwin(
    id: string,
    organizationId: string,
  ): Promise<TwinResponseDto> {
    const twin = await this.twinRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!twin) {
      throw new NotFoundException('Digital twin not found');
    }
    return this.toResponse(twin);
  }

  async updateTwin(
    id: string,
    dto: UpdateTwinDto,
    organizationId: string,
  ): Promise<TwinResponseDto> {
    const twin = await this.twinRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!twin) {
      throw new NotFoundException('Digital twin not found');
    }
    Object.assign(twin, dto);
    const saved = await this.twinRepository.save(twin);
    return this.toResponse(saved);
  }

  async deleteTwin(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const twin = await this.twinRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!twin) {
      throw new NotFoundException('Digital twin not found');
    }
    await this.twinRepository.remove(twin);
  }

  async updateTwinState(
    id: string,
    organizationId: string,
    realTimeState: any,
    healthScore?: number,
    connectionStatus?: TwinConnectionStatus,
  ): Promise<TwinResponseDto> {
    const twin = await this.twinRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!twin) {
      throw new NotFoundException('Digital twin not found');
    }
    twin.real_time_state = realTimeState;
    if (healthScore !== undefined) {
      twin.health_score = healthScore;
    }
    if (connectionStatus !== undefined) {
      twin.connection_status = connectionStatus;
      if (connectionStatus === TwinConnectionStatus.CONNECTED) {
        twin.last_heartbeat = new Date();
      }
    }
    const saved = await this.twinRepository.save(twin);
    return this.toResponse(saved);
  }

  async runSimulation(
    id: string,
    organizationId: string,
    parameters: any,
    initialState: any,
  ): Promise<any> {
    const twin = await this.twinRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!twin) {
      throw new NotFoundException('Digital twin not found');
    }

    const startTime = Date.now();
    const simulation = this.simulationRepository.create({
      organization_id: organizationId,
      twin_id: id,
      name: `Simulation-${Date.now()}`,
      parameters,
      initial_state: initialState ?? {},
      results: {},
      status: 'running',
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedSimulation = await this.simulationRepository.save(simulation);

    const durationMs = Date.now() - startTime;
    const results = {
      outcome: Math.random() > 0.3 ? 'success' : 'failure',
      confidence_score: Math.round(Math.random() * 10000) / 100,
      projected_state: { ...twin.real_time_state, ...initialState },
      recommendations: [
        'Optimize resource allocation',
        'Monitor key metrics closely',
      ],
      risk_factors: ['Market volatility', 'Supply constraints'],
    };

    // `results` is a nested jsonb object; the cast keeps TypeORM's update overload
// resolution on the single-entity form rather than the partial-array form.
    await this.simulationRepository.update(savedSimulation.id, {
      status: 'completed',
      results,
      duration_ms: durationMs,
      completed_at: new Date(),
    } as Record<string, any>);

    await this.twinRepository.increment({ id }, 'simulation_count', 1);

    return {
      simulationId: savedSimulation.id,
      twinId: id,
      status: 'completed',
      results,
      duration_ms: durationMs,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const twins = await this.twinRepository.find({
      where: { organization_id: organizationId },
    });
    const simulations = await this.simulationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_twins: twins.length,
      active_twins: twins.filter((t) => t.status === DigitalTwinStatus.ACTIVE).length,
      by_type: twins.reduce((acc, t) => {
        acc[t.twin_type] = (acc[t.twin_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: twins.reduce((acc, t) => {
        acc[t.status] = (acc[t.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_connection: twins.reduce((acc, t) => {
        acc[t.connection_status] = (acc[t.connection_status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_simulations: simulations.length,
      total_simulation_count: twins.reduce((s, t) => s + t.simulation_count, 0),
      total_alerts: twins.reduce((s, t) => s + t.alert_count, 0),
      avg_health_score:
        twins.length > 0
          ? Math.round(
              (twins.reduce((s, t) => s + Number(t.health_score || 0), 0) /
                twins.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(twin: DigitalTwin): TwinResponseDto {
    return {
      id: twin.id,
      organization_id: twin.organization_id,
      created_by_id: twin.created_by_id,
      name: twin.name,
      description: twin.description,
      twin_type: twin.twin_type,
      status: twin.status,
      model_schema: twin.model_schema,
      properties: twin.properties,
      real_time_state: twin.real_time_state,
      telemetry_channels: twin.telemetry_channels,
      simulation_config: twin.simulation_config,
      alerts: twin.alerts,
      physical_entity_id: twin.physical_entity_id,
      physical_entity_type: twin.physical_entity_type,
      connection_status: twin.connection_status,
      last_heartbeat: twin.last_heartbeat,
      health_score: twin.health_score,
      simulation_count: twin.simulation_count,
      alert_count: twin.alert_count,
      created_at: twin.created_at,
      updated_at: twin.updated_at,
    };
  }
}
