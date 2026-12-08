import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, IsNull, MoreThan, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  OrchestrationPlanEntity,
  OrchestrationStatus,
  DecisionType,
  ActionType,
  ExecutionMode,
  OrchestrationDecisionEntity,
  OrchestrationActionEntity,
  OrchestrationExecutionEntity,
  SupplyChainStateEntity,
  OptimizationModelEntity,
  DigitalTwinScenarioEntity,
} from '../entities/autonomous-supply-chain.entity';

import {
  CreateOrchestrationPlanDto,
  UpdateOrchestrationPlanDto,
  CreateDecisionDto,
  DecisionActionDto,
  OptimizationModelDto,
  DigitalTwinScenarioDto,
  SupplyChainStateQueryDto,
  ExecutionTriggerDto,
} from '../dto/autonomous-supply-chain.dto';

@Injectable()
export class AutonomousSupplyChainService {
  private readonly logger = new Logger(AutonomousSupplyChainService.name);

  constructor(
    @InjectRepository(OrchestrationPlanEntity)
    private readonly planRepository: Repository<OrchestrationPlanEntity>,
    @InjectRepository(OrchestrationDecisionEntity)
    private readonly decisionRepository: Repository<OrchestrationDecisionEntity>,
    @InjectRepository(OrchestrationActionEntity)
    private readonly actionRepository: Repository<OrchestrationActionEntity>,
    @InjectRepository(OrchestrationExecutionEntity)
    private readonly executionRepository: Repository<OrchestrationExecutionEntity>,
    @InjectRepository(SupplyChainStateEntity)
    private readonly stateRepository: Repository<SupplyChainStateEntity>,
    @InjectRepository(OptimizationModelEntity)
    private readonly modelRepository: Repository<OptimizationModelEntity>,
    @InjectRepository(DigitalTwinScenarioEntity)
    private readonly scenarioRepository: Repository<DigitalTwinScenarioEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== ORCHESTRATION PLAN MANAGEMENT ====================

  async createPlan(dto: CreateOrchestrationPlanDto, userId: string): Promise<OrchestrationPlanEntity> {
    const existing = await this.planRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Orchestration plan with name '${dto.name}' already exists`);
    }

    const plan = this.planRepository.create({
      ...dto,
      objectives: dto.objectives,
      constraints: dto.constraints || [],
      timeHorizon: dto.timeHorizon,
      executionConfig: dto.executionConfig || { mode: ExecutionMode.SEMI_AUTONOMOUS },
      metadata: {
        ...dto.metadata,
        createdBy: userId,
        version: '1.0',
      },
      statistics: {},
      status: OrchestrationStatus.PENDING,
    });

    const saved = await this.planRepository.save(plan);

    this.eventEmitter.emit('orchestrationPlan.created', {
      planId: saved.id,
      name: saved.name,
      scope: saved.scope,
    });

    this.logger.log(`Created orchestration plan: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getPlan(id: string): Promise<OrchestrationPlanEntity> {
    const plan = await this.planRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['decisions', 'actions', 'executions'],
    });

    if (!plan) {
      throw new NotFoundException(`Orchestration plan with id '${id}' not found`);
    }

    return plan;
  }

