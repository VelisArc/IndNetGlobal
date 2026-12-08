import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import {
  CloudCostRecord,
  CloudEnvironment,
  CloudProvider,
} from '../entities/cloud-cost-record.entity';
import {
  CloudBudget,
  CloudBudgetPeriod,
  CloudBudgetScope,
  CloudBudgetStatus,
} from '../entities/cloud-budget.entity';
import {
  CloudOptimizationRecommendation,
  OPTIMIZATION_SAVINGS_RATIO,
  OptimizationStatus,
  OptimizationType,
} from '../entities/cloud-optimization-recommendation.entity';
import {
  CloudCommitment,
  CommitmentStatus,
} from '../entities/cloud-commitment.entity';
import {
  CreateBudgetDto,
  CreateCommitmentDto,
  CreateCostRecordDto,
  CreateRecommendationDto,
  ForecastQueryDto,
  IngestCostsDto,
  ListCostRecordsDto,
  UpdateBudgetDto,
  UpdateCommitmentDto,
  UpdateRecommendationDto,
} from '../dto';

const ANOMALY_Z_THRESHOLD = 2.5;

@Injectable()
export class CloudFinopsService {
  constructor(
    @InjectRepository(CloudCostRecord) private readonly costRepo: Repository<CloudCostRecord>,
    @InjectRepository(CloudBudget) private readonly budgetRepo: Repository<CloudBudget>,
    @InjectRepository(CloudOptimizationRecommendation) private readonly recommendationRepo: Repository<CloudOptimizationRecommendation>,
    @InjectRepository(CloudCommitment) private readonly commitmentRepo: Repository<CloudCommitment>,
  ) {}

  // ---------- helpers ----------

  private round(value: number, digits = 2): number {
    const factor = Math.pow(10, digits);
    return Math.round((Number(value) || 0) * factor) / factor;
  }

  private periodDays(period: CloudBudgetPeriod): number {
    switch (period) {
      case CloudBudgetPeriod.MONTHLY: return 30;
      case CloudBudgetPeriod.QUARTERLY: return 91;
      default: return 365;
    }
  }

  private periodStart(period: CloudBudgetPeriod, reference = new Date()): Date {
    const days = this.periodDays(period);
    return new Date(reference.getTime() - days * 86400000);
  }

  // ---------- cost records ----------

  async createCostRecord(organizationId: string, dto: CreateCostRecordDto): Promise<CloudCostRecord> {
    const record = this.costRepo.create({
      organizationId,
      provider: dto.provider ?? CloudProvider.AWS,
      accountId: dto.accountId,
      service: dto.service,
      region: dto.region,
      costCenter: dto.costCenter,
      team: dto.team,
      environment: dto.environment ?? CloudEnvironment.PRODUCTION,
      usageAmount: dto.usageAmount ?? 0,
      usageUnit: dto.usageUnit,
      costAmount: this.round(dto.costAmount, 2),
      currency: dto.currency ?? 'USD',
      billingDate: dto.billingDate ? new Date(dto.billingDate) : new Date(),
      tags: dto.tags ?? {},
    });
    return this.costRepo.save(record);
  }

  async ingestCosts(organizationId: string, dto: IngestCostsDto) {
    if (!dto.records?.length) throw new BadRequestException('At least one cost record is required');
    const records = dto.records.map((r) => this.costRepo.create({
      organizationId,
      provider: r.provider ?? CloudProvider.AWS,
      accountId: r.accountId,
      service: r.service,
      region: r.region,
      costCenter: r.costCenter,
      team: r.team,
      environment: r.environment ?? CloudEnvironment.PRODUCTION,
      usageAmount: r.usageAmount ?? 0,
      usageUnit: r.usageUnit,
      costAmount: this.round(r.costAmount, 2),
      currency: r.currency ?? 'USD',
      billingDate: r.billingDate ? new Date(r.billingDate) : new Date(),
      tags: r.tags ?? {},
    }));
    const saved = await this.costRepo.save(records);
    await this.recomputeBudgets(organizationId);
    return { ingested: saved.length, records: saved };
  }

