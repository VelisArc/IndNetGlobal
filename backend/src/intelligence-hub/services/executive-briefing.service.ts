import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { IntelligenceAggregationService } from './intelligence-aggregation.service';
import { AiInsightEngineService } from './ai-insight-engine.service';
import { RiskRadarService } from '../../risk-radar/risk-radar.service';
import { CustomerHealthScoringService } from '../../customer-health-scoring/customer-health-scoring.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { FinancialAnalyticsService } from '../../financial-analytics/financial-analytics.service';
import { OperationalCockpitService } from '../../operational-cockpit/operational-cockpit.service';
import { ExecutiveBriefingEntity, BriefingType, BriefingStatus, BriefingAudience } from '../entities/executive-briefing.entity';
import { InsightEntity } from '../entities/insight.entity';
import { AnomalyAlertEntity } from '../entities/anomaly-alert.entity';
import { PredictiveScenarioEntity } from '../entities/predictive-scenario.entity';
import { IntelligenceHubEntity, IntelligenceStatus } from '../entities/intelligence-hub.entity';
import { CreateExecutiveBriefingDto, ExecutiveBriefingFiltersDto, ApproveBriefingDto, PublishBriefingDto } from '../dto/executive-briefing.dto';

@Injectable()
export class ExecutiveBriefingService {
  private readonly logger = new Logger(ExecutiveBriefingService.name);

