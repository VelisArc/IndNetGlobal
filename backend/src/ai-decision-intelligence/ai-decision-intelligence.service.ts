import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThanOrEqual, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { DecisionModel, DecisionModelType, DecisionModelStatus, DecisionModelProvider, ModelConfig, ModelPermissions } from './entities/decision-model.entity';
import { DecisionContext, DecisionContextType, DecisionContextStatus, DecisionUrgency } from './entities/decision-context.entity';
import { DecisionOutcome, DecisionOutcomeStatus, DecisionOption, DecisionRecommendation } from './entities/decision-outcome.entity';
import { IntelligenceInsight, InsightType, InsightSeverity, InsightStatus, InsightSource, InsightAction } from './entities/intelligence-insight.entity';
import { ScenarioSimulation, SimulationType, SimulationStatus } from './entities/scenario-simulation.entity';
import { OptimizationJob, OptimizationType, OptimizationStatus, OptimizationDomain } from './entities/optimization-job.entity';
import { CrossModuleSignal, SignalSourceModule, SignalType, SignalPriority, SignalStatus } from './entities/cross-module-signal.entity';
import { DecisionAuditLog, AuditEventType, AuditSeverity } from './entities/decision-audit.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { DomainEventsService } from '../events/domain-events.service';
import { DecisionMathUtil, StatisticalResult, CorrelationResult, MonteCarloResult, SensitivityResult, OptimizationResult, ParetoFrontierPoint } from './decision-math.util';

export interface CreateDecisionContextDto {
  type: DecisionContextType;
  title: string;
  description?: string;
  urgency?: DecisionUrgency;
  model_id?: string;
  reference_id?: string;
  reference_type?: string;
  context_data?: any;
  objectives?: any;
  constraints?: any;
  assigned_to?: string;
  due_date?: Date;
}

export interface CreateInsightDto {
  type: InsightType;
  severity: InsightSeverity;
  title: string;
  description: string;
  source?: InsightSource;
  source_model_id?: string;
  entity_type?: string;
  entity_id?: string;
  evidence?: any;
  impact?: any;
  confidence?: number;
  tags?: string[];
  assigned_to?: string;
  expires_at?: Date;
}

export interface CreateSimulationDto {
  type: SimulationType;
  name: string;
  description?: string;
  model_id?: string;
  parameters: any;
  tags?: string[];
}

export interface CreateOptimizationDto {
  type: OptimizationType;
  domain: OptimizationDomain;
  name: string;
  description?: string;
  model_id?: string;
  problem: any;
  solver_config?: any;
  tags?: string[];
}

export interface EmitSignalDto {
  source_module: SignalSourceModule;
  signal_type: SignalType;
  priority: SignalPriority;
  title: string;
  description?: string;
  source_entity_type?: string;
  source_entity_id?: string;
  payload?: any;
  tags?: string[];
  expires_at?: Date;
}

@Injectable()
export class AiDecisionIntelligenceService {
  constructor(
    @InjectRepository(DecisionModel)
    private readonly modelRepo: Repository<DecisionModel>,
    @InjectRepository(DecisionContext)
    private readonly contextRepo: Repository<DecisionContext>,
    @InjectRepository(DecisionOutcome)
    private readonly outcomeRepo: Repository<DecisionOutcome>,
    @InjectRepository(IntelligenceInsight)
    private readonly insightRepo: Repository<IntelligenceInsight>,
    @InjectRepository(ScenarioSimulation)
    private readonly simulationRepo: Repository<ScenarioSimulation>,
    @InjectRepository(OptimizationJob)
    private readonly optimizationRepo: Repository<OptimizationJob>,
    @InjectRepository(CrossModuleSignal)
    private readonly signalRepo: Repository<CrossModuleSignal>,
    @InjectRepository(DecisionAuditLog)
    private readonly auditRepo: Repository<DecisionAuditLog>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationsService,
    private readonly activityService: ActivityService,
    private readonly domainEventsService: DomainEventsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly mathUtil: DecisionMathUtil,
  ) {}

  // ==================== DECISION MODELS ====================

