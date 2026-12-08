import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FpnaPlan,
  FpnaPlanStatus,
  FpnaPlanType,
} from '../entities/fpna-plan.entity';
import {
  FpnaBudgetLine,
  FpnaCategory,
  REVENUE_CATEGORIES,
  VarianceStatus,
} from '../entities/fpna-budget-line.entity';
import {
  FpnaAssumptions,
  FpnaScenario,
  FpnaScenarioType,
} from '../entities/fpna-scenario.entity';
import {
  FpnaVarianceAlert,
  VarianceAlertSeverity,
  VarianceAlertStatus,
} from '../entities/fpna-variance-alert.entity';
import {
  ActualsInputDto,
  CreateBudgetLineDto,
  CreateFpnaPlanDto,
  CreateScenarioDto,
  ListFpnaPlansDto,
  RollingForecastDto,
  SubmitActualsDto,
  UpdateBudgetLineDto,
  UpdateFpnaPlanDto,
  UpdateScenarioDto,
  UpdateVarianceAlertDto,
} from '../dto';

const PLAN_TRANSITIONS: Record<FpnaPlanStatus, FpnaPlanStatus[]> = {
  [FpnaPlanStatus.DRAFT]: [FpnaPlanStatus.SUBMITTED],
  [FpnaPlanStatus.SUBMITTED]: [FpnaPlanStatus.UNDER_REVIEW, FpnaPlanStatus.DRAFT],
  [FpnaPlanStatus.UNDER_REVIEW]: [FpnaPlanStatus.APPROVED, FpnaPlanStatus.DRAFT],
  [FpnaPlanStatus.APPROVED]: [FpnaPlanStatus.ACTIVE, FpnaPlanStatus.DRAFT],
  [FpnaPlanStatus.ACTIVE]: [FpnaPlanStatus.LOCKED],
  [FpnaPlanStatus.LOCKED]: [],
};

const DEFAULT_ASSUMPTIONS: Record<FpnaScenarioType, FpnaAssumptions> = {
  [FpnaScenarioType.BASE]: { growthRate: 0, costInflation: 0, headcountChange: 0, probabilityWeight: 60 },
  [FpnaScenarioType.BEST_CASE]: { growthRate: 15, costInflation: 2, headcountChange: 5, probabilityWeight: 20 },
  [FpnaScenarioType.WORST_CASE]: { growthRate: -8, costInflation: 6, headcountChange: -3, probabilityWeight: 15 },
  [FpnaScenarioType.STRESS_TEST]: { growthRate: -20, costInflation: 10, headcountChange: -10, probabilityWeight: 5 },
  [FpnaScenarioType.CUSTOM]: { growthRate: 0, costInflation: 0, headcountChange: 0, probabilityWeight: 0 },
};

@Injectable()
export class FpnaService {
  constructor(
    @InjectRepository(FpnaPlan) private readonly planRepo: Repository<FpnaPlan>,
    @InjectRepository(FpnaBudgetLine) private readonly lineRepo: Repository<FpnaBudgetLine>,
    @InjectRepository(FpnaScenario) private readonly scenarioRepo: Repository<FpnaScenario>,
    @InjectRepository(FpnaVarianceAlert) private readonly alertRepo: Repository<FpnaVarianceAlert>,
  ) {}

  // ---------- helpers ----------

