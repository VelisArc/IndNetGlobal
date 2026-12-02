import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository, In, MoreThan, LessThanOrEqual, Not } from 'typeorm';

import {
  RiskRadarRisk,
  RiskCategory,
  RiskSeverityBand,
  RiskStatus,
  RiskTier,
} from './entities/risk.entity';
import { RiskTrendDirection } from './entities/risk-enums';
import {
  RiskRadarIndicator,
  IndicatorDirection,
  IndicatorKind,
  IndicatorReading,
  IndicatorSourceType,
} from './entities/risk-indicator.entity';
import {
  RiskRadarAssessment,
  AssessmentTrigger,
  AssessmentScope,
} from './entities/risk-assessment.entity';
import { RiskMitigationAction, RiskWatchlist, RiskWatchlistItem } from './entities/risk-management.entity';
import { RiskRadarMathUtil, ScoredIndicator, CompositeResult, EarlyWarning } from './risk-radar-math.util';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { AiDecisionIntelligenceService, InsightType, InsightSeverity, InsightSource, SignalSourceModule, SignalType, SignalPriority } from '../ai-decision-intelligence';

export interface CreateRiskDto {
  title: string;
  description?: string;
  category: RiskCategory;
  tier?: RiskTier;
  entity_type?: string;
  entity_id?: string;
  entity_label?: string;
  owner_user_id?: string;
  source_module?: string;
  source_entity_id?: string;
  impact_estimate?: number;
  probability?: number;
  tolerance?: Record<string, number>;
  mitigation?: Record<string, unknown>;
  indicators?: Array<{
    code: string;
    label: string;
    definition?: string;
    kind?: IndicatorKind;
    direction?: IndicatorDirection;
    source_type?: IndicatorSourceType;
    unit?: string;
    thresholds: Record<string, number>;
    initialReading?: { value: number; source?: string; note?: string };
  }>;
}

export interface RiskQuery {
  status?: RiskStatus | 'all';
  category?: RiskCategory;
  severity?: RiskSeverityBand;
  tier?: RiskTier;
  entity_type?: string;
  entity_id?: string;
  owner_user_id?: string;
  source_module?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface RadarSummary {
  totals: { risks: number; active: number; escalated: number; mitigating: number };
  bySeverity: Record<RiskSeverityBand, number>;
  byCategory: Record<string, number>;
  byTier: Record<RiskTier, number>;
  averageComposite: number;
  worstComposite: number;
  expectedLossTotal: number;
  topRisks: Array<Pick<RiskRadarRisk, 'id' | 'title' | 'composite_score' | 'severity' | 'category' | 'entity_label'>>;
  risingTrends: string[];
  earlyWarnings: EarlyWarning[];
}

const RETENTION_READINGS = 24;

@Injectable()
export class RiskRadarService {
  constructor(
    @InjectRepository(RiskRadarRisk)
    private readonly riskRepo: Repository<RiskRadarRisk>,
    @InjectRepository(RiskRadarIndicator)
    private readonly indicatorRepo: Repository<RiskRadarIndicator>,
    @InjectRepository(RiskRadarAssessment)
    private readonly assessmentRepo: Repository<RiskRadarAssessment>,
    @InjectRepository(RiskWatchlist)
    private readonly watchlistRepo: Repository<RiskWatchlist>,
    @InjectRepository(RiskWatchlistItem)
    private readonly watchlistItemRepo: Repository<RiskWatchlistItem>,
    @InjectRepository(RiskMitigationAction)
    private readonly mitigationActionRepo: Repository<RiskMitigationAction>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationsService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly math: RiskRadarMathUtil,
    @Inject(forwardRef(() => AiDecisionIntelligenceService))
    private readonly decisionIntelligence: AiDecisionIntelligenceService,
  ) {}

  // ==================== CREATE ====================

  async createRisk(organizationId: string, userId: string, dto: CreateRiskDto): Promise<RiskRadarRisk> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const owner = dto.owner_user_id
      ? await this.userRepo.findOne({ where: { id: dto.owner_user_id, organization_id: organizationId } })
      : undefined;
    if (dto.owner_user_id && !owner) {
      throw new BadRequestException('Owner must be a user in this organization');
    }

    const tolerance = {
      acceptable: dto.tolerance?.acceptable ?? 25,
      escalation: dto.tolerance?.escalation ?? 50,
      critical: dto.tolerance?.critical ?? 75,
    };

    const risk = this.riskRepo.create({
      organization_id: organizationId,
      title: dto.title,
      description: dto.description,
      category: dto.category,
      tier: dto.tier || RiskTier.TIER_2,
      entity_type: dto.entity_type,
      entity_id: dto.entity_id,
      entity_label: dto.entity_label,
      owner_user_id: dto.owner_user_id,
      source_module: dto.source_module,
      source_entity_id: dto.source_entity_id,
      status: RiskStatus.MONITORING,
      impact_estimate: dto.impact_estimate,
      expected_loss:
        dto.impact_estimate && dto.probability !== undefined
          ? this.math.expectedLoss(dto.probability, dto.impact_estimate, 0.5)
          : undefined,
      tolerance,
      mitigation: dto.mitigation as any,
      history: [],
    });