  async listPlans(filters?: {
    scope?: string;
    status?: OrchestrationStatus;
    limit?: number;
    offset?: number;
  }): Promise<{ items: OrchestrationPlanEntity[]; total: number }> {
    const qb = this.planRepository.createQueryBuilder('p')
      .where('p.deletedAt IS NULL');

    if (filters?.scope) {
      qb.andWhere('p.scope = :scope', { scope: filters.scope });
    }

    if (filters?.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('p.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 20)
      .getMany();

    return { items, total };
  }

  async updatePlan(id: string, dto: UpdateOrchestrationPlanDto, userId: string): Promise<OrchestrationPlanEntity> {
    const plan = await this.getPlan(id);

    // Check if user has permission (creator or admin)
    if (plan.metadata?.createdBy !== userId) {
      // In real implementation, check admin role
    }

    Object.assign(plan, dto);

    if (dto.objectives) {
      plan.objectives = dto.objectives;
    }

    if (dto.constraints) {
      plan.constraints = dto.constraints;
    }

    if (dto.timeHorizon) {
      plan.timeHorizon = dto.timeHorizon;
    }

    if (dto.executionConfig) {
      plan.executionConfig = { ...plan.executionConfig, ...dto.executionConfig };
    }

    if (dto.metadata) {
      plan.metadata = { ...plan.metadata, ...dto.metadata, version: this.incrementVersion(plan.metadata?.version || '1.0') };
    }

    const saved = await this.planRepository.save(plan);

    this.eventEmitter.emit('orchestrationPlan.updated', {
      planId: saved.id,
      changes: dto,
    });

    return saved;
  }

  async startPlan(id: string, userId: string): Promise<OrchestrationPlanEntity> {
    const plan = await this.getPlan(id);

    if (plan.status !== OrchestrationStatus.PENDING && plan.status !== OrchestrationStatus.REQUIRES_APPROVAL) {
      throw new BadRequestException(`Plan cannot be started from status: ${plan.status}`);
    }

    plan.status = OrchestrationStatus.PLANNING;
    plan.startedAt = new Date();

    const saved = await this.planRepository.save(plan);

    // Trigger initial planning
    this.executePlanning(saved.id);

    this.eventEmitter.emit('orchestrationPlan.started', {
      planId: saved.id,
      startedBy: userId,
    });

    return saved;
  }

  private async executePlanning(planId: string): Promise<void> {
    const plan = await this.getPlan(planId);

    try {
      // Analyze current supply chain state
      const currentState = await this.analyzeCurrentState(plan.scope);

      // Generate decisions based on objectives and constraints
      const decisions = await this.generateDecisions(plan, currentState);

      // Save decisions
      for (const decision of decisions) {
        await this.decisionRepository.save(decision);
      }

      plan.status = OrchestrationStatus.EXECUTING;
      await this.planRepository.save(plan);

      // Execute decisions based on mode
      if (plan.executionConfig?.mode === ExecutionMode.AUTONOMOUS) {
        await this.executeDecisionsAutonomously(planId, decisions);
      } else {
        // Queue for human review
        for (const decision of decisions) {
          decision.status = 'recommended';
          await this.decisionRepository.save(decision);
        }
        plan.status = OrchestrationStatus.REQUIRES_APPROVAL;
        await this.planRepository.save(plan);
      }

      this.eventEmitter.emit('orchestrationPlan.planningCompleted', {
        planId,
        decisionsGenerated: decisions.length,
      });
    } catch (error) {
      plan.status = OrchestrationStatus.FAILED;
      await this.planRepository.save(plan);

      this.logger.error(`Planning failed for plan ${planId}: ${error.message}`);
      throw error;
    }
  }

  private async analyzeCurrentState(scope: string): Promise<any> {
    // Get latest supply chain state
    const states = await this.stateRepository
      .createQueryBuilder('s')
      .where('s.timestamp > :since', { since: new Date(Date.now() - 24 * 60 * 60 * 1000) })
      .orderBy('s.timestamp', 'DESC')
      .getMany();

    // Aggregate by entity type
    const aggregated: Record<string, any> = {};
    for (const state of states) {
      if (!aggregated[state.entityType]) {
        aggregated[state.entityType] = [];
      }
      aggregated[state.entityType].push(state);
    }

    // Keep latest per entity
    const latest: Record<string, any> = {};
    for (const [entityType, states] of Object.entries(aggregated)) {
      latest[entityType] = states[0];
    }

    return latest;
  }

  private async generateDecisions(plan: OrchestrationPlanEntity, currentState: any): Promise<OrchestrationDecisionEntity[]> {
    const decisions: OrchestrationDecisionEntity[] = [];

    // Generate decisions based on plan scope and objectives
    const decisionTypes = this.getDecisionTypesForScope(plan.scope);

    for (const type of decisionTypes) {
      // This would use AI/ML models to generate options
      // For now, create a mock decision
      const decision = this.decisionRepository.create({
        planId: plan.id,
        type,
        title: `Optimize ${type} for ${plan.scope}`,
        description: `AI-generated decision to optimize ${type} based on objectives`,
        context: { currentState, objectives: plan.objectives, constraints: plan.constraints },
        options: this.generateMockOptions(type),
        status: 'analyzing',
        aiReasoning: {
          model: 'supply-chain-optimizer-v1',
          prompt: `Optimize ${type} given objectives: ${JSON.stringify(plan.objectives)}`,
          response: 'Generated options based on optimization',
          confidence: 0.85,
          factors: [
            { factor: 'cost', weight: 0.3, value: 0.7 },
            { factor: 'service_level', weight: 0.4, value: 0.8 },
            { factor: 'risk', weight: 0.2, value: 0.3 },
            { factor: 'sustainability', weight: 0.1, value: 0.6 },
          ],
        },
      });

      decisions.push(decision);
    }

    return decisions;
  }

  private getDecisionTypesForScope(scope: string): DecisionType[] {
    switch (scope) {
      case 'end_to_end':
        return [
          DecisionType.SOURCING,
          DecisionType.INVENTORY,
          DecisionType.LOGISTICS,
          DecisionType.PRODUCTION,
          DecisionType.DEMAND,
          DecisionType.RISK,
          DecisionType.COST,
          DecisionType.SUSTAINABILITY,
        ];
      case 'procurement':
        return [DecisionType.SOURCING, DecisionType.COST, DecisionType.RISK];
      case 'inventory':
        return [DecisionType.INVENTORY, DecisionType.DEMAND, DecisionType.COST];
      case 'logistics':
        return [DecisionType.LOGISTICS, DecisionType.COST, DecisionType.RISK];
      case 'production':
        return [DecisionType.PRODUCTION, DecisionType.INVENTORY, DecisionType.COST];
      case 'demand_planning':
        return [DecisionType.DEMAND, DecisionType.INVENTORY, DecisionType.PRODUCTION];
      case 'risk_management':
        return [DecisionType.RISK, DecisionType.SOURCING, DecisionType.LOGISTICS];
      default:
        return [DecisionType.SOURCING, DecisionType.INVENTORY];
    }
  }

  private generateMockOptions(type: DecisionType): any[] {
    // Generate mock options for demonstration
    const baseOptions = [
      { id: 'opt_1', name: 'Conservative', predictedOutcomes: { cost: 100000, service_level: 0.95, risk: 0.1 }, confidence: 0.9, riskScore: 0.1, cost: 100000, feasibility: 0.95 },
      { id: 'opt_2', name: 'Balanced', predictedOutcomes: { cost: 95000, service_level: 0.92, risk: 0.2 }, confidence: 0.85, riskScore: 0.2, cost: 95000, feasibility: 0.9 },
      { id: 'opt_3', name: 'Aggressive', predictedOutcomes: { cost: 85000, service_level: 0.88, risk: 0.35 }, confidence: 0.75, riskScore: 0.35, cost: 85000, feasibility: 0.8 },
    ];

    return baseOptions.map((opt, i) => ({
      ...opt,
      id: `${type}_${opt.id}`,
    }));
  }

  private async executeDecisionsAutonomously(planId: string, decisions: OrchestrationDecisionEntity[]): Promise<void> {
    const plan = await this.getPlan(planId);

    for (const decision of decisions) {
      // Select best option based on objectives
      const bestOption = this.selectBestOption(decision, plan.objectives);

      decision.selectedOption = {
        id: bestOption.id,
        reason: 'Autonomously selected based on objective optimization',
        confidence: bestOption.confidence,
        approvedAt: new Date(),
      };
      decision.status = 'approved';
      await this.decisionRepository.save(decision);

      // Create and execute actions
      await this.createAndExecuteActions(planId, decision, bestOption);
    }

    // Monitor execution
    await this.monitorExecution(planId);
  }

  private selectBestOption(decision: OrchestrationDecisionEntity, objectives: any[]): any {
    // Simple weighted scoring
    let bestScore = -Infinity;
    let bestOption = decision.options[0];

    for (const option of decision.options) {
      let score = 0;
      for (const obj of objectives) {
        const value = option.predictedOutcomes[obj.type] || 0;
        const normalized = this.normalizeValue(value, obj.type);
        score += normalized * obj.weight;
      }
      score *= option.confidence;

      if (score > bestScore) {
        bestScore = score;
        bestOption = option;
      }
    }

    return bestOption;
  }

  private normalizeValue(value: number, type: string): number {
    // Normalize based on objective type
    switch (type) {
      case 'cost':
        return 1 - Math.min(value / 200000, 1); // Lower is better
      case 'service_level':
        return value; // Higher is better
      case 'risk':
        return 1 - value; // Lower is better
      case 'sustainability':
        return value; // Higher is better
      default:
        return 0.5;
    }
  }

  private async createAndExecuteActions(planId: string, decision: OrchestrationDecisionEntity, selectedOption: any): Promise<void> {
    // Map decision type to action types
    const actionMap: Record<DecisionType, ActionType[]> = {
      [DecisionType.SOURCING]: [ActionType.CREATE_PO, ActionType.NEGOTIATE_CONTRACT, ActionType.SWITCH_SUPPLIER],
      [DecisionType.INVENTORY]: [ActionType.ADJUST_INVENTORY, ActionType.ALLOCATE_CAPACITY],
      [DecisionType.LOGISTICS]: [ActionType.REROUTE_SHIPMENT, ActionType.OPTIMIZE_COST],
      [DecisionType.PRODUCTION]: [ActionType.CHANGE_PRODUCTION, ActionType.ALLOCATE_CAPACITY],
      [DecisionType.DEMAND]: [ActionType.UPDATE_FORECAST],
      [DecisionType.RISK]: [ActionType.TRIGGER_ALERT, ActionType.SWITCH_SUPPLIER],
      [DecisionType.COST]: [ActionType.OPTIMIZE_COST, ActionType.NEGOTIATE_CONTRACT],
      [DecisionType.SUSTAINABILITY]: [ActionType.SWITCH_SUPPLIER, ActionType.REROUTE_SHIPMENT],
    };

    const actionTypes = actionMap[decision.type] || [ActionType.TRIGGER_ALERT];

    for (const actionType of actionTypes) {
      const action = this.actionRepository.create({
        planId,
        decisionId: decision.id,
        type: actionType,
        title: `Execute ${actionType} for ${decision.title}`,
        parameters: this.generateActionParameters(actionType, selectedOption),
        targetSystems: this.getTargetSystems(actionType),
        status: 'queued',
      });

      await this.actionRepository.save(action);

      // Execute action
      await this.executeAction(action.id);
    }
  }

  private generateActionParameters(actionType: ActionType, option: any): Record<string, any> {
    // Generate parameters based on action type and selected option
    return {
      optionId: option.id,
      confidence: option.confidence,
      // Add action-specific parameters
    };
  }

  private getTargetSystems(actionType: ActionType): any[] {
    // Map action types to target systems
    const systemMap: Record<ActionType, any[]> = {
      [ActionType.CREATE_PO]: [{ system: 'procurement', endpoint: '/api/purchase-orders', method: 'POST' }],
      [ActionType.ADJUST_INVENTORY]: [{ system: 'inventory', endpoint: '/api/inventory/adjustments', method: 'POST' }],
      [ActionType.REROUTE_SHIPMENT]: [{ system: 'logistics', endpoint: '/api/shipments/reroute', method: 'POST' }],
      [ActionType.CHANGE_PRODUCTION]: [{ system: 'manufacturing', endpoint: '/api/production/schedule', method: 'PUT' }],
      [ActionType.UPDATE_FORECAST]: [{ system: 'demand-planning', endpoint: '/api/forecasts', method: 'PUT' }],
      [ActionType.TRIGGER_ALERT]: [{ system: 'alerting', endpoint: '/api/alerts', method: 'POST' }],
      [ActionType.NEGOTIATE_CONTRACT]: [{ system: 'contracts', endpoint: '/api/contracts/negotiate', method: 'POST' }],
      [ActionType.SWITCH_SUPPLIER]: [{ system: 'procurement', endpoint: '/api/suppliers/switch', method: 'POST' }],
      [ActionType.ALLOCATE_CAPACITY]: [{ system: 'manufacturing', endpoint: '/api/capacity/allocate', method: 'POST' }],
      [ActionType.OPTIMIZE_COST]: [{ system: 'finance', endpoint: '/api/cost/optimize', method: 'POST' }],
    };

    return systemMap[actionType] || [];
  }

  private async executeAction(actionId: string): Promise<void> {
    const action = await this.actionRepository.findOne({ where: { id: actionId } });
    if (!action) return;

    action.status = 'executing';
    action.startedAt = new Date();
    await this.actionRepository.save(action);

    try {
      // In production, this would call actual target systems
      // For now, simulate execution
      await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 500));

      action.status = 'completed';
      action.completedAt = new Date();
      action.executionResult = {
        success: true,
        response: { message: 'Action executed successfully' },
        durationMs: Date.now() - action.startedAt.getTime(),
      };
      await this.actionRepository.save(action);

      this.eventEmitter.emit('action.completed', {
        actionId,
        planId: action.planId,
        type: action.type,
      });
    } catch (error) {
      action.status = 'failed';
      action.completedAt = new Date();
      action.executionResult = {
        success: false,
        error: error.message,
        durationMs: Date.now() - action.startedAt.getTime(),
      };
      await this.actionRepository.save(action);

      // Trigger rollback if configured
      const plan = await this.getPlan(action.planId);
      if (plan.executionConfig?.rollbackOnFailure) {
        await this.rollbackAction(action.id);
      }

      this.eventEmitter.emit('action.failed', {
        actionId,
        planId: action.planId,
        error: error.message,
      });
    }
  }

