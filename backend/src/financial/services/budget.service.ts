import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Budget, BudgetType, BudgetStatus, BudgetPeriodType } from '../entities/budget.entity';
import { BudgetLine } from '../entities/budget-line.entity';
import { Account } from '../entities/account.entity';
import { FinancialTransaction, TransactionStatus } from '../entities/financial-transaction.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { CreateBudgetDto, UpdateBudgetDto, BudgetQueryDto, SubmitBudgetDto, ApproveBudgetDto } from '../dto';

interface Actor {
  id: string;
  organization_id: string;
  role: string;
}

@Injectable()
export class BudgetService {
  private readonly logger = new Logger(BudgetService.name);

  constructor(private readonly db: DataSource) {}

  private org(actor: Actor): string {
    if (!actor.organization_id) {
      throw new ForbiddenException('A workspace is required');
    }
    return actor.organization_id;
  }

  private base(actor: Actor, manager: EntityManager = this.db.manager): SelectQueryBuilder<Budget> {
    return manager
      .getRepository(Budget)
      .createQueryBuilder('budget')
      .where('budget.organization_id = :org', { org: this.org(actor) });
  }

  private async getBudget(actor: Actor, id: string, manager: EntityManager = this.db.manager): Promise<Budget> {
    const budget = await this.base(actor, manager)
      .andWhere('budget.id = :id', { id })
      .getOne();

    if (!budget) {
      throw new NotFoundException('Budget not found');
    }
    return budget;
  }