    const saved = await this.riskRepo.save(risk);

    // Apply indicator definitions and the initial reading transactionally.
    if (dto.indicators?.length) {
      for (const ind of dto.indicators) {
        const indicator = this.indicatorRepo.create({
          organization_id: organizationId,
          risk_id: saved.id,
          code: ind.code,
          label: ind.label,
          definition: ind.definition,
          kind: ind.kind || IndicatorKind.QUANTITATIVE,
          direction: ind.direction || IndicatorDirection.HIGHER_IS_WORSE,
          source_type: ind.source_type || IndicatorSourceType.MANUAL,
          unit: ind.unit,
          thresholds: { weight: 1, ...ind.thresholds },
          readings: [],
        });
        const created = await this.indicatorRepo.save(indicator);
        if (ind.initialReading) {
          await this.recordReading(organizationId, saved.id, created.code, ind.initialReading.value, userId, ind.initialReading.source, ind.initialReading.note, false /* assessment runs after all */);
        }
      }
    }

    const outcome = await this.reassessRisk(organizationId, saved.id, userId, AssessmentTrigger.MANUAL, undefined, true);
    this.emitEvent('risk.created', { risk: outcome, organizationId });
    this.logActivity(organizationId, userId, 'risk.created', `Risk registered: ${dto.title}`, saved.id);

    return outcome;
  }

  // ==================== QUERY ====================