  private async rollbackAction(actionId: string): Promise<void> {
    const action = await this.actionRepository.findOne({ where: { id: actionId } });
    if (!action) return;

    action.status = 'rolled_back';
    action.rollbackPlan = {
      ...action.rollbackPlan,
      triggered: true,
      triggeredAt: new Date(),
    };
    await this.actionRepository.save(action);

    this.eventEmitter.emit('action.rolledBack', {
      actionId,
      planId: action.planId,
    });
  }

  private async monitorExecution(planId: string): Promise<void> {
    const plan = await this.getPlan(planId);

    const execution = this.executionRepository.create({
      planId,
      triggerType: 'triggered',
      status: 'running',
      startedAt: new Date(),
    });

    await this.executionRepository.save(execution);

    // Wait for actions to complete
    let completed = false;
    while (!completed) {
      await new Promise(resolve => setTimeout(resolve, 5000));

      const actions = await this.actionRepository.find({ where: { planId } });
      const total = actions.length;
      const finished = actions.filter(a => ['completed', 'failed', 'rolled_back', 'cancelled'].includes(a.status)).length;

      if (finished >= total) {
        completed = true;
      }
    }

    // Collect results
    const actions = await this.actionRepository.find({ where: { planId } });
    const successful = actions.filter(a => a.status === 'completed').length;
    const failed = actions.filter(a => a.status === 'failed').length;

    execution.status = failed === 0 ? 'completed' : failed === actions.length ? 'failed' : 'partial';
    execution.completedAt = new Date();
    execution.durationMs = execution.completedAt.getTime() - execution.startedAt.getTime();
    execution.results = {
      decisionsMade: (await this.decisionRepository.count({ where: { planId } })),
      actionsExecuted: actions.length,
      actionsSuccessful: successful,
      actionsFailed: failed,
    };

    await this.executionRepository.save(execution);

    // Update plan statistics
    plan.statistics = {
      ...plan.statistics,
      totalDecisions: execution.results.decisionsMade,
      autonomousDecisions: execution.results.decisionsMade, // All autonomous in this mode
      executionTimeMs: execution.durationMs,
    };
    plan.status = OrchestrationStatus.COMPLETED;
    plan.completedAt = new Date();
    await this.planRepository.save(plan);

    this.eventEmitter.emit('orchestrationPlan.completed', {
      planId,
      successful,
      failed,
      durationMs: execution.durationMs,
    });
  }

