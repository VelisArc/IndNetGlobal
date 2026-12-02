import {
  Injectable,
  Inject,
  Logger,
  Optional,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThan, Between } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CustomerHealthScore,
  HealthScoreBand,
  HealthTrend,
} from './entities/customer-health-score.entity';
import {
  ChurnPrediction,
  ChurnRiskLevel,
  PredictionModel,
} from './entities/churn-prediction.entity';
import {
  SuccessPlaybook,
  PlaybookType,
  PlaybookStatus,
  TriggerType,
} from './entities/success-playbook.entity';
import {
  HealthIntervention,
  InterventionType,
  InterventionStatus,
  InterventionOutcome,
} from './entities/health-intervention.entity';
import {
  CustomerSegmentation,
  SegmentationModel,
  SegmentTier,
} from './entities/customer-segmentation.entity';
import { HealthMetric, MetricType, AggregationPeriod } from './entities/health-metric.entity';

export interface CustomerHealthSummary {
  total_customers: number;
  by_band: Record<HealthScoreBand, number>;
  by_trend: Record<HealthTrend, number>;
  avg_overall_score: number;
  avg_churn_probability: number;
  high_risk_count: number;
  advocate_count: number;
  total_arr_at_risk: number;
  top_risk_drivers: Array<{ driver: string; count: number }>;
}

export interface ChurnPredictionSummary {
  total_predictions: number;
  by_risk_level: Record<ChurnRiskLevel, number>;
  by_model: Record<PredictionModel, number>;
  avg_churn_probability: number;
  total_arr_at_risk: number;
  high_risk_customers: Array<{
    customer_id: string;
    customer_name: string;
    churn_probability: number;
    risk_level: ChurnRiskLevel;
    expected_arr_at_risk: number;
  }>;
}