  async listRisks(organizationId: string, query: RiskQuery = {}) {
    const {
      status,
      category,
      severity,
      tier,
      entity_type,
      entity_id,
      owner_user_id,
      source_module,
      search,
      page = 1,
      limit = 50,
    } = query;
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limit) || 50)));

    const qb = this.riskRepo.createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });

    if (status && status !== 'all') qb.andWhere('r.status = :status', { status });
    if (category) qb.andWhere('r.category = :category', { category });
    if (severity) qb.andWhere('r.severity = :severity', { severity });
    if (tier) qb.andWhere('r.tier = :tier', { tier });
    if (entity_type) qb.andWhere('r.entity_type = :entity_type', { entity_type });
    if (entity_id) qb.andWhere('r.entity_id = :entity_id', { entity_id });
    if (owner_user_id) qb.andWhere('r.owner_user_id = :owner_user_id', { owner_user_id });
    if (source_module) qb.andWhere('r.source_module = :source_module', { source_module });
    if (search) qb.andWhere('(r.title ILIKE :search OR r.entity_label ILIKE :search OR r.description ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('r.composite_score', 'DESC').addOrderBy('r.created_at', 'DESC');
    qb.skip((safePage - 1) * safeLimit).take(safeLimit);

    return { data: await qb.getMany(), total, page: safePage, limit: safeLimit };
  }

  async getRisk(organizationId: string, id: string): Promise<RiskRadarRisk> {
    const risk = await this.riskRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['indicators', 'assessments', 'owner'],
    });
    if (!risk) throw new NotFoundException('Risk not found');
    risk.assessments = [...risk.assessments].sort((a, b) => b.assessed_at.getTime() - a.assessed_at.getTime());
    return risk;
  }

  // ==================== INDICATORS ====================

  async recordReading(
    organizationId: string,
    riskId: string,
    code: string,
    value: number,
    userId: string,
    source?: string,
    note?: string,
    reassess = true,
  ): Promise<RiskRadarRisk> {
    const indicator = await this.indicatorRepo.findOne({
      where: { organization_id: organizationId, risk_id: riskId, code },
    });
    if (!indicator) throw new NotFoundException(`Indicator ${code} not found on risk ${riskId}`);
    if (!Number.isFinite(value)) throw new BadRequestException('Reading must be a finite number');

    const normalised = this.math.normaliseReading(value, indicator.direction, indicator.thresholds);

    const reading: IndicatorReading = {
      value,
      normalised: this.math.normaliseReading(value, indicator.direction, indicator.thresholds),
      recordedAt: new Date(),
      source,
      note,
    };

    const readings = [...(indicator.readings || []), reading].slice(-RETENTION_READINGS);
    indicator.previous_score = indicator.current_score;
    indicator.current_score = Math.round(normalised * 100) / 100;
    indicator.readings = readings;
    indicator.statistics = this.math.readingStatistics(readings);
    indicator.last_recorded_at = new Date();
    indicator.band = this.math.bandFor(indicator.current_score);
    await this.indicatorRepo.save(indicator);

    if (!reassess) return this.getRisk(organizationId, riskId);
    return this.reassessRisk(organizationId, riskId, userId, AssessmentTrigger.INDICATOR_CHANGE, { [code]: reading });
  }

  async upsertIndicator(
    organizationId: string,
    riskId: string,
    userId: string,
    data: {
      code: string;
      label: string;
      definition?: string;
      kind?: IndicatorKind;
      direction?: IndicatorDirection;
      source_type?: IndicatorSourceType;
      unit?: string;
      thresholds: Record<string, number>;
      is_active?: boolean;
    },
  ): Promise<RiskRadarIndicator> {
    const existing = await this.indicatorRepo.findOne({
      where: { organization_id: organizationId, risk_id: riskId, code: data.code },
    });

    const payload = {
      label: data.label,
      definition: data.definition,
      kind: data.kind ?? existing?.kind ?? IndicatorKind.QUANTITATIVE,
      direction: data.direction ?? existing?.direction ?? IndicatorDirection.HIGHER_IS_WORSE,
      source_type: data.source_type ?? existing?.source_type ?? IndicatorSourceType.MANUAL,
      unit: data.unit,
      thresholds: { weight: 1, ...data.thresholds },
      is_active: data.is_active ?? existing?.is_active ?? true,
    };

    if (existing) {
      Object.assign(existing, payload);
      const saved = await this.indicatorRepo.save(existing);
      await this.reassessRisk(organizationId, riskId, userId, AssessmentTrigger.MANUAL, { indicator: data.code });
      return saved;
    }

    const indicator = this.indicatorRepo.create({
      organization_id: organizationId,
      risk_id: riskId,
      code: data.code,
      readings: [],
      ...payload,
    });
    return this.indicatorRepo.save(indicator);
  }

  // ==================== ASSESSMENT ====================

  async reassessRisk(
    organizationId: string,
    riskId: string,
    userId: string | undefined,
    trigger: AssessmentTrigger = AssessmentTrigger.MANUAL,
    context?: Record<string, unknown>,
    internal = false,
  ): Promise<RiskRadarRisk> {
    const risk = await this.getRisk(organizationId, riskId);
    const activeIndicators = (risk.indicators || []).filter((i) => i.is_active);

    const scored: ScoredIndicator[] = activeIndicators.map((i) => {
      const weight = i.thresholds?.weight ?? 1;
      const score = Number(i.current_score || 0);
      const breaching = score >= (risk.tolerance?.escalation ?? 50);
      return {
        code: i.code,
        label: i.label,
        weight,
        score,
        contribution: score * weight,
        breaching,
      };
    });

    const composite: CompositeResult = this.math.computeComposite(scored, risk.tolerance?.acceptable ?? 50);
    const band = this.math.bandFor(Number(risk.composite_score), risk.tolerance);
    const newBand = this.math.bandFor(composite.composite, risk.tolerance);

    const expectation = risk.impact_estimate
      ? this.math.expectedLoss(this.probabilityFromBand(newBand), risk.impact_estimate, 0.7)
      : undefined;

    const warning = this.math.earlyWarning(composite.composite, composite.indicatorsBreaching, risk.tolerance?.critical ?? 70);

    const snapshot = {
      composite: composite.composite,
      band: newBand,
      contributions: scored,
      topDriver: composite.topDriver,
      indicatorsBreaching: composite.indicatorsBreaching,
      expectedLoss: expectation,
    };

    const previousComposite = Number(risk.composite_score || 0);
    const delta = {
      scoreChange: Math.round((composite.composite - previousComposite) * 100) / 100,
      bandChange:
        this.bandRank(newBand) > this.bandRank(band)
          ? ('worsened' as const)
          : this.bandRank(newBand) < this.bandRank(band)
            ? ('improved' as const)
            : ('stable' as const),
    };

    await this.assessmentRepo.save(
      this.assessmentRepo.create({
        organization_id: organizationId,
        risk_id: riskId,
        trigger,
        snapshot,
        delta,
        assessed_by: userId,
        assessed_at: new Date(),
        is_early_warning: warning.level === 'warning' || warning.level === 'critical',
      }),
    );

    const nextReview = this.math.nextReviewDate(newBand, this.trendOf(risk, delta.scoreChange));

    risk.composite_score = composite.composite;
    risk.severity = newBand;
    risk.trend = this.trendOf(risk, delta.scoreChange);
    risk.expected_loss = expectation ?? risk.expected_loss;
    risk.last_reassessed_at = new Date();
    risk.next_review_at = nextReview;

    // Lifecycle transitions driven purely by the score.
    if (warning.level === 'critical' && risk.status !== RiskStatus.ESCALATED) {
      risk.status = RiskStatus.ESCALATED;
      risk.escalated_at = new Date();
      this.appendHistory(risk, 'escalated', userId, warning.message);
    } else if (risk.status === RiskStatus.MONITORING && newBand === RiskSeverityBand.SEVERE) {
      risk.status = RiskStatus.ACTIVE;
      this.appendHistory(risk, 'activated', userId, 'Severe band reached');
    }

    if (risk.mitigation?.strategy === 'mitigate' && newBand === RiskSeverityBand.LOW) {
      risk.status = RiskStatus.CONTAINED;
      this.appendHistory(risk, 'contained', userId, 'Composite dropped to low band');
    }

    const saved = await this.riskRepo.save(risk);

    if (!internal) {
      await this.notifyRiskState(organizationId, saved, warning, delta);
      this.emitEvent('risk.reassessed', { risk: saved, warning, delta, context, organizationId });
      this.logActivity(organizationId, userId, 'risk.reassessed', `Risk re-assessed: ${risk.title} (${composite.composite})`, riskId);
    }

    return saved;
  }

  async assessAll(organizationId: string, userId: string): Promise<{ assessed: number; escalated: number }> {
    const risks = await this.riskRepo.find({ where: { organization_id: organizationId, status: Not(RiskStatus.ARCHIVED) } });
    let escalated = 0;
    for (const risk of risks) {
      const before = risk.status;
      await this.reassessRisk(organizationId, risk.id, userId, AssessmentTrigger.SCHEDULED);
      if (before !== RiskStatus.ESCALATED && risk.status === RiskStatus.ESCALATED) escalated += 1;
    }
    return { assessed: risks.length, escalated };
  }

  // ==================== LIFECYCLE ====================

  async updateStatus(organizationId: string, riskId: string, status: RiskStatus, userId: string, note?: string): Promise<RiskRadarRisk> {
    const risk = await this.getRisk(organizationId, riskId);
    const previous = risk.status;
    risk.status = status;
    if (status === RiskStatus.ESCALATED) risk.escalated_at = new Date();
    if (status === RiskStatus.RESOLVED || status === RiskStatus.ARCHIVED) risk.resolved_at = new Date();
    this.appendHistory(risk, `status:${previous}->${status}`, userId, note);
    const saved = await this.riskRepo.save(risk);

    await this.decisionIntelligence.emitSignal(organizationId, {
      source_module: SignalSourceModule.RISK,
      signal_type: SignalType.STATE_CHANGE,
      priority: status === RiskStatus.ESCALATED ? SignalPriority.HIGH : SignalPriority.MEDIUM,
      title: `Risk ${status}: ${risk.title}`,
      description: note,
      source_entity_type: 'risk',
      source_entity_id: risk.id,
      payload: { previous, status, composite: Number(risk.composite_score) },
      tags: ['risk', risk.category],
    });

    this.emitEvent('risk.status_changed', { risk: saved, previous, organizationId });
    this.logActivity(organizationId, userId, 'risk.status_changed', `Risk ${risk.title} marked ${status}`, riskId);
    return saved;
  }

  async assignOwner(organizationId: string, riskId: string, ownerId: string | null, userId: string): Promise<RiskRadarRisk> {
    if (ownerId) {
      const owner = await this.userRepo.findOne({ where: { id: ownerId, organization_id: organizationId } });
      if (!owner) throw new BadRequestException('Owner must be a user in this organization');
    }
    const risk = await this.getRisk(organizationId, riskId);
    risk.owner_user_id = ownerId;
    this.appendHistory(risk, 'owner_assigned', userId, ownerId ? `Assigned to ${ownerId}` : 'Owner cleared');
    return this.riskRepo.save(risk);
  }

  async updateMitigation(organizationId: string, riskId: string, userId: string, mitigation: Record<string, unknown>): Promise<RiskRadarRisk> {
    const risk = await this.getRisk(organizationId, riskId);
    risk.mitigation = { ...risk.mitigation, ...mitigation } as any;
    if (mitigation?.strategy && mitigation.strategy !== 'accept') {
      risk.status = RiskStatus.MITIGATING;
    }
    this.appendHistory(risk, 'mitigation_updated', userId);
    const saved = await this.riskRepo.save(risk);
    await this.reassessRisk(organizationId, riskId, userId, AssessmentTrigger.MANUAL, { mitigation: true });
    return saved;
  }

  async dismiss(organizationId: string, riskId: string, userId: string, note: string): Promise<RiskRadarRisk> {
    const risk = await this.getRisk(organizationId, riskId);
    risk.status = RiskStatus.ARCHIVED;
    risk.resolved_at = new Date();
    this.appendHistory(risk, 'dismissed', userId, note);
    const saved = await this.riskRepo.save(risk);
    this.emitEvent('risk.dismissed', { risk: saved, note, organizationId });
    this.logActivity(organizationId, userId, 'risk.dismissed', `Risk dismissed: ${risk.title} — ${note}`, riskId);
    return saved;
  }

  // ==================== ANALYTICS ====================

  async radarSummary(organizationId: string): Promise<RadarSummary> {
    const risks = await this.riskRepo.find({
      where: { organization_id: organizationId, status: Not(RiskStatus.ARCHIVED) },
      relations: ['assessments'],
    });

    const bySeverity = buildSeverityMap();
    const byCategory: Record<string, number> = {};
    const byTier = buildTierMap();

    let active = 0;
    let escalated = 0;
    let mitigating = 0;
    let totalComposite = 0;
    let worst = 0;
    let expectedLossTotal = 0;
    const risingTrends: string[] = [];
    const earlyWarnings: EarlyWarning[] = [];

    for (const risk of risks) {
      bySeverity[risk.severity] = (bySeverity[risk.severity] || 0) + 1;
      byCategory[risk.category] = (byCategory[risk.category] || 0) + 1;
      byTier[risk.tier] = (byTier[risk.tier] || 0) + 1;
      if (risk.status === RiskStatus.ACTIVE) active += 1;
      if (risk.status === RiskStatus.ESCALATED) escalated += 1;
      if (risk.status === RiskStatus.MITIGATING) mitigating += 1;

      const composite = Number(risk.composite_score || 0);
      totalComposite += composite;
      worst = Math.max(worst, composite);
      if (risk.expected_loss) expectedLossTotal += Number(risk.expected_loss);
      if (risk.trend === RiskTrendDirection.WORSENING) risingTrends.push(risk.id);

      if (risk.severity === RiskSeverityBand.HIGH || risk.severity === RiskSeverityBand.SEVERE) {
        earlyWarnings.push(
          this.math.earlyWarning(composite, [], risk.tolerance?.critical ?? 70),
        );
      }
    }

    const topRisks = [...risks]
      .sort((a, b) => Number(b.composite_score) - Number(a.composite_score))
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        title: r.title,
        composite_score: r.composite_score,
        severity: r.severity,
        category: r.category,
        entity_label: r.entity_label,
      }));

    return {
      totals: { risks: risks.length, active, escalated, mitigating },
      bySeverity,
      byCategory,
      byTier,
      averageComposite: risks.length ? Math.round((totalComposite / risks.length) * 100) / 100 : 0,
      worstComposite: Math.round(worst * 100) / 100,
      expectedLossTotal: Math.round(expectedLossTotal * 100) / 100,
      topRisks,
      risingTrends,
      earlyWarnings: earlyWarnings.sort((a, b) => b.composite - a.composite).slice(0, 10),
    };
  }

  // ==================== SCHEDULED ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async dailySweep(): Promise<void> {
    const due = await this.riskRepo.find({
      where: { next_review_at: LessThanOrEqual(new Date()), status: Not(RiskStatus.ARCHIVED) },
      take: 200,
    });
    for (const risk of due) {
      await this.reassessRisk(risk.organization_id, risk.id, risk.owner_user_id, AssessmentTrigger.SCHEDULED);
    }
    this.eventEmitter.emit('risk_radar.sweep', { assessed: due.length });
  }

  async getEarlyWarnings(organizationId: string, hours = 24) {
    const lookbackHours = Math.min(720, Math.max(1, Math.floor(Number(hours) || 24)));
    const since = new Date(Date.now() - lookbackHours * 60 * 60 * 1000);
    const assessments = await this.assessmentRepo.find({
      where: { organization_id: organizationId, is_early_warning: true, assessed_at: MoreThan(since) },
      relations: ['risk'],
      order: { assessed_at: 'DESC' },
      take: 500,
    });
    return assessments.filter((item) => item.risk).map((item) => ({
      assessment_id: item.id,
      assessed_at: item.assessed_at,
      trigger: item.trigger,
      snapshot: item.snapshot,
      risk: { id: item.risk.id, title: item.risk.title, category: item.risk.category, severity: item.risk.severity, status: item.risk.status },
    }));
  }

  async createWatchlist(organizationId: string, userId: string, input: any) {
    const name = String(input?.name || '').trim();
    if (!name) throw new BadRequestException('Watchlist name is required');
    if (name.length > 200) throw new BadRequestException('Watchlist name must be at most 200 characters');
    const list = this.watchlistRepo.create({
      organization_id: organizationId,
      created_by_user_id: userId,
      name,
      description: input.description ? String(input.description).trim() : null,
      criteria: input.criteria && typeof input.criteria === 'object' ? input.criteria : {},
      is_active: input.is_active ?? true,
    });
    return this.watchlistRepo.save(list);
  }

  async listWatchlists(organizationId: string) {
    const lists = await this.watchlistRepo.find({ where: { organization_id: organizationId }, order: { updated_at: 'DESC' } });
    const counts = await Promise.all(lists.map((list) => this.watchlistItemRepo.count({ where: { organization_id: organizationId, watchlist_id: list.id } })));
    return lists.map((list, index) => ({ ...list, item_count: counts[index] }));
  }

  async getWatchlist(organizationId: string, id: string) {
    const list = await this.watchlistRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!list) throw new NotFoundException('Risk watchlist not found');
    const items = await this.watchlistItemRepo.find({ where: { organization_id: organizationId, watchlist_id: id }, order: { created_at: 'ASC' } });
    return { ...list, items };
  }

  async updateWatchlist(organizationId: string, id: string, userId: string, input: any) {
    const list = await this.watchlistRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!list) throw new NotFoundException('Risk watchlist not found');
    if (input.name !== undefined) {
      const name = String(input.name).trim();
      if (!name || name.length > 200) throw new BadRequestException('Watchlist name must contain 1 to 200 characters');
      list.name = name;
    }
    if (input.description !== undefined) list.description = input.description === null ? null : String(input.description).trim();
    if (input.criteria !== undefined) {
      if (!input.criteria || typeof input.criteria !== 'object' || Array.isArray(input.criteria)) throw new BadRequestException('criteria must be an object');
      list.criteria = input.criteria;
    }
    if (input.is_active !== undefined) list.is_active = Boolean(input.is_active);
    const saved = await this.watchlistRepo.save(list);
    this.logActivity(organizationId, userId, 'risk.watchlist.updated', `Risk watchlist updated: ${saved.name}`, id);
    return saved;
  }

  async addWatchlistItem(organizationId: string, watchlistId: string, userId: string, input: any) {
    const list = await this.watchlistRepo.findOne({ where: { id: watchlistId, organization_id: organizationId, is_active: true } });
    if (!list) throw new NotFoundException('Active risk watchlist not found');
    const itemType = String(input?.item_type || input?.entity_type || '').trim();
    const itemId = String(input?.item_id || input?.entity_id || '').trim();
    if (!itemType || !itemId) throw new BadRequestException('item_type and item_id are required');
    if (itemType === 'risk') await this.getRisk(organizationId, itemId);
    const existing = await this.watchlistItemRepo.findOne({ where: { organization_id: organizationId, watchlist_id: watchlistId, item_type: itemType, item_id: itemId } });
    if (existing) return existing;
    const item = this.watchlistItemRepo.create({
      organization_id: organizationId,
      watchlist_id: watchlistId,
      item_type: itemType,
      item_id: itemId,
      item_label: input.item_label ? String(input.item_label).slice(0, 255) : null,
      metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
    });
    const saved = await this.watchlistItemRepo.save(item);
    this.logActivity(organizationId, userId, 'risk.watchlist.item_added', `Added ${itemType} to watchlist ${list.name}`, saved.id);
    return saved;
  }

  async removeWatchlistItem(organizationId: string, watchlistId: string, itemId: string, userId: string) {
    const list = await this.watchlistRepo.findOne({ where: { id: watchlistId, organization_id: organizationId } });
    if (!list) throw new NotFoundException('Risk watchlist not found');
    const item = await this.watchlistItemRepo.findOne({ where: { id: itemId, watchlist_id: watchlistId, organization_id: organizationId } });
    if (!item) throw new NotFoundException('Risk watchlist item not found');
    await this.watchlistItemRepo.remove(item);
    this.logActivity(organizationId, userId, 'risk.watchlist.item_removed', `Removed ${item.item_type} from watchlist ${list.name}`, item.id);
    return { removed: true, id: item.id };
  }

  async deleteWatchlist(organizationId: string, id: string, userId: string) {
    const list = await this.watchlistRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!list) throw new NotFoundException('Risk watchlist not found');
    await this.watchlistItemRepo.delete({ organization_id: organizationId, watchlist_id: id });
    await this.watchlistRepo.remove(list);
    this.logActivity(organizationId, userId, 'risk.watchlist.deleted', `Risk watchlist deleted: ${list.name}`, id);
    return { deleted: true, id };
  }

  async runWatchlistAssessment(organizationId: string, id: string, userId: string) {
    const list = await this.getWatchlist(organizationId, id);
    if (!list.is_active) throw new BadRequestException('Watchlist is inactive');
    const targets = new Set<string>(list.items.filter((item) => item.item_type === 'risk').map((item) => item.item_id));
    for (const item of list.items.filter((entry) => entry.item_type !== 'risk')) {
      const matched = await this.riskRepo.find({ where: { organization_id: organizationId, entity_type: item.item_type, entity_id: item.item_id } });
      for (const risk of matched) targets.add(risk.id);
    }
    if (!targets.size && Object.keys(list.criteria || {}).length) {
      const query = await this.listRisks(organizationId, list.criteria as RiskQuery);
      for (const risk of query.data) targets.add(risk.id);
    }
    const assessed = [];
    for (const riskId of targets) {
      assessed.push(await this.reassessRisk(organizationId, riskId, userId, AssessmentTrigger.MANUAL, { watchlist_id: id }));
    }
    return { watchlist_id: id, matched: targets.size, assessed: assessed.length, risks: assessed };
  }

  async getPortfolioExposures(organizationId: string) {
    const risks = await this.riskRepo.find({ where: { organization_id: organizationId, status: In([RiskStatus.MONITORING, RiskStatus.ACTIVE, RiskStatus.ESCALATED, RiskStatus.MITIGATING, RiskStatus.CONTAINED]) } });
    const grouped = new Map<string, { count: number; expected_loss: number; impact_estimate: number; weighted_score: number }>();
    for (const risk of risks) {
      const key = `${risk.category}:${risk.entity_type || 'portfolio'}`;
      const row = grouped.get(key) || { count: 0, expected_loss: 0, impact_estimate: 0, weighted_score: 0 };
      row.count += 1;
      row.expected_loss += Number(risk.expected_loss || 0);
      row.impact_estimate += Number(risk.impact_estimate || 0);
      row.weighted_score += Number(risk.composite_score || 0);
      grouped.set(key, row);
    }
    return [...grouped.entries()].map(([key, value]) => {
      const [category, entity_type] = key.split(':');
      return { category, entity_type, ...value, average_score: value.count ? Math.round(value.weighted_score / value.count * 100) / 100 : 0 };
    }).sort((a, b) => b.expected_loss - a.expected_loss);
  }

  async getRiskConcentration(organizationId: string, category?: string) {
    if (category && !Object.values(RiskCategory).includes(category as RiskCategory)) throw new BadRequestException('Invalid risk category');
    const risks = await this.riskRepo.find({ where: { organization_id: organizationId, status: In([RiskStatus.MONITORING, RiskStatus.ACTIVE, RiskStatus.ESCALATED, RiskStatus.MITIGATING, RiskStatus.CONTAINED]), ...(category ? { category: category as RiskCategory } : {}) } });
    const total = risks.reduce((sum, risk) => sum + Number(risk.expected_loss ?? risk.impact_estimate ?? 0), 0);
    const groups = new Map<string, { risks: number; exposure: number; severe: number }>();
    for (const risk of risks) {
      const key = risk.entity_type || risk.category;
      const row = groups.get(key) || { risks: 0, exposure: 0, severe: 0 };
      row.risks += 1;
      row.exposure += Number(risk.expected_loss ?? risk.impact_estimate ?? 0);
      if ([RiskSeverityBand.HIGH, RiskSeverityBand.SEVERE].includes(risk.severity)) row.severe += 1;
      groups.set(key, row);
    }
    return [...groups.entries()].map(([group, value]) => ({ group, ...value, share_pct: total ? Math.round(value.exposure / total * 10000) / 100 : 0 }))
      .sort((a, b) => b.share_pct - a.share_pct);
  }

  async addMitigationAction(organizationId: string, riskId: string, userId: string, input: any) {
    await this.getRisk(organizationId, riskId);
    const title = String(input?.title || '').trim();
    if (!title) throw new BadRequestException('Action title is required');
    let ownerId = input.owner_user_id || null;
    if (ownerId && !await this.userRepo.findOne({ where: { id: ownerId, organization_id: organizationId } })) {
      throw new BadRequestException('Action owner must belong to this organization');
    }
    const dueAt = input.due_at ? new Date(input.due_at) : null;
    if (dueAt && !Number.isFinite(dueAt.getTime())) throw new BadRequestException('due_at must be a valid date');
    const action = this.mitigationActionRepo.create({
      organization_id: organizationId, risk_id: riskId, title,
      description: input.description ? String(input.description) : null,
      owner_user_id: ownerId, due_at: dueAt,
      status: input.status === 'in_progress' ? 'in_progress' : 'planned',
      evidence: null, metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
    });
    const saved = await this.mitigationActionRepo.save(action);
    this.logActivity(organizationId, userId, 'risk.mitigation_action.created', `Mitigation action created: ${title}`, saved.id);
    return saved;
  }

  async listMitigationActions(organizationId: string, riskId: string) {
    await this.getRisk(organizationId, riskId);
    return this.mitigationActionRepo.find({ where: { organization_id: organizationId, risk_id: riskId }, order: { due_at: 'ASC', created_at: 'DESC' } });
  }

  async completeMitigationAction(organizationId: string, actionId: string, userId: string, input: any) {
    const action = await this.mitigationActionRepo.findOne({ where: { id: actionId, organization_id: organizationId } });
    if (!action) throw new NotFoundException('Mitigation action not found');
    if (action.status === 'cancelled') throw new BadRequestException('Cancelled action cannot be completed');
    action.status = 'completed';
    action.completed_at ||= new Date();
    action.completed_by_user_id ||= userId;
    if (input?.evidence !== undefined) action.evidence = String(input.evidence);
    const saved = await this.mitigationActionRepo.save(action);
    this.logActivity(organizationId, userId, 'risk.mitigation_action.completed', `Mitigation action completed: ${action.title}`, action.id);
    return saved;
  }

  async getRiskRegister(organizationId: string, query: RiskQuery = {}) {
    const result = await this.listRisks(organizationId, query);
    return { ...result, generated_at: new Date().toISOString() };
  }

  async getKriDashboard(organizationId: string) {
    const indicators = await this.indicatorRepo.find({ where: { organization_id: organizationId, is_active: true }, relations: ['risk'] });
    const byBand: Record<string, number> = {};
    for (const indicator of indicators) byBand[indicator.band] = (byBand[indicator.band] || 0) + 1;
    const breaches = indicators.filter((indicator) => Number(indicator.current_score) >= (indicator.risk?.tolerance?.critical ?? 70))
      .sort((a, b) => Number(b.current_score) - Number(a.current_score)).slice(0, 25)
      .map((indicator) => ({ id: indicator.id, code: indicator.code, label: indicator.label, score: Number(indicator.current_score), band: indicator.band, risk_id: indicator.risk_id, risk_title: indicator.risk?.title, last_recorded_at: indicator.last_recorded_at }));
    return { total_indicators: indicators.length, by_band: byBand, breach_count: indicators.filter((indicator) => Number(indicator.current_score) >= (indicator.risk?.tolerance?.critical ?? 70)).length, top_breaches: breaches };
  }

  async generateRiskReport(organizationId: string, userId: string, input: any) {
    const query = input?.filters && typeof input.filters === 'object' ? input.filters as RiskQuery : {};
    const [register, exposures, concentration, kri] = await Promise.all([
      this.getRiskRegister(organizationId, query),
      this.getPortfolioExposures(organizationId),
      this.getRiskConcentration(organizationId, query.category),
      this.getKriDashboard(organizationId),
    ]);
    const report = {
      report_id: `risk-${Date.now()}`,
      title: String(input?.title || 'Risk Portfolio Report'),
      generated_at: new Date().toISOString(),
      generated_by: userId,
      organization_id: organizationId,
      register,
      exposures,
      concentration,
      key_risk_indicators: kri,
    };
    return report;
  }

  // ==================== PRIVATE ====================

  private trendOf(risk: RiskRadarRisk, scoreChange: number) {
    if (Math.abs(scoreChange) < 1) return RiskTrendDirection.STABLE;
    return scoreChange > 0 ? RiskTrendDirection.WORSENING : RiskTrendDirection.IMPROVING;
  }

  private probabilityFromBand(band: RiskSeverityBand): number {
    switch (band) {
      case RiskSeverityBand.SEVERE:
        return 0.9;
      case RiskSeverityBand.HIGH:
        return 0.6;
      case RiskSeverityBand.ELEVATED:
        return 0.35;
      case RiskSeverityBand.MODERATE:
        return 0.2;
      default:
        return 0.05;
    }
  }

  private bandRank(band: RiskSeverityBand): number {
    const order = [
      RiskSeverityBand.NEGLIGIBLE,
      RiskSeverityBand.LOW,
      RiskSeverityBand.MODERATE,
      RiskSeverityBand.ELEVATED,
      RiskSeverityBand.HIGH,
      RiskSeverityBand.SEVERE,
    ];
    return order.indexOf(band);
  }

  private appendHistory(risk: RiskRadarRisk, action: string, userId?: string, note?: string): void {
    const entry = {
      at: new Date(),
      action,
      actor: userId || 'system',
      note,
      before: { status: risk.status },
      after: undefined,
    };
    risk.history = [...(risk.history || []), entry].slice(-100);
  }

  private async notifyRiskState(
    organizationId: string,
    risk: RiskRadarRisk,
    warning: EarlyWarning,
    delta: { scoreChange: number; bandChange: string },
  ): Promise<void> {
    if (warning.level === 'watch' || warning.level === 'advisory') return;
    if (!risk.owner_user_id) return;
    try {
      const severity = warning.level === 'critical' ? InsightSeverity.CRITICAL : InsightSeverity.HIGH;
      await this.decisionIntelligence.createInsight(organizationId, risk.owner_user_id, {
        type: InsightType.RISK_ALERT,
        severity,
        title: `Risk radar ${warning.level}: ${risk.title}`,
        description: `${warning.message}. Composite ${warning.composite}/100 (delta ${delta.scoreChange}).`,
        source: InsightSource.RULE_ENGINE,
        entity_type: 'risk',
        entity_id: risk.id,
        confidence: warning.level === 'critical' ? 0.9 : 0.75,
        impact: {
          financial: { estimatedImpact: risk.expected_loss, currency: 'USD' },
          operational: { affectedArea: risk.category },
          riskLevel: warning.level,
        },
        tags: ['risk_radar', risk.category, warning.level],
      });
    } catch (err) {
      this.eventEmitter.emit('risk_radar.notify_failed', { error: err.message, riskId: risk.id });
    }
  }

  private emitEvent(event: string, payload: Record<string, unknown>): void {
    this.eventEmitter.emit(event, payload);
    if (this.domainEventsService?.emit) {
      this.domainEventsService.emit(payload as any).catch(() => undefined);
    }
  }

  private logActivity(
    organizationId: string,
    userId: string | undefined,
    action: string,
    description: string,
    resourceId: string,
  ): void {
    this.activityService?.record?.({
      organization_id: organizationId,
      actor_user_id: userId,
      action,
      description,
      resource_type: 'risk',
      resource_id: resourceId,
      metadata: { module: 'risk-radar' },
    } as any);
  }
}

function buildSeverityMap(): Record<RiskSeverityBand, number> {
  return Object.values(RiskSeverityBand).reduce(
    (acc, band) => ({ ...acc, [band]: 0 }),
    {} as Record<RiskSeverityBand, number>,
  );
}

function buildTierMap(): Record<RiskTier, number> {
  return Object.values(RiskTier).reduce(
    (acc, tier) => ({ ...acc, [tier]: 0 }),
    {} as Record<RiskTier, number>,
  );
}