  // ==================== DECISION MANAGEMENT ====================

  async approveDecision(decisionId: string, userId: string, userName: string, overrideOptionId?: string): Promise<OrchestrationDecisionEntity> {
    const decision = await this.decisionRepository.findOne({
      where: { id: decisionId },
      relations: ['plan'],
    });

    if (!decision) {
      throw new NotFoundException(`Decision with id '${decisionId}' not found`);
    }

    const optionId = overrideOptionId || decision.options[0].id;
    const selectedOption = decision.options.find(o => o.id === optionId);

    if (!selectedOption) {
      throw new BadRequestException(`Option ${optionId} not found`);
    }

    decision.selectedOption = {
      id: optionId,
      reason: overrideOptionId ? 'Human override' : 'Human approved AI recommendation',
      confidence: selectedOption.confidence,
      approvedBy: userId,
      approvedAt: new Date(),
    };
    decision.status = 'approved';
    decision.humanReview = {
      reviewerId: userId,
      reviewerName: userName,
      reviewedAt: new Date(),
      overrideReason: overrideOptionId ? `Overrode AI recommendation to ${optionId}` : undefined,
    };

    const saved = await this.decisionRepository.save(decision);

    // Create and execute actions
    await this.createAndExecuteActions(decision.planId, saved, selectedOption);

    this.eventEmitter.emit('decision.approved', {
      decisionId,
      planId: decision.planId,
      optionId,
      approvedBy: userId,
    });

    return saved;
  }