  async list(actor: Actor, query: BudgetQueryDto) {
    const qb = this.base(actor);

    if (query.type) qb.andWhere('budget.type = :type', { type: query.type });
    if (query.status) qb.andWhere('budget.status = :status', { status: query.status });
    if (query.fiscal_year) qb.andWhere('budget.fiscal_year = :fiscal_year', { fiscal_year: query.fiscal_year });
    if (query.period_type) qb.andWhere('budget.period_type = :period_type', { period_type: query.period_type });
    if (query.department_id) qb.andWhere('budget.department_id = :department_id', { department_id: query.department_id });
    if (query.project_id) qb.andWhere('budget.project_id = :project_id', { project_id: query.project_id });
    if (query.search?.trim()) {
      qb.andWhere(
        '(LOWER(budget.code) LIKE :search OR LOWER(budget.name) LIKE :search)',
        { search: `%${query.search.trim().toLowerCase()}%` },
      );
    }

    const [items, total] = await qb
      .leftJoinAndSelect('budget.created_by', 'creator')
      .leftJoinAndSelect('budget.approved_by', 'approver')
      .orderBy('budget.fiscal_year', 'DESC')
      .addOrderBy('budget.created_at', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async detail(actor: Actor, id: string) {
    const budget = await this.getBudget(actor, id);

    const lines = await this.db
      .getRepository(BudgetLine)
      .createQueryBuilder('line')
      .leftJoinAndSelect('line.account', 'account')
      .where('line.budget_id = :id AND line.organization_id = :org', { id, org: this.org(actor) })
      .orderBy('line.period', 'ASC')
      .getMany();

    return {
      ...budget,
      lines,
    };
  }

  private generatePeriods(startDate: Date, endDate: Date, periodType: BudgetPeriodType): Array<{ period: number; start: Date; end: Date }> {
    const periods = [];
    const start = new Date(startDate);
    const end = new Date(endDate);
    let period = 1;

    let currentStart = new Date(start);

    while (currentStart <= end) {
      let currentEnd = new Date(currentStart);

      switch (periodType) {
        case BudgetPeriodType.MONTHLY:
          currentEnd.setMonth(currentEnd.getMonth() + 1);
          currentEnd.setDate(0); // Last day of month
          break;
        case BudgetPeriodType.QUARTERLY:
          currentEnd.setMonth(currentEnd.getMonth() + 3);
          currentEnd.setDate(0);
          break;
        case BudgetPeriodType.SEMI_ANNUAL:
          currentEnd.setMonth(currentEnd.getMonth() + 6);
          currentEnd.setDate(0);
          break;
        case BudgetPeriodType.ANNUAL:
          currentEnd = new Date(end);
          break;
        default:
          currentEnd = new Date(end);
      }

      if (currentEnd > end) {
        currentEnd = new Date(end);
      }

      periods.push({
        period,
        start: new Date(currentStart),
        end: new Date(currentEnd),
      });

      period++;
      currentStart = new Date(currentEnd);
      currentStart.setDate(currentStart.getDate() + 1);

      if (periodType === BudgetPeriodType.ANNUAL) break;
    }

    return periods;
  }

  async create(actor: Actor, dto: CreateBudgetDto) {
    return this.db.transaction(async (manager) => {
      // Check for duplicate code
      const existing = await manager.getRepository(Budget).findOne({
        where: { organization_id: this.org(actor), code: dto.code },
      });
      if (existing) {
        throw new ConflictException('Budget code already exists');
      }

      // Validate accounts in lines
      for (const line of dto.lines) {
        const account = await manager.getRepository(Account).findOne({
          where: { id: line.account_id, organization_id: this.org(actor) },
        });
        if (!account) {
          throw new NotFoundException(`Account ${line.account_id} not found`);
        }
      }

      // Generate periods if not provided
      const periods = this.generatePeriods(
        new Date(dto.start_date),
        new Date(dto.end_date),
        dto.period_type || BudgetPeriodType.ANNUAL
      );

      const budget = manager.getRepository(Budget).create({
        organization_id: this.org(actor),
        created_by_id: actor.id,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        type: dto.type,
        period_type: dto.period_type || BudgetPeriodType.ANNUAL,
        fiscal_year: dto.fiscal_year,
        start_date: new Date(dto.start_date),
        end_date: new Date(dto.end_date),
        currency: dto.currency || 'USD',
        status: BudgetStatus.DRAFT,
        parent_budget_id: dto.parent_budget_id,
        department_id: dto.department_id,
        project_id: dto.project_id,
        assumptions: dto.assumptions ? JSON.parse(dto.assumptions) : null,
      });

      const savedBudget = await manager.getRepository(Budget).save(budget);

      // Create budget lines
      const budgetLines = dto.lines.map((line, index) => {
        const period = periods[index] || periods[periods.length - 1];
        return manager.getRepository(BudgetLine).create({
          organization_id: this.org(actor),
          budget_id: savedBudget.id,
          account_id: line.account_id,
          period: line.period,
          period_start_date: period.start,
          period_end_date: period.end,
          budgeted_amount: line.budgeted_amount,
          notes: line.notes,
        });
      });

      await manager.getRepository(BudgetLine).save(budgetLines);

      // Calculate totals
      const totalBudgeted = dto.lines.reduce((sum, line) => sum + line.budgeted_amount, 0);
      savedBudget.total_budgeted_amount = totalBudgeted;
      await manager.getRepository(Budget).save(savedBudget);

      return this.getBudget(actor, savedBudget.id, manager);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateBudgetDto) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.DRAFT) {
        throw new BadRequestException('Can only update draft budgets');
      }

      if (dto.name) budget.name = dto.name;
      if (dto.description !== undefined) budget.description = dto.description;
      if (dto.period_type) budget.period_type = dto.period_type;
      if (dto.start_date) budget.start_date = new Date(dto.start_date);
      if (dto.end_date) budget.end_date = new Date(dto.end_date);
      if (dto.parent_budget_id !== undefined) budget.parent_budget_id = dto.parent_budget_id;
      if (dto.department_id !== undefined) budget.department_id = dto.department_id;
      if (dto.project_id !== undefined) budget.project_id = dto.project_id;
      if (dto.assumptions !== undefined) budget.assumptions = dto.assumptions ? JSON.parse(dto.assumptions) : null;

      return manager.getRepository(Budget).save(budget);
    });
  }

