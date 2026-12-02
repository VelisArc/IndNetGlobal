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
import { RiskRadarMathUtil, ScoredIndicator, CompositeResult, EarlyWarning } from './risk-radar-math.util';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { AiDecisionIntelligenceService, InsightType, InsightSeverity, SignalSourceModule, SignalType, SignalPriority } from '../ai-decision-intelligence';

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
    qb.skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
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
        contribution: (score * weight) / Math.max(1e-9, weight),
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
        source: 'ai_model',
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