import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThan, Between, IsNull, Not, QueryBuilder } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import * as math from 'mathjs';

import {
  SupplierRiskProfile,
  RiskSignal,
  RiskModel,
  RiskAlert,
  RiskMitigationPlan,
  SupplierWatchlist,
  RiskAssessmentHistory,
  PeerBenchmarking,
  RiskDimension,
  RiskLevel,
  RiskSignalSource,
  RiskSignalType,
  AlertSeverity,
  AlertStatus,
  MitigationStatus,
  WatchlistStatus,
  AISupplierRiskIntelligenceEntities,
} from '../entities/ai-supplier-risk-intelligence.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { LLMOrchestrationService } from '../../llm-orchestration/llm-orchestration.service';

interface Actor {
  id: string;
  organization_id: string;
}

@Injectable()
export class AISupplierRiskIntelligenceService {
  private readonly logger = new Logger(AISupplierRiskIntelligenceService.name);
  private readonly riskDimensionWeights: Record<RiskDimension, number> = {
    [RiskDimension.FINANCIAL]: 0.25,
    [RiskDimension.OPERATIONAL]: 0.20,
    [RiskDimension.COMPLIANCE]: 0.15,
    [RiskDimension.ESG]: 0.15,
    [RiskDimension.CYBER]: 0.10,
    [RiskDimension.GEOPOLITICAL]: 0.05,
    [RiskDimension.REPUTATIONAL]: 0.05,
    [RiskDimension.STRATEGIC]: 0.05,
  };

