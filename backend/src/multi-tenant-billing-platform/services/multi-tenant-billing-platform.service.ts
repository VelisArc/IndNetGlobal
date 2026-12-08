import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BillingPlan,
  CustomerSubscription,
  BillingPlanStatus,
} from '../entities';
import {
  CreatePlanDto,
  UpdatePlanDto,
  ListPlansDto,
  PlanResponseDto,
} from '../dto';

@Injectable()
export class MultiTenantBillingPlatformService {
  private readonly logger = new Logger(MultiTenantBillingPlatformService.name);

  constructor(
    @InjectRepository(BillingPlan)
    private readonly planRepository: Repository<BillingPlan>,
    @InjectRepository(CustomerSubscription)
    private readonly subscriptionRepository: Repository<CustomerSubscription>,
  ) {}

  async createPlan(
    dto: CreatePlanDto,
    organizationId: string,
    userId: string,
  ): Promise<PlanResponseDto> {
    const plan = this.planRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? BillingPlanStatus.DRAFT,
      tiers: dto.tiers ?? [],
      features: dto.features ?? [],
      overage_rules: dto.overage_rules ?? {},
      discount_rules: dto.discount_rules ?? {},
      tax_config: dto.tax_config ?? [],
      supported_currencies: dto.supported_currencies ?? ['USD'],
      is_enabled: dto.is_enabled ?? true,
      subscriber_count: 0,
      total_revenue: 0,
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
      throw new NotFoundException('Billing plan not found');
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
      throw new NotFoundException('Billing plan not found');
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
      throw new NotFoundException('Billing plan not found');
    }
    await this.planRepository.remove(plan);
  }

  async createSubscription(
    planId: string,
    organizationId: string,
    customerId: string,
    billingInterval: string,
    currentPeriodStart: Date,
    currentPeriodEnd: Date,
    currentPrice: number,
    currency?: string,
    metadata?: any,
  ): Promise<any> {
    const plan = await this.planRepository.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('Billing plan not found');
    }

    const subscription = this.subscriptionRepository.create({
      organization_id: organizationId,
      plan_id: planId,
      customer_id: customerId,
      status: 'active',
      current_price: currentPrice,
      currency: currency ?? 'USD',
      billing_interval: billingInterval as any,
      current_period_start: currentPeriodStart,
      current_period_end: currentPeriodEnd,
      metadata: metadata ?? {},
      usage_quantity: 0,
      overage_amount: 0,
      next_billing_date: currentPeriodEnd,
    });
    const saved = await this.subscriptionRepository.save(subscription);

    await this.planRepository.increment({ id: planId }, 'subscriber_count', 1);

    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const plans = await this.planRepository.find({
      where: { organization_id: organizationId },
    });
    const subscriptions = await this.subscriptionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_plans: plans.length,
      active_plans: plans.filter((p) => p.is_enabled).length,
      by_status: plans.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: plans.reduce((acc, p) => {
        acc[p.plan_type] = (acc[p.plan_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_subscriptions: subscriptions.length,
      active_subscriptions: subscriptions.filter(
        (s) => s.status === 'active',
      ).length,
      total_subscribers: plans.reduce(
        (s, p) => s + p.subscriber_count,
        0,
      ),
      total_revenue: plans.reduce(
        (s, p) => s + Number(p.total_revenue || 0),
        0,
      ),
      avg_price:
        plans.length > 0
          ? Math.round(
              (plans.reduce((s, p) => s + Number(p.base_price || 0), 0) /
                plans.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(plan: BillingPlan): PlanResponseDto {
    return {
      id: plan.id,
      organization_id: plan.organization_id,
      created_by_id: plan.created_by_id,
      name: plan.name,
      description: plan.description,
      plan_type: plan.plan_type,
      status: plan.status,
      billing_interval: plan.billing_interval,
      base_price: plan.base_price,
      setup_fee: plan.setup_fee,
      trial_price: plan.trial_price,
      trial_period_days: plan.trial_period_days,
      tiers: plan.tiers,
      features: plan.features,
      overage_rules: plan.overage_rules,
      discount_rules: plan.discount_rules,
      tax_config: plan.tax_config,
      supported_currencies: plan.supported_currencies,
      is_enabled: plan.is_enabled,
      subscriber_count: plan.subscriber_count,
      total_revenue: plan.total_revenue,
      created_at: plan.created_at,
      updated_at: plan.updated_at,
    };
  }
}
