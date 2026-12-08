import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FinancialPlan,
  FinancialPlanVariance,
  FinancialPlanStatus,
} from '../entities';
import {
  CreatePlanDto,
  UpdatePlanDto,
  ListPlansDto,
  PlanResponseDto,
} from '../dto';

@Injectable()
export class AiFinancialPlanningService {
  private readonly logger = new Logger(AiFinancialPlanningService.name);

  constructor(
    @InjectRepository(FinancialPlan)
    private readonly planRepository: Repository<FinancialPlan>,
    @InjectRepository(FinancialPlanVariance)
    private readonly varianceRepository: Repository<FinancialPlanVariance>,
  ) {}

  async createPlan(
    dto: CreatePlanDto,
    organizationId: string,
    userId: string,
  ): Promise<PlanResponseDto> {
    const lineItems = dto.line_items ?? [];
    const totalBudget = lineItems.reduce(
      (sum: number, item: any) => sum + (Number(item?.budgeted) || 0),
      0,
    );

    const plan = this.planRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? FinancialPlanStatus.DRAFT,
      total_budget: totalBudget || (dto.total_budget ?? 0),
      total_actual: 0,
      total_variance: 0,
      line_items: lineItems,
      assumptions: dto.assumptions ?? {},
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
      throw new NotFoundException('Financial plan not found');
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
      throw new NotFoundException('Financial plan not found');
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
      throw new NotFoundException('Financial plan not found');
    }
    await this.planRepository.remove(plan);
  }

  async computeVariance(
    planId: string,
    organizationId: string,
  ): Promise<any> {
    const plan = await this.planRepository.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Financial plan not found');
    }

    const lineItems = plan.line_items ?? [];
    const variances = lineItems.map((item: any) => {
      const budgeted = Number(item?.budgeted || 0);
      const actual = Number(item?.actual || 0);
      const varianceAmount = actual - budgeted;
      const variancePercent = budgeted
        ? Math.round((varianceAmount / budgeted) * 10000) / 100
        : 0;
      return {
        category: item.category,
        budgeted_amount: budgeted,
        actual_amount: actual,
        variance_amount: varianceAmount,
        variance_percent: variancePercent,
        variance_direction:
          varianceAmount > 0 ? 'over' : varianceAmount < 0 ? 'under' : 'on',
      };
    });

    const totalBudget = variances.reduce(
      (s: number, v: any) => s + v.budgeted_amount,
      0,
    );
    const totalActual = variances.reduce(
      (s: number, v: any) => s + v.actual_amount,
      0,
    );
    const totalVariance = totalActual - totalBudget;

    await this.planRepository.update(planId, {
      total_actual: totalActual,
      total_variance: totalVariance,
    });

    return { plan_id: planId, variances, total_budget: totalBudget, total_actual: totalActual, total_variance: totalVariance };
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
      total_budget: plans.reduce((s, p) => s + Number(p.total_budget || 0), 0),
      total_actual: plans.reduce((s, p) => s + Number(p.total_actual || 0), 0),
      total_variance: plans.reduce((s, p) => s + Number(p.total_variance || 0), 0),
    };
  }

  private toResponse(plan: FinancialPlan): PlanResponseDto {
    return {
      id: plan.id,
      organization_id: plan.organization_id,
      created_by_id: plan.created_by_id,
      name: plan.name,
      description: plan.description,
      plan_type: plan.plan_type,
      status: plan.status,
      frequency: plan.frequency,
      period_start: plan.period_start,
      period_end: plan.period_end,
      total_budget: plan.total_budget,
      total_actual: plan.total_actual,
      total_variance: plan.total_variance,
      line_items: plan.line_items,
      assumptions: plan.assumptions,
      approvals: plan.approvals,
      approved_by_id: plan.approved_by_id,
      approved_at: plan.approved_at,
      created_at: plan.created_at,
      updated_at: plan.updated_at,
    };
  }
}