  async listCostRecords(organizationId: string, query: ListCostRecordsDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 50, 200);
    const qb = this.costRepo.createQueryBuilder('c')
      .where('c.organizationId = :organizationId', { organizationId })
      .andWhere('c.archived = false')
      .orderBy('c.billingDate', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    if (query.search) {
      qb.andWhere(
        '(LOWER(c.service) LIKE :search OR LOWER(c.team) LIKE :search OR LOWER(c.costCenter) LIKE :search OR LOWER(c.region) LIKE :search)',
        { search: `%${query.search.toLowerCase()}%` },
      );
    }
    if (query.provider) qb.andWhere('c.provider = :provider', { provider: query.provider });
    if (query.service) qb.andWhere('c.service = :service', { service: query.service });
    if (query.team) qb.andWhere('c.team = :team', { team: query.team });
    if (query.costCenter) qb.andWhere('c.costCenter = :costCenter', { costCenter: query.costCenter });
    if (query.environment) qb.andWhere('c.environment = :environment', { environment: query.environment });
    if (query.fromDate && query.toDate) {
      qb.andWhere('c.billingDate BETWEEN :from AND :to', { from: new Date(query.fromDate), to: new Date(query.toDate) });
    }
    if (query.anomaliesOnly) qb.andWhere('c.anomalyFlag = true');
    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async archiveCostRecord(organizationId: string, id: string) {
    const record = await this.costRepo.findOne({ where: { id, organizationId } });
    if (!record) throw new NotFoundException(`Cost record ${id} not found`);
    record.archived = true;
    return this.costRepo.save(record);
  }

  /**
   * Detects cost anomalies using a z-score against the historical daily spend
   * of the same provider + service combination.
   */
  async detectAnomalies(organizationId: string) {
    const records = await this.costRepo.find({
      where: { organizationId, archived: false },
      order: { billingDate: 'ASC' },
    });
    const groups = new Map<string, CloudCostRecord[]>();
    for (const record of records) {
      const key = `${record.provider}:${record.service}`;
      const list = groups.get(key) ?? [];
      list.push(record);
      groups.set(key, list);
    }
    const anomalies: CloudCostRecord[] = [];
    for (const [, group] of groups.entries()) {
      if (group.length < 4) continue;
      const daily = new Map<string, number>();
      for (const record of group) {
        const key = record.billingDate?.toISOString().slice(0, 10) ?? 'unknown';
        daily.set(key, (daily.get(key) ?? 0) + Number(record.costAmount));
      }
      const series = Array.from(daily.values());
      if (series.length < 4) continue;
      const mean = series.reduce((s, v) => s + v, 0) / series.length;
      const variance = series.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / series.length;
      const stdDev = Math.sqrt(variance);
      if (stdDev === 0) continue;
      for (const record of group) {
        const key = record.billingDate?.toISOString().slice(0, 10) ?? 'unknown';
        const value = daily.get(key) ?? 0;
        const zScore = (value - mean) / stdDev;
        const isAnomaly = zScore > ANOMALY_Z_THRESHOLD;
        record.anomalyScore = this.round(zScore, 4);
        record.anomalyFlag = isAnomaly;
        await this.costRepo.save(record);
        if (isAnomaly) anomalies.push(record);
      }
    }
    return {
      scanned: records.length,
      anomalies: anomalies.length,
      data: anomalies.map((a) => ({
        id: a.id,
        service: a.service,
        provider: a.provider,
        team: a.team,
        billingDate: a.billingDate,
        costAmount: a.costAmount,
        anomalyScore: a.anomalyScore,
      })),
    };
  }

  async listAnomalies(organizationId: string) {
    const data = await this.costRepo.find({
      where: { organizationId, archived: false, anomalyFlag: true },
      order: { billingDate: 'DESC' },
      take: 200,
    });
    return { data, total: data.length };
  }

  // ---------- budgets ----------

  async createBudget(organizationId: string, dto: CreateBudgetDto): Promise<CloudBudget> {
    const period = dto.period ?? CloudBudgetPeriod.MONTHLY;
    const budget = this.budgetRepo.create({
      organizationId,
      name: dto.name,
      scope: dto.scope ?? CloudBudgetScope.TEAM,
      scopeValue: dto.scopeValue,
      period,
      amount: this.round(dto.amount, 2),
      thresholdPercent: dto.thresholdPercent ?? 80,
      alertEmails: dto.alertEmails ?? [],
      startDate: dto.startDate ? new Date(dto.startDate) : new Date(),
      endDate: dto.endDate ? new Date(dto.endDate) : new Date(Date.now() + this.periodDays(period) * 86400000),
      active: true,
      status: CloudBudgetStatus.ON_TRACK,
    });
    return this.budgetRepo.save(budget);
  }

  async listBudgets(organizationId: string) {
    const data = await this.budgetRepo.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
    return { data, total: data.length };
  }

  async updateBudget(organizationId: string, id: string, dto: UpdateBudgetDto) {
    const budget = await this.budgetRepo.findOne({ where: { id, organizationId } });
    if (!budget) throw new NotFoundException(`Budget ${id} not found`);
    if (dto.name) budget.name = dto.name;
    if (dto.amount !== undefined) budget.amount = this.round(dto.amount, 2);
    if (dto.thresholdPercent !== undefined) budget.thresholdPercent = dto.thresholdPercent;
    if (dto.alertEmails) budget.alertEmails = dto.alertEmails;
    if (dto.active !== undefined) budget.active = dto.active;
    const saved = await this.budgetRepo.save(budget);
    await this.recomputeBudgets(organizationId);
    return saved;
  }

  private budgetMatchesRecord(budget: CloudBudget, record: CloudCostRecord): boolean {
    switch (budget.scope) {
      case CloudBudgetScope.ACCOUNT: return true;
      case CloudBudgetScope.TEAM: return budget.scopeValue ? record.team === budget.scopeValue : false;
      case CloudBudgetScope.COST_CENTER: return budget.scopeValue ? record.costCenter === budget.scopeValue : false;
      case CloudBudgetScope.SERVICE: return budget.scopeValue ? record.service === budget.scopeValue : false;
      case CloudBudgetScope.PROVIDER: return budget.scopeValue ? record.provider === budget.scopeValue : false;
      default: return false;
    }
  }

  private async recomputeBudgets(organizationId: string) {
    const budgets = await this.budgetRepo.find({ where: { organizationId, active: true } });
    if (!budgets.length) return;
    const records = await this.costRepo.find({
      where: {
        organizationId,
        archived: false,
        billingDate: Between(new Date(Date.now() - 365 * 86400000), new Date()),
      },
    });
    for (const budget of budgets) {
      const since = this.periodStart(budget.period, budget.startDate ?? new Date());
      const spent = records
        .filter((r) => this.budgetMatchesRecord(budget, r))
        .filter((r) => !r.billingDate || r.billingDate.getTime() >= since.getTime())
        .reduce((s, r) => s + Number(r.costAmount), 0);
      budget.spent = this.round(spent, 2);
      const ratio = budget.amount > 0 ? (spent / Number(budget.amount)) * 100 : 0;
      if (ratio >= 100) budget.status = CloudBudgetStatus.BREACHED;
      else if (ratio >= Number(budget.thresholdPercent)) budget.status = CloudBudgetStatus.WARNING;
      else budget.status = CloudBudgetStatus.ON_TRACK;
      await this.budgetRepo.save(budget);
    }
  }

  async budgetAlerts(organizationId: string) {
    await this.recomputeBudgets(organizationId);
    const budgets = await this.budgetRepo.find({ where: { organizationId, active: true } });
    const alerts = budgets
      .filter((b) => b.status !== CloudBudgetStatus.ON_TRACK)
      .map((b) => ({
        id: b.id,
        name: b.name,
        scope: b.scope,
        scopeValue: b.scopeValue,
        amount: b.amount,
        spent: b.spent,
        utilization: b.amount ? this.round((Number(b.spent) / Number(b.amount)) * 100, 2) : 0,
        status: b.status,
        alertEmails: b.alertEmails,
      }));
    return { data: alerts, total: alerts.length };
  }

  // ---------- recommendations ----------

  async createRecommendation(organizationId: string, dto: CreateRecommendationDto): Promise<CloudOptimizationRecommendation> {
    const ratio = OPTIMIZATION_SAVINGS_RATIO[dto.type];
    const savings = this.round(Number(dto.currentMonthlyCost) * ratio, 2);
    const recommendation = this.recommendationRepo.create({
      organizationId,
      type: dto.type,
      resourceId: dto.resourceId,
      service: dto.service,
      region: dto.region,
      team: dto.team,
      currentMonthlyCost: this.round(dto.currentMonthlyCost, 2),
      estimatedMonthlySavings: savings,
      confidence: dto.confidence,
      effort: dto.effort,
      rationale: dto.rationale ?? this.defaultRationale(dto.type, savings),
      action: dto.action ?? {},
      owner: dto.owner,
      status: OptimizationStatus.OPEN,
    });
    return this.recommendationRepo.save(recommendation);
  }

  private defaultRationale(type: OptimizationType, savings: number): string {
    const templates: Record<OptimizationType, string> = {
      [OptimizationType.RIGHTSIZING]: 'Usage is consistently below the provisioned capacity; rightsizing reduces cost without impacting headroom targets.',
      [OptimizationType.IDLE_RESOURCE]: 'The resource shows no active connections or requests during the analysis window and can be shut down.',
      [OptimizationType.RESERVED_INSTANCE]: 'Steady-state usage supports a reserved instance or savings plan commitment for this service.',
      [OptimizationType.SPOT]: 'The workload is fault tolerant and can be moved to spot capacity to lower unit cost.',
      [OptimizationType.STORAGE_TIERING]: 'Objects are rarely accessed and can be moved to a lower-cost storage tier.',
      [OptimizationType.ORPHANED_VOLUME]: 'The volume is unattached to any running instance and is incurring storage charges.',
      [OptimizationType.AUTOSCALING]: 'Traffic is variable; horizontal or vertical autoscaling removes over-provisioning during off-peak periods.',
      [OptimizationType.COMMITTED_USE]: 'A committed-use discount applies to the predictable baseline spend of this service.',
    };
    return `${templates[type]} Estimated monthly savings: ${savings}.`;
  }

  async listRecommendations(organizationId: string, status?: OptimizationStatus, type?: OptimizationType) {
    const where: any = { organizationId };
    if (status) where.status = status;
    if (type) where.type = type;
    const data = await this.recommendationRepo.find({ where, order: { estimatedMonthlySavings: 'DESC' }, take: 300 });
    return { data, total: data.length };
  }

  async updateRecommendation(organizationId: string, id: string, dto: UpdateRecommendationDto) {
    const recommendation = await this.recommendationRepo.findOne({ where: { id, organizationId } });
    if (!recommendation) throw new NotFoundException(`Recommendation ${id} not found`);
    if (dto.confidence) recommendation.confidence = dto.confidence;
    if (dto.effort) recommendation.effort = dto.effort;
    if (dto.owner) recommendation.owner = dto.owner;
    if (dto.rationale) recommendation.rationale = dto.rationale;
    return this.recommendationRepo.save(recommendation);
  }

  async implementRecommendation(organizationId: string, id: string) {
    const recommendation = await this.recommendationRepo.findOne({ where: { id, organizationId } });
    if (!recommendation) throw new NotFoundException(`Recommendation ${id} not found`);
    if (recommendation.status === OptimizationStatus.IMPLEMENTED) {
      throw new BadRequestException('Recommendation has already been implemented');
    }
    recommendation.status = OptimizationStatus.IMPLEMENTED;
    recommendation.implementedAt = new Date();
    return this.recommendationRepo.save(recommendation);
  }

  async dismissRecommendation(organizationId: string, id: string) {
    const recommendation = await this.recommendationRepo.findOne({ where: { id, organizationId } });
    if (!recommendation) throw new NotFoundException(`Recommendation ${id} not found`);
    recommendation.status = OptimizationStatus.DISMISSED;
    return this.recommendationRepo.save(recommendation);
  }

  // ---------- commitments ----------

  async createCommitment(organizationId: string, dto: CreateCommitmentDto): Promise<CloudCommitment> {
    const start = dto.startDate ? new Date(dto.startDate) : new Date();
    const termMonths = dto.term === '3_year' ? 36 : 12;
    const commitment = this.commitmentRepo.create({
      organizationId,
      type: dto.type,
      provider: dto.provider ?? CloudProvider.AWS,
      service: dto.service,
      region: dto.region,
      term: dto.term,
      upfrontCost: this.round(dto.upfrontCost ?? 0, 2),
      monthlyCost: this.round(dto.monthlyCost ?? 0, 2),
      coveragePercent: this.round(dto.coveragePercent ?? 0, 2),
      utilizationPercent: 0,
      startDate: start,
      endDate: dto.endDate ? new Date(dto.endDate) : new Date(start.getTime() + termMonths * 30 * 86400000),
      status: CommitmentStatus.ACTIVE,
    });
    return this.commitmentRepo.save(commitment);
  }

  async listCommitments(organizationId: string) {
    const commitments = await this.commitmentRepo.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
    const now = Date.now();
    const expiringWindow = 60 * 86400000;
    for (const commitment of commitments) {
      const end = commitment.endDate?.getTime() ?? 0;
      if (end < now) commitment.status = CommitmentStatus.EXPIRED;
      else if (end - now <= expiringWindow) commitment.status = CommitmentStatus.EXPIRING;
      const serviceSpend = await this.serviceSpend(organizationId, commitment.service);
      if (serviceSpend > 0) {
        commitment.coveragePercent = this.round(Math.min(100, (Number(commitment.monthlyCost) / serviceSpend) * 100), 2);
        commitment.utilizationPercent = commitment.coveragePercent;
      }
      await this.commitmentRepo.save(commitment);
    }
    return { data: commitments, total: commitments.length };
  }

  private async serviceSpend(organizationId: string, service: string): Promise<number> {
    const since = new Date(Date.now() - 30 * 86400000);
    const records = await this.costRepo.find({
      where: { organizationId, archived: false, service, billingDate: Between(since, new Date()) },
    });
    return records.reduce((s, r) => s + Number(r.costAmount), 0);
  }

  async updateCommitment(organizationId: string, id: string, dto: UpdateCommitmentDto) {
    const commitment = await this.commitmentRepo.findOne({ where: { id, organizationId } });
    if (!commitment) throw new NotFoundException(`Commitment ${id} not found`);
    if (dto.coveragePercent !== undefined) commitment.coveragePercent = dto.coveragePercent;
    if (dto.utilizationPercent !== undefined) commitment.utilizationPercent = dto.utilizationPercent;
    if (dto.endDate) commitment.endDate = new Date(dto.endDate);
    return this.commitmentRepo.save(commitment);
  }

  // ---------- analytics ----------

  async allocation(organizationId: string, dimension: 'team' | 'costCenter' | 'service' | 'environment' = 'team') {
    const records = await this.costRepo.find({ where: { organizationId, archived: false } });
    const map = new Map<string, { spend: number; usage: number; records: number }>();
    for (const record of records) {
      const key = (record[dimension] as string) || 'unallocated';
      const entry = map.get(key) ?? { spend: 0, usage: 0, records: 0 };
      entry.spend = this.round(entry.spend + Number(record.costAmount), 2);
      entry.usage = this.round(entry.usage + Number(record.usageAmount), 2);
      entry.records += 1;
      map.set(key, entry);
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v.spend, 0);
    const data = Array.from(map.entries())
      .map(([key, value]) => ({
        key,
        ...value,
        share: total ? this.round((value.spend / total) * 100, 2) : 0,
      }))
      .sort((a, b) => b.spend - a.spend);
    return { dimension, data, total: data.length, totalSpend: this.round(total, 2) };
  }

  async forecast(organizationId: string, query: ForecastQueryDto) {
    const days = query.days ?? 30;
    const records = await this.costRepo.find({
      where: { organizationId, archived: false },
      order: { billingDate: 'ASC' },
    });
    const filtered = query.service ? records.filter((r) => r.service === query.service) : records;
    const daily = new Map<string, number>();
    for (const record of filtered) {
      const key = record.billingDate?.toISOString().slice(0, 10) ?? 'unknown';
      daily.set(key, (daily.get(key) ?? 0) + Number(record.costAmount));
    }
    const series = Array.from(daily.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, value]) => ({ date, value }));
    if (series.length < 2) {
      return { points: [], trendPerDay: 0, projectedTotal: 0, confidence: 'low' };
    }
    const n = series.length;
    const xMean = (n - 1) / 2;
    const yMean = series.reduce((s, p) => s + p.value, 0) / n;
    let numerator = 0;
    let denominator = 0;
    series.forEach((p, i) => {
      numerator += (i - xMean) * (p.value - yMean);
      denominator += Math.pow(i - xMean, 2);
    });
    const slope = denominator === 0 ? 0 : numerator / denominator;
    const intercept = yMean - slope * xMean;
    const points: any[] = [];
    const lastDate = new Date(series[n - 1].date);
    for (let d = 1; d <= days; d++) {
      const date = new Date(lastDate.getTime() + d * 86400000);
      const value = Math.max(0, intercept + slope * (n - 1 + d));
      points.push({ date: date.toISOString().slice(0, 10), forecast: this.round(value, 2) });
    }
    const projectedTotal = this.round(points.reduce((s, p) => s + p.forecast, 0), 2);
    return {
      points,
      trendPerDay: this.round(slope, 4),
      projectedTotal,
      historicalDays: n,
      confidence: n >= 14 ? 'high' : n >= 7 ? 'medium' : 'low',
    };
  }

  async summary(organizationId: string) {
    const [records, budgets, recommendations, commitments, anomalies] = await Promise.all([
      this.costRepo.find({ where: { organizationId, archived: false } }),
      this.budgetRepo.find({ where: { organizationId } }),
      this.recommendationRepo.find({ where: { organizationId } }),
      this.commitmentRepo.find({ where: { organizationId } }),
      this.costRepo.count({ where: { organizationId, archived: false, anomalyFlag: true } }),
    ]);
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
    const sixtyDaysAgo = new Date(now.getTime() - 60 * 86400000);
    const current = records.filter((r) => !r.billingDate || r.billingDate.getTime() >= thirtyDaysAgo.getTime())
      .reduce((s, r) => s + Number(r.costAmount), 0);
    const previous = records.filter((r) => r.billingDate && r.billingDate.getTime() >= sixtyDaysAgo.getTime() && r.billingDate.getTime() < thirtyDaysAgo.getTime())
      .reduce((s, r) => s + Number(r.costAmount), 0);
    const openRecommendations = recommendations.filter((r) => r.status === OptimizationStatus.OPEN || r.status === OptimizationStatus.IN_PROGRESS);
    const potentialSavings = openRecommendations.reduce((s, r) => s + Number(r.estimatedMonthlySavings), 0);
    const implementedSavings = recommendations.filter((r) => r.status === OptimizationStatus.IMPLEMENTED)
      .reduce((s, r) => s + Number(r.estimatedMonthlySavings), 0);
    return {
      totalRecords: records.length,
      totalSpend: this.round(records.reduce((s, r) => s + Number(r.costAmount), 0), 2),
      currentPeriodSpend: this.round(current, 2),
      previousPeriodSpend: this.round(previous, 2),
      trendPercent: previous ? this.round(((current - previous) / previous) * 100, 2) : 0,
      activeBudgets: budgets.filter((b) => b.active).length,
      breachedBudgets: budgets.filter((b) => b.status === CloudBudgetStatus.BREACHED).length,
      warningBudgets: budgets.filter((b) => b.status === CloudBudgetStatus.WARNING).length,
      openRecommendations: openRecommendations.length,
      potentialMonthlySavings: this.round(potentialSavings, 2),
      implementedMonthlySavings: this.round(implementedSavings, 2),
      anomalies,
      totalCommitments: commitments.length,
      expiringCommitments: commitments.filter((c) => c.status === CommitmentStatus.EXPIRING).length,
      averageCommitmentUtilization: commitments.length
        ? this.round(commitments.reduce((s, c) => s + Number(c.utilizationPercent), 0) / commitments.length, 2)
        : 0,
    };
  }
}