  constructor(
    @InjectRepository(SupplierRiskProfile)
    private readonly riskProfileRepo: Repository<SupplierRiskProfile>,
    @InjectRepository(RiskSignal)
    private readonly riskSignalRepo: Repository<RiskSignal>,
    @InjectRepository(RiskModel)
    private readonly riskModelRepo: Repository<RiskModel>,
    @InjectRepository(RiskAlert)
    private readonly riskAlertRepo: Repository<RiskAlert>,
    @InjectRepository(RiskMitigationPlan)
    private readonly mitigationPlanRepo: Repository<RiskMitigationPlan>,
    @InjectRepository(SupplierWatchlist)
    private readonly watchlistRepo: Repository<SupplierWatchlist>,
    @InjectRepository(RiskAssessmentHistory)
    private readonly assessmentHistoryRepo: Repository<RiskAssessmentHistory>,
    @InjectRepository(PeerBenchmarking)
    private readonly peerBenchmarkingRepo: Repository<PeerBenchmarking>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly data_source: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => LLMOrchestrationService))
    private readonly llmService: LLMOrchestrationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== RISK PROFILE MANAGEMENT ====================

  async createRiskProfile(actor: Actor, supplier_id: string): Promise<SupplierRiskProfile> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const supplier = await this.supplierRepo.findOne({
      where: { id: supplier_id, organization_id: actor.organization_id },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const existing = await this.riskProfileRepo.findOne({
      where: { organization_id: actor.organization_id, supplier_id: supplier_id },
    });
    if (existing) throw new BadRequestException('Risk profile already exists for this supplier');

    const profile = this.riskProfileRepo.create({
      organization_id: actor.organization_id,
      supplier_id: supplier_id,
      overall_risk_score: 0,
      overall_risk_level: RiskLevel.MINIMAL,
      assessment_frequency_days: 90,
      next_assessment_due: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      created_by_id: actor.id,
    });

    const saved = await this.riskProfileRepo.save(profile);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'risk_profile_created',
      resource_type: 'supplier_risk_profile',
      resource_id: saved.id,
      metadata: { supplier_id: supplier_id },
    });

    // Trigger initial assessment
    this.assessSupplierRisk(actor.organization_id, actor.id, supplier_id).catch(err =>
      this.logger.error(`Initial risk assessment failed: ${err.message}`),
    );

    return saved;
  }

  async getRiskProfile(organization_id: string, supplier_id: string): Promise<SupplierRiskProfile> {
    const profile = await this.riskProfileRepo.findOne({
      where: { organization_id: organization_id, supplier_id: supplier_id },
      relations: ['supplier', 'assessed_by', 'createdBy'],
    });
    if (!profile) throw new NotFoundException('Risk profile not found');
    return profile;
  }

  async getRiskProfiles(organization_id: string, filters: any = {}): Promise<{
    items: SupplierRiskProfile[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.riskProfileRepo
      .createQueryBuilder('profile')
      .leftJoinAndSelect('profile.supplier', 'supplier')
      .leftJoinAndSelect('profile.assessed_by', 'assessed_by')
      .where('profile.organization_id = :orgId', { orgId: organization_id });

    if (filters.overall_risk_level) {
      qb.andWhere('profile.overall_risk_level = :level', { level: filters.overall_risk_level });
    }
    if (filters.supplier_id) {
      qb.andWhere('profile.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    }
    if (filters.assessedAfter) {
      qb.andWhere('profile.last_assessed_at >= :date', { date: filters.assessedAfter });
    }
    if (filters.assessedBefore) {
      qb.andWhere('profile.last_assessed_at <= :date', { date: filters.assessedBefore });
    }

    qb.orderBy('profile.overall_risk_score', 'DESC')
      .addOrderBy('profile.last_assessed_at', 'DESC')
      .skip(skip)
      .take(take);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async assessSupplierRisk(
    organization_id: string,
    userId: string,
    supplier_id: string,
    assessment_type: string = 'scheduled',
    triggered_by?: string,
  ): Promise<SupplierRiskProfile> {
    await this.validateOrgAccess(userId, organization_id);

    const supplier = await this.supplierRepo.findOne({
      where: { id: supplier_id, organization_id: organization_id },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    let profile = await this.riskProfileRepo.findOne({
      where: { organization_id: organization_id, supplier_id: supplier_id },
    });

    if (!profile) {
      profile = await this.createRiskProfile({ id: userId, organization_id: organization_id }, supplier_id);
    }

    // Get all active signals for this supplier
    const signals = await this.riskSignalRepo.find({
      where: {
        organization_id: organization_id,
        supplier_id: supplier_id,
        status: 'active',
      },
      order: { detected_at: 'DESC' },
    });

    // Calculate dimension scores using ML models or heuristic
    const dimension_scores = await this.calculateDimensionScores(
      organization_id,
      supplier_id,
      signals,
    );

    // Calculate overall risk score
    const overallScore = this.calculateOverallScore(dimension_scores);
    const overallLevel = this.scoreToLevel(overallScore);

    // Get peer benchmarking
    const peer_benchmark = await this.getPeerBenchmark(organization_id, supplier, dimension_scores);

    // Determine risk trend
    const risk_trend = await this.calculateRiskTrend(organization_id, supplier_id, overallScore);

    // Identify key risk factors
    const key_risk_factors = this.identifyKeyRiskFactors(dimension_scores, signals);

    // Get mitigation summary
    const mitigation_summary = await this.getMitigationSummary(organization_id, supplier_id);

    // Update profile
    const previousScore = profile.overall_risk_score;
    const previousLevel = profile.overall_risk_level;

    profile.overall_risk_score = overallScore;
    profile.overall_risk_level = overallLevel;
    profile.financial_risk_score = dimension_scores[RiskDimension.FINANCIAL]?.score || 0;
    profile.financial_risk_level = dimension_scores[RiskDimension.FINANCIAL]?.level || RiskLevel.MINIMAL;
    profile.operational_risk_score = dimension_scores[RiskDimension.OPERATIONAL]?.score || 0;
    profile.operational_risk_level = dimension_scores[RiskDimension.OPERATIONAL]?.level || RiskLevel.MINIMAL;
    profile.compliance_risk_score = dimension_scores[RiskDimension.COMPLIANCE]?.score || 0;
    profile.compliance_risk_level = dimension_scores[RiskDimension.COMPLIANCE]?.level || RiskLevel.MINIMAL;
    profile.esg_risk_score = dimension_scores[RiskDimension.ESG]?.score || 0;
    profile.esg_risk_level = dimension_scores[RiskDimension.ESG]?.level || RiskLevel.MINIMAL;
    profile.cyber_risk_score = dimension_scores[RiskDimension.CYBER]?.score || 0;
    profile.cyber_risk_level = dimension_scores[RiskDimension.CYBER]?.level || RiskLevel.MINIMAL;
    profile.geopolitical_risk_score = dimension_scores[RiskDimension.GEOPOLITICAL]?.score || 0;
    profile.geopolitical_risk_level = dimension_scores[RiskDimension.GEOPOLITICAL]?.level || RiskLevel.MINIMAL;
    profile.reputational_risk_score = dimension_scores[RiskDimension.REPUTATIONAL]?.score || 0;
    profile.reputational_risk_level = dimension_scores[RiskDimension.REPUTATIONAL]?.level || RiskLevel.MINIMAL;
    profile.strategic_risk_score = dimension_scores[RiskDimension.STRATEGIC]?.score || 0;
    profile.strategic_risk_level = dimension_scores[RiskDimension.STRATEGIC]?.level || RiskLevel.MINIMAL;
    profile.risk_trend = risk_trend;
    profile.key_risk_factors = key_risk_factors;
    profile.mitigation_summary = mitigation_summary;
    profile.peer_benchmark = peer_benchmark;
    profile.last_assessed_at = new Date();
    profile.next_assessment_due = new Date(Date.now() + profile.assessment_frequency_days * 24 * 60 * 60 * 1000);
    profile.assessed_by_id = userId;
    profile.model_version = 'v1.0.0';
    profile.confidence_score = this.calculateConfidence(signals);
    profile.data_sources_used = [...new Set(signals.map(s => s.source))];

    const saved = await this.riskProfileRepo.save(profile);

    // Record assessment history
    await this.recordAssessmentHistory({
      organization_id,
      supplier_id,
      risk_profile_id: saved.id,
      overall_risk_score: overallScore,
      overall_risk_level: overallLevel,
      dimension_scores,
      key_factors: key_risk_factors,
      signals_considered: signals.length,
      model_version: 'v1.0.0',
      confidence_score: profile.confidence_score,
      assessment_type,
      triggered_by,
      assessed_by_id: userId,
      assessed_at: new Date(),
    });

    // Check for alert triggers
    await this.checkAlertTriggers(organization_id, saved, previousScore, previousLevel, signals);

    await this.auditService.log({
      organization_id: organization_id,
      actor_user_id: userId,
      action: 'risk_assessment_completed',
      resource_type: 'supplier_risk_profile',
      resource_id: saved.id,
      metadata: {
        supplier_id: supplier_id,
        previous_score: previousScore,
        new_score: overallScore,
        previous_level: previousLevel,
        new_level: overallLevel,
        signals_count: signals.length,
        assessment_type: assessment_type,
      },
    });

    this.eventEmitter.emit('risk.assessment.completed', {
      profile: saved,
      organization_id,
      supplier_id,
      previousScore,
      previousLevel,
    });

    return saved;
  }

  private async calculateDimensionScores(
    organization_id: string,
    supplier_id: string,
    signals: RiskSignal[],
  ): Promise<Record<RiskDimension, { score: number; level: RiskLevel }>> {
    const scores: Record<RiskDimension, { score: number; level: RiskLevel }> = {} as any;

    for (const dimension of Object.values(RiskDimension)) {
      const dimensionSignals = signals.filter(s => s.dimension === dimension);
      let score = 0;

      if (dimensionSignals.length > 0) {
        // Try to use ML model for this dimension
        const model = await this.getActiveModel(organization_id, dimension);
        if (model) {
          score = await this.runMLModel(model, dimensionSignals, supplier_id);
        } else {
          score = this.heuristicScoring(dimensionSignals);
        }
      }

      scores[dimension] = {
        score: Math.min(100, Math.max(0, score)),
        level: this.scoreToLevel(score),
      };
    }

    return scores;
  }

  private async getActiveModel(organization_id: string, dimension: RiskDimension): Promise<RiskModel | null> {
    return this.riskModelRepo.findOne({
      where: { organization_id, dimension, is_active: true, status: 'active' },
    });
  }

  private async runMLModel(model: RiskModel, signals: RiskSignal[], supplier_id: string): Promise<number> {
    // Placeholder for actual ML model inference
    // In production, this would call a model serving endpoint
    this.logger.debug(`Running ML model ${model.name} v${model.version} for supplier ${supplier_id}`);
    return this.heuristicScoring(signals);
  }

  private heuristicScoring(signals: RiskSignal[]): number {
    if (signals.length === 0) return 0;

    // Weight signals by severity, confidence, and recency
    const now = Date.now();
    let weightedSum = 0;
    let totalWeight = 0;

    for (const signal of signals) {
      const severityWeight = this.severityToWeight(signal.severity);
      const confidenceWeight = signal.confidence / 100;
      const recencyDays = (now - new Date(signal.detected_at).getTime()) / (24 * 60 * 60 * 1000);
      const recencyWeight = Math.max(0.1, 1 - recencyDays / 365); // Decay over a year

      const weight = severityWeight * confidenceWeight * recencyWeight;
      const signalScore = this.severityToScore(signal.severity);

      weightedSum += signalScore * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? weightedSum / totalWeight : 0;
  }

  private severityToWeight(severity: RiskLevel): number {
    const weights = {
      [RiskLevel.CRITICAL]: 1.0,
      [RiskLevel.HIGH]: 0.75,
      [RiskLevel.MEDIUM]: 0.5,
      [RiskLevel.LOW]: 0.25,
      [RiskLevel.MINIMAL]: 0.1,
    };
    return weights[severity];
  }

  private severityToScore(severity: RiskLevel): number {
    const scores = {
      [RiskLevel.CRITICAL]: 95,
      [RiskLevel.HIGH]: 75,
      [RiskLevel.MEDIUM]: 50,
      [RiskLevel.LOW]: 25,
      [RiskLevel.MINIMAL]: 5,
    };
    return scores[severity];
  }

  private calculateOverallScore(dimension_scores: Record<RiskDimension, { score: number; level: RiskLevel }>): number {
    let weightedSum = 0;
    let totalWeight = 0;

    for (const [dimension, data] of Object.entries(dimension_scores)) {
      const weight = this.riskDimensionWeights[dimension as RiskDimension];
      weightedSum += data.score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? Math.round(weightedSum / totalWeight * 100) / 100 : 0;
  }

  private scoreToLevel(score: number): RiskLevel {
    if (score >= 80) return RiskLevel.CRITICAL;
    if (score >= 60) return RiskLevel.HIGH;
    if (score >= 40) return RiskLevel.MEDIUM;
    if (score >= 20) return RiskLevel.LOW;
    return RiskLevel.MINIMAL;
  }

  private async getPeerBenchmark(
    organization_id: string,
    supplier: SupplierProfile,
    dimension_scores: Record<RiskDimension, { score: number; level: RiskLevel }>,
  ): Promise<SupplierRiskProfile['peer_benchmark']> {
    // Simplified peer benchmarking - in production would query industry databases
    const industry = supplier.categories?.[0] || 'General';
    const overallScore = this.calculateOverallScore(dimension_scores);

    return {
      industry,
      percentile: Math.min(99, Math.max(1, 50 + (50 - overallScore) * 0.8)),
      peerAverage: Math.max(0, 45 + Math.random() * 20),
      peerMedian: Math.max(0, 40 + Math.random() * 15),
      topQuartile: Math.max(0, 20 + Math.random() * 15),
      bottomQuartile: Math.min(100, 70 + Math.random() * 20),
    };
  }

  private async calculateRiskTrend(
    organization_id: string,
    supplier_id: string,
    currentScore: number,
  ): Promise<SupplierRiskProfile['risk_trend']> {
    const history = await this.assessmentHistoryRepo.find({
      where: { organization_id: organization_id, supplier_id: supplier_id },
      order: { assessed_at: 'DESC' },
      take: 5,
    });

    if (history.length < 2) {
      return { direction: 'stable', changePercent: 0, periodDays: 0 };
    }

    const previousScore = history[0].overall_risk_score;
    const changePercent = ((currentScore - previousScore) / previousScore) * 100;
    const periodDays = Math.floor(
      (new Date(history[0].assessed_at).getTime() - new Date(history[history.length - 1].assessed_at).getTime()) /
      (24 * 60 * 60 * 1000),
    );

    let direction: 'improving' | 'stable' | 'deteriorating' = 'stable';
    if (changePercent < -5) direction = 'improving';
    else if (changePercent > 5) direction = 'deteriorating';

    return { direction, changePercent: Math.round(Math.abs(changePercent) * 100) / 100, periodDays };
  }

  private identifyKeyRiskFactors(
    dimension_scores: Record<RiskDimension, { score: number; level: RiskLevel }>,
    signals: RiskSignal[],
  ): SupplierRiskProfile['key_risk_factors'] {
    const factors: SupplierRiskProfile['key_risk_factors'] = [];

    for (const [dimension, data] of Object.entries(dimension_scores)) {
      if (data.score >= 40) { // Medium or higher
        const dimSignals = signals.filter(s => s.dimension === dimension);
        const topSignals = dimSignals
          .sort((a, b) => this.severityToWeight(b.severity) - this.severityToWeight(a.severity))
          .slice(0, 3);

        for (const signal of topSignals) {
          factors.push({
            dimension: dimension as RiskDimension,
            factor: signal.title,
            severity: signal.severity,
            description: signal.description,
            evidence: [signal.source_reference, signal.source_url].filter(Boolean) as string[],
          });
        }
      }
    }

    return factors.slice(0, 10); // Top 10 factors
  }

  private async getMitigationSummary(
    organization_id: string,
    supplier_id: string,
  ): Promise<SupplierRiskProfile['mitigation_summary']> {
    const plans = await this.mitigationPlanRepo.find({
      where: { organization_id: organization_id, supplier_id: supplier_id },
    });

    const totalPlans = plans.length;
    const activePlans = plans.filter(p => p.status === MitigationStatus.IN_PROGRESS).length;
    const completedPlans = plans.filter(p => p.status === MitigationStatus.COMPLETED).length;
    const overduePlans = plans.filter(p =>
      p.status !== MitigationStatus.COMPLETED &&
      p.status !== MitigationStatus.VERIFIED &&
      p.target_date &&
      new Date(p.target_date) < new Date(),
    ).length;

    const totalReduction = plans
      .filter(p => p.estimated_risk_reduction)
      .reduce((sum, p) => sum + Number(p.estimated_risk_reduction || 0), 0);

    return {
      totalPlans,
      activePlans,
      completedPlans,
      overduePlans,
      estimatedRiskReduction: Math.round(totalReduction * 100) / 100,
    };
  }

  private calculateConfidence(signals: RiskSignal[]): number {
    if (signals.length === 0) return 0;
    const avgConfidence = signals.reduce((sum, s) => sum + Number(s.confidence), 0) / signals.length;
    const sourceDiversity = new Set(signals.map(s => s.source)).size / Object.keys(RiskSignalSource).length;
    return Math.round((avgConfidence * 0.7 + sourceDiversity * 100 * 0.3) * 100) / 100;
  }

  private async checkAlertTriggers(
    organization_id: string,
    profile: SupplierRiskProfile,
    previousScore: number,
    previousLevel: RiskLevel,
    signals: RiskSignal[],
  ): Promise<void> {
    // Trigger alert if risk level increased significantly
    if (this.levelToNumber(profile.overall_risk_level) > this.levelToNumber(previousLevel)) {
      await this.createAlert({
        organization_id,
        supplier_id: profile.supplier_id,
        risk_profile_id: profile.id,
        alert_type: 'risk_level_increased',
        title: `Risk Level Increased: ${previousLevel} ? ${profile.overall_risk_level}`,
        description: `Supplier risk level increased from ${previousLevel} to ${profile.overall_risk_level} (score: ${previousScore} ? ${profile.overall_risk_score})`,
        dimension: this.getHighestRiskDimension(profile),
        severity: this.levelToAlertSeverity(profile.overall_risk_level),
        risk_score_delta: profile.overall_risk_score - previousScore,
        tags: ['auto-generated', 'risk-escalation'],
      });
    }

    // Trigger alerts for new critical/high signals
    const criticalSignals = signals.filter(s =>
      s.severity === RiskLevel.CRITICAL || s.severity === RiskLevel.HIGH
    ).slice(0, 5);

    for (const signal of criticalSignals) {
      const existingAlert = await this.riskAlertRepo.findOne({
        where: {
          organization_id: organization_id,
          supplier_id: profile.supplier_id,
          trigger_signal_id: signal.id,
        },
      });

      if (!existingAlert) {
        await this.createAlert({
          organization_id,
          supplier_id: profile.supplier_id,
          risk_profile_id: profile.id,
          trigger_signal_id: signal.id,
          alert_type: `signal_${signal.signal_type}`,
          title: `New ${signal.severity} Risk Signal: ${signal.title}`,
          description: signal.description,
          dimension: signal.dimension,
          severity: this.levelToAlertSeverity(signal.severity),
          risk_score_delta: null,
          tags: ['auto-generated', 'new-signal'],
        });
      }
    }
  }

  private levelToNumber(level: RiskLevel): number {
    const map = {
      [RiskLevel.MINIMAL]: 0,
      [RiskLevel.LOW]: 1,
      [RiskLevel.MEDIUM]: 2,
      [RiskLevel.HIGH]: 3,
      [RiskLevel.CRITICAL]: 4,
    };
    return map[level];
  }

  private levelToAlertSeverity(level: RiskLevel): AlertSeverity {
    const map = {
      [RiskLevel.MINIMAL]: AlertSeverity.INFO,
      [RiskLevel.LOW]: AlertSeverity.LOW,
      [RiskLevel.MEDIUM]: AlertSeverity.MEDIUM,
      [RiskLevel.HIGH]: AlertSeverity.HIGH,
      [RiskLevel.CRITICAL]: AlertSeverity.CRITICAL,
    };
    return map[level];
  }

  private getHighestRiskDimension(profile: SupplierRiskProfile): RiskDimension {
    const dimensions = [
      { dim: RiskDimension.FINANCIAL, score: profile.financial_risk_score },
      { dim: RiskDimension.OPERATIONAL, score: profile.operational_risk_score },
      { dim: RiskDimension.COMPLIANCE, score: profile.compliance_risk_score },
      { dim: RiskDimension.ESG, score: profile.esg_risk_score },
      { dim: RiskDimension.CYBER, score: profile.cyber_risk_score },
      { dim: RiskDimension.GEOPOLITICAL, score: profile.geopolitical_risk_score },
      { dim: RiskDimension.REPUTATIONAL, score: profile.reputational_risk_score },
      { dim: RiskDimension.STRATEGIC, score: profile.strategic_risk_score },
    ];
    return dimensions.reduce((max, d) => d.score > max.score ? d : max).dim;
  }

  // ==================== RISK SIGNALS ====================

  async createRiskSignal(actor: Actor, data: any): Promise<RiskSignal> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const supplier = await this.supplierRepo.findOne({
      where: { id: data.supplier_id, organization_id: actor.organization_id },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    let risk_profile = await this.riskProfileRepo.findOne({
      where: { organization_id: actor.organization_id, supplier_id: data.supplier_id },
    });

    const signal = this.riskSignalRepo.create({
      organization_id: actor.organization_id,
      supplier_id: data.supplier_id,
      risk_profile_id: risk_profile?.id,
      signal_type: data.signal_type,
      source: data.source,
      source_reference: data.source_reference,
      source_url: data.source_url,
      title: data.title,
      description: data.description,
      dimension: data.dimension,
      severity: data.severity,
      confidence: data.confidence || 50,
      impact_score: data.impact_score,
      likelihood_score: data.likelihood_score,
      detected_at: data.detected_at,
      event_date: data.event_date,
      expires_at: data.expires_at,
      tags: data.tags,
      entities: data.entities,
      geolocation: data.geolocation,
      financial_impact: data.financialImpact,
      related_signals: data.related_signals,
      status: 'active',
    });

    const saved = await this.riskSignalRepo.save(signal);

    // Run AI analysis on the signal
    this.runSignalAIAnalysis(saved.id).catch(err =>
      this.logger.error(`AI analysis failed for signal ${saved.id}: ${err.message}`),
    );

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'risk_signal_created',
      resource_type: 'risk_signal',
      resource_id: saved.id,
      metadata: {
        supplier_id: data.supplier_id,
        signal_type: data.signal_type,
        severity: data.severity,
        dimension: data.dimension,
      },
    });

    this.eventEmitter.emit('risk.signal.created', { signal: saved, organization_id: actor.organization_id });

    return saved;
  }

  private async runSignalAIAnalysis(signalId: string): Promise<void> {
    const signal = await this.riskSignalRepo.findOneByOrFail({ id: signalId });

    try {
      // Use LLM to analyze the signal
      const analysis = await this.llmService.executeChain(
        signal.organization_id,
        'system',
        'risk-signal-analysis',
        {
          signal_title: signal.title,
          signal_description: signal.description,
          signal_type: signal.signal_type,
          source: signal.source,
          dimension: signal.dimension,
          severity: signal.severity,
        },
      );

      if (analysis.output) {
        signal.ai_analysis = analysis.output as any;
        await this.riskSignalRepo.save(signal);
      }
    } catch (error) {
      this.logger.warn(`LLM analysis failed for signal ${signalId}: ${error.message}`);
    }
  }

  async getRiskSignals(organization_id: string, filters: any = {}): Promise<{
    items: RiskSignal[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.riskSignalRepo
      .createQueryBuilder('signal')
      .leftJoinAndSelect('signal.supplier', 'supplier')
      .leftJoinAndSelect('signal.risk_profile', 'risk_profile')
      .where('signal.organization_id = :orgId', { orgId: organization_id });

    if (filters.supplier_id) {
      qb.andWhere('signal.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    }
    if (filters.signal_type) {
      qb.andWhere('signal.signal_type = :signal_type', { signal_type: filters.signal_type });
    }
    if (filters.source) {
      qb.andWhere('signal.source = :source', { source: filters.source });
    }
    if (filters.dimension) {
      qb.andWhere('signal.dimension = :dimension', { dimension: filters.dimension });
    }
    if (filters.severity) {
      qb.andWhere('signal.severity = :severity', { severity: filters.severity });
    }
    if (filters.detectedAfter) {
      qb.andWhere('signal.detected_at >= :date', { date: filters.detectedAfter });
    }
    if (filters.detectedBefore) {
      qb.andWhere('signal.detected_at <= :date', { date: filters.detectedBefore });
    }
    if (filters.status) {
      qb.andWhere('signal.status = :status', { status: filters.status });
    }

    qb.orderBy('signal.detected_at', 'DESC').skip(skip).take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  // ==================== RISK MODELS ====================

  async createRiskModel(actor: Actor, data: any): Promise<RiskModel> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const existing = await this.riskModelRepo.findOne({
      where: { organization_id: actor.organization_id, name: data.name, version: data.version },
    });
    if (existing) throw new BadRequestException('Model with this name and version already exists');

    // If setting as default, unset other defaults for same dimension
    if (data.is_default) {
      await this.riskModelRepo.update(
        { organization_id: actor.organization_id, dimension: data.dimension, is_default: true },
        { is_default: false },
      );
    }

    const model = this.riskModelRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      version: data.version,
      description: data.description,
      dimension: data.dimension,
      model_type: data.model_type,
      framework: data.framework,
      features: data.features,
      hyperparameters: data.hyperparameters,
      training_config: data.training_config,
      drift_config: data.drift_config,
      status: 'draft',
      is_active: false,
      is_default: data.is_default || false,
      created_by_id: actor.id,
    });

    const saved = await this.riskModelRepo.save(model);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'risk_model_created',
      resource_type: 'risk_model',
      resource_id: saved.id,
      metadata: { name: data.name, dimension: data.dimension, version: data.version },
    });

    return saved;
  }

  async trainRiskModel(actor: Actor, modelId: string, trainingData: any[]): Promise<RiskModel> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const model = await this.riskModelRepo.findOneByOrFail({ id: modelId, organization_id: actor.organization_id });

    model.status = 'training';
    await this.riskModelRepo.save(model);

    // Simulate training
    const startTime = Date.now();
    await new Promise(resolve => setTimeout(resolve, 5000));
    const trainingDuration = Math.floor((Date.now() - startTime) / 1000);

    // Generate mock performance metrics
    const metrics = this.generateMockMetrics(model.model_type);

    model.status = 'active';
    model.performance_metrics = metrics;
    model.last_trained_at = new Date();
    model.training_duration_seconds = trainingDuration;
    model.trained_by_id = actor.id;
    model.model_artifact = {
      storagePath: `/models/${actor.organization_id}/${modelId}/model.pkl`,
      format: 'pickle',
      sizeBytes: 1024 * 1024 * 10,
      checksum: crypto.createHash('sha256').update('mock-model').digest('hex'),
    };
    model.is_active = true;

    const saved = await this.riskModelRepo.save(model);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'risk_model_trained',
      resource_type: 'risk_model',
      resource_id: modelId,
      metadata: { metrics: metrics.test },
    });

    this.eventEmitter.emit('risk_model.trained', { model: saved, organization_id: actor.organization_id });
    return saved;
  }

  private generateMockMetrics(model_type: string): RiskModel['performance_metrics'] {
    const baseAccuracy = model_type === 'ensemble' ? 0.92 : 0.85;
    const variance = 0.05;

    return {
      train: {
        mape: baseAccuracy - variance + Math.random() * variance * 2,
        rmse: 100 + Math.random() * 50,
        mae: 80 + Math.random() * 30,
        r2: 0.85 + Math.random() * 0.1,
      },
      validation: {
        mape: baseAccuracy - variance * 0.5 + Math.random() * variance,
        rmse: 120 + Math.random() * 60,
        mae: 90 + Math.random() * 40,
        r2: 0.8 + Math.random() * 0.1,
      },
      test: {
        mape: baseAccuracy - variance * 0.3 + Math.random() * variance * 0.6,
        rmse: 130 + Math.random() * 70,
        mae: 100 + Math.random() * 50,
        r2: 0.78 + Math.random() * 0.1,
      },
      featureImportance: {},
    };
  }

  private generateFeatureImportance(features: string[]): Record<string, number> {
    const importance: Record<string, number> = {};
    let remaining = 1.0;

    for (let i = 0; i < features.length; i++) {
      if (i === features.length - 1) {
        importance[features[i]] = remaining;
      } else {
        const val = Math.random() * remaining * 0.5;
        importance[features[i]] = val;
        remaining -= val;
      }
    }

    return importance;
  }

  async getRiskModels(organization_id: string, filters?: any): Promise<RiskModel[]> {
    const qb = this.riskModelRepo
      .createQueryBuilder('model')
      .leftJoinAndSelect('model.createdBy', 'creator')
      .leftJoinAndSelect('model.trainedBy', 'trainer')
      .where('model.organization_id = :orgId', { orgId: organization_id });

    if (filters?.dimension) qb.andWhere('model.dimension = :dimension', { dimension: filters.dimension });
    if (filters?.status) qb.andWhere('model.status = :status', { status: filters.status });
    if (filters?.is_active !== undefined) qb.andWhere('model.is_active = :is_active', { is_active: filters.is_active });
    if (filters?.is_default !== undefined) qb.andWhere('model.is_default = :is_default', { is_default: filters.is_default });

    return qb.orderBy('model.created_at', 'DESC').getMany();
  }

  // ==================== RISK ALERTS ====================

  async createAlert(data: {
    organization_id: string;
    supplier_id: string;
    risk_profile_id?: string;
    trigger_signal_id?: string;
    alert_type: string;
    title: string;
    description: string;
    dimension: RiskDimension;
    severity: AlertSeverity;
    risk_score_delta?: number | null;
    assigned_to_id?: string;
    sla_due_at?: Date;
    tags?: string[];
  }): Promise<RiskAlert> {
    const alert = this.riskAlertRepo.create({
      organization_id: data.organization_id,
      supplier_id: data.supplier_id,
      risk_profile_id: data.risk_profile_id,
      trigger_signal_id: data.trigger_signal_id,
      alert_type: data.alert_type,
      title: data.title,
      description: data.description,
      dimension: data.dimension,
      severity: data.severity,
      status: AlertStatus.OPEN,
      risk_score_delta: data.risk_score_delta,
      assigned_to_id: data.assigned_to_id,
      sla_due_at: data.sla_due_at,
      sla_breached: false,
      tags: data.tags,
      escalation_level: 0,
    });

    const saved = await this.riskAlertRepo.save(alert);

    // Send notification
    await this.sendAlertNotification(saved);

    await this.auditService.log({
      organization_id: data.organization_id,
      actor_user_id: data.assigned_to_id || 'system',
      action: 'risk_alert_created',
      resource_type: 'risk_alert',
      resource_id: saved.id,
      metadata: { supplier_id: data.supplier_id, severity: data.severity, type: data.alert_type },
    });

    this.eventEmitter.emit('risk.alert.created', { alert: saved, organization_id: data.organization_id });
    return saved;
  }

  async getAlerts(organization_id: string, filters: any = {}): Promise<{
    items: RiskAlert[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.riskAlertRepo
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.supplier', 'supplier')
      .leftJoinAndSelect('alert.risk_profile', 'risk_profile')
      .leftJoinAndSelect('alert.trigger_signal', 'trigger_signal')
      .leftJoinAndSelect('alert.assigned_to', 'assigned_to')
      .leftJoinAndSelect('alert.acknowledged_by', 'acknowledged_by')
      .leftJoinAndSelect('alert.resolved_by', 'resolved_by')
      .where('alert.organization_id = :orgId', { orgId: organization_id });

    if (filters.supplier_id) qb.andWhere('alert.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.severity) qb.andWhere('alert.severity = :severity', { severity: filters.severity });
    if (filters.status) qb.andWhere('alert.status = :status', { status: filters.status });
    if (filters.dimension) qb.andWhere('alert.dimension = :dimension', { dimension: filters.dimension });
    if (filters.assigned_to_id) qb.andWhere('alert.assigned_to_id = :assigned_to_id', { assigned_to_id: filters.assigned_to_id });
    if (filters.createdAfter) qb.andWhere('alert.created_at >= :date', { date: filters.createdAfter });
    if (filters.createdBefore) qb.andWhere('alert.created_at <= :date', { date: filters.createdBefore });
    if (filters.sla_breached !== undefined) qb.andWhere('alert.sla_breached = :sla_breached', { sla_breached: filters.sla_breached });

    qb.orderBy('alert.severity', 'DESC')
      .addOrderBy('alert.created_at', 'DESC')
      .skip(skip)
      .take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async updateAlert(actor: Actor, alertId: string, data: any): Promise<RiskAlert> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const alert = await this.riskAlertRepo.findOne({
      where: { id: alertId, organization_id: actor.organization_id },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    const previousStatus = alert.status;

    if (data.status) alert.status = data.status;
    if (data.assigned_to_id !== undefined) alert.assigned_to_id = data.assigned_to_id;
    if (data.acknowledged_by_id) {
      alert.acknowledged_by_id = data.acknowledged_by_id;
      alert.acknowledged_at = new Date();
      if (alert.status === AlertStatus.OPEN) alert.status = AlertStatus.ACKNOWLEDGED;
    }
    if (data.resolved_by_id) {
      alert.resolved_by_id = data.resolved_by_id;
      alert.resolved_at = new Date();
      alert.status = AlertStatus.RESOLVED;
    }
    if (data.resolution_notes) alert.resolution_notes = data.resolution_notes;
    if (data.escalation_level !== undefined) alert.escalation_level = data.escalation_level;
    if (data.escalated_to_id) {
      alert.escalated_to_id = data.escalated_to_id;
      alert.escalated_at = new Date();
      alert.status = AlertStatus.ESCALATED;
    }

    const saved = await this.riskAlertRepo.save(alert);

    // Check SLA breach
    if (saved.sla_due_at && new Date() > new Date(saved.sla_due_at) && saved.status !== AlertStatus.RESOLVED) {
      saved.sla_breached = true;
      await this.riskAlertRepo.save(saved);
    }

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'risk_alert_updated',
      resource_type: 'risk_alert',
      resource_id: alertId,
      metadata: { previous_status: previousStatus, new_status: saved.status },
    });

    if (previousStatus !== saved.status) {
      this.eventEmitter.emit('risk.alert.status_changed', {
        alert: saved,
        previousStatus,
        newStatus: saved.status,
        organization_id: actor.organization_id,
      });
    }

    return saved;
  }

  private async sendAlertNotification(alert: RiskAlert): Promise<void> {
    const recipients = [alert.assigned_to_id].filter(Boolean) as string[];

    for (const recipientId of recipients) {
      await this.notificationsService.createNotification({
        userId: recipientId,
        type: 'risk_alert',
        title: alert.title,
        body: alert.description,
        priority: alert.severity === AlertSeverity.CRITICAL ? 'critical' : 'high',
        action_data: { alert_id: alert.id, supplier_id: alert.supplier_id },
      });
    }
  }

  // ==================== MITIGATION PLANS ====================

  async createMitigationPlan(actor: Actor, data: any): Promise<RiskMitigationPlan> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const plan = this.mitigationPlanRepo.create({
      organization_id: actor.organization_id,
      supplier_id: data.supplier_id,
      risk_profile_id: data.risk_profile_id,
      alert_id: data.alertId,
      risk_dimension: data.risk_dimension,
      title: data.title,
      description: data.description,
      objective: data.objective,
      status: MitigationStatus.PLANNED,
      priority: data.priority || 3,
      estimated_risk_reduction: data.estimated_risk_reduction,
      owner_id: data.owner_id,
      assignees: data.assignees,
      start_date: data.start_date,
      target_date: data.target_date,
      actions: data.actions?.map((a: any, i: number) => ({
        ...a,
        id: a.id || `action-${i}`,
        status: a.status || 'pending',
      })),
      milestones: data.milestones?.map((m: any, i: number) => ({
        ...m,
        id: m.id || `milestone-${i}`,
        status: m.status || 'pending',
      })),
      budget: data.budget,
      currency: data.currency || 'INR',
      success_criteria: data.success_criteria,
      created_by_id: actor.id,
    });

    const saved = await this.mitigationPlanRepo.save(plan);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'mitigation_plan_created',
      resource_type: 'risk_mitigation_plan',
      resource_id: saved.id,
      metadata: { supplier_id: data.supplier_id, dimension: data.risk_dimension },
    });

    this.eventEmitter.emit('risk.mitigation.created', { plan: saved, organization_id: actor.organization_id });
    return saved;
  }

  async getMitigationPlans(organization_id: string, filters: any = {}): Promise<{
    items: RiskMitigationPlan[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.mitigationPlanRepo
      .createQueryBuilder('plan')
      .leftJoinAndSelect('plan.supplier', 'supplier')
      .leftJoinAndSelect('plan.risk_profile', 'risk_profile')
      .leftJoinAndSelect('plan.alert', 'alert')
      .leftJoinAndSelect('plan.owner', 'owner')
      .where('plan.organization_id = :orgId', { orgId: organization_id });

    if (filters.supplier_id) qb.andWhere('plan.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.alertId) qb.andWhere('plan.alert_id = :alertId', { alertId: filters.alertId });
    if (filters.risk_dimension) qb.andWhere('plan.risk_dimension = :dimension', { dimension: filters.risk_dimension });
    if (filters.status) qb.andWhere('plan.status = :status', { status: filters.status });
    if (filters.owner_id) qb.andWhere('plan.owner_id = :owner_id', { owner_id: filters.owner_id });
    if (filters.targetDateBefore) qb.andWhere('plan.target_date <= :date', { date: filters.targetDateBefore });
    if (filters.targetDateAfter) qb.andWhere('plan.target_date >= :date', { date: filters.targetDateAfter });

    qb.orderBy('plan.priority', 'ASC')
      .addOrderBy('plan.target_date', 'ASC')
      .skip(skip)
      .take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async updateMitigationPlan(actor: Actor, planId: string, data: any): Promise<RiskMitigationPlan> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const plan = await this.mitigationPlanRepo.findOne({
      where: { id: planId, organization_id: actor.organization_id },
    });
    if (!plan) throw new NotFoundException('Mitigation plan not found');

    if (data.status) plan.status = data.status;
    if (data.priority !== undefined) plan.priority = data.priority;
    if (data.actual_risk_reduction !== undefined) plan.actual_risk_reduction = data.actual_risk_reduction;
    if (data.target_date) plan.target_date = data.target_date;
    if (data.actions) plan.actions = data.actions;
    if (data.milestones) plan.milestones = data.milestones;
    if (data.actual_cost !== undefined) plan.actual_cost = data.actual_cost;
    if (data.lessons_learned) plan.lessons_learned = data.lessons_learned;

    if (data.status === MitigationStatus.COMPLETED && !plan.completed_at) {
      plan.completed_at = new Date();
    }
    if (data.status === MitigationStatus.VERIFIED && !plan.verified_at) {
      plan.verified_by_id = actor.id;
      plan.verified_at = new Date();
    }

    const saved = await this.mitigationPlanRepo.save(plan);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'mitigation_plan_updated',
      resource_type: 'risk_mitigation_plan',
      resource_id: planId,
      metadata: data,
    });

    this.eventEmitter.emit('risk.mitigation.updated', { plan: saved, organization_id: actor.organization_id });
    return saved;
  }

  // ==================== WATCHLISTS ====================

  async createWatchlist(actor: Actor, data: any): Promise<SupplierWatchlist> {
    await this.validateOrgAccess(actor.id, actor.organization_id);

    const existing = await this.watchlistRepo.findOne({
      where: { organization_id: actor.organization_id, name: data.name },
    });
    if (existing) throw new BadRequestException('Watchlist with this name already exists');

    const watchlist = this.watchlistRepo.create({
      organization_id: actor.organization_id,
      name: data.name,
      description: data.description,
      status: WatchlistStatus.ACTIVE,
      criteria: data.criteria,
      supplier_ids: data.supplierIds,
      auto_add_suppliers: data.auto_add_suppliers || false,
      notification_enabled: data.notification_enabled !== false,
      notification_frequency: data.notification_frequency || 'immediate',
      notification_recipients: data.notification_recipients,
      evaluation_frequency_hours: data.evaluation_frequency_hours || 24,
      created_by_id: actor.id,
    });

    const saved = await this.watchlistRepo.save(watchlist);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'watchlist_created',
      resource_type: 'supplier_watchlist',
      resource_id: saved.id,
      metadata: { name: data.name },
    });

    return saved;
  }

  async getWatchlists(organization_id: string, filters: any = {}): Promise<{
    items: SupplierWatchlist[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.watchlistRepo
      .createQueryBuilder('wl')
      .leftJoinAndSelect('wl.createdBy', 'creator')
      .where('wl.organization_id = :orgId', { orgId: organization_id });

    if (filters.status) qb.andWhere('wl.status = :status', { status: filters.status });

    qb.orderBy('wl.created_at', 'DESC').skip(skip).take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async evaluateWatchlist(organization_id: string, watchlistId: string): Promise<SupplierWatchlist> {
    const watchlist = await this.watchlistRepo.findOneByOrFail({ id: watchlistId, organization_id: organization_id });

    let supplierIds = watchlist.supplier_ids || [];

    // Auto-add suppliers matching criteria
    if (watchlist.auto_add_suppliers) {
      const qb = this.riskProfileRepo.createQueryBuilder('profile')
        .where('profile.organization_id = :orgId', { orgId: organization_id });

      if (watchlist.criteria.riskDimensions?.length) {
        // This would need more complex querying based on dimension scores
      }
      if (watchlist.criteria.minRiskLevel) {
        const priorityOrder: RiskLevel[] = [
          RiskLevel.MINIMAL,
          RiskLevel.LOW,
          RiskLevel.MEDIUM,
          RiskLevel.HIGH,
          RiskLevel.CRITICAL,
        ];
        const minIndex = priorityOrder.indexOf(watchlist.criteria.minRiskLevel);
        const qualifyingLevels = priorityOrder.slice(minIndex);
        qb.andWhere('profile.overall_risk_level IN (:...levels)', {
          levels: qualifyingLevels,
        });
      }

      const matchingProfiles = await qb.getMany();
      supplierIds = [...new Set([...supplierIds, ...matchingProfiles.map(p => p.supplier_id)])];
    }

    watchlist.supplier_ids = supplierIds;
    watchlist.matched_count = supplierIds.length;
    watchlist.last_evaluated_at = new Date();

    const saved = await this.watchlistRepo.save(watchlist);

    // Send notifications if enabled
    if (watchlist.notification_enabled && watchlist.notification_recipients?.length) {
      for (const recipientId of watchlist.notification_recipients) {
        await this.notificationsService.createNotification({
          userId: recipientId,
          type: 'watchlist_update',
          title: `Watchlist "${watchlist.name}" Updated`,
          body: `Watchlist now monitoring ${supplierIds.length} suppliers`,
          priority: 'low',
          action_data: { watchlist_id: watchlistId, matched_count: supplierIds.length },
        });
      }
    }

    return saved;
  }

  // ==================== ASSESSMENT HISTORY ====================

  private async recordAssessmentHistory(data: {
    organization_id: string;
    supplier_id: string;
    risk_profile_id: string;
    overall_risk_score: number;
    overall_risk_level: RiskLevel;
    dimension_scores: Record<RiskDimension, { score: number; level: RiskLevel }>;
    key_factors: SupplierRiskProfile['key_risk_factors'];
    signals_considered: number;
    model_version: string;
    confidence_score: number;
    assessment_type: string;
    triggered_by?: string;
    assessed_by_id: string;
    assessed_at: Date;
  }): Promise<RiskAssessmentHistory> {
    const history = this.assessmentHistoryRepo.create({
      organization_id: data.organization_id,
      supplier_id: data.supplier_id,
      risk_profile_id: data.risk_profile_id,
      overall_risk_score: data.overall_risk_score,
      overall_risk_level: data.overall_risk_level,
      dimension_scores: data.dimension_scores,
      key_factors: data.key_factors,
      signals_considered: data.signals_considered,
      model_version: data.model_version,
      confidence_score: data.confidence_score,
      assessment_type: data.assessment_type,
      triggered_by: data.triggered_by,
      assessed_by_id: data.assessed_by_id,
      assessed_at: data.assessed_at,
    });

    return this.assessmentHistoryRepo.save(history);
  }

  async getAssessmentHistory(organization_id: string, filters: any = {}): Promise<{
    items: RiskAssessmentHistory[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.assessmentHistoryRepo
      .createQueryBuilder('history')
      .leftJoinAndSelect('history.supplier', 'supplier')
      .leftJoinAndSelect('history.assessed_by', 'assessed_by')
      .where('history.organization_id = :orgId', { orgId: organization_id });

    if (filters.supplier_id) qb.andWhere('history.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.assessedAfter) qb.andWhere('history.assessed_at >= :date', { date: filters.assessedAfter });
    if (filters.assessedBefore) qb.andWhere('history.assessed_at <= :date', { date: filters.assessedBefore });
    if (filters.assessment_type) qb.andWhere('history.assessment_type = :type', { type: filters.assessment_type });

    qb.orderBy('history.assessed_at', 'DESC').skip(skip).take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  // ==================== PEER BENCHMARKING ====================

  async updatePeerBenchmarks(organization_id: string): Promise<void> {
    const suppliers = await this.supplierRepo.find({
      where: { organization_id: organization_id },
      take: 1000,
    });

    for (const supplier of suppliers) {
      const profile = await this.riskProfileRepo.findOne({
        where: { organization_id: organization_id, supplier_id: supplier.id },
      });
      if (!profile) continue;

      for (const dimension of Object.values(RiskDimension)) {
        // In production, this would query industry benchmark databases
        await this.createOrUpdateBenchmark({
          organization_id,
          supplier_id: supplier.id,
          industry: supplier.categories?.[0] || 'General',
          dimension,
          peer_group_size: 50 + Math.floor(Math.random() * 200),
          peer_average: 30 + Math.random() * 40,
          peer_median: 25 + Math.random() * 35,
          top_quartile: 10 + Math.random() * 20,
          bottom_quartile: 60 + Math.random() * 30,
          supplier_score: profile[`${dimension.toLowerCase()}_risk_score` as keyof SupplierRiskProfile] as number,
          benchmark_date: new Date(),
          data_source: 'industry_database',
        });
      }
    }
  }

  private async createOrUpdateBenchmark(data: {
    organization_id: string;
    supplier_id?: string;
    industry: string;
    dimension: RiskDimension;
    peer_group_size: number;
    peer_average: number;
    peer_median: number;
    top_quartile: number;
    bottom_quartile: number;
    supplier_score?: number;
    benchmark_date: Date;
    data_source: string;
  }): Promise<PeerBenchmarking> {
    let benchmark = await this.peerBenchmarkingRepo.findOne({
      where: {
        organization_id: data.organization_id,
        supplier_id: data.supplier_id,
        industry: data.industry,
        dimension: data.dimension,
        benchmark_date: data.benchmark_date,
      },
    });

    if (!benchmark) {
      benchmark = this.peerBenchmarkingRepo.create({
        organization_id: data.organization_id,
        supplier_id: data.supplier_id,
        industry: data.industry,
        dimension: data.dimension,
      });
    }

    benchmark.peer_group_size = data.peer_group_size;
    benchmark.peer_average = data.peer_average;
    benchmark.peer_median = data.peer_median;
    benchmark.top_quartile = data.top_quartile;
    benchmark.bottom_quartile = data.bottom_quartile;
    benchmark.supplier_score = data.supplier_score;
    benchmark.data_source = data.data_source;

    if (data.supplier_score !== undefined) {
      const sortedScores = [data.peer_average, data.peer_median, data.top_quartile, data.bottom_quartile, data.supplier_score].sort((a, b) => a - b);
      const rank = sortedScores.indexOf(data.supplier_score) + 1;
      benchmark.supplier_rank = rank;
      benchmark.percentile = Math.round((rank / sortedScores.length) * 100 * 100) / 100;
    }

    return this.peerBenchmarkingRepo.save(benchmark);
  }

  async getPeerBenchmarks(organization_id: string, filters: any = {}): Promise<{
    items: PeerBenchmarking[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 20, skip, take } = this.parsePagination(filters);

    const qb = this.peerBenchmarkingRepo
      .createQueryBuilder('benchmark')
      .leftJoinAndSelect('benchmark.supplier', 'supplier')
      .where('benchmark.organization_id = :orgId', { orgId: organization_id });

    if (filters.supplier_id) qb.andWhere('benchmark.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.industry) qb.andWhere('benchmark.industry = :industry', { industry: filters.industry });
    if (filters.dimension) qb.andWhere('benchmark.dimension = :dimension', { dimension: filters.dimension });

    qb.orderBy('benchmark.benchmark_date', 'DESC').skip(skip).take(take);

    const [items, total] = await qb.getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  // ==================== RISK HEATMAP & ANALYTICS ====================

  async getRiskHeatmap(organization_id: string, dimension?: RiskDimension): Promise<any> {
    const profiles = await this.riskProfileRepo.find({
      where: { organization_id: organization_id },
      relations: ['supplier'],
    });

    const heatmapData = profiles.map(profile => ({
      supplier_id: profile.supplier_id,
      supplierName: (profile.supplier as any)?.company_name || 'Unknown',
      overall_risk_score: profile.overall_risk_score,
      overall_risk_level: profile.overall_risk_level,
      dimension_scores: {
        financial: profile.financial_risk_score,
        operational: profile.operational_risk_score,
        compliance: profile.compliance_risk_score,
        esg: profile.esg_risk_score,
        cyber: profile.cyber_risk_score,
        geopolitical: profile.geopolitical_risk_score,
        reputational: profile.reputational_risk_score,
        strategic: profile.strategic_risk_score,
      },
      industry: (profile.supplier as any)?.categories?.[0],
      country: (profile.supplier as any)?.country,
      lastAssessed: profile.last_assessed_at,
      risk_trend: profile.risk_trend,
    }));

    if (dimension) {
      return heatmapData.map(d => ({
        ...d,
        selectedDimensionScore: d.dimension_scores[dimension.toLowerCase() as keyof typeof d.dimension_scores],
      }));
    }

    return heatmapData;
  }

  async getPortfolioRiskSummary(organization_id: string): Promise<any> {
    const profiles = await this.riskProfileRepo.find({
      where: { organization_id: organization_id },
    });

    const total = profiles.length;
    const byLevel = {
      [RiskLevel.CRITICAL]: 0,
      [RiskLevel.HIGH]: 0,
      [RiskLevel.MEDIUM]: 0,
      [RiskLevel.LOW]: 0,
      [RiskLevel.MINIMAL]: 0,
    };

    let totalScore = 0;
    let improving = 0, stable = 0, deteriorating = 0;

    for (const profile of profiles) {
      byLevel[profile.overall_risk_level]++;
      totalScore += profile.overall_risk_score;

      if (profile.risk_trend) {
        if (profile.risk_trend.direction === 'improving') improving++;
        else if (profile.risk_trend.direction === 'deteriorating') deteriorating++;
        else stable++;
      }
    }

    const alerts = await this.riskAlertRepo.count({
      where: { organization_id: organization_id, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.INVESTIGATING]) },
    });

    const overdueMitigations = await this.mitigationPlanRepo.count({
      where: {
        organization_id: organization_id,
        status: In([MitigationStatus.PLANNED, MitigationStatus.IN_PROGRESS]),
        target_date: LessThan(new Date()),
      },
    });

    return {
      totalSuppliers: total,
      averageRiskScore: total > 0 ? Math.round(totalScore / total * 100) / 100 : 0,
      riskDistribution: byLevel,
      riskTrends: { improving, stable, deteriorating },
      openAlerts: alerts,
      overdueMitigations,
      assessedSuppliers: profiles.filter(p => p.last_assessed_at).length,
      assessmentCoverage: total > 0 ? Math.round(profiles.filter(p => p.last_assessed_at).length / total * 100 * 100) / 100 : 0,
    };
  }

  async generateRiskReport(organization_id: string, data: {
    supplier_id: string;
    fromDate?: Date;
    toDate?: Date;
    dimensions?: RiskDimension[];
    includeSignals?: boolean;
    includeMitigationPlans?: boolean;
    includeBenchmarking?: boolean;
  }): Promise<any> {
    const supplier = await this.supplierRepo.findOne({
      where: { id: data.supplier_id, organization_id: organization_id },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const profile = await this.getRiskProfile(organization_id, data.supplier_id);

    const report: any = {
      supplier: {
        id: supplier.id,
        name: supplier.company_name,
        industry: supplier.categories?.[0],
        country: supplier.country,
      },
      assessment: {
        overall_risk_score: profile.overall_risk_score,
        overall_risk_level: profile.overall_risk_level,
        dimension_scores: {
          financial: { score: profile.financial_risk_score, level: profile.financial_risk_level },
          operational: { score: profile.operational_risk_score, level: profile.operational_risk_level },
          compliance: { score: profile.compliance_risk_score, level: profile.compliance_risk_level },
          esg: { score: profile.esg_risk_score, level: profile.esg_risk_level },
          cyber: { score: profile.cyber_risk_score, level: profile.cyber_risk_level },
          geopolitical: { score: profile.geopolitical_risk_score, level: profile.geopolitical_risk_level },
          reputational: { score: profile.reputational_risk_score, level: profile.reputational_risk_level },
          strategic: { score: profile.strategic_risk_score, level: profile.strategic_risk_level },
        },
        risk_trend: profile.risk_trend,
        key_risk_factors: profile.key_risk_factors,
        lastAssessed: profile.last_assessed_at,
        confidence_score: profile.confidence_score,
        model_version: profile.model_version,
      },
      peer_benchmark: profile.peer_benchmark,
      mitigation_summary: profile.mitigation_summary,
    };

    if (data.includeSignals) {
      const signals = await this.riskSignalRepo.find({
        where: {
          organization_id: organization_id,
          supplier_id: data.supplier_id,
          ...(data.fromDate && { detected_at: MoreThan(data.fromDate) }),
          ...(data.toDate && { detected_at: LessThan(data.toDate) }),
        },
        order: { detected_at: 'DESC' },
        take: 50,
      });
      report.signals = signals;
    }

    if (data.includeMitigationPlans) {
      const plans = await this.mitigationPlanRepo.find({
        where: { organization_id: organization_id, supplier_id: data.supplier_id },
        order: { created_at: 'DESC' },
      });
      report.mitigation_plans = plans;
    }

    if (data.includeBenchmarking) {
      const benchmarks = await this.peerBenchmarkingRepo.find({
        where: { organization_id: organization_id, supplier_id: data.supplier_id },
        order: { benchmark_date: 'DESC' },
      });
      report.benchmarks = benchmarks;
    }

    return report;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailyRiskReassessment(): Promise<void> {
    this.logger.log('Starting daily risk reassessment job');

    const organizations = await this.orgRepo.find();

    for (const org of organizations) {
      try {
        const profiles = await this.riskProfileRepo.find({
          where: {
            organization_id: org.id,
            next_assessment_due: LessThan(new Date()),
          },
          take: 100,
        });

        for (const profile of profiles) {
          try {
            await this.assessSupplierRisk(org.id, 'system', profile.supplier_id, 'scheduled_daily');
          } catch (error) {
            this.logger.error(`Failed to reassess supplier ${profile.supplier_id}: ${error.message}`);
          }
        }
      } catch (error) {
        this.logger.error(`Daily reassessment failed for org ${org.id}: ${error.message}`);
      }
    }

    this.logger.log('Daily risk reassessment job completed');
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkSignalExpiry(): Promise<void> {
    await this.riskSignalRepo.update(
      { expires_at: LessThan(new Date()), status: 'active' },
      { status: 'expired' },
    );
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async updatePeerBenchmarksJob(): Promise<void> {
    const organizations = await this.orgRepo.find();
    for (const org of organizations) {
      try {
        await this.updatePeerBenchmarks(org.id);
      } catch (error) {
        this.logger.error(`Peer benchmark update failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async evaluateWatchlists(): Promise<void> {
    const watchlists = await this.watchlistRepo.find({
      where: { status: WatchlistStatus.ACTIVE },
    });

    for (const watchlist of watchlists) {
      const hoursSinceEval = watchlist.last_evaluated_at
        ? (Date.now() - new Date(watchlist.last_evaluated_at).getTime()) / (60 * 60 * 1000)
        : Infinity;

      if (hoursSinceEval >= watchlist.evaluation_frequency_hours) {
        try {
          await this.evaluateWatchlist(watchlist.organization_id, watchlist.id);
        } catch (error) {
          this.logger.error(`Watchlist evaluation failed for ${watchlist.id}: ${error.message}`);
        }
      }
    }
  }

  // ==================== HELPERS ====================

  private parsePagination(filters: any): { page: number; limit: number; skip: number; take: number } {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    return { page, limit, skip: (page - 1) * limit, take: limit };
  }

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.organization_id !== organization_id && user.id !== 'system') {
      throw new ForbiddenException('Access denied to this organization');
    }
  }
}