  async rejectDecision(decisionId: string, userId: string, userName: string, reason: string): Promise<OrchestrationDecisionEntity> {
    const decision = await this.decisionRepository.findOne({ where: { id: decisionId } });

    if (!decision) {
      throw new NotFoundException(`Decision with id '${decisionId}' not found`);
    }

    decision.status = 'rejected';
    decision.humanReview = {
      reviewerId: userId,
      reviewerName: userName,
      comment: reason,
      reviewedAt: new Date(),
      overrideReason: reason,
    };

    const saved = await this.decisionRepository.save(decision);

    this.eventEmitter.emit('decision.rejected', {
      decisionId,
      planId: decision.planId,
      rejectedBy: userId,
      reason,
    });

    return saved;
  }

  // ==================== SUPPLY CHAIN STATE ====================

  async updateSupplyChainState(entityType: string, entityId: string, state: Record<string, any>, metrics?: Record<string, number>): Promise<SupplyChainStateEntity> {
    const entity = this.stateRepository.create({
      entityType,
      entityId,
      state,
      metrics: metrics || {},
      alerts: [],
      predictions: {},
    });

    const saved = await this.stateRepository.save(entity);

    // Check for alerts
    await this.checkAlerts(saved);

    return saved;
  }

  async getSupplyChainState(query: SupplyChainStateQueryDto): Promise<SupplyChainStateEntity[]> {
    const qb = this.stateRepository.createQueryBuilder('s');

    if (query.entityType) {
      qb.andWhere('s.entityType = :entityType', { entityType: query.entityType });
    }

    if (query.entityId) {
      qb.andWhere('s.entityId = :entityId', { entityId: query.entityId });
    }

    if (query.since) {
      qb.andWhere('s.timestamp >= :since', { since: query.since });
    }

    if (query.until) {
      qb.andWhere('s.timestamp <= :until', { until: query.until });
    }

    return qb
      .orderBy('s.timestamp', 'DESC')
      .take(query.limit || 100)
      .getMany();
  }