  async submit(actor: Actor, id: string, dto: SubmitBudgetDto) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.DRAFT) {
        throw new BadRequestException('Can only submit draft budgets');
      }

      budget.status = BudgetStatus.SUBMITTED;
      budget.submitted_by_id = actor.id;
      budget.submitted_at = new Date();

      return manager.getRepository(Budget).save(budget);
    });
  }

  async approve(actor: Actor, id: string, dto: ApproveBudgetDto) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.SUBMITTED && budget.status !== BudgetStatus.UNDER_REVIEW) {
        throw new BadRequestException('Can only approve submitted or under review budgets');
      }

      budget.status = BudgetStatus.APPROVED;
      budget.approved_by_id = actor.id;
      budget.approved_at = new Date();

      return manager.getRepository(Budget).save(budget);
    });
  }

  async activate(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.APPROVED) {
        throw new BadRequestException('Can only activate approved budgets');
      }

      budget.status = BudgetStatus.ACTIVE;
      return manager.getRepository(Budget).save(budget);
    });
  }

  async close(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.ACTIVE) {
        throw new BadRequestException('Can only close active budgets');
      }

      budget.status = BudgetStatus.CLOSED;
      return manager.getRepository(Budget).save(budget);
    });
  }

  async delete(actor: Actor, id: string) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, id, manager);

      if (budget.status !== BudgetStatus.DRAFT) {
        throw new BadRequestException('Can only delete draft budgets');
      }

      await manager.getRepository(BudgetLine).delete({
        budget_id: id,
        organization_id: this.org(actor),
      });

      await manager.getRepository(Budget).remove(budget);

      return { success: true };
    });
  }

  async updateActuals(actor: Actor, budgetId: string, asOfDate: Date = new Date()) {
    return this.db.transaction(async (manager) => {
      const budget = await this.getBudget(actor, budgetId, manager);

      const lines = await manager.getRepository(BudgetLine).find({
        where: { budget_id: budgetId, organization_id: this.org(actor) },
      });

      let totalActual = 0;

      for (const line of lines) {
        // Get actual transactions for this account in this period
        const transactions = await manager
          .getRepository(FinancialTransaction)
          .createQueryBuilder('txn')
          .where('txn.account_id = :accountId AND txn.organization_id = :org', {
            accountId: line.account_id,
            org: this.org(actor),
          })
          .andWhere('txn.status = :status', { status: TransactionStatus.POSTED })
          .andWhere('txn.transaction_date >= :startDate', { startDate: line.period_start_date })
          .andWhere('txn.transaction_date <= :endDate', { endDate: line.period_end_date })
          .andWhere('txn.transaction_date <= :asOfDate', { asOfDate })
          .getMany();

        let actualAmount = 0;
        for (const txn of transactions) {
          actualAmount += txn.signed_amount;
        }

        line.actual_amount = actualAmount;
        line.variance = actualAmount - line.budgeted_amount;
        line.variance_percentage = line.budgeted_amount !== 0
          ? (line.variance / line.budgeted_amount) * 100
          : 0;
        line.committed_amount = 0; // TODO: Calculate from POs/commitments
        line.available_amount = line.budgeted_amount - actualAmount - line.committed_amount;

        await manager.getRepository(BudgetLine).save(line);
        totalActual += actualAmount;
      }

      budget.total_actual_amount = totalActual;
      budget.total_variance = totalActual - budget.total_budgeted_amount;
      budget.variance_percentage = budget.total_budgeted_amount !== 0
        ? (budget.total_variance / budget.total_budgeted_amount) * 100
        : 0;

      await manager.getRepository(Budget).save(budget);

      return this.getBudget(actor, budgetId, manager);
    });
  }

  async getVarianceReport(actor: Actor, budgetId: string, period?: number) {
    const budget = await this.getBudget(actor, budgetId);

    const qb = this.db
      .getRepository(BudgetLine)
      .createQueryBuilder('line')
      .leftJoinAndSelect('line.account', 'account')
      .where('line.budget_id = :budgetId AND line.organization_id = :org', {
        budgetId,
        org: this.org(actor),
      });

    if (period) {
      qb.andWhere('line.period = :period', { period });
    }

    const lines = await qb.orderBy('line.period', 'ASC').addOrderBy('account.code', 'ASC').getMany();

    return {
      budget: {
        id: budget.id,
        code: budget.code,
        name: budget.name,
        fiscal_year: budget.fiscal_year,
        period_type: budget.period_type,
        total_budgeted: budget.total_budgeted_amount,
        total_actual: budget.total_actual_amount,
        total_variance: budget.total_variance,
        variance_percentage: budget.variance_percentage,
      },
      lines: lines.map((line) => ({
        period: line.period,
        period_start: line.period_start_date,
        period_end: line.period_end_date,
        account_code: line.account?.code,
        account_name: line.account?.name,
        budgeted: line.budgeted_amount,
        actual: line.actual_amount,
        variance: line.variance,
        variance_percentage: line.variance_percentage,
        committed: line.committed_amount,
        available: line.available_amount,
      })),
    };
  }
}