  private round(value: number, digits = 2): number {
    const factor = Math.pow(10, digits);
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  private isRevenue(line: Pick<FpnaBudgetLine, 'category'>): boolean {
    return REVENUE_CATEGORIES.includes(line.category);
  }

  computeVariance(line: FpnaBudgetLine): { varianceAmount: number; variancePercent: number; status: VarianceStatus } {
    const budget = Number(line.budgetAmount) || 0;
    const actual = Number(line.actualAmount) || 0;
    const varianceAmount = this.round(actual - budget, 2);
    const variancePercent = budget !== 0 ? this.round((varianceAmount / Math.abs(budget)) * 100, 2) : 0;
    const magnitude = Math.abs(variancePercent);
    const overBudget = varianceAmount > 0;
    const isFavourable = this.isRevenue(line) ? !overBudget : overBudget;
    let status: VarianceStatus = VarianceStatus.ON_TRACK;
    if (magnitude > 5) status = isFavourable ? VarianceStatus.FAVORABLE : VarianceStatus.UNFAVORABLE;
    return { varianceAmount, variancePercent, status };
  }

  private async findPlanOrFail(organizationId: string, id: string): Promise<FpnaPlan> {
    const plan = await this.planRepo.findOne({ where: { id, organizationId, archived: false } });
    if (!plan) throw new NotFoundException(`FP&A plan ${id} not found`);
    return plan;
  }

  private assertEditable(plan: FpnaPlan) {
    if ([FpnaPlanStatus.LOCKED, FpnaPlanStatus.APPROVED].includes(plan.status)) {
      throw new BadRequestException(`Plan in ${plan.status} state cannot be modified`);
    }
  }

  private async recalcPlanTotals(organizationId: string, planId: string): Promise<void> {
    const lines = await this.lineRepo.find({ where: { organizationId, planId } });
    const revenue = lines.filter((l) => this.isRevenue(l)).reduce((s, l) => s + Number(l.actualAmount), 0);
    const expense = lines.filter((l) => !this.isRevenue(l)).reduce((s, l) => s + Number(l.actualAmount), 0);
    const budgetRevenue = lines.filter((l) => this.isRevenue(l)).reduce((s, l) => s + Number(l.budgetAmount), 0);
    const budgetExpense = lines.filter((l) => !this.isRevenue(l)).reduce((s, l) => s + Number(l.budgetAmount), 0);
    const budgetTotal = this.round(budgetRevenue - budgetExpense, 2);
    const actualTotal = this.round(revenue - expense, 2);
    await this.planRepo.update({ id: planId, organizationId }, {
      budgetTotal,
      actualTotal,
      varianceTotal: this.round(actualTotal - budgetTotal, 2),
    });
  }

  private async raiseVarianceAlerts(organizationId: string, planId: string, line: FpnaBudgetLine) {
    const { variancePercent, status } = this.computeVariance(line);
    if (status === VarianceStatus.ON_TRACK) return;
    const magnitude = Math.abs(variancePercent);
    const threshold = 15;
    const severity = magnitude >= 30 ? VarianceAlertSeverity.CRITICAL : magnitude >= 15 ? VarianceAlertSeverity.WARNING : VarianceAlertSeverity.INFO;
    const existing = await this.alertRepo.findOne({ where: { organizationId, planId, budgetLineId: line.id, status: VarianceAlertStatus.OPEN } });
    const message = `${line.category} ${line.costCenter} (${line.period}) is ${variancePercent > 0 ? 'over' : 'under'} budget by ${magnitude.toFixed(2)}%`;
    if (existing) {
      existing.message = message;
      existing.severity = severity;
      existing.thresholdPercent = threshold;
      await this.alertRepo.save(existing);
      return;
    }
    await this.alertRepo.save(this.alertRepo.create({
      organizationId,
      planId,
      budgetLineId: line.id,
      thresholdPercent: threshold,
      severity,
      title: `Budget variance: ${line.costCenter} / ${line.period}`,
      message,
      status: VarianceAlertStatus.OPEN,
    }));
  }

  // ---------- plans ----------

  async createPlan(organizationId: string, dto: CreateFpnaPlanDto, userId: string): Promise<FpnaPlan> {
    const plan = this.planRepo.create({
      organizationId,
      createdById: userId,
      planCode: `FPNA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      name: dto.name,
      fiscalYear: dto.fiscalYear,
      planType: dto.planType ?? FpnaPlanType.OPERATING,
      owner: dto.owner,
      currency: dto.currency ?? 'INR',
      periodStart: dto.periodStart ? new Date(dto.periodStart) : undefined,
      periodEnd: dto.periodEnd ? new Date(dto.periodEnd) : undefined,
      status: FpnaPlanStatus.DRAFT,
    });
    return this.planRepo.save(plan);
  }

  async listPlans(organizationId: string, query: ListFpnaPlansDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const qb = this.planRepo.createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.archived = false')
      .orderBy('p.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) qb.andWhere('(LOWER(p.name) ILIKE :s OR LOWER(p.planCode) ILIKE :s)', { s: `%${query.search}%` });
    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.planType) qb.andWhere('p.planType = :planType', { planType: query.planType });
    if (query.fiscalYear) qb.andWhere('p.fiscalYear = :fy', { fy: query.fiscalYear });
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getPlan(organizationId: string, id: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    const [budgetLines, scenarios, alerts] = await Promise.all([
      this.lineRepo.find({ where: { organizationId, planId: id }, order: { costCenter: 'ASC', period: 'ASC' } }),
      this.scenarioRepo.find({ where: { organizationId, planId: id, archived: false }, order: { createdAt: 'ASC' } }),
      this.alertRepo.find({ where: { organizationId, planId: id }, order: { createdAt: 'DESC' }, take: 100 }),
    ]);
    return { ...plan, budgetLines, scenarios, varianceAlerts: alerts };
  }

  async updatePlan(organizationId: string, id: string, dto: UpdateFpnaPlanDto) {
    const plan = await this.findPlanOrFail(organizationId, id);
    if (dto.status && dto.status !== plan.status) {
      this.assertPlanTransition(plan.status, dto.status);
      plan.status = dto.status;
    }
    if (dto.name) plan.name = dto.name;
    if (dto.planType) plan.planType = dto.planType;
    if (dto.owner) plan.owner = dto.owner;
    if (dto.periodStart) plan.periodStart = new Date(dto.periodStart);
    if (dto.periodEnd) plan.periodEnd = new Date(dto.periodEnd);
    return this.planRepo.save(plan);
  }

  private assertPlanTransition(from: FpnaPlanStatus, to: FpnaPlanStatus) {
    if (!(PLAN_TRANSITIONS[from] ?? []).includes(to)) {
      throw new BadRequestException(`Invalid plan transition from ${from} to ${to}`);
    }
  }

  async transitionPlan(organizationId: string, id: string, status: FpnaPlanStatus, userId?: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    this.assertPlanTransition(plan.status, status);
    if (status === FpnaPlanStatus.APPROVED) {
      const count = await this.lineRepo.count({ where: { organizationId, planId: id } });
      if (count === 0) throw new BadRequestException('Cannot approve a plan without budget lines');
    }
    if (status === FpnaPlanStatus.APPROVED) {
      plan.approvedBy = userId;
      plan.approvedAt = new Date();
    }
    plan.status = status;
    return this.planRepo.save(plan);
  }

  async archivePlan(organizationId: string, id: string) {
    const plan = await this.findPlanOrFail(organizationId, id);
    plan.archived = true;
    return this.planRepo.save(plan);
  }

  // ---------- budget lines ----------

  async createBudgetLines(organizationId: string, planId: string, dtos: CreateBudgetLineDto[]) {
    const plan = await this.findPlanOrFail(organizationId, planId);
    this.assertEditable(plan);
    if (!dtos?.length) throw new BadRequestException('At least one budget line is required');
    const lines = dtos.map((dto) => {
      const line = this.lineRepo.create({
        organizationId,
        planId,
        category: dto.category,
        costCenter: dto.costCenter,
        accountCode: dto.accountCode,
        period: dto.period,
        budgetAmount: this.round(dto.budgetAmount, 2),
        actualAmount: this.round(dto.actualAmount ?? 0, 2),
        owner: dto.owner,
        notes: dto.notes,
      });
      const variance = this.computeVariance(line);
      line.varianceAmount = variance.varianceAmount;
      line.variancePercent = variance.variancePercent;
      line.varianceStatus = variance.status;
      return line;
    });
    const saved = await this.lineRepo.save(lines);
    await this.recalcPlanTotals(organizationId, planId);
    for (const line of saved) await this.raiseVarianceAlerts(organizationId, planId, line);
    return saved;
  }

  async listBudgetLines(organizationId: string, planId: string, costCenter?: string, category?: FpnaCategory) {
    await this.findPlanOrFail(organizationId, planId);
    const where: any = { organizationId, planId };
    if (costCenter) where.costCenter = costCenter;
    if (category) where.category = category;
    const data = await this.lineRepo.find({ where, order: { costCenter: 'ASC', period: 'ASC' } });
    return { data, total: data.length };
  }

  async updateBudgetLine(organizationId: string, planId: string, lineId: string, dto: UpdateBudgetLineDto) {
    const plan = await this.findPlanOrFail(organizationId, planId);
    this.assertEditable(plan);
    const line = await this.lineRepo.findOne({ where: { id: lineId, organizationId, planId } });
    if (!line) throw new NotFoundException(`Budget line ${lineId} not found`);
    if (dto.category) line.category = dto.category;
    if (dto.costCenter) line.costCenter = dto.costCenter;
    if (dto.period) line.period = dto.period;
    if (dto.budgetAmount !== undefined) line.budgetAmount = this.round(dto.budgetAmount, 2);
    if (dto.actualAmount !== undefined) line.actualAmount = this.round(dto.actualAmount, 2);
    if (dto.owner) line.owner = dto.owner;
    if (dto.notes !== undefined) line.notes = dto.notes;
    const variance = this.computeVariance(line);
    line.varianceAmount = variance.varianceAmount;
    line.variancePercent = variance.variancePercent;
    line.varianceStatus = variance.status;
    const saved = await this.lineRepo.save(line);
    await this.recalcPlanTotals(organizationId, planId);
    await this.raiseVarianceAlerts(organizationId, planId, saved);
    return saved;
  }

  async submitActuals(organizationId: string, planId: string, dto: SubmitActualsDto) {
    const plan = await this.findPlanOrFail(organizationId, planId);
    this.assertEditable(plan);
    const results: FpnaBudgetLine[] = [];
    for (const input of dto.lines) {
      const line = await this.lineRepo.findOne({
        where: { organizationId, planId, costCenter: input.costCenter, period: input.period },
      });
      if (!line) {
        throw new BadRequestException(`No budget line found for ${input.costCenter} / ${input.period}`);
      }
      line.actualAmount = this.round(input.actualAmount, 2);
      const variance = this.computeVariance(line);
      line.varianceAmount = variance.varianceAmount;
      line.variancePercent = variance.variancePercent;
      line.varianceStatus = variance.status;
      const saved = await this.lineRepo.save(line);
      await this.raiseVarianceAlerts(organizationId, planId, saved);
      results.push(saved);
    }
    await this.recalcPlanTotals(organizationId, planId);
    return results;
  }

  async recalcVariance(organizationId: string, planId: string) {
    await this.findPlanOrFail(organizationId, planId);
    const lines = await this.lineRepo.find({ where: { organizationId, planId } });
    for (const line of lines) {
      const variance = this.computeVariance(line);
      line.varianceAmount = variance.varianceAmount;
      line.variancePercent = variance.variancePercent;
      line.varianceStatus = variance.status;
      await this.lineRepo.save(line);
      await this.raiseVarianceAlerts(organizationId, planId, line);
    }
    await this.recalcPlanTotals(organizationId, planId);
    return { recalculated: lines.length };
  }

  // ---------- forecast ----------

  async rollingForecast(organizationId: string, planId: string, dto: RollingForecastDto) {
    await this.findPlanOrFail(organizationId, planId);
    const periods = dto.periods ?? 3;
    const lines = await this.lineRepo.find({ where: { organizationId, planId } });
    const byCostCenter = new Map<string, FpnaBudgetLine[]>();
    for (const line of lines) {
      const list = byCostCenter.get(line.costCenter) ?? [];
      list.push(line);
      byCostCenter.set(line.costCenter, list);
    }
    const forecast: any[] = [];
    for (const [costCenter, group] of byCostCenter.entries()) {
      const ordered = [...group].sort((a, b) => a.period.localeCompare(b.period));
      const actuals = ordered.map((l) => Number(l.actualAmount) || 0);
      const budgets = ordered.map((l) => Number(l.budgetAmount) || 0);
      const n = actuals.length;
      let slope = 0;
      if (n >= 2) {
        const xMean = (n - 1) / 2;
        const yMean = actuals.reduce((s, v) => s + v, 0) / n;
        let numerator = 0;
        let denominator = 0;
        actuals.forEach((y, i) => {
          numerator += (i - xMean) * (y - yMean);
          denominator += Math.pow(i - xMean, 2);
        });
        slope = denominator === 0 ? 0 : numerator / denominator;
      }
      const last = n > 0 ? actuals[n - 1] : 0;
      const periodNames = ordered.map((l) => l.period);
      for (let p = 1; p <= periods; p++) {
        const seasonalFactor = n > 0 ? 1 + Math.sin((n + p) / 3) * 0.05 : 1;
        const value = Math.max(0, (last + slope * p) * seasonalFactor);
        forecast.push({
          costCenter,
          period: periodNames.length ? `P${periodNames.length + p}` : `P${p}`,
          forecastAmount: this.round(value, 2),
          trendPerPeriod: this.round(slope, 2),
          budgetReference: this.round(budgets.length ? budgets[budgets.length - 1] : 0, 2),
        });
      }
    }
    return { planId, periods, points: forecast };
  }

  // ---------- scenarios ----------

  async createScenario(organizationId: string, planId: string, dto: CreateScenarioDto) {
    await this.findPlanOrFail(organizationId, planId);
    const scenarioType = dto.scenarioType ?? FpnaScenarioType.CUSTOM;
    const assumptions = { ...DEFAULT_ASSUMPTIONS[scenarioType], ...(dto.assumptions ?? {}) };
    const projection = await this.projectScenario(organizationId, planId, assumptions);
    const scenario = this.scenarioRepo.create({
      organizationId,
      planId,
      name: dto.name,
      scenarioType,
      assumptions,
      projectedRevenue: projection.projectedRevenue,
      projectedCost: projection.projectedCost,
      projectedMargin: projection.projectedMargin,
      probabilityWeight: dto.probabilityWeight ?? assumptions.probabilityWeight ?? 0,
      isPrimary: dto.isPrimary ?? false,
    });
    if (scenario.isPrimary) {
      await this.scenarioRepo.update({ organizationId, planId }, { isPrimary: false });
    }
    return this.scenarioRepo.save(scenario);
  }

  private async projectScenario(organizationId: string, planId: string, assumptions: FpnaAssumptions) {
    const lines = await this.lineRepo.find({ where: { organizationId, planId } });
    const revenueBase = lines.filter((l) => this.isRevenue(l)).reduce((s, l) => s + Number(l.budgetAmount), 0);
    const costBase = lines.filter((l) => !this.isRevenue(l)).reduce((s, l) => s + Number(l.budgetAmount), 0);
    const growth = (assumptions.growthRate ?? 0) / 100;
    const inflation = (assumptions.costInflation ?? 0) / 100;
    const headcount = (assumptions.headcountChange ?? 0) / 100;
    const revenueGrowth = (assumptions.revenueGrowth ?? growth) / 100;
    const expenseReduction = (assumptions.expenseReduction ?? 0) / 100;
    const projectedRevenue = this.round(revenueBase * (1 + revenueGrowth), 2);
    const projectedCost = this.round(
      costBase * (1 + inflation + headcount) * (1 - expenseReduction),
      2,
    );
    const projectedMargin = projectedRevenue === 0 ? 0 : this.round(((projectedRevenue - projectedCost) / projectedRevenue) * 100, 2);
    return { projectedRevenue, projectedCost, projectedMargin };
  }

  async listScenarios(organizationId: string, planId: string) {
    await this.findPlanOrFail(organizationId, planId);
    const data = await this.scenarioRepo.find({ where: { organizationId, planId, archived: false }, order: { createdAt: 'ASC' } });
    return { data, total: data.length };
  }

  async updateScenario(organizationId: string, planId: string, scenarioId: string, dto: UpdateScenarioDto) {
    await this.findPlanOrFail(organizationId, planId);
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId, organizationId, planId } });
    if (!scenario) throw new NotFoundException(`Scenario ${scenarioId} not found`);
    if (dto.name) scenario.name = dto.name;
    if (dto.assumptions) scenario.assumptions = { ...(scenario.assumptions ?? {}), ...dto.assumptions };
    if (dto.probabilityWeight !== undefined) scenario.probabilityWeight = dto.probabilityWeight;
    if (dto.isPrimary !== undefined) {
      scenario.isPrimary = dto.isPrimary;
      if (dto.isPrimary) await this.scenarioRepo.update({ organizationId, planId }, { isPrimary: false });
    }
    const projection = await this.projectScenario(organizationId, planId, scenario.assumptions ?? {});
    scenario.projectedRevenue = projection.projectedRevenue;
    scenario.projectedCost = projection.projectedCost;
    scenario.projectedMargin = projection.projectedMargin;
    return this.scenarioRepo.save(scenario);
  }

  async compareScenarios(organizationId: string, planId: string) {
    await this.findPlanOrFail(organizationId, planId);
    const scenarios = await this.scenarioRepo.find({ where: { organizationId, planId, archived: false } });
    if (!scenarios.length) return { scenarios: [], best: null, spread: 0 };
    const sorted = [...scenarios].sort((a, b) => Number(b.projectedMargin) - Number(a.projectedMargin));
    const margins = scenarios.map((s) => Number(s.projectedMargin));
    const weighted = scenarios.reduce((s, sc) => s + Number(sc.projectedMargin) * (Number(sc.probabilityWeight) || 0), 0);
    const weightSum = scenarios.reduce((s, sc) => s + (Number(sc.probabilityWeight) || 0), 0);
    return {
      scenarios,
      best: sorted[0],
      spread: this.round(Math.max(...margins) - Math.min(...margins), 2),
      probabilityWeightedMargin: weightSum ? this.round(weighted / weightSum, 2) : 0,
    };
  }

  // ---------- alerts ----------

  async listAlerts(organizationId: string, planId?: string) {
    const where: any = { organizationId };
    if (planId) where.planId = planId;
    const data = await this.alertRepo.find({ where, order: { createdAt: 'DESC' }, take: 200 });
    return { data, total: data.length };
  }

  async updateAlert(organizationId: string, alertId: string, dto: UpdateVarianceAlertDto, userId?: string) {
    const alert = await this.alertRepo.findOne({ where: { id: alertId, organizationId } });
    if (!alert) throw new NotFoundException(`Variance alert ${alertId} not found`);
    if (dto.status) {
      alert.status = dto.status;
      if (dto.status === VarianceAlertStatus.RESOLVED) {
        alert.resolvedBy = userId;
        alert.resolvedAt = new Date();
      }
    }
    return this.alertRepo.save(alert);
  }

  // ---------- analytics ----------

  async costCenters(organizationId: string, planId: string) {
    const lines = await this.lineRepo.find({ where: { organizationId, planId } });
    const map = new Map<string, { budget: number; actual: number; variance: number; periods: number }>();
    for (const line of lines) {
      const entry = map.get(line.costCenter) ?? { budget: 0, actual: 0, variance: 0, periods: 0 };
      entry.budget = this.round(entry.budget + Number(line.budgetAmount), 2);
      entry.actual = this.round(entry.actual + Number(line.actualAmount), 2);
      entry.variance = this.round(entry.variance + Number(line.varianceAmount), 2);
      entry.periods += 1;
      map.set(line.costCenter, entry);
    }
    const data = Array.from(map.entries()).map(([costCenter, values]) => ({
      costCenter,
      ...values,
      utilization: values.budget ? this.round((values.actual / values.budget) * 100, 2) : 0,
    })).sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance));
    return { data, total: data.length };
  }

  async planComparison(organizationId: string, planIds: string[]) {
    const plans = await this.planRepo.find({ where: { organizationId } });
    const selected = plans.filter((p) => planIds?.includes(p.id));
    return {
      data: selected.map((p) => ({
        planId: p.id,
        name: p.name,
        fiscalYear: p.fiscalYear,
        budgetTotal: p.budgetTotal,
        actualTotal: p.actualTotal,
        varianceTotal: p.varianceTotal,
        utilization: p.budgetTotal ? this.round((Number(p.actualTotal) / Number(p.budgetTotal)) * 100, 2) : 0,
      })),
      total: selected.length,
    };
  }

  async summary(organizationId: string) {
    const [plans, byStatusRaw, lines, alerts] = await Promise.all([
      this.planRepo.find({ where: { organizationId, archived: false } }),
      this.planRepo.createQueryBuilder('p').select('p.status', 'status').addSelect('COUNT(*)', 'count')
        .where('p.organizationId = :organizationId AND p.archived = false', { organizationId }).groupBy('p.status').getRawMany(),
      this.lineRepo.find({ where: { organizationId } }),
      this.alertRepo.find({ where: { organizationId } }),
    ]);
    const favorable = lines.filter((l) => l.varianceStatus === VarianceStatus.FAVORABLE).length;
    const unfavorable = lines.filter((l) => l.varianceStatus === VarianceStatus.UNFAVORABLE).length;
    return {
      totalPlans: plans.length,
      byStatus: Object.fromEntries(byStatusRaw.map((r) => [r.status, Number(r.count)])),
      totalBudget: this.round(plans.reduce((s, p) => s + Number(p.budgetTotal), 0), 2),
      totalActual: this.round(plans.reduce((s, p) => s + Number(p.actualTotal), 0), 2),
      totalVariance: this.round(plans.reduce((s, p) => s + Number(p.varianceTotal), 0), 2),
      budgetLines: lines.length,
      favorableLines: favorable,
      unfavorableLines: unfavorable,
      openAlerts: alerts.filter((a) => a.status === VarianceAlertStatus.OPEN).length,
      criticalAlerts: alerts.filter((a) => a.severity === VarianceAlertSeverity.CRITICAL && a.status === VarianceAlertStatus.OPEN).length,
      scenarios: await this.scenarioRepo.count({ where: { organizationId, archived: false } }),
    };
  }
}