  constructor(
    @InjectRepository(ExecutiveBriefingEntity)
    private readonly briefingRepo: Repository<ExecutiveBriefingEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    @InjectRepository(PredictiveScenarioEntity)
    private readonly scenarioRepo: Repository<PredictiveScenarioEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly intelligenceAggregation: IntelligenceAggregationService,
    private readonly aiInsightEngine: AiInsightEngineService,
    private readonly riskRadar: RiskRadarService,
    private readonly customerHealth: CustomerHealthScoringService,
    private readonly spendAnalytics: SpendAnalyticsService,
    private readonly supplierIntelligence: SupplierIntelligenceService,
    private readonly financialAnalytics: FinancialAnalyticsService,
    private readonly operationalCockpit: OperationalCockpitService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createBriefing(actorId: string, dto: CreateExecutiveBriefingDto): Promise<ExecutiveBriefingEntity> {
    const briefing = await this.briefingRepo.save(
      this.briefingRepo.create({
        ...dto,
        organization_id: 'default',
        created_by: actorId,
        prepared_by: actorId,
      }),
    );

    await this.audit.log({
      organization_id: briefing.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.briefing.create',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
      metadata: { briefing_type: dto.briefing_type },
    });

    return briefing;
  }

  async getBriefings(filters?: ExecutiveBriefingFiltersDto, limit = 50, offset = 0): Promise<[ExecutiveBriefingEntity[], number]> {
    const query = this.briefingRepo.createQueryBuilder('b');
    if (filters?.briefing_type) query.andWhere('b.briefing_type = :briefing_type', { briefing_type: filters.briefing_type });
    if (filters?.status) query.andWhere('b.status = :status', { status: filters.status });
    if (filters?.period_start_after) query.andWhere('b.period_start >= :period_start_after', { period_start_after: filters.period_start_after });
    if (filters?.period_end_before) query.andWhere('b.period_end <= :period_end_before', { period_end_before: filters.period_end_before });
    if (filters?.audience?.length) query.andWhere('b.audience && :audience', { audience: filters.audience });
    if (filters?.search) query.andWhere('(b.title ILIKE :search OR b.executive_summary ILIKE :search)', { search: `%${filters.search}%` });

    query.orderBy('b.period_start', 'DESC').take(limit).skip(offset);
    return query.getManyAndCount();
  }

  async getBriefingById(id: string): Promise<ExecutiveBriefingEntity> {
    return this.briefingRepo.findOne({ where: { id } });
  }

  async updateBriefing(actorId: string, id: string, dto: CreateExecutiveBriefingDto): Promise<ExecutiveBriefingEntity> {
    const briefing = await this.briefingRepo.findOne({ where: { id } });
    if (!briefing) throw new Error('Briefing not found');
    if (briefing.status !== BriefingStatus.DRAFT) {
      throw new Error('Can only update draft briefings');
    }

    Object.assign(briefing, dto, { updated_by: actorId });
    await this.briefingRepo.save(briefing);

    await this.audit.log({
      organization_id: briefing.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.briefing.update',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
    });

    return briefing;
  }

  async deleteBriefing(actorId: string, id: string): Promise<void> {
    const briefing = await this.briefingRepo.findOne({ where: { id } });
    if (!briefing) throw new Error('Briefing not found');
    await this.briefingRepo.remove(briefing);
    await this.audit.log({
      organization_id: briefing.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.briefing.delete',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
    });
  }

  async approveBriefing(actorId: string, id: string, dto: ApproveBriefingDto): Promise<ExecutiveBriefingEntity> {
    const briefing = await this.briefingRepo.findOne({ where: { id } });
    if (!briefing) throw new Error('Briefing not found');
    if (briefing.status !== BriefingStatus.DRAFT && briefing.status !== BriefingStatus.IN_REVIEW) {
      throw new Error('Briefing must be in draft or in_review status');
    }

    briefing.status = BriefingStatus.APPROVED;
    briefing.approved_by = dto.approved_by;
    briefing.approved_at = new Date();
    await this.briefingRepo.save(briefing);

    await this.audit.log({
      organization_id: briefing.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.briefing.approve',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
    });

    return briefing;
  }

  async publishBriefing(actorId: string, id: string, dto: PublishBriefingDto): Promise<ExecutiveBriefingEntity> {
    const briefing = await this.briefingRepo.findOne({ where: { id } });
    if (!briefing) throw new Error('Briefing not found');
    if (briefing.status !== BriefingStatus.APPROVED) {
      throw new Error('Briefing must be approved before publishing');
    }

    briefing.status = BriefingStatus.PUBLISHED;
    briefing.published_at = new Date();
    briefing.distribution_list = dto.distribution_list;
    await this.briefingRepo.save(briefing);

    await this.audit.log({
      organization_id: briefing.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.briefing.publish',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
    });

    await this.webhooks.dispatchEvent(briefing.organization_id, 'intelligence.briefing.published', {
      id: briefing.id,
      title: briefing.title,
      type: briefing.briefing_type,
    });

    this.eventEmitter.emit('intelligence.briefing.published', briefing);

    return briefing;
  }

  async generateAutomatedBriefing(
    organizationId: string,
    briefingType: BriefingType,
    actorId: string,
  ): Promise<ExecutiveBriefingEntity> {
    const now = new Date();
    const { period_start, period_end } = this.calculatePeriod(briefingType, now);

    const intelligence = await this.intelligenceAggregation.getAggregatedIntelligence(organizationId, true);

    const briefing = await this.briefingRepo.save(
      this.briefingRepo.create({
        organization_id: organizationId,
        briefing_type: briefingType,
        status: BriefingStatus.DRAFT,
        title: this.generateTitle(briefingType, period_start, period_end),
        subtitle: `Automated ${briefingType} briefing generated on ${now.toISOString().split('T')[0]}`,
        period_start,
        period_end,
        audience: this.getDefaultAudience(briefingType),
        executive_summary: intelligence.executive_summary,
        key_highlights: this.generateKeyHighlights(intelligence),
        critical_alerts: this.generateCriticalAlerts(intelligence),
        kpi_dashboard: intelligence.kpi_dashboard as any,
        module_summaries: this.generateModuleSummaries(intelligence),
        risk_landscape: this.generateRiskLandscape(intelligence),
        opportunities: this.generateOpportunities(intelligence),
        strategic_initiatives: await this.getStrategicInitiatives(organizationId),
        financial_snapshot: await this.getFinancialSnapshot(organizationId),
        operational_snapshot: await this.getOperationalSnapshot(organizationId),
        market_intelligence: await this.getMarketIntelligence(organizationId),
        regulatory_updates: await this.getRegulatoryUpdates(organizationId),
        appendices: await this.generateAppendices(organizationId, intelligence),
        prepared_by: actorId,
        metadata: { auto_generated: true, generated_at: now.toISOString() },
        tags: ['auto-generated', briefingType],
        created_by: actorId,
      }),
    );

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'intelligence.briefing.auto_generate',
      resource_type: 'executive_briefing',
      resource_id: briefing.id,
      metadata: { briefing_type: briefingType },
    });

