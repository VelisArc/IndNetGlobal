import {
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import {
  IntelligenceHubEntity,
  IntelligenceModuleType,
  IntelligenceStatus,
} from '../entities/intelligence-hub.entity';
import { InsightEntity, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';
import { CorrelationRuleEntity, CorrelationRuleType, CorrelationOperator, CorrelationAction } from '../entities/correlation-rule.entity';
import { DecisionRecordEntity, DecisionType, DecisionStatus, DecisionImpact } from '../entities/decision-record.entity';
import { ExecutiveBriefingEntity, BriefingType, BriefingStatus, BriefingAudience } from '../entities/executive-briefing.entity';
import { PredictiveScenarioEntity, ScenarioType, ScenarioStatus, ScenarioScope } from '../entities/predictive-scenario.entity';
import { AnomalyAlertEntity, AnomalyType, AnomalySeverity, AnomalyStatus, DetectionMethod } from '../entities/anomaly-alert.entity';
import {
  CreateIntelligenceHubDto,
  UpdateIntelligenceHubDto,
  IntelligenceHubFiltersDto,
  TriggerProcessingDto,
} from '../dto/intelligence-hub.dto';
import {
  CreateInsightDto,
  UpdateInsightDto,
  InsightFiltersDto,
  AcknowledgeInsightDto,
  ResolveInsightDto,
} from '../dto/insight.dto';
import {
  CreateCorrelationRuleDto,
  UpdateCorrelationRuleDto,
  CorrelationRuleFiltersDto,
} from '../dto/correlation-rule.dto';
import {
  CreateDecisionRecordDto,
  UpdateDecisionRecordDto,
  DecisionRecordFiltersDto,
  ApproveDecisionDto,
  RejectDecisionDto,
  ExecuteDecisionDto,
  RollbackDecisionDto,
} from '../dto/decision-record.dto';
import {
  CreateExecutiveBriefingDto,
  UpdateExecutiveBriefingDto,
  ExecutiveBriefingFiltersDto,
  ApproveBriefingDto,
  PublishBriefingDto,
} from '../dto/executive-briefing.dto';
import {
  CreatePredictiveScenarioDto,
  UpdatePredictiveScenarioDto,
  PredictiveScenarioFiltersDto,
  RunScenarioDto,
} from '../dto/predictive-scenario.dto';
import {
  CreateAnomalyAlertDto,
  UpdateAnomalyAlertDto,
  AnomalyAlertFiltersDto,
  TriageAnomalyDto,
  InvestigateAnomalyDto,
  ResolveAnomalyDto,
  SuppressAnomalyDto,
  EscalateAnomalyDto,
} from '../dto/anomaly-alert.dto';

@Injectable()
export class IntelligenceHubService implements OnModuleInit {
  private readonly logger = new Logger(IntelligenceHubService.name);
  private readonly MODULE_TYPES = Object.values(IntelligenceModuleType);

  constructor(
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(CorrelationRuleEntity)
    private readonly correlationRuleRepo: Repository<CorrelationRuleEntity>,
    @InjectRepository(DecisionRecordEntity)
    private readonly decisionRepo: Repository<DecisionRecordEntity>,
    @InjectRepository(ExecutiveBriefingEntity)
    private readonly briefingRepo: Repository<ExecutiveBriefingEntity>,
    @InjectRepository(PredictiveScenarioEntity)
    private readonly scenarioRepo: Repository<PredictiveScenarioEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly eventEmitter: EventEmitter2,
    @Optional() private readonly aiMlPlatform?: AiMlPlatformService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.initializeDefaultModules();
      this.logger.log('Intelligence Hub initialized with cross-module orchestration');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // ========================================================================
  // INTELLIGENCE HUB MODULE MANAGEMENT
  // ========================================================================

  private async initializeDefaultModules(): Promise<void> {
    for (const moduleType of this.MODULE_TYPES) {
      const existing = await this.hubRepo.findOne({
        where: { module_type: moduleType },
      });
      if (!existing) {
        await this.hubRepo.save(
          this.hubRepo.create({
            organization_id: 'system',
            module_type: moduleType,
            display_name: this.formatModuleName(moduleType),
            description: `Intelligence module for ${this.formatModuleName(moduleType).toLowerCase()}`,
            status: IntelligenceStatus.ACTIVE,
            configuration: this.getDefaultConfiguration(moduleType),
            data_sources: this.getDefaultDataSources(moduleType),
            output_channels: ['insights', 'alerts', 'briefings', 'webhooks'],
            processing_schedule: this.getDefaultSchedule(moduleType),
            metadata: { auto_initialized: true },
          }),
        );
      }
    }
  }

  private formatModuleName(type: IntelligenceModuleType): string {
    return type
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  private getDefaultConfiguration(moduleType: IntelligenceModuleType): Record<string, any> {
    const baseConfig = {
      anomaly_detection: { enabled: true, sensitivity: 'medium' },
      trend_analysis: { enabled: true, lookback_days: 30 },
      correlation_analysis: { enabled: true, min_confidence: 70 },
      predictive_modeling: { enabled: true, horizon_days: 90 },
      alerting: { enabled: true, channels: ['in_app', 'email', 'webhook'] },
    };

    const moduleSpecific: Record<IntelligenceModuleType, Record<string, any>> = {
      [IntelligenceModuleType.PROCUREMENT]: {
        spend_analysis: { enabled: true },
        supplier_risk: { enabled: true },
        category_optimization: { enabled: true },
      },
      [IntelligenceModuleType.INVENTORY]: {
        stockout_prediction: { enabled: true },
        excess_detection: { enabled: true },
        reorder_optimization: { enabled: true },
      },
      [IntelligenceModuleType.SUPPLY_CHAIN]: {
        disruption_detection: { enabled: true },
        route_optimization: { enabled: true },
        tier_n_visibility: { enabled: true },
      },
      [IntelligenceModuleType.FINANCE]: {
        cash_flow_forecasting: { enabled: true },
        variance_analysis: { enabled: true },
        cost_optimization: { enabled: true },
      },
      [IntelligenceModuleType.SALES]: {
        pipeline_health: { enabled: true },
        churn_prediction: { enabled: true },
        price_optimization: { enabled: true },
      },
      [IntelligenceModuleType.OPERATIONS]: {
        efficiency_analysis: { enabled: true },
        bottleneck_detection: { enabled: true },
        capacity_planning: { enabled: true },
      },
      [IntelligenceModuleType.HR]: {
        attrition_prediction: { enabled: true },
        skill_gap_analysis: { enabled: true },
        workforce_planning: { enabled: true },
      },
      [IntelligenceModuleType.RISK]: {
        risk_scoring: { enabled: true },
        scenario_analysis: { enabled: true },
        compliance_monitoring: { enabled: true },
      },
      [IntelligenceModuleType.COMPLIANCE]: {
        regulatory_tracking: { enabled: true },
        audit_readiness: { enabled: true },
        policy_adherence: { enabled: true },
      },
      [IntelligenceModuleType.SUSTAINABILITY]: {
        carbon_tracking: { enabled: true },
        esg_scoring: { enabled: true },
        circular_economy: { enabled: true },
      },
      [IntelligenceModuleType.CUSTOMER]: {
        health_scoring: { enabled: true },
        nps_analysis: { enabled: true },
        expansion_opportunities: { enabled: true },
      },
      [IntelligenceModuleType.LOGISTICS]: {
        freight_optimization: { enabled: true },
        carrier_performance: { enabled: true },
        last_mile_optimization: { enabled: true },
      },
      [IntelligenceModuleType.MANUFACTURING]: {
        oee_optimization: { enabled: true },
        predictive_maintenance: { enabled: true },
        quality_prediction: { enabled: true },
      },
      [IntelligenceModuleType.QUALITY]: {
        defect_prediction: { enabled: true },
        process_capability: { enabled: true },
        supplier_quality: { enabled: true },
      },
      [IntelligenceModuleType.PROJECT]: {
        schedule_risk: { enabled: true },
        budget_forecasting: { enabled: true },
        resource_optimization: { enabled: true },
      },
    };

    return { ...baseConfig, ...(moduleSpecific[moduleType] || {}) };
  }

  private getDefaultDataSources(moduleType: IntelligenceModuleType): string[] {
    const sourceMap: Record<IntelligenceModuleType, string[]> = {
      [IntelligenceModuleType.PROCUREMENT]: ['procurement', 'contracts', 'suppliers', 'spend_analytics'],
      [IntelligenceModuleType.INVENTORY]: ['inventory', 'warehouse', 'stock_control', 'inbound'],
      [IntelligenceModuleType.SUPPLY_CHAIN]: ['supply_chain', 'logistics', 'transport', 'suppliers'],
      [IntelligenceModuleType.FINANCE]: ['financial_management', 'general_ledger', 'accounts_payable', 'treasury'],
      [IntelligenceModuleType.SALES]: ['crm', 'sales_order', 'customer_portal', 'pricing'],
      [IntelligenceModuleType.OPERATIONS]: ['operations', 'manufacturing', 'warehouse_execution', 'quality'],
      [IntelligenceModuleType.HR]: ['workforce', 'recruiting', 'performance', 'compensation'],
      [IntelligenceModuleType.RISK]: ['risk_management', 'risk_radar', 'compliance', 'audit'],
      [IntelligenceModuleType.COMPLIANCE]: ['compliance', 'regulatory', 'gdpr', 'sox'],
      [IntelligenceModuleType.SUSTAINABILITY]: ['esg', 'carbon_accounting', 'sustainability', 'energy'],
      [IntelligenceModuleType.CUSTOMER]: ['customer_success', 'customer_portal', 'support', 'feedback'],
      [IntelligenceModuleType.LOGISTICS]: ['shipment', 'transport', 'freight', 'warehouse'],
      [IntelligenceModuleType.MANUFACTURING]: ['mes', 'production', 'maintenance', 'quality'],
      [IntelligenceModuleType.QUALITY]: ['quality', 'incoming_inspection', 'spc', 'supplier_corrective_action'],
      [IntelligenceModuleType.PROJECT]: ['project_management', 'pm', 'resource_management', 'time_tracking'],
    };
    return sourceMap[moduleType] || [];
  }

  private getDefaultSchedule(moduleType: IntelligenceModuleType): string {
    const schedules: Record<IntelligenceModuleType, string> = {
      [IntelligenceModuleType.PROCUREMENT]: '0 */6 * * *',
      [IntelligenceModuleType.INVENTORY]: '0 */4 * * *',
      [IntelligenceModuleType.SUPPLY_CHAIN]: '0 */3 * * *',
      [IntelligenceModuleType.FINANCE]: '0 */12 * * *',
      [IntelligenceModuleType.SALES]: '0 */6 * * *',
      [IntelligenceModuleType.OPERATIONS]: '0 */2 * * *',
      [IntelligenceModuleType.HR]: '0 6 * * *',
      [IntelligenceModuleType.RISK]: '0 */4 * * *',
      [IntelligenceModuleType.COMPLIANCE]: '0 6 * * *',
      [IntelligenceModuleType.SUSTAINABILITY]: '0 6 * * *',
      [IntelligenceModuleType.CUSTOMER]: '0 */6 * * *',
      [IntelligenceModuleType.LOGISTICS]: '0 */3 * * *',
      [IntelligenceModuleType.MANUFACTURING]: '0 */2 * * *',
      [IntelligenceModuleType.QUALITY]: '0 */4 * * *',
      [IntelligenceModuleType.PROJECT]: '0 6 * * *',
    };
    return schedules[moduleType] || '0 */6 * * *';
  }

  async createHub(actorId: string, dto: CreateIntelligenceHubDto): Promise<IntelligenceHubEntity> {
    const hub = await this.hubRepo.save(
      this.hubRepo.create({
        ...dto,
        organization_id: dto.module_type === IntelligenceModuleType.PROCUREMENT ? 'default' : 'default',
        created_by: actorId,
      }),
    );
    await this.audit.log({
      organization_id: hub.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.hub.create',
      resource_type: 'intelligence_hub',
      resource_id: hub.id,
      metadata: { module_type: dto.module_type },
    });
    await this.webhooks.dispatchEvent(hub.organization_id, 'intelligence.hub.created', {
      id: hub.id,
      module_type: hub.module_type,
    });
    return hub;
  }

  async getHubs(filters?: IntelligenceHubFiltersDto): Promise<IntelligenceHubEntity[]> {
    const query = this.hubRepo.createQueryBuilder('h');
    if (filters?.module_type) {
      query.andWhere('h.module_type = :module_type', { module_type: filters.module_type });
    }
    if (filters?.status) {
      query.andWhere('h.status = :status', { status: filters.status });
    }
    if (filters?.search) {
      query.andWhere('(h.display_name ILIKE :search OR h.description ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }
    return query.orderBy('h.module_type').getMany();
  }

  async getHubByModuleType(moduleType: IntelligenceModuleType): Promise<IntelligenceHubEntity> {
    return this.hubRepo.findOne({ where: { module_type: moduleType } });
  }

  async updateHub(actorId: string, id: string, dto: UpdateIntelligenceHubDto): Promise<IntelligenceHubEntity> {
    const hub = await this.hubRepo.findOne({ where: { id } });
    if (!hub) throw new Error('Intelligence hub not found');
    Object.assign(hub, dto, { updated_by: actorId });
    await this.hubRepo.save(hub);
    await this.audit.log({
      organization_id: hub.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.hub.update',
      resource_type: 'intelligence_hub',
      resource_id: hub.id,
    });
    return hub;
  }

  async triggerProcessing(actorId: string, dto: TriggerProcessingDto): Promise<{ triggered: string[] }> {
    const modules = dto.modules || this.MODULE_TYPES;
    const triggered: string[] = [];

    for (const moduleType of modules) {
      const hub = await this.getHubByModuleType(moduleType as IntelligenceModuleType);
      if (hub && hub.status === IntelligenceStatus.ACTIVE) {
        hub.status = IntelligenceStatus.PROCESSING;
        hub.last_processed_at = new Date();
        await this.hubRepo.save(hub);
        this.eventEmitter.emit('intelligence.process.module', { hub, parameters: dto.parameters });
        triggered.push(moduleType);
      }
    }

    return { triggered };
  }

  // ========================================================================
  // INSIGHT MANAGEMENT
  // ========================================================================

  async createInsight(actorId: string, dto: CreateInsightDto): Promise<InsightEntity> {
    const insight = await this.insightRepo.save(
      this.insightRepo.create({
        ...dto,
        organization_id: 'default',
        created_by: actorId,
      }),
    );
    await this.audit.log({
      organization_id: insight.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.insight.create',
      resource_type: 'insight',
      resource_id: insight.id,
      metadata: { insight_type: dto.insight_type, severity: dto.severity },
    });
    await this.webhooks.dispatchEvent(insight.organization_id, 'intelligence.insight.created', {
      id: insight.id,
      insight_type: insight.insight_type,
      severity: insight.severity,
    });
    this.eventEmitter.emit('intelligence.insight.created', insight);
    return insight;
  }

  async getInsights(filters?: InsightFiltersDto, limit = 100, offset = 0): Promise<[InsightEntity[], number]> {
    const query = this.insightRepo.createQueryBuilder('i');
    if (filters?.module_type) query.andWhere('i.module_type = :module_type', { module_type: filters.module_type });
    if (filters?.insight_type) query.andWhere('i.insight_type = :insight_type', { insight_type: filters.insight_type });
    if (filters?.severity) query.andWhere('i.severity = :severity', { severity: filters.severity });
    if (filters?.status) query.andWhere('i.status = :status', { status: filters.status });
    if (filters?.source) query.andWhere('i.source = :source', { source: filters.source });
    if (filters?.created_after) query.andWhere('i.created_at >= :created_after', { created_after: filters.created_after });
    if (filters?.created_before) query.andWhere('i.created_at <= :created_before', { created_before: filters.created_before });
    if (filters?.search) query.andWhere('(i.title ILIKE :search OR i.description ILIKE :search)', { search: `%${filters.search}%` });
    if (filters?.tags?.length) query.andWhere('i.tags && :tags', { tags: filters.tags });

    query.orderBy('i.created_at', 'DESC').take(limit).skip(offset);
    return query.getManyAndCount();
  }

  async getInsightById(id: string): Promise<InsightEntity> {
    return this.insightRepo.findOne({ where: { id } });
  }

  async updateInsight(actorId: string, id: string, dto: UpdateInsightDto): Promise<InsightEntity> {
    const insight = await this.insightRepo.findOne({ where: { id } });
    if (!insight) throw new Error('Insight not found');
    Object.assign(insight, dto, { updated_by: actorId });
    await this.insightRepo.save(insight);
    await this.audit.log({
      organization_id: insight.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.insight.update',
      resource_type: 'insight',
      resource_id: insight.id,
    });
    return insight;
  }

  async acknowledgeInsight(actorId: string, id: string, dto: AcknowledgeInsightDto): Promise<InsightEntity> {
    const insight = await this.insightRepo.findOne({ where: { id } });
    if (!insight) throw new Error('Insight not found');
    insight.status = InsightStatus.ACKNOWLEDGED;
    insight.acknowledged_by = dto.acknowledged_by;
    insight.acknowledged_at = new Date();
    await this.insightRepo.save(insight);
    await this.audit.log({
      organization_id: insight.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.insight.acknowledge',
      resource_type: 'insight',
      resource_id: insight.id,
    });
    return insight;
  }

  async resolveInsight(actorId: string, id: string, dto: ResolveInsightDto): Promise<InsightEntity> {
    const insight = await this.insightRepo.findOne({ where: { id } });
    if (!insight) throw new Error('Insight not found');
    insight.status = InsightStatus.RESOLVED;
    insight.resolved_by = dto.resolved_by;
    insight.resolved_at = new Date();
    insight.resolution_notes = dto.resolution_notes;
    await this.insightRepo.save(insight);
    await this.audit.log({
      organization_id: insight.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.insight.resolve',
      resource_type: 'insight',
      resource_id: insight.id,
    });
    return insight;
  }

  async getInsightStatistics(organizationId: string): Promise<Record<string, any>> {
    const [byType, bySeverity, byStatus, byModule, recent] = await Promise.all([
      this.insightRepo
        .createQueryBuilder('i')
        .select('i.insight_type', 'type')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :organizationId', { organizationId })
        .groupBy('i.insight_type')
        .getRawMany(),
      this.insightRepo
        .createQueryBuilder('i')
        .select('i.severity', 'severity')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :organizationId', { organizationId })
        .groupBy('i.severity')
        .getRawMany(),
      this.insightRepo
        .createQueryBuilder('i')
        .select('i.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :organizationId', { organizationId })
        .groupBy('i.status')
        .getRawMany(),
      this.insightRepo
        .createQueryBuilder('i')
        .select('i.module_type', 'module')
        .addSelect('COUNT(*)', 'count')
        .where('i.organization_id = :organizationId', { organizationId })
        .groupBy('i.module_type')
        .getRawMany(),
      this.insightRepo.find({
        where: { organization_id: organizationId },
        order: { created_at: 'DESC' },
        take: 10,
      }),
    ]);

    return {
      by_type: byType.reduce((acc, r) => ({ ...acc, [r.type]: Number(r.count) }), {}),
      by_severity: bySeverity.reduce((acc, r) => ({ ...acc, [r.severity]: Number(r.count) }), {}),
      by_status: byStatus.reduce((acc, r) => ({ ...acc, [r.status]: Number(r.count) }), {}),
      by_module: byModule.reduce((acc, r) => ({ ...acc, [r.module]: Number(r.count) }), {}),
      recent_insights: recent,
      total: byType.reduce((sum, r) => sum + Number(r.count), 0),
    };
  }

  // ========================================================================
  // CORRELATION RULE MANAGEMENT
  // ========================================================================

  async createCorrelationRule(actorId: string, dto: CreateCorrelationRuleDto): Promise<CorrelationRuleEntity> {
    const rule = await this.correlationRuleRepo.save(
      this.correlationRuleRepo.create({
        ...(dto as any),
        conditions: dto.conditions as any,
        organization_id: 'default',
        created_by: actorId,
      } as Partial<CorrelationRuleEntity>),
    );
    await this.audit.log({
      organization_id: rule.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.correlation_rule.create',
      resource_type: 'correlation_rule',
      resource_id: rule.id,
      metadata: { rule_type: dto.rule_type },
    });
    return rule;
  }

  async getCorrelationRules(filters?: CorrelationRuleFiltersDto): Promise<CorrelationRuleEntity[]> {
    const query = this.correlationRuleRepo.createQueryBuilder('r');
    if (filters?.rule_type) query.andWhere('r.rule_type = :rule_type', { rule_type: filters.rule_type });
    if (filters?.is_active !== undefined) query.andWhere('r.is_active = :is_active', { is_active: filters.is_active });
    if (filters?.source_modules?.length) query.andWhere('r.source_modules && :modules', { modules: filters.source_modules });
    if (filters?.target_modules?.length) query.andWhere('r.target_modules && :modules', { modules: filters.target_modules });
    if (filters?.search) query.andWhere('(r.name ILIKE :search OR r.description ILIKE :search)', { search: `%${filters.search}%` });
    return query.orderBy('r.priority', 'ASC').addOrderBy('r.created_at', 'DESC').getMany();
  }

  async updateCorrelationRule(actorId: string, id: string, dto: UpdateCorrelationRuleDto): Promise<CorrelationRuleEntity> {
    const rule = await this.correlationRuleRepo.findOne({ where: { id } });
    if (!rule) throw new Error('Correlation rule not found');
    Object.assign(rule, dto, { updated_by: actorId });
    await this.correlationRuleRepo.save(rule);
    await this.audit.log({
      organization_id: rule.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.correlation_rule.update',
      resource_type: 'correlation_rule',
      resource_id: rule.id,
    });
    return rule;
  }

  async deleteCorrelationRule(actorId: string, id: string): Promise<void> {
    const rule = await this.correlationRuleRepo.findOne({ where: { id } });
    if (!rule) throw new Error('Correlation rule not found');
    await this.correlationRuleRepo.remove(rule);
    await this.audit.log({
      organization_id: rule.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.correlation_rule.delete',
      resource_type: 'correlation_rule',
      resource_id: rule.id,
    });
  }

  // ========================================================================
  // DECISION RECORD MANAGEMENT
  // ========================================================================

  async createDecisionRecord(actorId: string, dto: CreateDecisionRecordDto): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.save(
      this.decisionRepo.create({
        ...dto,
        organization_id: 'default',
        created_by: actorId,
        decision_maker: actorId,
      }),
    );
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.create',
      resource_type: 'decision_record',
      resource_id: decision.id,
      metadata: { decision_type: dto.decision_type, impact_level: dto.impact_level },
    });
    await this.webhooks.dispatchEvent(decision.organization_id, 'intelligence.decision.created', {
      id: decision.id,
      decision_type: decision.decision_type,
    });
    return decision;
  }

  async getDecisionRecords(filters?: DecisionRecordFiltersDto, limit = 100, offset = 0): Promise<[DecisionRecordEntity[], number]> {
    const query = this.decisionRepo.createQueryBuilder('d');
    if (filters?.decision_type) query.andWhere('d.decision_type = :decision_type', { decision_type: filters.decision_type });
    if (filters?.status) query.andWhere('d.status = :status', { status: filters.status });
    if (filters?.impact_level) query.andWhere('d.impact_level = :impact_level', { impact_level: filters.impact_level });
    if (filters?.created_after) query.andWhere('d.created_at >= :created_after', { created_after: filters.created_after });
    if (filters?.created_before) query.andWhere('d.created_at <= :created_before', { created_before: filters.created_before });
    if (filters?.search) query.andWhere('(d.title ILIKE :search OR d.description ILIKE :search)', { search: `%${filters.search}%` });
    if (filters?.tags?.length) query.andWhere('d.tags && :tags', { tags: filters.tags });

    query.orderBy('d.created_at', 'DESC').take(limit).skip(offset);
    return query.getManyAndCount();
  }

  async approveDecision(actorId: string, id: string, dto: ApproveDecisionDto): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id } });
    if (!decision) throw new Error('Decision not found');
    decision.current_approvals += 1;
    decision.reviewers.push({ user_id: dto.user_id, role: dto.role, decision: 'approve', comments: dto.comments });
    if (decision.current_approvals >= decision.approval_threshold) {
      decision.status = DecisionStatus.APPROVED;
    }
    await this.decisionRepo.save(decision);
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.approve',
      resource_type: 'decision_record',
      resource_id: decision.id,
    });
    return decision;
  }

  async rejectDecision(actorId: string, id: string, dto: RejectDecisionDto): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id } });
    if (!decision) throw new Error('Decision not found');
    decision.status = DecisionStatus.REJECTED;
    decision.reviewers.push({ user_id: dto.user_id, role: dto.role, decision: 'reject', comments: dto.comments });
    await this.decisionRepo.save(decision);
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.reject',
      resource_type: 'decision_record',
      resource_id: decision.id,
    });
    return decision;
  }

  async executeDecision(actorId: string, id: string, dto: ExecuteDecisionDto): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id } });
    if (!decision) throw new Error('Decision not found');
    if (decision.status !== DecisionStatus.APPROVED) {
      throw new Error('Decision must be approved before execution');
    }
    decision.status = DecisionStatus.EXECUTED;
    decision.executed_by = dto.executed_by;
    decision.executed_at = new Date();
    decision.execution_result = dto.execution_result;
    await this.decisionRepo.save(decision);
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.execute',
      resource_type: 'decision_record',
      resource_id: decision.id,
    });
    await this.webhooks.dispatchEvent(decision.organization_id, 'intelligence.decision.executed', {
      id: decision.id,
    });
    return decision;
  }

  async rollbackDecision(actorId: string, id: string, dto: RollbackDecisionDto): Promise<DecisionRecordEntity> {
    const decision = await this.decisionRepo.findOne({ where: { id } });
    if (!decision) throw new Error('Decision not found');
    decision.status = DecisionStatus.ROLLED_BACK;
    decision.rolled_back_by = dto.rolled_back_by;
    decision.rolled_back_at = new Date();
    decision.rollback_reason = dto.rollback_reason;
    await this.decisionRepo.save(decision);
    await this.audit.log({
      organization_id: decision.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.decision.rollback',
      resource_type: 'decision_record',
      resource_id: decision.id,
    });
    return decision;
  }

  // ========================================================================
  // EXECUTIVE BRIEFING MANAGEMENT
  // ========================================================================

  async createExecutiveBriefing(actorId: string, dto: CreateExecutiveBriefingDto): Promise<ExecutiveBriefingEntity> {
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

  async getExecutiveBriefings(filters?: ExecutiveBriefingFiltersDto, limit = 50, offset = 0): Promise<[ExecutiveBriefingEntity[], number]> {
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

  async approveBriefing(actorId: string, id: string, dto: ApproveBriefingDto): Promise<ExecutiveBriefingEntity> {
    const briefing = await this.briefingRepo.findOne({ where: { id } });
    if (!briefing) throw new Error('Briefing not found');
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
    });
    return briefing;
  }

  // ========================================================================
  // PREDICTIVE SCENARIO MANAGEMENT
  // ========================================================================

  async createPredictiveScenario(actorId: string, dto: CreatePredictiveScenarioDto): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        ...dto,
        organization_id: 'default',
        created_by: actorId,
      }),
    );
    await this.audit.log({
      organization_id: scenario.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.scenario.create',
      resource_type: 'predictive_scenario',
      resource_id: scenario.id,
      metadata: { scenario_type: dto.scenario_type, scope: dto.scope },
    });
    return scenario;
  }

  async getPredictiveScenarios(filters?: PredictiveScenarioFiltersDto, limit = 50, offset = 0): Promise<[PredictiveScenarioEntity[], number]> {
    const query = this.scenarioRepo.createQueryBuilder('s');
    if (filters?.scenario_type) query.andWhere('s.scenario_type = :scenario_type', { scenario_type: filters.scenario_type });
    if (filters?.scope) query.andWhere('s.scope = :scope', { scope: filters.scope });
    if (filters?.status) query.andWhere('s.status = :status', { status: filters.status });
    if (filters?.is_template !== undefined) query.andWhere('s.is_template = :is_template', { is_template: filters.is_template });
    if (filters?.created_after) query.andWhere('s.created_at >= :created_after', { created_after: filters.created_after });
    if (filters?.created_before) query.andWhere('s.created_at <= :created_before', { created_before: filters.created_before });
    if (filters?.search) query.andWhere('(s.name ILIKE :search OR s.description ILIKE :search)', { search: `%${filters.search}%` });
    if (filters?.tags?.length) query.andWhere('s.tags && :tags', { tags: filters.tags });

    query.orderBy('s.created_at', 'DESC').take(limit).skip(offset);
    return query.getManyAndCount();
  }

  async runScenario(actorId: string, id: string, dto: RunScenarioDto): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({ where: { id } });
    if (!scenario) throw new Error('Scenario not found');
    if (scenario.status === ScenarioStatus.RUNNING) {
      throw new Error('Scenario is already running');
    }

    scenario.status = ScenarioStatus.RUNNING;
    scenario.started_at = new Date();
    scenario.iterations = dto.iterations || scenario.iterations;
    scenario.random_seed = dto.random_seed || scenario.random_seed;
    await this.scenarioRepo.save(scenario);

    this.eventEmitter.emit('intelligence.scenario.run', { scenario, overrideParameters: dto.override_parameters });

    return scenario;
  }

  // ========================================================================
  // ANOMALY ALERT MANAGEMENT
  // ========================================================================

  async createAnomalyAlert(actorId: string, dto: CreateAnomalyAlertDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.save(
      this.anomalyRepo.create({
        ...dto,
        organization_id: 'default',
        detected_at: new Date(),
        created_by: actorId,
      }),
    );
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.create',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
      metadata: { anomaly_type: dto.anomaly_type, severity: dto.severity },
    });
    await this.webhooks.dispatchEvent(anomaly.organization_id, 'intelligence.anomaly.detected', {
      id: anomaly.id,
      anomaly_type: anomaly.anomaly_type,
      severity: anomaly.severity,
      module: anomaly.module,
    });
    this.eventEmitter.emit('intelligence.anomaly.detected', anomaly);
    return anomaly;
  }

  async getAnomalyAlerts(filters?: AnomalyAlertFiltersDto, limit = 100, offset = 0): Promise<[AnomalyAlertEntity[], number]> {
    const query = this.anomalyRepo.createQueryBuilder('a');
    if (filters?.anomaly_type) query.andWhere('a.anomaly_type = :anomaly_type', { anomaly_type: filters.anomaly_type });
    if (filters?.severity) query.andWhere('a.severity = :severity', { severity: filters.severity });
    if (filters?.status) query.andWhere('a.status = :status', { status: filters.status });
    if (filters?.detection_method) query.andWhere('a.detection_method = :detection_method', { detection_method: filters.detection_method });
    if (filters?.module) query.andWhere('a.module = :module', { module: filters.module });
    if (filters?.entity_type) query.andWhere('a.entity_type = :entity_type', { entity_type: filters.entity_type });
    if (filters?.entity_id) query.andWhere('a.entity_id = :entity_id', { entity_id: filters.entity_id });
    if (filters?.detected_after) query.andWhere('a.detected_at >= :detected_after', { detected_after: filters.detected_after });
    if (filters?.detected_before) query.andWhere('a.detected_at <= :detected_before', { detected_before: filters.detected_before });
    if (filters?.search) query.andWhere('(a.metric_name ILIKE :search OR a.root_cause_hypothesis ILIKE :search)', { search: `%${filters.search}%` });
    if (filters?.tags?.length) query.andWhere('a.tags && :tags', { tags: filters.tags });

    query.orderBy('a.detected_at', 'DESC').take(limit).skip(offset);
    return query.getManyAndCount();
  }

  async triageAnomaly(actorId: string, id: string, dto: TriageAnomalyDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.findOne({ where: { id } });
    if (!anomaly) throw new Error('Anomaly not found');
    anomaly.status = dto.status || AnomalyStatus.TRIAGED;
    anomaly.triaged_by = dto.triaged_by;
    anomaly.triaged_at = new Date();
    await this.anomalyRepo.save(anomaly);
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.triage',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
    });
    return anomaly;
  }

  async investigateAnomaly(actorId: string, id: string, dto: InvestigateAnomalyDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.findOne({ where: { id } });
    if (!anomaly) throw new Error('Anomaly not found');
    anomaly.status = AnomalyStatus.INVESTIGATING;
    anomaly.investigated_by = dto.investigated_by;
    anomaly.investigated_at = new Date();
    anomaly.investigation_notes = dto.investigation_notes;
    if (dto.root_cause_hypothesis) anomaly.root_cause_hypothesis = dto.root_cause_hypothesis;
    await this.anomalyRepo.save(anomaly);
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.investigate',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
    });
    return anomaly;
  }

  async resolveAnomaly(actorId: string, id: string, dto: ResolveAnomalyDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.findOne({ where: { id } });
    if (!anomaly) throw new Error('Anomaly not found');
    anomaly.status = AnomalyStatus.RESOLVED;
    anomaly.resolved_by = dto.resolved_by;
    anomaly.resolved_at = new Date();
    anomaly.resolution = dto.resolution;
    await this.anomalyRepo.save(anomaly);
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.resolve',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
    });
    return anomaly;
  }

  async suppressAnomaly(actorId: string, id: string, dto: SuppressAnomalyDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.findOne({ where: { id } });
    if (!anomaly) throw new Error('Anomaly not found');
    anomaly.status = AnomalyStatus.SUPPRESSED;
    anomaly.suppressed_by = dto.suppressed_by;
    anomaly.suppressed_until = new Date(dto.suppressed_until);
    anomaly.suppression_reason = dto.suppression_reason;
    await this.anomalyRepo.save(anomaly);
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.suppress',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
    });
    return anomaly;
  }

  async escalateAnomaly(actorId: string, id: string, dto: EscalateAnomalyDto): Promise<AnomalyAlertEntity> {
    const anomaly = await this.anomalyRepo.findOne({ where: { id } });
    if (!anomaly) throw new Error('Anomaly not found');
    anomaly.escalation_level += 1;
    anomaly.escalated_at = new Date();
    anomaly.escalated_to = dto.escalated_to;
    await this.anomalyRepo.save(anomaly);
    await this.audit.log({
      organization_id: anomaly.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.anomaly.escalate',
      resource_type: 'anomaly_alert',
      resource_id: anomaly.id,
    });
    await this.webhooks.dispatchEvent(anomaly.organization_id, 'intelligence.anomaly.escalated', {
      id: anomaly.id,
      escalation_level: anomaly.escalation_level,
      escalated_to: anomaly.escalated_to,
    });
    return anomaly;
  }

  async getAnomalyStatistics(organizationId: string): Promise<Record<string, any>> {
    const [byType, bySeverity, byStatus, byModule, recent] = await Promise.all([
      this.anomalyRepo
        .createQueryBuilder('a')
        .select('a.anomaly_type', 'type')
        .addSelect('COUNT(*)', 'count')
        .where('a.organization_id = :organizationId', { organizationId })
        .groupBy('a.anomaly_type')
        .getRawMany(),
      this.anomalyRepo
        .createQueryBuilder('a')
        .select('a.severity', 'severity')
        .addSelect('COUNT(*)', 'count')
        .where('a.organization_id = :organizationId', { organizationId })
        .groupBy('a.severity')
        .getRawMany(),
      this.anomalyRepo
        .createQueryBuilder('a')
        .select('a.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('a.organization_id = :organizationId', { organizationId })
        .groupBy('a.status')
        .getRawMany(),
      this.anomalyRepo
        .createQueryBuilder('a')
        .select('a.module', 'module')
        .addSelect('COUNT(*)', 'count')
        .where('a.organization_id = :organizationId', { organizationId })
        .groupBy('a.module')
        .getRawMany(),
      this.anomalyRepo.find({
        where: { organization_id: organizationId },
        order: { detected_at: 'DESC' },
        take: 10,
      }),
    ]);

    return {
      by_type: byType.reduce((acc, r) => ({ ...acc, [r.type]: Number(r.count) }), {}),
      by_severity: bySeverity.reduce((acc, r) => ({ ...acc, [r.severity]: Number(r.count) }), {}),
      by_status: byStatus.reduce((acc, r) => ({ ...acc, [r.status]: Number(r.count) }), {}),
      by_module: byModule.reduce((acc, r) => ({ ...acc, [r.module]: Number(r.count) }), {}),
      recent_anomalies: recent,
      total: byType.reduce((sum, r) => sum + Number(r.count), 0),
    };
  }

  // ========================================================================
  // SCHEDULED JOBS
  // ========================================================================

  @Cron(CronExpression.EVERY_HOUR)
  async scheduledModuleProcessing(): Promise<void> {
    const now = new Date();
    const hubs = await this.hubRepo.find({
      where: {
        status: IntelligenceStatus.ACTIVE,
        next_scheduled_at: LessThanOrEqual(now),
      },
    });

    for (const hub of hubs) {
      this.eventEmitter.emit('intelligence.process.module', { hub, scheduled: true });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async scheduledDailyBriefing(): Promise<void> {
    this.eventEmitter.emit('intelligence.briefing.daily.generate');
  }

  @Cron(CronExpression.EVERY_WEEK)
  async scheduledWeeklyBriefing(): Promise<void> {
    this.eventEmitter.emit('intelligence.briefing.weekly.generate');
  }
}