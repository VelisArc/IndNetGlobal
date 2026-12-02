import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  ProcurementScorecard,
  ScorecardPeriod,
  ScorecardStatus,
} from '../entities/procurement-performance.entity';
import {
  ProcurementKpi,
  KpiCategory,
  KpiDirection,
} from '../entities/procurement-kpi.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from '../../audit/audit.service';

@Injectable()
export class ProcurementPerformanceService {
  constructor(
    @InjectRepository(ProcurementScorecard)
    private readonly scorecardRepository: Repository<ProcurementScorecard>,
    @InjectRepository(ProcurementKpi)
    private readonly kpiRepository: Repository<ProcurementKpi>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  async createKpi(dto: any): Promise<ProcurementKpi> {
    const kpi = this.kpiRepository.create({
      ...dto,
      direction: dto.direction || KpiDirection.HIGHER_IS_BETTER,
      currentValue: dto.currentValue || 0,
      targetValue: dto.targetValue || 0,
      achievementPercentage: dto.targetValue ? (dto.currentValue / dto.targetValue) * 100 : 0,
      isActive: true,
      history: [],
      thresholds: dto.thresholds || {},
      metadata: {},
    } as any) as unknown as ProcurementKpi;
    return this.kpiRepository.save(kpi);
  }

  async updateKpi(id: string, organizationId: string, value: number): Promise<ProcurementKpi> {
    const kpi = await this.kpiRepository.findOne({ where: { id, organizationId } });
    if (!kpi) throw new NotFoundException('KPI not found');

    if (!kpi.history) kpi.history = [];
    kpi.history.push({ value: kpi.currentValue, date: new Date().toISOString() });
    if (kpi.history.length > 100) kpi.history = kpi.history.slice(-100);

    kpi.previousValue = kpi.currentValue;
    kpi.currentValue = value;
    kpi.achievementPercentage = kpi.targetValue ? (value / kpi.targetValue) * 100 : 0;
    kpi.trend = value > Number(kpi.previousValue || 0) ? 'improving' : value < Number(kpi.previousValue || 0) ? 'deteriorating' : 'stable';

    return this.kpiRepository.save(kpi);
  }

  async listKpis(organizationId: string, category?: KpiCategory): Promise<ProcurementKpi[]> {
    const where: any = { organizationId, isActive: true };
    if (category) where.category = category;
    return this.kpiRepository.find({ where, order: { category: 'ASC', name: 'ASC' } });
  }

  async generateScorecard(organizationId: string, period: ScorecardPeriod, periodValue: string, userId: string): Promise<ProcurementScorecard> {
    const kpis = await this.listKpis(organizationId);
    if (kpis.length === 0) throw new NotFoundException('No KPIs configured for this organization');

    const metrics: Record<string, number> = {};
    const categoryScores: Record<string, number[]> = {};

    for (const kpi of kpis) {
      metrics[kpi.name] = Number(kpi.currentValue);
      if (!categoryScores[kpi.category]) categoryScores[kpi.category] = [];
      categoryScores[kpi.category].push(Math.min(Number(kpi.achievementPercentage), 100));
    }

    const scores: Record<string, number | string> = {};
    const categoryAverages: number[] = [];
    for (const [category, values] of Object.entries(categoryScores)) {
      const avg = values.reduce((s, v) => s + v, 0) / values.length;
      scores[category] = avg;
      categoryAverages.push(avg);
    }
    const overall = categoryAverages.reduce((s, v) => s + v, 0) / (categoryAverages.length || 1);
    scores.overall = overall;
    scores.grade = overall >= 90 ? 'A+' : overall >= 80 ? 'A' : overall >= 70 ? 'B' : overall >= 60 ? 'C' : overall >= 50 ? 'D' : 'F';

    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const scorecard = this.scorecardRepository.create({
      organizationId,
      name: `Procurement Scorecard - ${periodValue}`,
      period,
      periodValue,
      periodStart,
      periodEnd,
      status: ScorecardStatus.DRAFT,
      metrics,
      scores,
      benchmarks: {},
      trends: {},
      highlights: [],
      improvementAreas: [],
      actions: [],
      metadata: {},
    } as any) as unknown as ProcurementScorecard;

    const saved = await this.scorecardRepository.save(scorecard);

    await this.auditService.log({
      action: 'procurement_scorecard.generated',
      resourceType: 'procurement_scorecard',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { period, overall },
    });

    this.eventEmitter.emit('procurement_scorecard.generated', { scorecard: saved, userId });
    return saved;
  }

  async publishScorecard(id: string, organizationId: string, userId: string): Promise<ProcurementScorecard> {
    const scorecard = await this.scorecardRepository.findOne({ where: { id, organizationId } });
    if (!scorecard) throw new NotFoundException('Scorecard not found');
    scorecard.status = ScorecardStatus.PUBLISHED;
    const saved = await this.scorecardRepository.save(scorecard);
    this.eventEmitter.emit('procurement_scorecard.published', { scorecard: saved, userId });
    return saved;
  }

  async listScorecards(organizationId: string): Promise<ProcurementScorecard[]> {
    return this.scorecardRepository.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
  }

  async getDashboard(organizationId: string): Promise<any> {
    const kpis = await this.listKpis(organizationId);
    const scorecards = await this.scorecardRepository.find({
      where: { organizationId }, order: { createdAt: 'DESC' }, take: 6,
    });

    const categoryBreakdown = kpis.reduce((acc, k) => {
      if (!acc[k.category]) acc[k.category] = { count: 0, totalAchievement: 0 };
      acc[k.category].count++;
      acc[k.category].totalAchievement += Number(k.achievementPercentage);
      return acc;
    }, {} as Record<string, {count: number; totalAchievement: number}>);

    const categories = Object.entries(categoryBreakdown).map(([category, d]) => ({
      category,
      count: d.count,
      avgAchievement: d.totalAchievement / d.count,
    }));

    const topPerformers = [...kpis].sort((a, b) => Number(b.achievementPercentage) - Number(a.achievementPercentage)).slice(0, 5);
    const bottomPerformers = [...kpis].sort((a, b) => Number(a.achievementPercentage) - Number(b.achievementPercentage)).slice(0, 5);

    return {
      totalKpis: kpis.length,
      avgAchievement: kpis.length ? kpis.reduce((s, k) => s + Number(k.achievementPercentage), 0) / kpis.length : 0,
      improving: kpis.filter(k => k.trend === 'improving').length,
      deteriorating: kpis.filter(k => k.trend === 'deteriorating').length,
      categories,
      topPerformers,
      bottomPerformers,
      scorecards: scorecards.slice(0, 6),
      latestScorecard: scorecards[0] || null,
    };
  }

  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  async monthlyScorecardGeneration(): Promise<void> {
    const orgs = await this.orgRepository.find({ where: { status: 'active' } });
    const periodValue = new Date().toISOString().slice(0, 7);
    for (const org of orgs) {
      try {
        await this.generateScorecard(org.id, ScorecardPeriod.MONTHLY, periodValue, 'system');
      } catch (error) {
        console.error(`Scorecard generation failed for org ${org.id}:`, error);
      }
    }
  }
}