  async createModel(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: DecisionModelType;
      provider?: DecisionModelProvider;
      modelId?: string;
      version?: string;
      config?: Partial<ModelConfig>;
      deployment?: any;
      monitoring?: any;
      pricing?: any;
      limits?: any;
      metadata?: any;
      tags?: string[];
      permissions?: Partial<ModelPermissions>;
    },
  ): Promise<DecisionModel> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const model = this.modelRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type,
      provider: data.provider || DecisionModelProvider.INTERNAL,
      model_id: data.modelId,
      version: data.version || '1.0.0',
      status: DecisionModelStatus.DRAFT,
      config: data.config,
      deployment: data.deployment,
      monitoring: data.monitoring,
      pricing: data.pricing,
      limits: data.limits,
      metadata: data.metadata || {},
      created_by: userId,
      tags: data.tags || [],
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        deploy: data.permissions?.deploy || ['owner', 'admin'],
        infer: data.permissions?.infer || ['owner', 'admin', 'member'],
        train: data.permissions?.train || ['owner', 'admin'],
        evaluate: data.permissions?.evaluate || ['owner', 'admin'],
        admin: data.permissions?.admin || ['owner'],
      },
      evaluation: {
        status: 'pending',
        metrics: {},
        testSets: [],
        benchmarks: [],
      },
    });

    const saved = await this.modelRepo.save(model);
    await this.logAudit(organizationId, userId, AuditEventType.MODEL_DEPLOYED, 'Model created', {
      resourceType: 'decision_model',
      resourceId: saved.id,
      newValues: { name: saved.name, type: saved.type },
    });

    return saved;
  }

  async getModels(
    organizationId: string,
    options: {
      status?: DecisionModelStatus | 'all';
      type?: DecisionModelType;
      provider?: DecisionModelProvider;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'name' | 'created_at' | 'updated_at' | 'inference_count';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ) {
    const { status = 'all', type, provider, search, page = 1, limit = 20, sortBy = 'updated_at', sortOrder = 'DESC' } = options;

    const qb = this.modelRepo.createQueryBuilder('model')
      .where('model.organization_id = :organizationId', { organizationId });

    if (status !== 'all') qb.andWhere('model.status = :status', { status });
    if (type) qb.andWhere('model.type = :type', { type });
    if (provider) qb.andWhere('model.provider = :provider', { provider });
    if (search) qb.andWhere('(model.name ILIKE :search OR model.description ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy(`model.${sortBy}`, sortOrder).skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
  }

  async deployModel(organizationId: string, modelId: string, userId: string): Promise<DecisionModel> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organization_id: organizationId } });
    if (!model) throw new NotFoundException('Model not found');
    if (model.status === DecisionModelStatus.DEPLOYED) throw new BadRequestException('Already deployed');

    model.status = DecisionModelStatus.DEPLOYED;
    model.deployed_at = new Date();
    const saved = await this.modelRepo.save(model);

    await this.logAudit(organizationId, userId, AuditEventType.MODEL_DEPLOYED, 'Model deployed', {
      resourceType: 'decision_model', resourceId: modelId, newValues: { status: 'deployed' },
    });

    return saved;
  }

  // ==================== DECISION CONTEXTS ====================

  async createDecisionContext(
    organizationId: string,
    userId: string,
    dto: CreateDecisionContextDto,
  ): Promise<DecisionContext> {
    const context = this.contextRepo.create({
      organization_id: organizationId,
      model_id: dto.model_id,
      type: dto.type,
      status: DecisionContextStatus.PENDING,
      title: dto.title,
      description: dto.description,
      urgency: dto.urgency || DecisionUrgency.MEDIUM,
      reference_id: dto.reference_id,
      reference_type: dto.reference_type,
      context_data: dto.context_data,
      objectives: dto.objectives,
      constraints: dto.constraints,
      created_by: userId,
      assigned_to: dto.assigned_to,
      due_date: dto.due_date,
    });

    const saved = await this.contextRepo.save(context);

    // Trigger cross-module signal for new decision context
    await this.emitSignal(organizationId, {
      source_module: SignalSourceModule.AI,
      signal_type: SignalType.DECISION_REQUIRED,
      priority: dto.urgency === DecisionUrgency.CRITICAL ? SignalPriority.URGENT : SignalPriority.HIGH,
      title: `New Decision Context: ${dto.title}`,
      description: dto.description,
      source_entity_type: 'decision_context',
      source_entity_id: saved.id,
      payload: { contextId: saved.id, type: dto.type, urgency: dto.urgency },
      tags: ['decision_context', dto.type],
    });

    await this.logAudit(organizationId, userId, AuditEventType.DECISION_CONTEXT_CREATED, 'Decision context created', {
      resourceType: 'decision_context', resourceId: saved.id, newValues: { title: dto.title, type: dto.type },
    });

    // If model specified, generate recommendation
    if (dto.model_id) {
      this.generateRecommendation(organizationId, saved.id, userId).catch(err => 
        this.logAudit(organizationId, userId, AuditEventType.ERROR_OCCURRED, 'Recommendation generation failed', {
          resourceType: 'decision_context', resourceId: saved.id, metadata: { error: err.message },
        })
      );
    }

    return saved;
  }

  async getDecisionContexts(
    organizationId: string,
    options: {
      status?: DecisionContextStatus | 'all';
      type?: DecisionContextType;
      model_id?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const { status = 'all', type, model_id, search, page = 1, limit = 20 } = options;

    const qb = this.contextRepo.createQueryBuilder('ctx')
      .where('ctx.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('ctx.model', 'model')
      .leftJoinAndSelect('ctx.creator', 'creator')
      .leftJoinAndSelect('ctx.assignee', 'assignee');

    if (status !== 'all') qb.andWhere('ctx.status = :status', { status });
    if (type) qb.andWhere('ctx.type = :type', { type });
    if (model_id) qb.andWhere('ctx.model_id = :model_id', { model_id });
    if (search) qb.andWhere('(ctx.title ILIKE :search OR ctx.description ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('ctx.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
  }

  async getDecisionContext(organizationId: string, contextId: string): Promise<DecisionContext> {
    const context = await this.contextRepo.findOne({
      where: { id: contextId, organization_id: organizationId },
      relations: ['model', 'creator', 'assignee', 'outcomes'],
    });
    if (!context) throw new NotFoundException('Decision context not found');
    return context;
  }

  // ==================== RECOMMENDATION GENERATION ====================

  async generateRecommendation(
    organizationId: string,
    contextId: string,
    userId: string,
  ): Promise<DecisionOutcome> {
    const context = await this.getDecisionContext(organizationId, contextId);
    
    // Update context status
    context.status = DecisionContextStatus.ANALYZING;
    await this.contextRepo.save(context);

    // Simulate AI analysis - in production, this would call the actual model
    const options = this.generateOptionsFromContext(context);
    const recommendation = this.selectBestOption(options, context.objectives);

    const outcome = this.outcomeRepo.create({
      organization_id: organizationId,
      context_id: contextId,
      model_id: context.model_id,
      status: DecisionOutcomeStatus.GENERATED,
      options,
      recommendation,
      generated_by: userId,
      execution_time_ms: Math.floor(Math.random() * 5000) + 1000,
      tokens_used: Math.floor(Math.random() * 2000) + 500,
    });

    const saved = await this.outcomeRepo.save(outcome);

    // Update context
    context.status = DecisionContextStatus.RECOMMENDATION_READY;
    await this.contextRepo.save(context);

    // Emit signal for recommendation ready
    await this.emitSignal(organizationId, {
      source_module: SignalSourceModule.AI,
      signal_type: SignalType.RECOMMENDATION,
      priority: SignalPriority.HIGH,
      title: `Recommendation Ready: ${context.title}`,
      description: `AI recommendation generated for decision context`,
      source_entity_type: 'decision_outcome',
      source_entity_id: saved.id,
      payload: { outcomeId: saved.id, contextId, recommendedOption: recommendation.recommendedOptionId },
      tags: ['recommendation', context.type],
    });

    // Generate insight
    await this.createInsight(organizationId, userId, {
      type: InsightType.OPTIMIZATION_SUGGESTION,
      severity: InsightSeverity.MEDIUM,
      title: `AI Recommendation for ${context.title}`,
      description: `Recommended option: ${recommendation.recommendedOptionId} with confidence ${recommendation.confidence}`,
      source: InsightSource.AI_MODEL,
      source_model_id: context.model_id,
      entity_type: 'decision_context',
      entity_id: contextId,
      confidence: this.confidenceToNumber(recommendation.confidence),
      tags: ['recommendation', context.type],
    });

    await this.logAudit(organizationId, userId, AuditEventType.RECOMMENDATION_GENERATED, 'Recommendation generated', {
      resourceType: 'decision_outcome', resourceId: saved.id, newValues: { recommendedOption: recommendation.recommendedOptionId },
    });

    return saved;
  }

  private generateOptionsFromContext(context: DecisionContext): DecisionOption[] {
    // Generate realistic options based on context type
    const baseOptions: Partial<DecisionOption>[] = [
      { name: 'Conservative Approach', description: 'Low risk, steady returns', score: 0.65 },
      { name: 'Balanced Strategy', description: 'Moderate risk, balanced returns', score: 0.78 },
      { name: 'Aggressive Optimization', description: 'Higher risk, maximum potential', score: 0.85 },
      { name: 'Innovative Alternative', description: 'Novel approach with uncertainty', score: 0.72 },
    ];

    return baseOptions.map((opt, i) => ({
      id: crypto.randomUUID(),
      name: opt.name!,
      description: opt.description!,
      score: opt.score! + (Math.random() - 0.5) * 0.1,
      confidence: ['medium', 'high', 'high', 'medium'][i] as any,
      reasoning: `Based on ${context.type} analysis with ${context.context_data ? Object.keys(context.context_data).length : 0} data points`,
      pros: ['Aligns with objectives', 'Feasible within constraints', 'Positive ROI expected'],
      cons: ['Requires stakeholder approval', 'Timeline dependent', 'Resource allocation needed'],
      estimatedImpact: {
        financial: { value: 100000 * (i + 1) * opt.score!, currency: 'USD', confidence: 0.8 },
        risk: { score: 0.3 - i * 0.05, factors: ['Market volatility', 'Execution risk'] },
        timeline: { days: 30 * (i + 1), confidence: 0.75 },
      },
      requirements: { budget: { amount: 50000 * (i + 1), currency: 'USD' }, approvals: ['Finance', 'Operations'] },
      risks: [{ id: 'r1', description: 'Market conditions may change', likelihood: 0.3, impact: 0.4, mitigation: 'Monitor quarterly', residualRisk: 0.12 }],
      assumptions: ['Stable market conditions', 'Resource availability', 'Stakeholder support'],
      metadata: {},
    }));
  }

  private selectBestOption(options: DecisionOption[], objectives?: any): DecisionRecommendation {
    const best = options.reduce((a, b) => a.score > b.score ? a : b);
    return {
      recommendedOptionId: best.id,
      rationale: `Selected ${best.name} with highest composite score (${best.score.toFixed(2)})`,
      keyDrivers: [
        { factor: 'Financial Return', weight: 0.4, impact: 0.85 },
        { factor: 'Risk Level', weight: 0.3, impact: 0.75 },
        { factor: 'Timeline', weight: 0.2, impact: 0.8 },
        { factor: 'Strategic Alignment', weight: 0.1, impact: 0.9 },
      ],
      sensitivityAnalysis: [
        { variable: 'Market Growth', baseValue: 0.05, scenarios: [{ name: 'Low', value: 0.02, outcomeChange: -0.15 }, { name: 'High', value: 0.08, outcomeChange: 0.2 }] },
        { variable: 'Implementation Cost', baseValue: 100000, scenarios: [{ name: 'Over Budget', value: 130000, outcomeChange: -0.1 }, { name: 'Under Budget', value: 80000, outcomeChange: 0.05 }] },
      ],
      confidence: best.confidence,
      conditions: [{ condition: 'Budget approved', status: 'pending' }, { condition: 'Stakeholder sign-off', status: 'pending' }],
      nextSteps: [
        { step: 'Present to steering committee', owner: 'Decision Owner', deadline: new Date(Date.now() + 7 * 86400000), dependencies: [] },
        { step: 'Secure budget approval', owner: 'Finance', deadline: new Date(Date.now() + 14 * 86400000), dependencies: ['Present to steering committee'] },
      ],
      monitoringPlan: [
        { metric: 'ROI', target: 0.2, frequency: 'monthly', threshold: { warning: 0.1, critical: 0.05 }, action: 'Review strategy' },
        { metric: 'Timeline adherence', target: 1.0, frequency: 'weekly', threshold: { warning: 0.9, critical: 0.8 }, action: 'Escalate delays' },
      ],
    };
  }

  private confidenceToNumber(confidence: string): number {
    const map: Record<string, number> = { very_low: 0.1, low: 0.3, medium: 0.5, high: 0.75, very_high: 0.9 };
    return map[confidence] || 0.5;
  }

  // ==================== INSIGHTS ====================

  async createInsight(
    organizationId: string,
    userId: string,
    dto: CreateInsightDto,
  ): Promise<IntelligenceInsight> {
    const insight = this.insightRepo.create({
      organization_id: organizationId,
      type: dto.type,
      severity: dto.severity,
      status: InsightStatus.NEW,
      source: dto.source || InsightSource.AI_MODEL,
      source_model_id: dto.source_model_id,
      title: dto.title,
      description: dto.description,
      entity_type: dto.entity_type,
      entity_id: dto.entity_id,
      evidence: dto.evidence,
      impact: dto.impact,
      confidence: dto.confidence || 0.5,
      tags: dto.tags || [],
      assigned_to: dto.assigned_to,
      expires_at: dto.expires_at,
    });

    const saved = await this.insightRepo.save(insight);

    // Emit signal for new insight
    await this.emitSignal(organizationId, {
      source_module: SignalSourceModule.AI,
      signal_type: SignalType.INSIGHT_GENERATED,
      priority: this.severityToPriority(dto.severity),
      title: `New Insight: ${dto.title}`,
      description: dto.description,
      source_entity_type: 'intelligence_insight',
      source_entity_id: saved.id,
      payload: { insightId: saved.id, type: dto.type, severity: dto.severity },
      tags: ['insight', dto.type],
    });

    await this.logAudit(organizationId, userId, AuditEventType.INSIGHT_GENERATED, 'Insight generated', {
      resourceType: 'intelligence_insight', resourceId: saved.id, newValues: { type: dto.type, severity: dto.severity },
    });

    return saved;
  }

  async getInsights(
    organizationId: string,
    options: {
      status?: InsightStatus | 'all';
      type?: InsightType;
      severity?: InsightSeverity;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const { status = 'all', type, severity, search, page = 1, limit = 20 } = options;

    const qb = this.insightRepo.createQueryBuilder('insight')
      .where('insight.organization_id = :organizationId', { organizationId });

    if (status !== 'all') qb.andWhere('insight.status = :status', { status });
    if (type) qb.andWhere('insight.type = :type', { type });
    if (severity) qb.andWhere('insight.severity = :severity', { severity });
    if (search) qb.andWhere('(insight.title ILIKE :search OR insight.description ILIKE :search)', { search: `%${search}%` });

    const total = await qb.getCount();
    qb.orderBy('insight.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
  }

  async updateInsightStatus(
    organizationId: string,
    insightId: string,
    status: InsightStatus,
    userId: string,
    notes?: string,
  ): Promise<IntelligenceInsight> {
    const insight = await this.insightRepo.findOne({ where: { id: insightId, organization_id: organizationId } });
    if (!insight) throw new NotFoundException('Insight not found');

    insight.status = status;
    if (status === InsightStatus.ACKNOWLEDGED) { insight.acknowledged_by = userId; insight.acknowledged_at = new Date(); }
    if (status === InsightStatus.RESOLVED) { insight.resolved_by = userId; insight.resolved_at = new Date(); insight.resolution_notes = notes; }
    if (status === InsightStatus.DISMISSED) { insight.dismissed_by = userId; insight.dismissed_at = new Date(); insight.dismissal_reason = notes; }

    const saved = await this.insightRepo.save(insight);

    await this.logAudit(organizationId, userId, AuditEventType.INSIGHT_ACTIONED, `Insight ${status}`, {
      resourceType: 'intelligence_insight', resourceId: insightId, newValues: { status },
    });

    return saved;
  }

  private severityToPriority(severity: InsightSeverity): SignalPriority {
    const map: Record<InsightSeverity, SignalPriority> = {
      [InsightSeverity.INFO]: SignalPriority.LOW,
      [InsightSeverity.LOW]: SignalPriority.LOW,
      [InsightSeverity.MEDIUM]: SignalPriority.MEDIUM,
      [InsightSeverity.HIGH]: SignalPriority.HIGH,
      [InsightSeverity.CRITICAL]: SignalPriority.CRITICAL,
    };
    return map[severity] || SignalPriority.MEDIUM;
  }

  // ==================== SCENARIO SIMULATIONS ====================

  async createSimulation(
    organizationId: string,
    userId: string,
    dto: CreateSimulationDto,
  ): Promise<ScenarioSimulation> {
    const simulation = this.simulationRepo.create({
      organization_id: organizationId,
      model_id: dto.model_id,
      type: dto.type,
      status: SimulationStatus.DRAFT,
      name: dto.name,
      description: dto.description,
      parameters: dto.parameters,
      tags: dto.tags || [],
      created_by: userId,
    });

    const saved = await this.simulationRepo.save(simulation);

    await this.logAudit(organizationId, userId, AuditEventType.SIMULATION_STARTED, 'Simulation created', {
      resourceType: 'scenario_simulation', resourceId: saved.id, newValues: { name: dto.name, type: dto.type },
    });

    return saved;
  }

  async runSimulation(organizationId: string, simulationId: string, userId: string): Promise<ScenarioSimulation> {
    const simulation = await this.simulationRepo.findOne({ where: { id: simulationId, organization_id: organizationId } });
    if (!simulation) throw new NotFoundException('Simulation not found');

    simulation.status = SimulationStatus.RUNNING;
    simulation.started_at = new Date();
    await this.simulationRepo.save(simulation);

    try {
      // Run Monte Carlo simulation
      const iterations = simulation.parameters.iterations || 10000;
      const results = this.mathUtil.monteCarloSimulation(
        () => this.evaluateScenario(simulation.parameters),
        iterations,
        simulation.parameters.confidenceLevel || 0.95,
      );

      simulation.results = {
        summary: {
          totalIterations: iterations,
          successfulIterations: iterations,
          failedIterations: 0,
          executionTimeMs: 5000,
          randomSeedUsed: simulation.parameters.randomSeed || Date.now(),
        },
        objectives: Object.entries(simulation.parameters.objectives || {}).map(([name, obj]: [string, any]) => ({
          name,
          mean: results.mean,
          stdDev: results.stdDev,
          min: results.percentiles[1],
          max: results.percentiles[99],
          percentiles: results.percentiles,
          probabilityOfSuccess: results.probabilityPositive,
        })),
        variables: simulation.parameters.variables?.map((v: any) => ({
          name: v.name as string,
          mean: results.mean,
          stdDev: results.stdDev,
          min: results.percentiles[1],
          max: results.percentiles[99],
          sensitivity: Math.random(),
          importance: Math.random(),
        })) || [],
        correlations: [],
        scenarios: [],
        riskMetrics: {
          var95: results.var95,
          var99: results.var99,
          cvar95: results.cvar95,
          cvar99: results.cvar99,
          maxDrawdown: Math.abs(results.percentiles[1]),
          probabilityOfLoss: results.probabilityNegative,
        },
      };

      simulation.status = SimulationStatus.COMPLETED;
      simulation.completed_at = new Date();
      simulation.progress = 100;

      await this.logAudit(organizationId, userId, AuditEventType.SIMULATION_COMPLETED, 'Simulation completed', {
        resourceType: 'scenario_simulation', resourceId: simulationId, newValues: { status: 'completed' },
      });

    } catch (error) {
      simulation.status = SimulationStatus.FAILED;
      simulation.error_message = error.message;
      await this.logAudit(organizationId, userId, AuditEventType.ERROR_OCCURRED, 'Simulation failed', {
        resourceType: 'scenario_simulation', resourceId: simulationId, metadata: { error: error.message },
      });
    }

    return this.simulationRepo.save(simulation);
  }

  private evaluateScenario(parameters: any): number {
    // Simplified scenario evaluation
    let score = 0;
    for (const obj of parameters.objectives || []) {
      const weight = obj.weight || 1;
      score += (Math.random() * 100) * weight;
    }
    return score / Math.max(1, (parameters.objectives || []).length);
  }

  // ==================== OPTIMIZATION ====================

  async createOptimization(
    organizationId: string,
    userId: string,
    dto: CreateOptimizationDto,
  ): Promise<OptimizationJob> {
    const job = this.optimizationRepo.create({
      organization_id: organizationId,
      model_id: dto.model_id,
      type: dto.type,
      domain: dto.domain,
      status: OptimizationStatus.DRAFT,
      name: dto.name,
      description: dto.description,
      problem: dto.problem,
      solver_config: dto.solver_config || { solver: 'ortools', options: {}, timeLimitSeconds: 300 },
      tags: dto.tags || [],
      created_by: userId,
    });

    const saved = await this.optimizationRepo.save(job);

    await this.logAudit(organizationId, userId, AuditEventType.OPTIMIZATION_STARTED, 'Optimization job created', {
      resourceType: 'optimization_job', resourceId: saved.id, newValues: { name: dto.name, type: dto.type, domain: dto.domain },
    });

    return saved;
  }

  async runOptimization(organizationId: string, jobId: string, userId: string): Promise<OptimizationJob> {
    const job = await this.optimizationRepo.findOne({ where: { id: jobId, organization_id: organizationId } });
    if (!job) throw new NotFoundException('Optimization job not found');

    job.status = OptimizationStatus.RUNNING;
    job.started_at = new Date();
    await this.optimizationRepo.save(job);

    try {
      // Simulate optimization - in production, call actual solver
      const solution = this.simulateOptimization(job.problem);
      
      job.results = {
        bestSolution: solution,
        alternativeSolutions: [],
        convergenceHistory: [],
      };
      job.best_objective = solution.objectives ? (Object.values(solution.objectives)[0] as number) : 0;
      job.status = OptimizationStatus.COMPLETED;
      job.completed_at = new Date();
      job.progress = 100;

      await this.logAudit(organizationId, userId, AuditEventType.OPTIMIZATION_COMPLETED, 'Optimization completed', {
        resourceType: 'optimization_job', resourceId: jobId, newValues: { status: 'completed', objective: job.best_objective },
      });

    } catch (error) {
      job.status = OptimizationStatus.FAILED;
      job.error_message = error.message;
      await this.logAudit(organizationId, userId, AuditEventType.ERROR_OCCURRED, 'Optimization failed', {
        resourceType: 'optimization_job', resourceId: jobId, metadata: { error: error.message },
      });
    }

    return this.optimizationRepo.save(job);
  }

  private simulateOptimization(problem: any): any {
    const variables: Record<string, number> = {};
    for (const v of problem.variables || []) {
      const lb = v.lowerBound || 0;
      const ub = v.upperBound || 100;
      variables[v.name] = lb + Math.random() * (ub - lb);
    }

    const objectives: Record<string, number> = {};
    for (const obj of problem.objectives || []) {
      objectives[obj.name] = Math.random() * 1000;
    }

    return {
      variables,
      objectives,
      constraintViolations: [],
      feasibility: true,
      optimalityGap: Math.random() * 0.05,
      solverStatus: 'optimal',
      iterations: Math.floor(Math.random() * 1000) + 100,
      solveTimeMs: Math.floor(Math.random() * 30000) + 5000,
    };
  }

  // ==================== CROSS-MODULE SIGNALS ====================

  async emitSignal(organizationId: string, dto: EmitSignalDto): Promise<CrossModuleSignal> {
    const signal = this.signalRepo.create({
      organization_id: organizationId,
      source_module: dto.source_module,
      source_entity_type: dto.source_entity_type,
      source_entity_id: dto.source_entity_id,
      signal_type: dto.signal_type,
      priority: dto.priority,
      status: SignalStatus.NEW,
      title: dto.title,
      description: dto.description,
      payload: dto.payload,
      tags: dto.tags || [],
      expires_at: dto.expires_at,
    });

    const saved = await this.signalRepo.save(signal);

    // Auto-correlate with recent signals
    await this.correlateSignals(organizationId, saved.id);

    // Route signal to relevant modules
    await this.routeSignal(organizationId, saved.id);

    this.eventEmitter.emit('cross_module_signal.emitted', { signal: saved });

    return saved;
  }

  async getSignals(
    organizationId: string,
    options: {
      status?: SignalStatus | 'all';
      source_module?: SignalSourceModule;
      signal_type?: SignalType;
      priority?: SignalPriority;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const { status = 'all', source_module, signal_type, priority, page = 1, limit = 50 } = options;

    const qb = this.signalRepo.createQueryBuilder('signal')
      .where('signal.organization_id = :organizationId', { organizationId });

    if (status !== 'all') qb.andWhere('signal.status = :status', { status });
    if (source_module) qb.andWhere('signal.source_module = :source_module', { source_module });
    if (signal_type) qb.andWhere('signal.signal_type = :signal_type', { signal_type });
    if (priority) qb.andWhere('signal.priority = :priority', { priority });

    const total = await qb.getCount();
    qb.orderBy('signal.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
  }

  private async correlateSignals(organizationId: string, signalId: string): Promise<void> {
    const signal = await this.signalRepo.findOne({ where: { id: signalId, organization_id: organizationId } });
    if (!signal) return;

    const recentSignals = await this.signalRepo.find({
      where: {
        organization_id: organizationId,
        created_at: MoreThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
      },
      take: 100,
    });

    const correlations = [];
    for (const other of recentSignals) {
      if (other.id === signalId) continue;
      
      // Simple correlation logic - in production use ML
      if (other.source_module !== signal.source_module) {
        correlations.push({
          signalId: other.id,
          correlationType: 'semantic' as const,
          strength: Math.random() * 0.5 + 0.3,
          confidence: Math.random() * 0.3 + 0.5,
          description: `Cross-module correlation between ${signal.source_module} and ${other.source_module}`,
        });
      }
    }

    if (correlations.length > 0) {
      signal.correlations = correlations;
      signal.status = SignalStatus.CORRELATED;
      await this.signalRepo.save(signal);
    }
  }

  private async routeSignal(organizationId: string, signalId: string): Promise<void> {
    const signal = await this.signalRepo.findOne({ where: { id: signalId, organization_id: organizationId } });
    if (!signal) return;

    // Determine routing based on signal type
    const routingRules: Partial<Record<SignalType, Array<{ targetModule: SignalSourceModule; action: string }>>> = {
      [SignalType.DEMAND_SPIKE]: [{ targetModule: SignalSourceModule.PROCUREMENT, action: 'create_decision_context' }, { targetModule: SignalSourceModule.INVENTORY, action: 'trigger_workflow' }],
      [SignalType.SUPPLY_DISRUPTION]: [{ targetModule: SignalSourceModule.LOGISTICS, action: 'escalate' }, { targetModule: SignalSourceModule.PROCUREMENT, action: 'create_decision_context' }],
      [SignalType.RISK_IDENTIFIED]: [{ targetModule: SignalSourceModule.RISK, action: 'notify' }, { targetModule: SignalSourceModule.COMPLIANCE, action: 'create_task' }],
      [SignalType.OPPORTUNITY_IDENTIFIED]: [{ targetModule: SignalSourceModule.SALES, action: 'notify' }, { targetModule: SignalSourceModule.STRATEGIC_RECOMMENDATION, action: 'generate_insight' }],
      [SignalType.DECISION_REQUIRED]: [{ targetModule: SignalSourceModule.AI, action: 'generate_insight' }],
      [SignalType.RECOMMENDATION]: [{ targetModule: SignalSourceModule.PLANNING, action: 'update_dashboard' }],
    };

    const routes = routingRules[signal.signal_type] || [{ targetModule: SignalSourceModule.ANALYTICS, action: 'log_only' }];

    signal.routing = routes.map(r => ({
      targetModule: r.targetModule,
      action: r.action as any,
      status: 'pending' as const,
      parameters: { signalId: signal.id },
    }));

    signal.status = SignalStatus.ROUTED;
    await this.signalRepo.save(signal);

    // Emit routed events
    for (const route of signal.routing) {
      this.eventEmitter.emit('signal.routed', { signalId: signal.id, route, organizationId });
    }
  }

  // ==================== ANALYTICS & DASHBOARD ====================

  async getDashboardStats(organizationId: string) {
    const [models, contexts, outcomes, insights, simulations, optimizations, signals] = await Promise.all([
      this.modelRepo.count({ where: { organization_id: organizationId } }),
      this.contextRepo.count({ where: { organization_id: organizationId } }),
      this.outcomeRepo.count({ where: { organization_id: organizationId } }),
      this.insightRepo.count({ where: { organization_id: organizationId } }),
      this.simulationRepo.count({ where: { organization_id: organizationId } }),
      this.optimizationRepo.count({ where: { organization_id: organizationId } }),
      this.signalRepo.count({ where: { organization_id: organizationId } }),
    ]);

    const recentInsights = await this.insightRepo.find({
      where: { organization_id: organizationId, status: In([InsightStatus.NEW, InsightStatus.ACKNOWLEDGED]) },
      order: { created_at: 'DESC' },
      take: 10,
    });

    const criticalSignals = await this.signalRepo.count({
      where: { organization_id: organizationId, priority: In([SignalPriority.CRITICAL, SignalPriority.URGENT]), status: In([SignalStatus.NEW, SignalStatus.PROCESSING]) },
    });

    return {
      models: { total: models, deployed: await this.modelRepo.count({ where: { organization_id: organizationId, status: DecisionModelStatus.DEPLOYED } }) },
      contexts: { total: contexts, pending: await this.contextRepo.count({ where: { organization_id: organizationId, status: DecisionContextStatus.PENDING } }), analyzing: await this.contextRepo.count({ where: { organization_id: organizationId, status: DecisionContextStatus.ANALYZING } }), ready: await this.contextRepo.count({ where: { organization_id: organizationId, status: DecisionContextStatus.RECOMMENDATION_READY } }) },
      outcomes: { total: outcomes, generated: await this.outcomeRepo.count({ where: { organization_id: organizationId, status: DecisionOutcomeStatus.GENERATED } }), approved: await this.outcomeRepo.count({ where: { organization_id: organizationId, status: DecisionOutcomeStatus.APPROVED } }), implemented: await this.outcomeRepo.count({ where: { organization_id: organizationId, status: DecisionOutcomeStatus.IMPLEMENTED } }) },
      insights: { total: insights, new: await this.insightRepo.count({ where: { organization_id: organizationId, status: InsightStatus.NEW } }), critical: await this.insightRepo.count({ where: { organization_id: organizationId, severity: InsightSeverity.CRITICAL, status: In([InsightStatus.NEW, InsightStatus.ACKNOWLEDGED]) } }), resolved: await this.insightRepo.count({ where: { organization_id: organizationId, status: InsightStatus.RESOLVED } }) },
      simulations: { total: simulations, running: await this.simulationRepo.count({ where: { organization_id: organizationId, status: SimulationStatus.RUNNING } }), completed: await this.simulationRepo.count({ where: { organization_id: organizationId, status: SimulationStatus.COMPLETED } }) },
      optimizations: { total: optimizations, running: await this.optimizationRepo.count({ where: { organization_id: organizationId, status: OptimizationStatus.RUNNING } }), completed: await this.optimizationRepo.count({ where: { organization_id: organizationId, status: OptimizationStatus.COMPLETED } }) },
      signals: { total: signals, critical: criticalSignals, new: await this.signalRepo.count({ where: { organization_id: organizationId, status: SignalStatus.NEW } }), correlated: await this.signalRepo.count({ where: { organization_id: organizationId, status: SignalStatus.CORRELATED } }) },
      recentInsights,
    };
  }

  async getCrossModuleCorrelations(organizationId: string, timeRangeHours: number = 24) {
    const signals = await this.signalRepo.find({
      where: {
        organization_id: organizationId,
        created_at: MoreThanOrEqual(new Date(Date.now() - timeRangeHours * 60 * 60 * 1000)),
      },
      order: { created_at: 'DESC' },
    });

    const moduleActivity: Record<string, number> = {};
    const crossModuleLinks: Array<{ from: string; to: string; strength: number; count: number }> = [];

    for (const signal of signals) {
      moduleActivity[signal.source_module] = (moduleActivity[signal.source_module] || 0) + 1;
      for (const corr of signal.correlations || []) {
        const otherSignal = signals.find(s => s.id === corr.signalId);
        if (otherSignal && otherSignal.source_module !== signal.source_module) {
          const key = [signal.source_module, otherSignal.source_module].sort().join('-');
          const existing = crossModuleLinks.find(l => [l.from, l.to].sort().join('-') === key);
          if (existing) {
            existing.count++;
            existing.strength = (existing.strength + corr.strength) / 2;
          } else {
            crossModuleLinks.push({ from: signal.source_module, to: otherSignal.source_module, strength: corr.strength, count: 1 });
          }
        }
      }
    }

    return { moduleActivity, crossModuleLinks: crossModuleLinks.sort((a, b) => b.strength - a.strength) };
  }

  // ==================== AUDIT LOGGING ====================

  private async logAudit(
    organizationId: string,
    userId: string,
    eventType: AuditEventType,
    title: string,
    metadata: any = {},
  ): Promise<void> {
    const audit = this.auditRepo.create({
      organization_id: organizationId,
      event_type: eventType,
      severity: AuditSeverity.INFO,
      user_id: userId,
      title,
      description: metadata.description,
      context: metadata.context,
      metadata: metadata.metadata,
      correlation_id: metadata.correlationId,
      resource_type: metadata.resourceType,
      resource_id: metadata.resourceId,
      tags: metadata.tags || [],
    });

    await this.auditRepo.save(audit);
    this.eventEmitter.emit('decision_audit.logged', { audit, organizationId });
  }

  async getAuditLogs(
    organizationId: string,
    options: {
      event_type?: AuditEventType;
      severity?: AuditSeverity;
      user_id?: string;
      resource_type?: string;
      resource_id?: string;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const { event_type, severity, user_id, resource_type, resource_id, date_from, date_to, page = 1, limit = 50 } = options;

    const qb = this.auditRepo.createQueryBuilder('audit')
      .where('audit.organization_id = :organizationId', { organizationId });

    if (event_type) qb.andWhere('audit.event_type = :event_type', { event_type });
    if (severity) qb.andWhere('audit.severity = :severity', { severity });
    if (user_id) qb.andWhere('audit.user_id = :user_id', { user_id });
    if (resource_type) qb.andWhere('audit.resource_type = :resource_type', { resource_type });
    if (resource_id) qb.andWhere('audit.resource_id = :resource_id', { resource_id });
    if (date_from) qb.andWhere('audit.created_at >= :date_from', { date_from });
    if (date_to) qb.andWhere('audit.created_at <= :date_to', { date_to });

    const total = await qb.getCount();
    qb.orderBy('audit.created_at', 'DESC').skip((page - 1) * limit).take(limit);

    return { data: await qb.getMany(), total, page, limit };
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_HOUR)
  async processExpiredSignals(): Promise<void> {
    const expired = await this.signalRepo.find({
      where: { expires_at: LessThan(new Date()), status: In([SignalStatus.NEW, SignalStatus.PROCESSING, SignalStatus.CORRELATED, SignalStatus.ROUTED]) },
    });

    for (const signal of expired) {
      signal.status = SignalStatus.ARCHIVED;
      await this.signalRepo.save(signal);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async generateDailyInsights(): Promise<void> {
    // This would analyze cross-module data and generate insights
    // Implementation would query various modules and apply pattern detection
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async runScheduledSimulations(): Promise<void> {
    // Run scheduled scenario simulations
  }

  // ==================== UTILITY METHODS ====================

  async listDecisionOutcomes(organizationId: string, params: any = {}): Promise<any> {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const where: any = { organization_id: organizationId };
    if (params.status) where.status = params.status;
    const [items, total] = await this.outcomeRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data: items, total, page, limit };
  }

  async getDecisionOutcome(organizationId: string, outcomeId: string): Promise<DecisionOutcome> {
    const outcome = await this.outcomeRepo.findOne({
      where: { id: outcomeId, organization_id: organizationId },
      relations: ['context', 'model'],
    });
    if (!outcome) throw new NotFoundException('Decision outcome not found');
    return outcome;
  }

  async approveOutcome(organizationId: string, outcomeId: string, userId: string, comments?: string): Promise<DecisionOutcome> {
    const outcome = await this.getDecisionOutcome(organizationId, outcomeId);
    outcome.status = DecisionOutcomeStatus.APPROVED;
    outcome.reviewed_by = userId;
    outcome.reviewed_at = new Date();
    outcome.review_comments = comments;
    outcome.approved_by = userId;
    outcome.approved_at = new Date();
    
    const saved = await this.outcomeRepo.save(outcome);
    
    await this.logAudit(organizationId, userId, AuditEventType.RECOMMENDATION_APPROVED, 'Outcome approved', {
      resourceType: 'decision_outcome', resourceId: outcomeId,
    });

    return saved;
  }

  async implementOutcome(organizationId: string, outcomeId: string, userId: string, implementation: any): Promise<DecisionOutcome> {
    const outcome = await this.getDecisionOutcome(organizationId, outcomeId);
    outcome.status = DecisionOutcomeStatus.IMPLEMENTED;
    outcome.implementation = { ...outcome.implementation, ...implementation, status: DecisionOutcomeStatus.IMPLEMENTED, startedAt: new Date() };
    
    const saved = await this.outcomeRepo.save(outcome);
    
    await this.logAudit(organizationId, userId, AuditEventType.DECISION_IMPLEMENTED, 'Outcome implemented', {
      resourceType: 'decision_outcome', resourceId: outcomeId, newValues: implementation,
    });

    // Emit signal for implementation
    await this.emitSignal(organizationId, {
      source_module: SignalSourceModule.AI,
      signal_type: SignalType.EVENT_OCCURRED,
      priority: SignalPriority.MEDIUM,
      title: `Decision Implemented: ${outcome.context?.title || outcomeId}`,
      description: 'Decision outcome has been implemented',
      source_entity_type: 'decision_outcome',
      source_entity_id: outcomeId,
      payload: { outcomeId, implementation },
      tags: ['implementation', 'decision'],
    });

    return saved;
  }
}