  private async checkAlerts(state: SupplyChainStateEntity): Promise<void> {
    // Check thresholds and generate alerts
    const alerts: any[] = [];

    // Example: inventory threshold
    if (state.metrics?.inventory_level !== undefined && state.metrics.inventory_level < 0.2) {
      alerts.push({
        id: `alert_${Date.now()}`,
        type: 'low_inventory',
        severity: 'critical',
        message: `Inventory level for ${state.entityType}:${state.entityId} is critically low: ${state.metrics.inventory_level}`,
        acknowledged: false,
      });
    }

    if (alerts.length > 0) {
      state.alerts = alerts;
      await this.stateRepository.save(state);

      this.eventEmitter.emit('supplyChain.alerts', {
        entityType: state.entityType,
        entityId: state.entityId,
        alerts,
      });
    }
  }

  // ==================== OPTIMIZATION MODELS ====================

  async createOptimizationModel(dto: OptimizationModelDto, userId: string): Promise<OptimizationModelEntity> {
    const model = this.modelRepository.create({
      ...dto,
      formulation: dto.formulation || {},
      trainingConfig: dto.trainingConfig || {},
      metadata: {
        ...dto.metadata,
        createdBy: userId,
        version: '1.0',
      },
      status: 'draft',
    });

    const saved = await this.modelRepository.save(model);

    this.eventEmitter.emit('optimizationModel.created', {
      modelId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    return saved;
  }

  async trainModel(modelId: string): Promise<OptimizationModelEntity> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) {
      throw new NotFoundException(`Model with id '${modelId}' not found`);
    }

    model.status = 'training';
    await this.modelRepository.save(model);

    // Simulate training
    await new Promise(resolve => setTimeout(resolve, 2000));

    model.status = 'validated';
    model.performance = {
      objectiveValue: Math.random() * 100000,
      solveTimeMs: Math.floor(Math.random() * 10000) + 1000,
      gap: Math.random() * 0.05,
      iterations: Math.floor(Math.random() * 100) + 10,
      validationScore: 0.85 + Math.random() * 0.1,
    };

    await this.modelRepository.save(model);

    this.eventEmitter.emit('optimizationModel.trained', {
      modelId,
      performance: model.performance,
    });

    return model;
  }

