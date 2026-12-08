import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SupplyChainOrchestrationPlan,
  OrchestrationAction,
  OrchestrationPlanStatus,
  OrchestrationPlanType,
  ExecutionStatus,
} from '../entities';
import {
  CreatePlanDto,
  UpdatePlanDto,
  ListPlansDto,
  PlanResponseDto,
} from '../dto';

@Injectable()
export class AutonomousSupplyChainOrchestratorService {
  private readonly logger = new Logger(
    AutonomousSupplyChainOrchestratorService.name,
  );

  constructor(
    @InjectRepository(SupplyChainOrchestrationPlan)
    private readonly planRepository: Repository<SupplyChainOrchestrationPlan>,
    @InjectRepository(OrchestrationAction)
    private readonly actionRepository: Repository<OrchestrationAction>,
  ) {}

  async createPlan(
    dto: CreatePlanDto,
    organizationId: string,
    userId: string,
  ): Promise<PlanResponseDto> {
    const actions = dto.actions ?? [];
    const plan = this.planRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? OrchestrationPlanStatus.DRAFT,
      demand_forecast: dto.demand_forecast ?? {},
      supply_constraints: dto.supply_constraints ?? {},
      inventory_levels: dto.inventory_levels ?? {},
      production_capacity: dto.production_capacity ?? {},
      distribution_routes: dto.distribution_routes ?? [],
      actions: actions,
      optimization_objectives: dto.optimization_objectives ?? {},
      constraints: dto.constraints ?? {},
      total_actions: actions.length,
      completed_actions: 0,
      expected_cost_savings: dto.expected_cost_savings ?? 0,
      actual_cost_savings: 0,
    });
    const saved = await this.planRepository.save(plan);
    return this.toResponse(saved);
  }

  async listPlans(
    dto: ListPlansDto,
    organizationId: string,
  ): Promise<{ data: PlanResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.planRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.plan_type) {
      qb.andWhere('p.plan_type = :type', { type: dto.plan_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getPlan(
    id: string,
    organizationId: string,
  ): Promise<PlanResponseDto> {
    const plan = await this.planRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Orchestration plan not found');
    }
    return this.toResponse(plan);
  }

  async updatePlan(
    id: string,
    dto: UpdatePlanDto,
    organizationId: string,
  ): Promise<PlanResponseDto> {
    const plan = await this.planRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Orchestration plan not found');
    }
    Object.assign(plan, dto);
    const saved = await this.planRepository.save(plan);
    return this.toResponse(saved);
  }

  async deletePlan(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const plan = await this.planRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Orchestration plan not found');
    }
    await this.planRepository.remove(plan);
  }

  async executePlan(
    id: string,
    organizationId: string,
    executedById: string,
  ): Promise<any> {
    const plan = await this.planRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Orchestration plan not found');
    }
    if (plan.status !== OrchestrationPlanStatus.ACTIVE) {
      throw new BadRequestException('Only active plans can be executed');
    }

    const actions = plan.actions ?? [];
    const createdActions = actions.map((action: any, idx: number) =>
      this.actionRepository.create({
        organization_id: organizationId,
        plan_id: id,
        action_type: action.action_type || `action-${idx}`,
        description: action.description || `Orchestration action ${idx + 1}`,
        status: ExecutionStatus.PENDING,
        input_data: action.input_data ?? {},
        target_entities: action.target_entities ?? {},
        retry_count: 0,
      }),
    );
    await this.actionRepository.save(createdActions);

    await this.planRepository.update(id, {
      status: OrchestrationPlanStatus.ACTIVE,
      started_at: new Date(),
    });

    return {
      planId: id,
      status: OrchestrationPlanStatus.ACTIVE,
      actions_created: createdActions.length,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const plans = await this.planRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_plans: plans.length,
      by_status: plans.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: plans.reduce((acc, p) => {
        acc[p.plan_type] = (acc[p.plan_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_actions: plans.reduce((s, p) => s + p.total_actions, 0),
      total_completed_actions: plans.reduce(
        (s, p) => s + p.completed_actions,
        0,
      ),
      expected_cost_savings: plans.reduce(
        (s, p) => s + Number(p.expected_cost_savings || 0),
        0,
      ),
      actual_cost_savings: plans.reduce(
        (s, p) => s + Number(p.actual_cost_savings || 0),
        0,
      ),
    };
  }

  private toResponse(plan: SupplyChainOrchestrationPlan): PlanResponseDto {
    return {
      id: plan.id,
      organization_id: plan.organization_id,
      created_by_id: plan.created_by_id,
      name: plan.name,
      description: plan.description,
      plan_type: plan.plan_type,
      status: plan.status,
      period_start: plan.period_start,
      period_end: plan.period_end,
      demand_forecast: plan.demand_forecast,
      supply_constraints: plan.supply_constraints,
      inventory_levels: plan.inventory_levels,
      production_capacity: plan.production_capacity,
      distribution_routes: plan.distribution_routes,
      actions: plan.actions,
      optimization_objectives: plan.optimization_objectives,
      constraints: plan.constraints,
      total_actions: plan.total_actions,
      completed_actions: plan.completed_actions,
      expected_cost_savings: plan.expected_cost_savings,
      actual_cost_savings: plan.actual_cost_savings,
      started_at: plan.started_at,
      completed_at: plan.completed_at,
      created_at: plan.created_at,
      updated_at: plan.updated_at,
    };
  }
}
