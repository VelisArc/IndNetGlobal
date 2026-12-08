import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SupplyChainOptimization,
  OptimizationRecommendation,
  OptimizationStatus,
  OptimizationObjective,
} from '../entities';
import {
  CreateOptimizationDto,
  UpdateOptimizationDto,
  ListOptimizationsDto,
  OptimizationResponseDto,
} from '../dto';

@Injectable()
export class DynamicSupplyChainOptimizerService {
  private readonly logger = new Logger(DynamicSupplyChainOptimizerService.name);

  constructor(
    @InjectRepository(SupplyChainOptimization)
    private readonly optimizationRepository: Repository<SupplyChainOptimization>,
    @InjectRepository(OptimizationRecommendation)
    private readonly recommendationRepository: Repository<OptimizationRecommendation>,
  ) {}

  async createOptimization(
    dto: CreateOptimizationDto,
    organizationId: string,
    userId: string,
  ): Promise<OptimizationResponseDto> {
    const optimization = this.optimizationRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? OptimizationStatus.DRAFT,
      objective: dto.objective ?? OptimizationObjective.BALANCED,
      network_model: dto.network_model ?? {},
      demand_forecast: dto.demand_forecast ?? {},
      supply_constraints: dto.supply_constraints ?? {},
      inventory_levels: dto.inventory_levels ?? {},
      transportation_routes: dto.transportation_routes ?? [],
      facilities: dto.facilities ?? [],
      parameters: dto.parameters ?? {},
      constraints: dto.constraints ?? {},
      results: {},
      recommendations: [],
      expected_cost_savings: dto.expected_cost_savings ?? 0,
      actual_cost_savings: 0,
      duration_ms: 0,
    });
    const saved = await this.optimizationRepository.save(optimization);
    return this.toResponse(saved);
  }

  async listOptimizations(
    dto: ListOptimizationsDto,
    organizationId: string,
  ): Promise<{ data: OptimizationResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.optimizationRepository
      .createQueryBuilder('o')
      .where('o.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(o.name ILIKE :search OR o.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.optimization_type) {
      qb.andWhere('o.optimization_type = :type', { type: dto.optimization_type });
    }
    if (dto.status) {
      qb.andWhere('o.status = :status', { status: dto.status });
    }

    qb.orderBy('o.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getOptimization(
    id: string,
    organizationId: string,
  ): Promise<OptimizationResponseDto> {
    const optimization = await this.optimizationRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!optimization) {
      throw new NotFoundException('Supply chain optimization not found');
    }
    return this.toResponse(optimization);
  }

  async updateOptimization(
    id: string,
    dto: UpdateOptimizationDto,
    organizationId: string,
  ): Promise<OptimizationResponseDto> {
    const optimization = await this.optimizationRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!optimization) {
      throw new NotFoundException('Supply chain optimization not found');
    }
    Object.assign(optimization, dto);
    const saved = await this.optimizationRepository.save(optimization);
    return this.toResponse(saved);
  }

  async deleteOptimization(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const optimization = await this.optimizationRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!optimization) {
      throw new NotFoundException('Supply chain optimization not found');
    }
    await this.optimizationRepository.remove(optimization);
  }

  async runOptimization(
    id: string,
    organizationId: string,
    triggeredById: string,
  ): Promise<any> {
    const optimization = await this.optimizationRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!optimization) {
      throw new NotFoundException('Supply chain optimization not found');
    }

    const startTime = Date.now();
    const routes = optimization.transportation_routes ?? [];
    const facilities = optimization.facilities ?? [];

    const recommendations = routes.map((route: any, idx: number) => ({
      recommendation_type: 'route_optimization',
      title: `Optimize route ${idx + 1}`,
      description: `Consider consolidating shipments on route ${route.origin || 'A'} to ${route.destination || 'B'}`,
      affected_entities: { route_id: route.id || `route-${idx}` },
      current_state: { cost: route.cost || 1000, time: route.time || 24 },
      proposed_state: { cost: Math.floor((route.cost || 1000) * 0.85), time: Math.floor((route.time || 24) * 0.9) },
      expected_savings: Math.floor((route.cost || 1000) * 0.15),
      priority: idx + 1,
    }));

    const createdRecommendations = recommendations.map((rec) =>
      this.recommendationRepository.create({
        organization_id: organizationId,
        optimization_id: id,
        ...rec,
        implementation_status: 'pending',
      }),
    );
    await this.recommendationRepository.save(createdRecommendations);

    const durationMs = Date.now() - startTime;
    const expectedSavings = recommendations.reduce(
      (s: number, r: any) => s + r.expected_savings,
      0,
    );

    // `results` / `recommendations` are nested jsonb payloads; the cast keeps
    // TypeORM's update overload on the single-entity form.
    await this.optimizationRepository.update(id, {
      status: OptimizationStatus.COMPLETED,
      results: {
        routes_optimized: routes.length,
        facilities_analyzed: facilities.length,
        expected_savings: expectedSavings,
        optimization_date: new Date(),
      },
      recommendations: createdRecommendations.map((r, i) => ({ ...recommendations[i], id: r.id })),
      expected_cost_savings: expectedSavings,
      duration_ms: durationMs,
      started_at: new Date(startTime - durationMs),
      completed_at: new Date(),
    } as Record<string, any>);

    return {
      optimizationId: id,
      status: OptimizationStatus.COMPLETED,
      routes_optimized: routes.length,
      facilities_analyzed: facilities.length,
      expected_cost_savings: expectedSavings,
      recommendations_count: recommendations.length,
      duration_ms: durationMs,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const optimizations = await this.optimizationRepository.find({
      where: { organization_id: organizationId },
    });
    const recommendations = await this.recommendationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_optimizations: optimizations.length,
      by_status: optimizations.reduce((acc, o) => {
        acc[o.status] = (acc[o.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: optimizations.reduce((acc, o) => {
        acc[o.optimization_type] = (acc[o.optimization_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_objective: optimizations.reduce((acc, o) => {
        acc[o.objective] = (acc[o.objective] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_recommendations: recommendations.length,
      total_expected_savings: optimizations.reduce(
        (s, o) => s + Number(o.expected_cost_savings || 0),
        0,
      ),
      total_actual_savings: optimizations.reduce(
        (s, o) => s + Number(o.actual_cost_savings || 0),
        0,
      ),
      avg_duration_ms:
        optimizations.length > 0
          ? Math.round(
              optimizations.reduce((s, o) => s + o.duration_ms, 0) /
                optimizations.length,
            )
          : 0,
    };
  }

  private toResponse(
    optimization: SupplyChainOptimization,
  ): OptimizationResponseDto {
    return {
      id: optimization.id,
      organization_id: optimization.organization_id,
      created_by_id: optimization.created_by_id,
      name: optimization.name,
      description: optimization.description,
      optimization_type: optimization.optimization_type,
      status: optimization.status,
      objective: optimization.objective,
      period_start: optimization.period_start,
      period_end: optimization.period_end,
      network_model: optimization.network_model,
      demand_forecast: optimization.demand_forecast,
      supply_constraints: optimization.supply_constraints,
      inventory_levels: optimization.inventory_levels,
      transportation_routes: optimization.transportation_routes,
      facilities: optimization.facilities,
      parameters: optimization.parameters,
      constraints: optimization.constraints,
      results: optimization.results,
      recommendations: optimization.recommendations,
      expected_cost_savings: optimization.expected_cost_savings,
      actual_cost_savings: optimization.actual_cost_savings,
      duration_ms: optimization.duration_ms,
      started_at: optimization.started_at,
      completed_at: optimization.completed_at,
      created_at: optimization.created_at,
      updated_at: optimization.updated_at,
    };
  }
}