  // ==================== DIGITAL TWIN SCENARIOS ====================

  async createScenario(dto: DigitalTwinScenarioDto): Promise<DigitalTwinScenarioEntity> {
    const scenario = this.scenarioRepository.create({
      ...dto,
      configuration: dto.configuration,
      status: 'pending',
    });

    const saved = await this.scenarioRepository.save(scenario);

    this.eventEmitter.emit('scenario.created', {
      scenarioId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    return saved;
  }

  async runScenario(scenarioId: string): Promise<DigitalTwinScenarioEntity> {
    const scenario = await this.scenarioRepository.findOne({ where: { id: scenarioId } });
    if (!scenario) {
      throw new NotFoundException(`Scenario with id '${scenarioId}' not found`);
    }

    scenario.status = 'running';
    scenario.startedAt = new Date();
    await this.scenarioRepository.save(scenario);

    // Simulate scenario execution
    await new Promise(resolve => setTimeout(resolve, 3000));

    scenario.status = 'completed';
    scenario.completedAt = new Date();
    scenario.results = {
      trajectories: {},
      kpis: {
        cost: Math.random() * 100000,
        serviceLevel: 0.9 + Math.random() * 0.1,
        risk: Math.random() * 0.3,
      },
      insights: ['Key insight 1', 'Key insight 2'],
      recommendations: ['Recommendation 1', 'Recommendation 2'],
    };

    await this.scenarioRepository.save(scenario);

    this.eventEmitter.emit('scenario.completed', {
      scenarioId,
      results: scenario.results,
    });

    return scenario;
  }

  // ==================== EXECUTION TRIGGER ====================

  async triggerExecution(dto: ExecutionTriggerDto): Promise<OrchestrationExecutionEntity> {
    const plan = await this.getPlan(dto.planId);

    if (plan.status !== OrchestrationStatus.PENDING && plan.status !== OrchestrationStatus.REQUIRES_APPROVAL) {
      throw new BadRequestException(`Plan is not in a triggerable state: ${plan.status}`);
    }

    const execution = this.executionRepository.create({
      planId: dto.planId,
      triggerType: dto.triggerType,
      status: 'running',
      inputParameters: dto.inputParameters || {},
      startedAt: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    await this.startPlan(dto.planId, dto.inputParameters?.userId || 'system');
    return savedExecution;
  }

  private incrementVersion(version: string): string {
    const parts = version.split('.').map(Number);
    parts[parts.length - 1] += 1;
    return parts.join('.');
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async continuousReplanning(): Promise<void> {
    this.logger.debug('Checking for plans requiring replanning');

    const plans = await this.planRepository.find({
      where: {
        status: In([OrchestrationStatus.EXECUTING, OrchestrationStatus.MONITORING]),
        deletedAt: IsNull(),
      },
    });

    for (const plan of plans) {
      if (plan.timeHorizon?.replanningFrequency) {
        // Check if it's time to replan
        const lastExecution = await this.executionRepository.findOne({
          where: { planId: plan.id },
          order: { startedAt: 'DESC' },
        });

        if (lastExecution) {
          const nextRun = new Date(lastExecution.startedAt.getTime() + this.parseCronToMs(plan.timeHorizon.replanningFrequency));
          if (nextRun <= new Date()) {
            this.logger.log(`Triggering replanning for plan ${plan.id}`);
            await this.executePlanning(plan.id);
          }
        }
      }
    }
  }

  private parseCronToMs(cron: string): number {
    // Simplified cron parsing - in production use a proper library
    if (cron.startsWith('*/')) {
      const minutes = parseInt(cron.split(' ')[0].replace('*/', ''));
      return minutes * 60 * 1000;
    }
    return 60 * 60 * 1000; // Default 1 hour
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateSupplyChainMetrics(): Promise<void> {
    this.logger.debug('Updating supply chain metrics');

    // This would aggregate metrics from various systems
    // For now, just log
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async cleanupOldStates(): Promise<void> {
    const retentionDays = this.configService.get('SUPPLY_CHAIN_STATE_RETENTION_DAYS', 90);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.stateRepository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} old supply chain state records`);
  }
}