    this.eventEmitter.emit('intelligence.briefing.auto_generated', briefing);
    return briefing;
  }

  async recordReadReceipt(briefingId: string, userId: string): Promise<void> {
    const briefing = await this.briefingRepo.findOne({ where: { id: briefingId } });
    if (!briefing) return;

    const existing = briefing.read_receipts?.find((r) => r.user_id === userId);
    if (!existing) {
      briefing.read_receipts = [
        ...(briefing.read_receipts || []),
        { user_id: userId, read_at: new Date() },
      ];
      await this.briefingRepo.save(briefing);
    }
  }

  async addFeedback(briefingId: string, userId: string, rating: number, comments: string): Promise<void> {
    const briefing = await this.briefingRepo.findOne({ where: { id: briefingId } });
    if (!briefing) return;

    briefing.feedback = [
      ...(briefing.feedback || []),
      { user_id: userId, rating, comments, submitted_at: new Date() },
    ];
    await this.briefingRepo.save(briefing);
  }

  async getBriefingAnalytics(organizationId: string): Promise<Record<string, any>> {
    const briefings = await this.briefingRepo.find({ where: { organization_id: organizationId } });

    const byType = briefings.reduce((acc, b) => {
      acc[b.briefing_type] = (acc[b.briefing_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byStatus = briefings.reduce((acc, b) => {
      acc[b.status] = (acc[b.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const published = briefings.filter((b) => b.status === BriefingStatus.PUBLISHED);
    const avgReadRate = published.length > 0
      ? published.reduce((sum, b) => sum + (b.read_receipts?.length || 0) / (b.distribution_list?.length || 1), 0) / published.length
      : 0;

    const avgRating = published.length > 0
      ? published
          .flatMap((b) => b.feedback || [])
          .reduce((sum, f) => sum + f.rating, 0) /
        published.flatMap((b) => b.feedback || []).length || 0
      : 0;

    return {
      total_briefings: briefings.length,
      by_type: byType,
      by_status: byStatus,
      published_count: published.length,
      avg_read_rate: avgReadRate,
      avg_rating: avgRating,
      upcoming_briefings: briefings
        .filter((b) => b.status === BriefingStatus.DRAFT || b.status === BriefingStatus.IN_REVIEW)
        .length,
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async generateDailyBriefings(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    const organizations = new Set(hubs.map((h) => h.organization_id).filter((id) => id !== 'system'));

    for (const orgId of organizations) {
      try {
        await this.generateAutomatedBriefing(orgId, BriefingType.DAILY, 'system');
      } catch (error) {
        this.logger.error(`Failed to generate daily briefing for ${orgId}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async generateWeeklyBriefings(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    const organizations = new Set(hubs.map((h) => h.organization_id).filter((id) => id !== 'system'));

    for (const orgId of organizations) {
      try {
        await this.generateAutomatedBriefing(orgId, BriefingType.WEEKLY, 'system');
      } catch (error) {
        this.logger.error(`Failed to generate weekly briefing for ${orgId}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  async generateMonthlyBriefings(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    const organizations = new Set(hubs.map((h) => h.organization_id).filter((id) => id !== 'system'));

    for (const orgId of organizations) {
      try {
        await this.generateAutomatedBriefing(orgId, BriefingType.MONTHLY, 'system');
      } catch (error) {
        this.logger.error(`Failed to generate monthly briefing for ${orgId}: ${error.message}`);
      }
    }
  }

  // ========================================================================
  // PRIVATE HELPER METHODS
  // ========================================================================

  private calculatePeriod(type: BriefingType, reference: Date): { period_start: Date; period_end: Date } {
    let end = new Date(reference);
    let start: Date;

    switch (type) {
      case BriefingType.DAILY:
        start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
        break;
      case BriefingType.WEEKLY:
        start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case BriefingType.MONTHLY:
        start = new Date(end.getFullYear(), end.getMonth() - 1, 1);
        end.setDate(0);
        break;
      case BriefingType.QUARTERLY:
        const quarter = Math.floor(end.getMonth() / 3);
        start = new Date(end.getFullYear(), quarter * 3 - 3, 1);
        end = new Date(end.getFullYear(), quarter * 3, 0);
        break;
      default:
        start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    }

    return { period_start: start, period_end: end };
  }

  private generateTitle(type: BriefingType, start: Date, end: Date): string {
    const formatDate = (d: Date) => d.toISOString().split('T')[0];
    const typeLabels = {
      [BriefingType.DAILY]: 'Daily Executive Briefing',
      [BriefingType.WEEKLY]: 'Weekly Executive Briefing',
      [BriefingType.MONTHLY]: 'Monthly Executive Briefing',
      [BriefingType.QUARTERLY]: 'Quarterly Executive Briefing',
      [BriefingType.AD_HOC]: 'Ad-Hoc Executive Briefing',
      [BriefingType.CRISIS]: 'Crisis Executive Briefing',
      [BriefingType.BOARD]: 'Board Executive Briefing',
      [BriefingType.INVESTOR]: 'Investor Executive Briefing',
    };
    return `${typeLabels[type]}: ${formatDate(start)} - ${formatDate(end)}`;
  }

  private getDefaultAudience(type: BriefingType): BriefingAudience[] {
    const audiences: Record<BriefingType, BriefingAudience[]> = {
      [BriefingType.DAILY]: [BriefingAudience.CEO, BriefingAudience.COO, BriefingAudience.EXECUTIVE_TEAM],
      [BriefingType.WEEKLY]: [BriefingAudience.CEO, BriefingAudience.CFO, BriefingAudience.COO, BriefingAudience.CTO, BriefingAudience.EXECUTIVE_TEAM],
      [BriefingType.MONTHLY]: [BriefingAudience.CEO, BriefingAudience.CFO, BriefingAudience.COO, BriefingAudience.CTO, BriefingAudience.CPO, BriefingAudience.CRO, BriefingAudience.CISO, BriefingAudience.EXECUTIVE_TEAM, BriefingAudience.DEPARTMENT_HEADS],
      [BriefingType.QUARTERLY]: [BriefingAudience.CEO, BriefingAudience.CFO, BriefingAudience.BOARD, BriefingAudience.INVESTORS, BriefingAudience.EXECUTIVE_TEAM],
      [BriefingType.AD_HOC]: [BriefingAudience.EXECUTIVE_TEAM],
      [BriefingType.CRISIS]: [BriefingAudience.CEO, BriefingAudience.COO, BriefingAudience.CRO, BriefingAudience.CISO, BriefingAudience.EXECUTIVE_TEAM],
      [BriefingType.BOARD]: [BriefingAudience.BOARD],
      [BriefingType.INVESTOR]: [BriefingAudience.INVESTORS],
    };
    return audiences[type] || [BriefingAudience.EXECUTIVE_TEAM];
  }

  private generateKeyHighlights(intelligence: any): any[] {
    const highlights = [];

    for (const [module, health] of Object.entries(intelligence.module_health)) {
      const mh = health as any;
      if (mh.status !== 'healthy') {
        highlights.push({
          title: `${module}: ${mh.status}`,
          description: `Health score: ${mh.health_score}. ${mh.active_insights} insights, ${mh.active_anomalies} anomalies.`,
          impact: mh.status === 'critical' ? 'high' : 'medium',
          trend: 'declining',
          metric: 'health_score',
          value: mh.health_score,
          change_pct: -10,
        });
      }
    }

    for (const insight of intelligence.cross_module_insights.slice(0, 5)) {
      highlights.push({
        title: `Cross-module: ${insight.type}`,
        description: insight.description,
        impact: insight.impact,
        trend: 'stable',
        metric: 'correlation',
        value: insight.confidence,
      });
    }

    for (const opp of intelligence.opportunities.slice(0, 3)) {
      highlights.push({
        title: `Opportunity: ${opp.title}`,
        description: opp.description,
        impact: opp.estimated_value > 500000 ? 'high' : 'medium',
        trend: 'improving',
        metric: 'estimated_value',
        value: opp.estimated_value,
        change_pct: 0,
      });
    }

    return highlights;
  }

  private generateCriticalAlerts(intelligence: any): any[] {
    const alerts = [];

    for (const [module, health] of Object.entries(intelligence.module_health)) {
      const mh = health as any;
      if (mh.status === 'critical') {
        alerts.push({
          title: `Critical: ${module} module health degraded`,
          description: `Health score: ${mh.health_score}. Immediate attention required.`,
          severity: 'critical',
          module,
          recommended_action: 'Engage module owner for root cause analysis and remediation plan.',
          deadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
      }
    }

    for (const risk of intelligence.risk_landscape.top_risks.slice(0, 3)) {
      if (risk.score > 80) {
        alerts.push({
          title: `Risk Alert: ${risk.title}`,
          description: `Risk score: ${risk.score}/100. ${risk.mitigation}`,
          severity: 'critical',
          module: risk.category,
          recommended_action: risk.mitigation,
          deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
      }
    }

    return alerts;
  }

  private generateModuleSummaries(intelligence: any): Record<string, any> {
    const summaries: Record<string, any> = {};

    for (const [module, health] of Object.entries(intelligence.module_health)) {
      const mh = health as any;
      summaries[module] = {
        status: mh.status,
        summary: `${module} module is ${mh.status} with health score ${mh.health_score}. ${mh.active_insights} active insights, ${mh.active_anomalies} anomalies.`,
        key_metrics: mh.key_metrics,
        top_insights: [],
      };
    }

    return summaries;
  }

  private generateRiskLandscape(intelligence: any): any[] {
    return intelligence.risk_landscape.top_risks.map((r: any) => ({
      risk_id: r.id,
      title: r.title,
      category: r.category,
      likelihood: r.score > 80 ? 'high' : r.score > 60 ? 'medium' : 'low',
      impact: r.score > 80 ? 'high' : r.score > 60 ? 'medium' : 'low',
      trend: r.trend,
      mitigation_status: r.mitigation ? 'in_progress' : 'planned',
    }));
  }

  private generateOpportunities(intelligence: any): any[] {
    return intelligence.opportunities.map((o: any) => ({
      opportunity_id: o.id,
      title: o.title,
      description: o.description,
      estimated_value: o.estimated_value,
      confidence: o.confidence,
      timeline: o.timeline,
      required_investment: o.estimated_value * 0.1,
    }));
  }

  private async getStrategicInitiatives(organizationId: string): Promise<any[]> {
    return [];
  }

  private async getFinancialSnapshot(organizationId: string): Promise<any> {
    try {
      return await this.financialAnalytics.getSnapshots(organizationId, {});
    } catch {
      return null;
    }
  }

  private async getOperationalSnapshot(organizationId: string): Promise<any> {
    try {
      return await this.operationalCockpit.getCockpitOverview(organizationId);
    } catch {
      return null;
    }
  }

  private async getMarketIntelligence(organizationId: string): Promise<any> {
    return null;
  }

  private async getRegulatoryUpdates(organizationId: string): Promise<any[]> {
    return [];
  }

  private async generateAppendices(organizationId: string, intelligence: any): Promise<any[]> {
    return [
      {
        title: 'Module Health Details',
        content: JSON.stringify(intelligence.module_health, null, 2),
        type: 'table',
      },
      {
        title: 'Cross-Module Insights',
        content: JSON.stringify(intelligence.cross_module_insights, null, 2),
        type: 'table',
      },
    ];
  }
}