import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { CostAllocation, CostCategory, AllocationMethod } from '../entities/cost-allocation.entity';
import { Budget, BudgetPeriod, BudgetStatus, AlertThreshold } from '../entities/budget.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';

@Injectable()
export class FinopsService {
  private readonly logger = new Logger(FinopsService.name);

  constructor(
    @InjectRepository(CostAllocation)
    private readonly costAllocationRepository: Repository<CostAllocation>,
    @InjectRepository(Budget)
    private readonly budgetRepository: Repository<Budget>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
  ) {}

  // ==================== COST ALLOCATION METHODS ====================

  async createCostAllocation(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      category: CostCategory;
      amount: number;
      currency?: string;
      periodStart: Date;
      periodEnd: Date;
      allocationMethod?: AllocationMethod;
      allocationRules?: Record<string, any>;
      tags?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<CostAllocation> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const allocation = this.costAllocationRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
      currency: dto.currency || 'USD',
      allocationMethod: dto.allocationMethod || AllocationMethod.DIRECT,
      allocationRules: dto.allocationRules || {},
      tags: dto.tags || {},
      metadata: dto.metadata || {},
    });

    const savedAllocation = await this.costAllocationRepository.save(allocation);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'COST_ALLOCATION_CREATED',
      resource_type: 'cost_allocation',
      resource_id: savedAllocation.id,
      metadata: { name: savedAllocation.name, category: savedAllocation.category, amount: savedAllocation.amount },
    });

    return savedAllocation;
  }

  async getCostAllocations(organizationId: string, query: {
    category?: CostCategory;
    periodStart?: Date;
    periodEnd?: Date;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: CostAllocation[]; total: number }> {
    const qb = this.costAllocationRepository
      .createQueryBuilder('allocation')
      .leftJoinAndSelect('allocation.organization', 'organization')
      .leftJoinAndSelect('allocation.createdBy', 'createdBy')
      .leftJoinAndSelect('allocation.updatedBy', 'updatedBy')
      .where('allocation.organizationId = :organizationId', { organizationId });

    if (query.category) {
      qb.andWhere('allocation.category = :category', { category: query.category });
    }

    if (query.periodStart) {
      qb.andWhere('allocation.periodStart >= :periodStart', { periodStart: query.periodStart });
    }

    if (query.periodEnd) {
      qb.andWhere('allocation.periodEnd <= :periodEnd', { periodEnd: query.periodEnd });
    }

    if (query.search) {
      qb.andWhere('(allocation.name ILIKE :search OR allocation.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy(`allocation.${query.sortBy || 'periodStart'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getCostSummary(organizationId: string, periodStart: Date, periodEnd: Date): Promise<any> {
    const allocations = await this.costAllocationRepository.find({
      where: {
        organizationId,
        periodStart: Between(periodStart, periodEnd),
      },
    });

    const summary = {
      total: 0,
      byCategory: {} as Record<CostCategory, number>,
      byMonth: {} as Record<string, number>,
      currency: 'USD',
    };

    for (const allocation of allocations) {
      summary.total += Number(allocation.amount);
      summary.byCategory[allocation.category] = (summary.byCategory[allocation.category] || 0) + Number(allocation.amount);

      const monthKey = allocation.periodStart.toISOString().substring(0, 7);
      summary.byMonth[monthKey] = (summary.byMonth[monthKey] || 0) + Number(allocation.amount);
    }

    return summary;
  }

  // ==================== BUDGET METHODS ====================

  async createBudget(
    organizationId: string,
    userId: string,
    dto: {
      name: string;
      description?: string;
      amount: number;
      currency?: string;
      periodStart: Date;
      periodEnd: Date;
      period?: BudgetPeriod;
      filters?: Record<string, any>;
      alertThresholds?: AlertThreshold[];
      metadata?: Record<string, any>;
    },
  ): Promise<Budget> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existingBudget = await this.budgetRepository.findOne({
      where: { organizationId, name: dto.name },
    });
    if (existingBudget) {
      throw new BadRequestException('Budget with this name already exists');
    }

    const budget = this.budgetRepository.create({
      ...dto,
      organization,
      createdBy: user,
      updatedBy: user,
      currency: dto.currency || 'USD',
      period: dto.period || BudgetPeriod.MONTHLY,
      filters: dto.filters || {},
      alertThresholds: dto.alertThresholds || [50, 75, 90, 100],
      notifiedThresholds: [],
      status: BudgetStatus.DRAFT,
      spentAmount: 0,
      utilizationPercent: 0,
      metadata: dto.metadata || {},
    });

    const savedBudget = await this.budgetRepository.save(budget);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'BUDGET_CREATED',
      resource_type: 'budget',
      resource_id: savedBudget.id,
      metadata: { name: savedBudget.name, amount: savedBudget.amount, period: savedBudget.period },
    });

    return savedBudget;
  }

  async activateBudget(organizationId: string, userId: string, budgetId: string): Promise<Budget> {
    const budget = await this.budgetRepository.findOne({
      where: { id: budgetId, organizationId },
    });

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }

    budget.status = BudgetStatus.ACTIVE;
    const savedBudget = await this.budgetRepository.save(budget);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'BUDGET_ACTIVATED',
      resource_type: 'budget',
      resource_id: budgetId,
    });

    return savedBudget;
  }

  async getBudgets(organizationId: string, query: {
    status?: BudgetStatus;
    period?: BudgetPeriod;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<{ data: Budget[]; total: number }> {
    const qb = this.budgetRepository
      .createQueryBuilder('budget')
      .leftJoinAndSelect('budget.organization', 'organization')
      .leftJoinAndSelect('budget.createdBy', 'createdBy')
      .leftJoinAndSelect('budget.updatedBy', 'updatedBy')
      .where('budget.organizationId = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('budget.status = :status', { status: query.status });
    }

    if (query.period) {
      qb.andWhere('budget.period = :period', { period: query.period });
    }

    if (query.search) {
      qb.andWhere('(budget.name ILIKE :search OR budget.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy(`budget.${query.sortBy || 'createdAt'}`, query.sortOrder || 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateBudgetSpending(organizationId: string, budgetId: string, spentAmount: number): Promise<Budget> {
    const budget = await this.budgetRepository.findOne({
      where: { id: budgetId, organizationId },
    });

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }

    budget.spentAmount = spentAmount;
    budget.utilizationPercent = (spentAmount / Number(budget.amount)) * 100;

    // Check alert thresholds
    for (const threshold of budget.alertThresholds) {
      if (budget.utilizationPercent >= threshold && !budget.notifiedThresholds.includes(threshold)) {
        budget.notifiedThresholds.push(threshold);
        this.eventEmitter.emit('budget.threshold_exceeded', {
          budgetId: budget.id,
          organizationId,
          threshold,
          utilizationPercent: budget.utilizationPercent,
        });
      }
    }

    // Update status
    if (budget.utilizationPercent >= 100) {
      budget.status = BudgetStatus.EXCEEDED;
    }

    const savedBudget = await this.budgetRepository.save(budget);
    return savedBudget;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async checkBudgetThresholds(): Promise<void> {
    const budgets = await this.budgetRepository.find({
      where: { status: BudgetStatus.ACTIVE },
    });

    for (const budget of budgets) {
      // Recalculate spending from cost allocations
      const allocations = await this.costAllocationRepository.find({
        where: {
          organizationId: budget.organizationId,
          periodStart: Between(budget.periodStart, budget.periodEnd),
        },
      });

      const totalSpent = allocations.reduce((sum, a) => sum + Number(a.amount), 0);
      await this.updateBudgetSpending(budget.organizationId, budget.id, totalSpent);
    }
  }
}