@Injectable()
export class CustomerHealthScoringService {
  private readonly logger = new Logger(CustomerHealthScoringService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(CustomerHealthScore)
    private readonly healthScoreRepo: Repository<CustomerHealthScore>,
    @InjectRepository(ChurnPrediction)
    private readonly churnPredictionRepo: Repository<ChurnPrediction>,
    @InjectRepository(SuccessPlaybook)
    private readonly playbookRepo: Repository<SuccessPlaybook>,
    @InjectRepository(HealthIntervention)
    private readonly interventionRepo: Repository<HealthIntervention>,
    @InjectRepository(CustomerSegmentation)
    private readonly segmentationRepo: Repository<CustomerSegmentation>,
    @InjectRepository(HealthMetric)
    private readonly metricRepo: Repository<HealthMetric>,
    private readonly audit: AuditService,
    @Inject(WebhooksService) @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async log(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`CHS audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    orgId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`CHS event ${topic} failed: ${String(error)}`);
    }
  }

  // ============================================================
  // Customer Health Score
  // ============================================================

  async upsertHealthScore(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<CustomerHealthScore> {
    const existing = await this.healthScoreRepo.findOne({
      where: { organizationId: orgId, customerId: dto.customer_id },
    });

    const now = new Date();
    const overallScore = this.calculateOverallScore(dto);
    const scoreBand = this.determineScoreBand(overallScore);

    if (existing) {
      const previousScore = existing.overallScore;
      existing.overallScore = overallScore;
      existing.scoreBand = scoreBand;
      existing.trend = this.calculateTrend(previousScore, overallScore);
      existing.adoptionScore = dto.adoption_score ?? existing.adoptionScore;
      existing.sentimentScore = dto.sentiment_score ?? existing.sentimentScore;
      existing.supportScore = dto.support_score ?? existing.supportScore;
      existing.financialScore = dto.financial_score ?? existing.financialScore;
      existing.engagementScore = dto.engagement_score ?? existing.engagementScore;
      existing.dimensions = dto.dimensions ?? existing.dimensions;
      existing.riskFactors = dto.risk_factors ?? existing.riskFactors;
      existing.opportunities = dto.opportunities ?? existing.opportunities;
      existing.recommendedActions = dto.recommended_actions ?? existing.recommendedActions;
      existing.churnProbability = dto.churn_probability ?? existing.churnProbability;
      existing.lastAssessedAt = now;
      existing.metadata = { ...existing.metadata, ...dto.metadata };
      if (dto.csm_id) existing.csmId = dto.csm_id;
      if (dto.csm_name) existing.csmName = dto.csm_name;
      if (dto.customer_name) existing.customerName = dto.customer_name;
      existing.updatedAt = now;

      const saved = await this.healthScoreRepo.save(existing);
      await this.log(orgId, actorId, 'chs.health_score.updated', 'chs_customer_health_score', saved.id, {
        customer_id: dto.customer_id,
        score: overallScore,
        band: scoreBand,
      });
      await this.emit(orgId, 'chs.health_score.updated', {
        customer_id: dto.customer_id,
        score: overallScore,
        band: scoreBand,
      });
      return saved;
    }

    const score = this.healthScoreRepo.create({
      organizationId: orgId,
      customerId: dto.customer_id,
      customerName: dto.customer_name || '',
      overallScore,
      adoptionScore: dto.adoption_score || 0,
      sentimentScore: dto.sentiment_score || 0,
      supportScore: dto.support_score || 0,
      financialScore: dto.financial_score || 0,
      engagementScore: dto.engagement_score || 0,
      scoreBand,
      trend: HealthTrend.STABLE,
      dimensions: dto.dimensions || {},
      riskFactors: dto.risk_factors || [],
      opportunities: dto.opportunities || [],
      recommendedActions: dto.recommended_actions || [],
      churnProbability: dto.churn_probability || 0,
      lastAssessedAt: now,
      nextAssessmentDue: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      csmId: dto.csm_id || null,
      csmName: dto.csm_name || null,
      metadata: dto.metadata || {},
    });

    const saved = await this.healthScoreRepo.save(score);
    await this.log(orgId, actorId, 'chs.health_score.created', 'chs_customer_health_score', saved.id, {
      customer_id: dto.customer_id,
      score: overallScore,
      band: scoreBand,
    });
    await this.emit(orgId, 'chs.health_score.created', {
      customer_id: saved.customerId,
      score: saved.overallScore,
      band: saved.scoreBand,
    });
    return saved;
  }

  private calculateOverallScore(dto: any): number {
    const weights = {
      adoption: 0.25,
      sentiment: 0.20,
      support: 0.15,
      financial: 0.20,
      engagement: 0.20,
    };
    const scores = {
      adoption: Number(dto.adoption_score || 0),
      sentiment: Number(dto.sentiment_score || 0),
      support: Number(dto.support_score || 0),
      financial: Number(dto.financial_score || 0),
      engagement: Number(dto.engagement_score || 0),
    };
    let total = 0;
    let totalWeight = 0;
    for (const [key, weight] of Object.entries(weights)) {
      if (scores[key] !== undefined && scores[key] !== null) {
        total += scores[key] * weight;
        totalWeight += weight;
      }
    }
    return totalWeight > 0 ? Math.round((total / totalWeight) * 100) / 100 : 0;
  }

  private determineScoreBand(score: number): HealthScoreBand {
    if (score >= 85) return HealthScoreBand.ADVOCATE;
    if (score >= 70) return HealthScoreBand.HEALTHY;
    if (score >= 50) return HealthScoreBand.NEUTRAL;
    if (score >= 30) return HealthScoreBand.AT_RISK;
    return HealthScoreBand.CRITICAL;
  }

  private calculateTrend(previousScore: number, currentScore: number): HealthTrend {
    const diff = currentScore - previousScore;
    if (diff > 5) return HealthTrend.IMPROVING;
    if (diff < -5) return HealthTrend.DECLINING;
    return HealthTrend.STABLE;
  }

  async listHealthScores(
    orgId: string,
    query: { page?: number; limit?: number; score_band?: HealthScoreBand; trend?: HealthTrend; csm_id?: string; search?: string; min_score?: number; max_score?: number; min_churn_probability?: number; max_churn_probability?: number },
  ): Promise<{ scores: CustomerHealthScore[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.healthScoreRepo.createQueryBuilder('h')
      .where('h.organization_id = :orgId', { orgId });

    if (query.score_band) qb.andWhere('h.score_band = :band', { band: query.score_band });
    if (query.trend) qb.andWhere('h.trend = :trend', { trend: query.trend });
    if (query.csm_id) qb.andWhere('h.csm_id = :csmId', { csmId: query.csm_id });
    if (query.min_score !== undefined) qb.andWhere('h.overall_score >= :minScore', { minScore: query.min_score });
    if (query.max_score !== undefined) qb.andWhere('h.overall_score <= :maxScore', { maxScore: query.max_score });
    if (query.min_churn_probability !== undefined) {
      qb.andWhere('h.churn_probability >= :minChurn', { minChurn: query.min_churn_probability });
    }
    if (query.max_churn_probability !== undefined) {
      qb.andWhere('h.churn_probability <= :maxChurn', { maxChurn: query.max_churn_probability });
    }
    if (query.search) {
      qb.andWhere('(h.customer_name ILIKE :search OR h.customer_id ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('h.overall_score', 'ASC')
      .addOrderBy('h.updated_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { scores: items, total };
  }

  async getHealthScore(orgId: string, customerId: string): Promise<CustomerHealthScore> {
    const score = await this.healthScoreRepo.findOne({
      where: { organizationId: orgId, customerId },
    });
    if (!score) throw new NotFoundException('Customer health score not found');
    return score;
  }

  async getHealthSummary(orgId: string): Promise<CustomerHealthSummary> {
    const scores = await this.healthScoreRepo.find({
      where: { organizationId: orgId },
    });

    const byBand: Record<HealthScoreBand, number> = {
      critical: 0,
      at_risk: 0,
      neutral: 0,
      healthy: 0,
      advocate: 0,
    };
    const byTrend: Record<HealthTrend, number> = {
      improving: 0,
      stable: 0,
      declining: 0,
    };

    let totalScore = 0;
    let totalChurn = 0;
    let highRiskCount = 0;
    let advocateCount = 0;
    let totalArrAtRisk = 0;

    for (const s of scores) {
      byBand[s.scoreBand] = (byBand[s.scoreBand] || 0) + 1;
      byTrend[s.trend] = (byTrend[s.trend] || 0) + 1;
      totalScore += s.overallScore;
      totalChurn += s.churnProbability;
      if (s.scoreBand === HealthScoreBand.CRITICAL || s.scoreBand === HealthScoreBand.AT_RISK) {
        highRiskCount++;
      }
      if (s.scoreBand === HealthScoreBand.ADVOCATE) advocateCount++;
    }

    return {
      total_customers: scores.length,
      by_band: byBand,
      by_trend: byTrend,
      avg_overall_score: scores.length > 0 ? Math.round((totalScore / scores.length) * 100) / 100 : 0,
      avg_churn_probability: scores.length > 0 ? Math.round((totalChurn / scores.length) * 10000) / 10000 : 0,
      high_risk_count: highRiskCount,
      advocate_count: advocateCount,
      total_arr_at_risk: Math.round(totalArrAtRisk * 100) / 100,
      top_risk_drivers: [],
    };
  }

  // ============================================================
  // Churn Predictions
  // ============================================================

  async createChurnPrediction(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<ChurnPrediction> {
    const existing = await this.churnPredictionRepo.findOne({
      where: { organizationId: orgId, customerId: dto.customer_id, isActive: true },
    });
    if (existing) {
      existing.isActive = false;
      await this.churnPredictionRepo.save(existing);
    }

    const prediction = this.churnPredictionRepo.create({
      organizationId: orgId,
      customerId: dto.customer_id,
      customerName: dto.customer_name || '',
      churnProbability: dto.churn_probability,
      riskLevel: dto.risk_level,
      model: dto.model,
      modelVersion: dto.model_version,
      featureImportance: dto.feature_importance || {},
      topRiskDrivers: dto.top_risk_drivers || [],
      protectiveFactors: dto.protective_factors || [],
      recommendedInterventions: dto.recommended_interventions || [],
      predictedChurnDate: dto.predicted_churn_date || null,
      expectedArrAtRisk: dto.expected_arr_at_risk || 0,
      confidenceScore: dto.confidence_score || 0,
      predictedAt: new Date(),
    });

    const saved = await this.churnPredictionRepo.save(prediction);
    await this.log(orgId, actorId, 'chs.churn_prediction.created', 'chs_churn_prediction', saved.id, {
      customer_id: dto.customer_id,
      probability: dto.churn_probability,
      risk_level: dto.risk_level,
    });
    await this.emit(orgId, 'chs.churn_prediction.created', {
      customer_id: saved.customerId,
      probability: saved.churnProbability,
      risk_level: saved.riskLevel,
    });
    return saved;
  }

  async listChurnPredictions(
    orgId: string,
    query: { page?: number; limit?: number; risk_level?: ChurnRiskLevel; model?: PredictionModel; search?: string; min_probability?: number; max_probability?: number },
  ): Promise<{ predictions: ChurnPrediction[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.churnPredictionRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId })
      .andWhere('c.is_active = :isActive', { isActive: true });

    if (query.risk_level) qb.andWhere('c.risk_level = :riskLevel', { riskLevel: query.risk_level });
    if (query.model) qb.andWhere('c.model = :model', { model: query.model });
    if (query.min_probability !== undefined) {
      qb.andWhere('c.churn_probability >= :minProb', { minProb: query.min_probability });
    }
    if (query.max_probability !== undefined) {
      qb.andWhere('c.churn_probability <= :maxProb', { maxProb: query.max_probability });
    }
    if (query.search) {
      qb.andWhere('(c.customer_name ILIKE :search OR c.customer_id ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('c.churn_probability', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { predictions: items, total };
  }

  async getChurnSummary(orgId: string): Promise<ChurnPredictionSummary> {
    const predictions = await this.churnPredictionRepo.find({
      where: { organizationId: orgId, isActive: true },
    });

    const byRiskLevel: Record<ChurnRiskLevel, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };
    const byModel: Record<PredictionModel, number> = {
      logistic_regression: 0,
      random_forest: 0,
      xgboost: 0,
      neural_network: 0,
      ensemble: 0,
    };

    let totalProbability = 0;
    let totalArrAtRisk = 0;
    const highRiskCustomers: Array<{
      customer_id: string;
      customer_name: string;
      churn_probability: number;
      risk_level: ChurnRiskLevel;
      expected_arr_at_risk: number;
    }> = [];

    for (const p of predictions) {
      byRiskLevel[p.riskLevel] = (byRiskLevel[p.riskLevel] || 0) + 1;
      byModel[p.model] = (byModel[p.model] || 0) + 1;
      totalProbability += p.churnProbability;
      totalArrAtRisk += p.expectedArrAtRisk;
      if (p.riskLevel === ChurnRiskLevel.HIGH || p.riskLevel === ChurnRiskLevel.CRITICAL) {
        highRiskCustomers.push({
          customer_id: p.customerId,
          customer_name: p.customerName,
          churn_probability: p.churnProbability,
          risk_level: p.riskLevel,
          expected_arr_at_risk: p.expectedArrAtRisk,
        });
      }
    }

    highRiskCustomers.sort((a, b) => b.churn_probability - a.churn_probability);

    return {
      total_predictions: predictions.length,
      by_risk_level: byRiskLevel,
      by_model: byModel,
      avg_churn_probability: predictions.length > 0 ? Math.round((totalProbability / predictions.length) * 10000) / 10000 : 0,
      total_arr_at_risk: Math.round(totalArrAtRisk * 100) / 100,
      high_risk_customers: highRiskCustomers.slice(0, 20),
    };
  }

  // ============================================================
  // Success Playbooks
  // ============================================================

  async createPlaybook(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<SuccessPlaybook> {
    const playbook = this.playbookRepo.create({
      organizationId: orgId,
      name: dto.name,
      description: dto.description || null,
      playbookType: dto.playbook_type,
      status: PlaybookStatus.DRAFT,
      entryConditions: dto.entry_conditions || [],
      steps: dto.steps || [],
      exitConditions: dto.exit_conditions || [],
      defaultDurationDays: dto.default_duration_days || 30,
      createdBy: actorId || '',
      metadata: dto.metadata || {},
    });

    const saved = await this.playbookRepo.save(playbook);
    await this.log(orgId, actorId, 'chs.playbook.created', 'chs_success_playbook', saved.id, {
      name: dto.name,
      type: dto.playbook_type,
    });
    return saved;
  }

  async listPlaybooks(
    orgId: string,
    query: { page?: number; limit?: number; status?: PlaybookStatus; playbook_type?: PlaybookType; search?: string },
  ): Promise<{ playbooks: SuccessPlaybook[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.playbookRepo.createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('p.status = :status', { status: query.status });
    if (query.playbook_type) qb.andWhere('p.playbook_type = :type', { type: query.playbook_type });
    if (query.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { playbooks: items, total };
  }

  async activatePlaybook(orgId: string, id: string, actorId?: string): Promise<SuccessPlaybook> {
    const playbook = await this.playbookRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!playbook) throw new NotFoundException('Playbook not found');

    playbook.status = PlaybookStatus.ACTIVE;
    const saved = await this.playbookRepo.save(playbook);
    await this.log(orgId, actorId, 'chs.playbook.activated', 'chs_success_playbook', id, { name: playbook.name });
    return saved;
  }

  // ============================================================
  // Health Interventions
  // ============================================================

  async createIntervention(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<HealthIntervention> {
    const intervention = this.interventionRepo.create({
      organizationId: orgId,
      customerId: dto.customer_id,
      customerName: dto.customer_name || '',
      interventionType: dto.intervention_type,
      status: InterventionStatus.PENDING,
      title: dto.title,
      description: dto.description || null,
      triggerData: dto.trigger_data || {},
      playbookId: dto.playbook_id || null,
      playbookName: dto.playbook_name || null,
      stepNumber: dto.step_number || null,
      assignedTo: dto.assigned_to || null,
      assignedToName: dto.assigned_to_name || null,
      scheduledAt: dto.scheduled_at || new Date(),
      dueAt: dto.due_at || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      channel: dto.channel || null,
      metadata: dto.metadata || {},
    });

    const saved = await this.interventionRepo.save(intervention);
    await this.log(orgId, actorId, 'chs.intervention.created', 'chs_health_intervention', saved.id, {
      customer_id: dto.customer_id,
      type: dto.intervention_type,
    });
    await this.emit(orgId, 'chs.intervention.created', {
      customer_id: saved.customerId,
      type: saved.interventionType,
      status: saved.status,
    });
    return saved;
  }

  async listInterventions(
    orgId: string,
    query: { page?: number; limit?: number; status?: InterventionStatus; intervention_type?: InterventionType; outcome?: InterventionOutcome; assigned_to?: string; search?: string; overdue_only?: boolean },
  ): Promise<{ interventions: HealthIntervention[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.interventionRepo.createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('i.status = :status', { status: query.status });
    if (query.intervention_type) qb.andWhere('i.intervention_type = :type', { type: query.intervention_type });
    if (query.outcome) qb.andWhere('i.outcome = :outcome', { outcome: query.outcome });
    if (query.assigned_to) qb.andWhere('i.assigned_to = :assignedTo', { assignedTo: query.assigned_to });
    if (query.search) {
      qb.andWhere('(i.customer_name ILIKE :search OR i.title ILIKE :search)', { search: `%${query.search}%` });
    }
    if (query.overdue_only) {
      qb.andWhere('i.status IN (:...statuses)', { statuses: [InterventionStatus.PENDING, InterventionStatus.IN_PROGRESS] })
        .andWhere('i.due_at < :now', { now: new Date() });
    }

    const [items, total] = await qb
      .orderBy('i.due_at', 'ASC')
      .addOrderBy('i.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { interventions: items, total };
  }

  async completeIntervention(
    orgId: string,
    id: string,
    outcome: InterventionOutcome,
    notes?: string,
    actorId?: string,
  ): Promise<HealthIntervention> {
    const intervention = await this.interventionRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!intervention) throw new NotFoundException('Intervention not found');

    intervention.status = InterventionStatus.COMPLETED;
    intervention.outcome = outcome;
    intervention.outcomeNotes = notes || null;
    intervention.completedAt = new Date();

    const saved = await this.interventionRepo.save(intervention);
    await this.log(orgId, actorId, 'chs.intervention.completed', 'chs_health_intervention', id, {
      outcome,
      notes,
    });
    return saved;
  }

  // ============================================================
  // Customer Segmentation
  // ============================================================

  async createSegmentation(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<CustomerSegmentation> {
    const existing = await this.segmentationRepo.findOne({
      where: { organizationId: orgId, customerId: dto.customer_id, isActive: true },
    });
    if (existing) {
      existing.isActive = false;
      await this.segmentationRepo.save(existing);
    }

    const segmentation = this.segmentationRepo.create({
      organizationId: orgId,
      customerId: dto.customer_id,
      customerName: dto.customer_name || '',
      segmentName: dto.segment_name,
      model: dto.model,
      modelVersion: dto.model_version,
      tier: dto.tier,
      rfmScores: dto.rfm_scores || null,
      clv: dto.clv || 0,
      clvConfidence: dto.clv_confidence || 0,
      behavioralTraits: dto.behavioral_traits || [],
      characteristics: dto.characteristics || {},
      recommendedOffers: dto.recommended_offers || [],
      computedAt: new Date(),
    });

    const saved = await this.segmentationRepo.save(segmentation);
    await this.log(orgId, actorId, 'chs.segmentation.created', 'chs_customer_segmentation', saved.id, {
      customer_id: dto.customer_id,
      segment: dto.segment_name,
      tier: dto.tier,
    });
    return saved;
  }

  async listSegmentations(
    orgId: string,
    query: { page?: number; limit?: number; tier?: SegmentTier; model?: SegmentationModel; search?: string },
  ): Promise<{ segmentations: CustomerSegmentation[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.segmentationRepo.createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.is_active = :isActive', { isActive: true });

    if (query.tier) qb.andWhere('s.tier = :tier', { tier: query.tier });
    if (query.model) qb.andWhere('s.model = :model', { model: query.model });
    if (query.search) {
      qb.andWhere('(s.customer_name ILIKE :search OR s.segment_name ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('s.clv', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { segmentations: items, total };
  }

  // ============================================================
  // Health Metrics
  // ============================================================

  async recordHealthMetric(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<HealthMetric> {
    const metric = this.metricRepo.create({
      organizationId: orgId,
      customerId: dto.customer_id,
      customerName: dto.customer_name || null,
      metricType: dto.metric_type,
      metricName: dto.metric_name,
      value: dto.value,
      unit: dto.unit || null,
      aggregationPeriod: dto.aggregation_period,
      periodStart: new Date(dto.period_start),
      periodEnd: new Date(dto.period_end),
      dimensions: dto.dimensions || {},
      metadata: dto.metadata || {},
      recordedAt: dto.recorded_at ? new Date(dto.recorded_at) : new Date(),
    });

    const saved = await this.metricRepo.save(metric);
    await this.log(orgId, actorId, 'chs.metric.recorded', 'chs_health_metric', saved.id, {
      customer_id: dto.customer_id,
      metric_type: dto.metric_type,
      value: dto.value,
    });
    return saved;
  }

  async listHealthMetrics(
    orgId: string,
    query: { page?: number; limit?: number; customer_id?: string; metric_type?: MetricType; aggregation_period?: AggregationPeriod; search?: string },
  ): Promise<{ metrics: HealthMetric[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.metricRepo.createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId });

    if (query.customer_id) qb.andWhere('m.customer_id = :customerId', { customerId: query.customer_id });
    if (query.metric_type) qb.andWhere('m.metric_type = :type', { type: query.metric_type });
    if (query.aggregation_period) {
      qb.andWhere('m.aggregation_period = :period', { period: query.aggregation_period });
    }
    if (query.search) {
      qb.andWhere('(m.metric_name ILIKE :search OR m.customer_name ILIKE :search)', { search: `%${query.search}%` });
    }

    const [items, total] = await qb
      .orderBy('m.recorded_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { metrics: items, total };
  }
}
