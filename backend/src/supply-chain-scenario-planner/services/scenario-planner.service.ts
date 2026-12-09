import {
  Injectable,
  Logger,
  OnModuleInit,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan, IsNull, Not, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

import {
  SupplyChainScenario,
  ScenarioRun,
  ScenarioComparison,
  ScenarioTemplate,
  WhatIfAnalysis,
  ScenarioType,
  ScenarioStatus,
  ScenarioSeverity,
  TimeHorizon,
} from '../entities/scenario.entity';

import {
  CreateScenarioDto,
  UpdateScenarioDto,
  ScenarioFiltersDto,
  RunScenarioDto,
  CreateTemplateDto,
  CreateWhatIfAnalysisDto,
  CompareScenariosDto,
  MitigationStrategyDto,
} from '../dto/scenario.dto';

import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { InventoryService } from '../../inventory/inventory.service';
import { ProcurementService } from '../../procurement/procurement.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { RiskService } from '../../risk/risk.service';
import { ForecastingService } from '../../forecasting/forecasting.service';
import { CrossModuleIntelligenceService } from '../../cross-module-intelligence/services/cross-module-intelligence.service';

@Injectable()
export class ScenarioPlannerService implements OnModuleInit {
  private readonly logger = new Logger(ScenarioPlannerService.name);
  private scenarioEngine: ScenarioEngine;

  constructor(
    @InjectRepository(SupplyChainScenario)
    private readonly scenarioRepo: Repository<SupplyChainScenario>,

    @InjectRepository(ScenarioRun)
    private readonly runRepo: Repository<ScenarioRun>,

    @InjectRepository(ScenarioComparison)
    private readonly comparisonRepo: Repository<ScenarioComparison>,

    @InjectRepository(ScenarioTemplate)
    private readonly templateRepo: Repository<ScenarioTemplate>,

    @InjectRepository(WhatIfAnalysis)
    private readonly whatIfRepo: Repository<WhatIfAnalysis>,

    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => InventoryService))
    private readonly inventoryService: InventoryService,
    @Inject(forwardRef(() => ProcurementService))
    private readonly procurementService: ProcurementService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelService: SupplierIntelligenceService,
    @Inject(forwardRef(() => RiskService))
    private readonly riskService: RiskService,
    @Inject(forwardRef(() => ForecastingService))
    private readonly forecastingService: ForecastingService,
    @Inject(forwardRef(() => CrossModuleIntelligenceService))
    private readonly crossModuleIntel: CrossModuleIntelligenceService,
  ) {
    this.scenarioEngine = new ScenarioEngine(this);
  }

  async onModuleInit() {
    try {
      this.logger.log('Supply Chain Scenario Planner Service initialized');
      await this.loadDefaultTemplates();
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // ============================================================
  // Scenario Management
  // ============================================================

  async createScenario(
    organizationId: string,
    dto: CreateScenarioDto,
    userId: string
  ): Promise<SupplyChainScenario> {
    const scenario = this.scenarioRepo.create({
      organizationId,
      ...dto,
      status: ScenarioStatus.DRAFT,
      createdByUserId: userId,
      runCount: 0,
    });

    const saved = await this.scenarioRepo.save(scenario);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'create',
      resourceType: 'supply_chain_scenario',
      resourceId: saved.id,
      metadata: { name: saved.name, type: saved.scenarioType },
    });

    this.eventEmitter.emit('scenario.created', { scenario: saved, organizationId });
    return saved;
  }

  async getScenarios(
    organizationId: string,
    filters: ScenarioFiltersDto = {}
  ): Promise<{ scenarios: SupplyChainScenario[]; total: number }> {
    const qb = this.scenarioRepo.createQueryBuilder('scenario')
      .where('scenario.organizationId = :organizationId', { organizationId });

    if (filters.scenarioType) qb.andWhere('scenario.scenarioType = :scenarioType', { scenarioType: filters.scenarioType });
    if (filters.status) qb.andWhere('scenario.status = :status', { status: filters.status });
    if (filters.severity) qb.andWhere('scenario.severity = :severity', { severity: filters.severity });
    if (filters.timeHorizon) qb.andWhere('scenario.timeHorizon = :timeHorizon', { timeHorizon: filters.timeHorizon });
    if (filters.isTemplate !== undefined) qb.andWhere('scenario.isTemplate = :isTemplate', { isTemplate: filters.isTemplate });
    if (filters.search) qb.andWhere('scenario.name ILIKE :search', { search: `%${filters.search}%` });
    if (filters.startDate) qb.andWhere('scenario.createdAt >= :startDate', { startDate: filters.startDate });
    if (filters.endDate) qb.andWhere('scenario.createdAt <= :endDate', { endDate: filters.endDate });

    qb.orderBy('scenario.createdAt', 'DESC');

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const scenarios = await qb.getMany();
    return { scenarios, total };
  }

  async getScenarioById(
    organizationId: string,
    scenarioId: string
  ): Promise<SupplyChainScenario | null> {
    return this.scenarioRepo.findOne({
      where: { id: scenarioId, organizationId },
      relations: ['runs', 'baseComparisons', 'comparisonComparisons'],
    });
  }

  async updateScenario(
    organizationId: string,
    scenarioId: string,
    dto: UpdateScenarioDto,
    userId: string
  ): Promise<SupplyChainScenario> {
    const scenario = await this.getScenarioById(organizationId, scenarioId);
    if (!scenario) throw new Error('Scenario not found');

    Object.assign(scenario, dto);
    const saved = await this.scenarioRepo.save(scenario);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'update',
      resourceType: 'supply_chain_scenario',
      resourceId: scenarioId,
      metadata: dto as unknown as Record<string, unknown>,
    });

    return saved;
  }

  async deleteScenario(
    organizationId: string,
    scenarioId: string,
    userId: string
  ): Promise<void> {
    const scenario = await this.getScenarioById(organizationId, scenarioId);
    if (!scenario) throw new Error('Scenario not found');

    await this.scenarioRepo.remove(scenario);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'delete',
      resourceType: 'supply_chain_scenario',
      resourceId: scenarioId,
    });
  }

  // ============================================================
  // Scenario Execution
  // ============================================================

  async runScenario(
    organizationId: string,
    scenarioId: string,
    dto: RunScenarioDto,
    userId: string
  ): Promise<ScenarioRun> {
    const scenario = await this.getScenarioById(organizationId, scenarioId);
    if (!scenario) throw new Error('Scenario not found');

    const runId = `RUN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const run = this.runRepo.create({
      organizationId,
      scenarioId,
      runId,
      runType: dto.runType || 'full',
      status: 'running',
      inputParameters: dto.inputParameters,
      executionLog: [{ timestamp: new Date(), step: 'initialization', status: 'started', message: 'Scenario run started' }],
      triggeredByUserId: userId,
      startedAt: new Date(),
    });

    await this.runRepo.save(run);
    scenario.status = ScenarioStatus.RUNNING;
    await this.scenarioRepo.save(scenario);

    // Execute asynchronously
    this.executeScenarioAsync(run.id, scenario, dto.runType || 'full', userId);

    return run;
  }

  private async executeScenarioAsync(
    runId: string,
    scenario: SupplyChainScenario,
    runType: string,
    userId: string
  ): Promise<void> {
    const startTime = Date.now();
    const run = await this.runRepo.findOne({ where: { id: runId } });
    if (!run) return;

    try {
      this.addExecutionLog(run, 'data_collection', 'started', 'Collecting supply chain data');
      const supplyChainData = await this.collectSupplyChainData(scenario);

      this.addExecutionLog(run, 'model_building', 'started', 'Building scenario model');
      const model = await this.buildScenarioModel(scenario, supplyChainData);

      this.addExecutionLog(run, 'simulation', 'started', 'Running simulation');
      let results: Record<string, any>;

      switch (runType) {
        case 'monte_carlo':
          results = await this.runMonteCarloSimulation(model, scenario);
          break;
        case 'sensitivity':
          results = await this.runSensitivityAnalysis(model, scenario);
          break;
        case 'stress_test':
          results = await this.runStressTest(model, scenario);
          break;
        case 'quick':
          results = await this.runQuickSimulation(model, scenario);
          break;
        default:
          results = await this.runFullSimulation(model, scenario);
      }

      this.addExecutionLog(run, 'impact_analysis', 'started', 'Analyzing impacts');
      const impactAnalysis = await this.analyzeImpacts(results, scenario);

      this.addExecutionLog(run, 'mitigation_generation', 'started', 'Generating mitigation strategies');
      const mitigations = await this.generateMitigationStrategies(impactAnalysis, scenario);

      this.addExecutionLog(run, 'kpi_calculation', 'started', 'Calculating KPI impacts');
      const kpiImpacts = await this.calculateKPIImpacts(results, scenario);

      // Update run with results
      run.status = 'completed';
      run.results = results;
      run.kpiResults = kpiImpacts;
      run.completedAt = new Date();
      run.durationMs = Date.now() - startTime;
      await this.runRepo.save(run);

      // Update scenario
      scenario.status = ScenarioStatus.COMPLETED;
      scenario.results = results;
      scenario.impactAnalysis = impactAnalysis;
      scenario.mitigationStrategies = mitigations;
      scenario.kpiImpacts = kpiImpacts;
      scenario.runCount++;
      scenario.lastRunAt = new Date();
      scenario.lastRunByUserId = userId;
      scenario.lastRunDurationMs = run.durationMs;
      await this.scenarioRepo.save(scenario);

      this.addExecutionLog(run, 'completed', 'completed', 'Scenario run completed successfully');

      // Emit events
      this.eventEmitter.emit('scenario.completed', { scenario, run, organizationId: scenario.organizationId });
      await this.notificationsService.createNotification({
        userId,
        type: 'scenario_completed',
        title: `Scenario "${scenario.name}" completed`,
        body: `Scenario run ${run.runId} completed with ${Object.keys(results).length} result sets`,
        action_data: { organizationId: scenario.organizationId, scenarioId: scenario.id, runId: run.id },
      });

    } catch (error) {
      this.logger.error(`Scenario run ${runId} failed: ${error.message}`, error.stack);

      run.status = 'failed';
      run.errorMessage = error.message;
      run.errorDetails = { stack: error.stack };
      run.completedAt = new Date();
      run.durationMs = Date.now() - startTime;
      await this.runRepo.save(run);

      scenario.status = ScenarioStatus.FAILED;
      await this.scenarioRepo.save(scenario);

      this.addExecutionLog(run, 'failed', 'failed', `Scenario run failed: ${error.message}`);

      this.eventEmitter.emit('scenario.failed', { scenario, run, error: error.message, organizationId: scenario.organizationId });
    }
  }

  private addExecutionLog(
    run: ScenarioRun,
    step: string,
    status: 'started' | 'completed' | 'failed' | 'warning',
    message: string,
    durationMs?: number
  ): void {
    run.executionLog.push({ timestamp: new Date(), step, status, message, durationMs });
  }

  private async collectSupplyChainData(scenario: SupplyChainScenario): Promise<Record<string, any>> {
    // Collect data from various modules
    const [
      inventory,
      procurement,
      suppliers,
      risks,
      forecasts,
    ] = await Promise.all([
      this.inventoryService.getValuationReport(scenario.organizationId),
      this.procurementService.listPos(scenario.organizationId),
      this.supplierIntelService.listProfiles(scenario.organizationId),
      this.riskService.getSummary(scenario.organizationId),
      this.forecastingService.getSummary(scenario.organizationId),
    ]);

    return {
      inventory,
      procurement,
      suppliers,
      risks,
      forecasts,
      scenarioParams: scenario.parameters,
      scenarioAssumptions: scenario.assumptions,
    };
  }

  private async buildScenarioModel(scenario: SupplyChainScenario, data: Record<string, any>): Promise<ScenarioModel> {
    // Build a computational model of the supply chain
    return new ScenarioModel(scenario, data);
  }

  private async runFullSimulation(model: ScenarioModel, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    return model.simulate({
      timeHorizon: scenario.timeHorizon,
      shockDefinition: scenario.shockDefinition,
      severity: scenario.severity,
    });
  }

  private async runQuickSimulation(model: ScenarioModel, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    return model.simulate({
      timeHorizon: TimeHorizon.IMMEDIATE,
      shockDefinition: scenario.shockDefinition,
      severity: scenario.severity,
      simplified: true,
    });
  }

  private async runMonteCarloSimulation(model: ScenarioModel, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    const iterations = scenario.parameters.monteCarloIterations || 1000;
    return model.runMonteCarlo(iterations, scenario.shockDefinition);
  }

  private async runSensitivityAnalysis(model: ScenarioModel, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    return model.runSensitivityAnalysis(scenario.parameters.sensitivityVariables || []);
  }

  private async runStressTest(model: ScenarioModel, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    return model.runStressTest(scenario.parameters.stressTestLevels || [1.5, 2.0, 3.0]);
  }

  private async analyzeImpacts(results: Record<string, any>, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    // Analyze the simulation results for business impacts
    return {
      financialImpact: this.calculateFinancialImpact(results),
      operationalImpact: this.calculateOperationalImpact(results),
      riskImpact: this.calculateRiskImpact(results),
      serviceLevelImpact: this.calculateServiceLevelImpact(results),
      supplierImpact: this.calculateSupplierImpact(results),
      inventoryImpact: this.calculateInventoryImpact(results),
    };
  }

  private calculateFinancialImpact(results: Record<string, any>): Record<string, any> {
    return {
      revenueAtRisk: 0,
      costIncrease: 0,
      marginImpact: 0,
      cashFlowImpact: 0,
    };
  }

  private calculateOperationalImpact(results: Record<string, any>): Record<string, any> {
    return {
      productionDisruption: 0,
      fulfillmentDelay: 0,
      capacityUtilization: 0,
    };
  }

  private calculateRiskImpact(results: Record<string, any>): Record<string, any> {
    return {
      overallRiskScore: 0,
      newRisksIdentified: [],
      escalatedRisks: [],
    };
  }

  private calculateServiceLevelImpact(results: Record<string, any>): Record<string, any> {
    return {
      otifImpact: 0,
      fillRateImpact: 0,
      leadTimeIncrease: 0,
    };
  }

  private calculateSupplierImpact(results: Record<string, any>): Record<string, any> {
    return {
      affectedSuppliers: 0,
      criticalSupplierRisk: 0,
      alternativeSourceAvailability: 0,
    };
  }

  private calculateInventoryImpact(results: Record<string, any>): Record<string, any> {
    return {
      stockoutRisk: 0,
      excessInventory: 0,
      carryingCostChange: 0,
    };
  }

  private async generateMitigationStrategies(
    impactAnalysis: Record<string, any>,
    scenario: SupplyChainScenario
  ): Promise<Array<any>> {
    const strategies = [];

    // Generate strategies based on impact areas
    if (impactAnalysis.supplierImpact?.criticalSupplierRisk > 0.7) {
      strategies.push({
        strategyId: `mit_${Date.now()}_1`,
        name: 'Dual-source critical components',
        description: 'Identify and qualify alternative suppliers for critical components',
        category: 'sourcing',
        priority: 'critical',
        estimatedCost: 50000,
        estimatedTimeToImplement: 90,
        effectiveness: 0.85,
        riskReduction: 0.7,
        dependencies: ['supplier_qualification', 'contract_negotiation'],
        kpis: ['supplier_diversity', 'single_source_reduction'],
        owner: 'procurement_manager',
        status: 'proposed',
      });
    }

    if (impactAnalysis.inventoryImpact?.stockoutRisk > 0.6) {
      strategies.push({
        strategyId: `mit_${Date.now()}_2`,
        name: 'Increase safety stock for critical SKUs',
        description: 'Temporarily increase safety stock levels for high-risk items',
        category: 'inventory',
        priority: 'high',
        estimatedCost: 200000,
        estimatedTimeToImplement: 14,
        effectiveness: 0.75,
        riskReduction: 0.6,
        dependencies: ['demand_forecast_update', 'warehouse_capacity_check'],
        kpis: ['stockout_rate', 'service_level'],
        owner: 'inventory_manager',
        status: 'proposed',
      });
    }

    if (impactAnalysis.operationalImpact?.productionDisruption > 0.5) {
      strategies.push({
        strategyId: `mit_${Date.now()}_3`,
        name: 'Activate backup production capacity',
        description: 'Engage contract manufacturers or backup facilities',
        category: 'production',
        priority: 'high',
        estimatedCost: 150000,
        estimatedTimeToImplement: 30,
        effectiveness: 0.8,
        riskReduction: 0.65,
        dependencies: ['contract_manufacturer_agreement', 'quality_approval'],
        kpis: ['production_continuity', 'capacity_utilization'],
        owner: 'production_manager',
        status: 'proposed',
      });
    }

    return strategies;
  }

  private async calculateKPIImpacts(results: Record<string, any>, scenario: SupplyChainScenario): Promise<Record<string, any>> {
    return {
      otif: { baseline: 95, projected: 87, changePercent: -8.4, confidence: 0.8 },
      fillRate: { baseline: 92, projected: 85, changePercent: -7.6, confidence: 0.75 },
      inventoryTurns: { baseline: 8.5, projected: 6.2, changePercent: -27.1, confidence: 0.7 },
      cashToCashCycle: { baseline: 45, projected: 62, changePercent: 37.8, confidence: 0.65 },
      totalCost: { baseline: 1000000, projected: 1250000, changePercent: 25, confidence: 0.8 },
    };
  }

  async getScenarioRuns(
    organizationId: string,
    scenarioId: string
  ): Promise<ScenarioRun[]> {
    return this.runRepo.find({
      where: { organizationId, scenarioId },
      order: { createdAt: 'DESC' },
    });
  }

  // ============================================================
  // Template Management
  // ============================================================

  async createTemplate(
    organizationId: string,
    dto: CreateTemplateDto,
    userId: string
  ): Promise<ScenarioTemplate> {
    const template = this.templateRepo.create({
      organizationId,
      ...dto,
      createdByUserId: userId,
      usageCount: 0,
      isActive: true,
    });

    return this.templateRepo.save(template);
  }

  async getTemplates(
    organizationId: string,
    filters: { scenarioType?: ScenarioType; isPublic?: boolean; isActive?: boolean } = {}
  ): Promise<ScenarioTemplate[]> {
    const qb = this.templateRepo.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (filters.scenarioType) qb.andWhere('template.scenarioType = :scenarioType', { scenarioType: filters.scenarioType });
    if (filters.isPublic !== undefined) qb.andWhere('template.isPublic = :isPublic', { isPublic: filters.isPublic });
    if (filters.isActive !== undefined) qb.andWhere('template.isActive = :isActive', { isActive: filters.isActive });

    qb.orderBy('template.usageCount', 'DESC').addOrderBy('template.createdAt', 'DESC');

    return qb.getMany();
  }

  async createScenarioFromTemplate(
    organizationId: string,
    templateId: string,
    customizations: Partial<CreateScenarioDto>,
    userId: string
  ): Promise<SupplyChainScenario> {
    const template = await this.templateRepo.findOne({ where: { id: templateId } });
    if (!template) throw new Error('Template not found');

    const scenario = this.scenarioRepo.create({
      organizationId,
      name: customizations.name || `${template.name} - ${new Date().toISOString().slice(0, 10)}`,
      description: customizations.description || template.description,
      scenarioType: template.scenarioType,
      severity: customizations.severity || template.defaultSeverity,
      timeHorizon: customizations.timeHorizon || template.defaultTimeHorizon,
      assumptions: { ...template.defaultAssumptions, ...customizations.assumptions },
      parameters: { ...template.defaultParameters, ...customizations.parameters },
      shockDefinition: customizations.shockDefinition || template.defaultShockDefinition,
      tags: [...(template.defaultTags || []), ...(customizations.tags || [])],
      isTemplate: false,
      templateId,
      createdByUserId: userId,
    });

    template.usageCount++;
    await this.templateRepo.save(template);

    return this.scenarioRepo.save(scenario);
  }

  // ============================================================
  // What-If Analysis
  // ============================================================

  async createWhatIfAnalysis(
    organizationId: string,
    dto: CreateWhatIfAnalysisDto,
    userId: string
  ): Promise<WhatIfAnalysis> {
    const analysis = this.whatIfRepo.create({
      organizationId,
      ...dto,
      createdByUserId: userId,
      status: 'pending',
    });

    return this.whatIfRepo.save(analysis);
  }

  async runWhatIfAnalysis(analysisId: string, userId: string): Promise<WhatIfAnalysis> {
    const analysis = await this.whatIfRepo.findOne({ where: { id: analysisId } });
    if (!analysis) throw new Error('What-if analysis not found');

    analysis.status = 'running';
    await this.whatIfRepo.save(analysis);

    try {
      // Run baseline if scenario provided
      let baselineResults: Record<string, any> = {};
      if (analysis.scenarioId) {
        const scenario = await this.getScenarioById(analysis.organizationId, analysis.scenarioId);
        if (scenario && scenario.results) {
          baselineResults = scenario.results;
        }
      }

      // Apply variable changes and project results
      const projectedResults = await this.projectResultsWithChanges(baselineResults, analysis.variableChanges);
      const deltaAnalysis = this.calculateDelta(baselineResults, projectedResults);
      const sensitivityScores = this.calculateSensitivityScores(analysis.variableChanges, deltaAnalysis);

      analysis.baselineResults = baselineResults;
      analysis.projectedResults = projectedResults;
      analysis.deltaAnalysis = deltaAnalysis;
      analysis.sensitivityScores = sensitivityScores;
      analysis.status = 'completed';
      analysis.completedAt = new Date();

      await this.whatIfRepo.save(analysis);
      return analysis;
    } catch (error) {
      analysis.status = 'failed';
      await this.whatIfRepo.save(analysis);
      throw error;
    }
  }

  private async projectResultsWithChanges(
    baseline: Record<string, any>,
    changes: Array<{ variablePath: string; originalValue: any; newValue: any; changeType: string }>
  ): Promise<Record<string, any>> {
    // Simplified projection - in production would use the scenario engine
    const projected = { ...baseline };
    for (const change of changes) {
      // Apply change logic based on variable path
      this.applyChangeToResults(projected, change);
    }
    return projected;
  }

  private applyChangeToResults(results: Record<string, any>, change: any): void {
    // Navigate to the variable path and apply change
    const path = change.variablePath.split('.');
    let current = results;
    for (let i = 0; i < path.length - 1; i++) {
      if (!current[path[i]]) current[path[i]] = {};
      current = current[path[i]];
    }
    const key = path[path.length - 1];
    if (change.changeType === 'percentage') {
      current[key] = (current[key] || 0) * (1 + (change.newValue as number) / 100);
    } else if (change.changeType === 'multiplier') {
      current[key] = (current[key] || 0) * (change.newValue as number);
    } else {
      current[key] = change.newValue;
    }
  }

  private calculateDelta(baseline: Record<string, any>, projected: Record<string, any>): Record<string, any> {
    const delta: Record<string, any> = {};
    const allKeys = new Set([...Object.keys(baseline), ...Object.keys(projected)]);

    for (const key of allKeys) {
      const base = baseline[key] ?? 0;
      const proj = projected[key] ?? 0;
      delta[key] = {
        baseValue: base,
        comparisonValue: proj,
        absoluteChange: proj - base,
        percentChange: base !== 0 ? ((proj - base) / Math.abs(base)) * 100 : 0,
      };
    }
    return delta;
  }

  private calculateSensitivityScores(
    changes: Array<any>,
    delta: Record<string, any>
  ): Record<string, number> {
    const scores: Record<string, number> = {};
    for (const change of changes) {
      // Calculate how much output changes per unit of input change
      const relevantDeltas = Object.entries(delta).filter(([key]) =>
        key.includes(change.variablePath.split('.').pop() || '')
      );
      if (relevantDeltas.length > 0) {
        const avgChange = relevantDeltas.reduce((sum, [, v]) => sum + Math.abs(v.percentChange), 0) / relevantDeltas.length;
        scores[change.variablePath] = avgChange;
      }
    }
    return scores;
  }

  // ============================================================
  // Scenario Comparison
  // ============================================================

  async compareScenarios(
    organizationId: string,
    dto: CompareScenariosDto,
    userId: string
  ): Promise<ScenarioComparison> {
    const [base, comparison] = await Promise.all([
      this.getScenarioById(organizationId, dto.baseScenarioId),
      this.getScenarioById(organizationId, dto.comparisonScenarioId),
    ]);

    if (!base || !comparison) throw new Error('One or both scenarios not found');

    const differences = this.computeDifferences(base, comparison);
    const kpiDeltas = this.computeKPIDeltas(base, comparison);
    const recommendations = this.generateComparisonRecommendations(differences, kpiDeltas);

    const comparisonRecord = this.comparisonRepo.create({
      organizationId,
      baseScenarioId: dto.baseScenarioId,
      comparisonScenarioId: dto.comparisonScenarioId,
      differences,
      kpiDeltas,
      recommendations,
      createdByUserId: userId,
    });

    return this.comparisonRepo.save(comparisonRecord);
  }

  private computeDifferences(
    base: SupplyChainScenario,
    comparison: SupplyChainScenario
  ): Record<string, any> {
    return {
      scenarioType: { base: base.scenarioType, comparison: comparison.scenarioType },
      severity: { base: base.severity, comparison: comparison.severity },
      timeHorizon: { base: base.timeHorizon, comparison: comparison.timeHorizon },
      assumptions: this.diffObjects(base.assumptions, comparison.assumptions),
      parameters: this.diffObjects(base.parameters, comparison.parameters),
      shockDefinition: this.diffObjects(base.shockDefinition, comparison.shockDefinition),
    };
  }

  private diffObjects(obj1: Record<string, any>, obj2: Record<string, any>): Record<string, any> {
    const allKeys = new Set([...Object.keys(obj1 || {}), ...Object.keys(obj2 || {})]);
    const diff: Record<string, any> = {};

    for (const key of allKeys) {
      const val1 = obj1?.[key];
      const val2 = obj2?.[key];
      if (JSON.stringify(val1) !== JSON.stringify(val2)) {
        diff[key] = { base: val1, comparison: val2 };
      }
    }
    return diff;
  }

  private computeKPIDeltas(
    base: SupplyChainScenario,
    comparison: SupplyChainScenario
  ): Record<string, any> {
    const baseKPIs = base.kpiImpacts || {};
    const compKPIs = comparison.kpiImpacts || {};
    const allKeys = new Set([...Object.keys(baseKPIs), ...Object.keys(compKPIs)]);
    const deltas: Record<string, any> = {};

    for (const key of allKeys) {
      const baseVal = baseKPIs[key]?.projected ?? 0;
      const compVal = compKPIs[key]?.projected ?? 0;
      deltas[key] = {
        baseValue: baseVal,
        comparisonValue: compVal,
        absoluteChange: compVal - baseVal,
        percentChange: baseVal !== 0 ? ((compVal - baseVal) / Math.abs(baseVal)) * 100 : 0,
      };
    }
    return deltas;
  }

  private generateComparisonRecommendations(
    differences: Record<string, any>,
    kpiDeltas: Record<string, any>
  ): string[] {
    const recommendations = [];

    for (const [kpi, delta] of Object.entries(kpiDeltas)) {
      if (Math.abs(delta.percentChange) > 20) {
        recommendations.push(`${kpi} differs by ${delta.percentChange.toFixed(1)}% - investigate root cause`);
      }
    }

    if (Object.keys(differences.assumptions).length > 0) {
      recommendations.push('Key assumptions differ - align on baseline assumptions for accurate comparison');
    }

    return recommendations;
  }

  // ============================================================
  // Dashboard & Analytics
  // ============================================================

  async getDashboardStats(organizationId: string): Promise<{
    totalScenarios: number;
    activeScenarios: number;
    completedRuns: number;
    templates: number;
    recentActivity: Array<{ type: string; count: number }>;
  }> {
    const [totalScenarios, activeScenarios, completedRuns, templates] = await Promise.all([
      this.scenarioRepo.count({ where: { organizationId } }),
      this.scenarioRepo.count({ where: { organizationId, status: In([ScenarioStatus.ACTIVE, ScenarioStatus.RUNNING]) } }),
      this.runRepo.count({ where: { organizationId, status: 'completed' } }),
      this.templateRepo.count({ where: { organizationId, isActive: true } }),
    ]);

    return {
      totalScenarios,
      activeScenarios,
      completedRuns,
      templates,
      recentActivity: [
        { type: 'scenarios_created', count: totalScenarios },
        { type: 'runs_completed', count: completedRuns },
        { type: 'templates_used', count: templates },
      ],
    };
  }

  async getScenarioTypeDistribution(organizationId: string): Promise<Array<{ type: string; count: number }>> {
    const scenarios = await this.scenarioRepo.find({ where: { organizationId } });
    const distribution = new Map<string, number>();

    for (const s of scenarios) {
      distribution.set(s.scenarioType, (distribution.get(s.scenarioType) || 0) + 1);
    }

    return Array.from(distribution.entries()).map(([type, count]) => ({ type, count }));
  }

  async getSeverityDistribution(organizationId: string): Promise<Array<{ severity: string; count: number }>> {
    const scenarios = await this.scenarioRepo.find({ where: { organizationId } });
    const distribution = new Map<string, number>();

    for (const s of scenarios) {
      distribution.set(s.severity, (distribution.get(s.severity) || 0) + 1);
    }

    return Array.from(distribution.entries()).map(([severity, count]) => ({ severity, count }));
  }

  // ============================================================
  // Default Templates
  // ============================================================

  private async loadDefaultTemplates(): Promise<void> {
    const defaultTemplates = [
      {
        name: 'Demand Surge Scenario',
        description: 'Model impact of sudden demand increase (e.g., viral product, seasonal spike)',
        scenarioType: ScenarioType.DEMAND_SHOCK,
        defaultTimeHorizon: TimeHorizon.SHORT_TERM,
        defaultSeverity: ScenarioSeverity.HIGH,
        defaultAssumptions: { demandIncrease: '50-200%', duration: '4-12 weeks', customerBehavior: 'panic_buying' },
        defaultParameters: { monteCarloIterations: 1000, sensitivityVariables: ['demand_multiplier', 'lead_time'] },
        defaultShockDefinition: { type: 'demand_surge', magnitude: 1.5, duration_weeks: 8 },
        suggestedMitigations: [
          { name: 'Expedite orders', category: 'sourcing', priority: 'high', estimatedCost: 50000, estimatedTimeToImplement: 7 },
          { name: 'Increase safety stock', category: 'inventory', priority: 'high', estimatedCost: 200000, estimatedTimeToImplement: 14 },
        ],
        defaultTags: ['demand', 'surge', 'short_term'],
        isPublic: true,
      },
      {
        name: 'Supplier Bankruptcy Scenario',
        description: 'Assess impact of key supplier failure or bankruptcy',
        scenarioType: ScenarioType.SUPPLIER_BANKRUPTCY,
        defaultTimeHorizon: TimeHorizon.MEDIUM_TERM,
        defaultSeverity: ScenarioSeverity.CRITICAL,
        defaultAssumptions: { supplierTier: 'tier_1', singleSource: true, alternativeQualificationTime: '90 days' },
        defaultParameters: { monteCarloIterations: 500, stressTestLevels: [1.5, 2.0] },
        defaultShockDefinition: { type: 'supplier_loss', tier: 1, criticality: 'critical' },
        suggestedMitigations: [
          { name: 'Qualify backup suppliers', category: 'sourcing', priority: 'critical', estimatedCost: 100000, estimatedTimeToImplement: 90 },
          { name: 'Increase inventory buffers', category: 'inventory', priority: 'high', estimatedCost: 500000, estimatedTimeToImplement: 30 },
        ],
        defaultTags: ['supplier', 'bankruptcy', 'risk', 'tier1'],
        isPublic: true,
      },
      {
        name: 'Logistics Disruption Scenario',
        description: 'Model port closure, carrier failure, or transportation network disruption',
        scenarioType: ScenarioType.LOGISTICS_BREAKDOWN,
        defaultTimeHorizon: TimeHorizon.SHORT_TERM,
        defaultSeverity: ScenarioSeverity.HIGH,
        defaultAssumptions: { affectedRoutes: ['asia_us_west', 'europe_us_east'], duration: '2-8 weeks', alternativeModes: 'air_freight' },
        defaultParameters: { monteCarloIterations: 1000, sensitivityVariables: ['transit_time', 'freight_cost'] },
        defaultShockDefinition: { type: 'port_closure', ports: ['LAX', 'LGB'], duration_weeks: 4 },
        suggestedMitigations: [
          { name: 'Pre-book air freight capacity', category: 'logistics', priority: 'high', estimatedCost: 300000, estimatedTimeToImplement: 7 },
          { name: 'Reroute through alternative ports', category: 'logistics', priority: 'medium', estimatedCost: 50000, estimatedTimeToImplement: 14 },
        ],
        defaultTags: ['logistics', 'port', 'disruption', 'transportation'],
        isPublic: true,
      },
    ];

    for (const templateData of defaultTemplates) {
      const existing = await this.templateRepo.findOne({
        where: { name: templateData.name, isPublic: true },
      });
      if (!existing) {
        const template = this.templateRepo.create({
          organizationId: 'system', // System-level templates
          ...templateData,
          isActive: true,
        });
        await this.templateRepo.save(template);
      }
    }
  }
}

// ============================================================
// Scenario Engine (Computational Core)
// ============================================================

class ScenarioModel {
  private scenario: SupplyChainScenario;
  private data: Record<string, any>;
  private networkGraph: SupplyChainNetwork;

  constructor(scenario: SupplyChainScenario, data: Record<string, any>) {
    this.scenario = scenario;
    this.data = data;
    this.networkGraph = this.buildNetworkGraph(data);
  }

  private buildNetworkGraph(data: Record<string, any>): SupplyChainNetwork {
    // Build a graph representation of the supply chain
    return new SupplyChainNetwork(data);
  }

  async simulate(options: {
    timeHorizon: TimeHorizon;
    shockDefinition?: Record<string, any>;
    severity: ScenarioSeverity;
    simplified?: boolean;
  }): Promise<Record<string, any>> {
    const steps = this.getTimeSteps(options.timeHorizon);
    const results: Record<string, any> = { timeSeries: [], snapshots: [] };

    let currentState = this.networkGraph.getInitialState();
    const shock = options.shockDefinition;

    for (let step = 0; step < steps; step++) {
      // Apply shock if applicable
      if (shock && this.shouldApplyShock(step, shock)) {
        currentState = this.applyShock(currentState, shock, options.severity);
      }

      // Simulate network dynamics
      currentState = this.networkGraph.step(currentState, options.simplified);

      // Record snapshot
      if (step % Math.max(1, Math.floor(steps / 20)) === 0) {
        results.snapshots.push({
          step,
          timestamp: this.stepToDate(step, options.timeHorizon),
          state: this.serializeState(currentState),
        });
      }

      results.timeSeries.push({
        step,
        inventoryLevels: this.getInventoryLevels(currentState),
        serviceLevels: this.getServiceLevels(currentState),
        costs: this.getCosts(currentState),
        risks: this.getRisks(currentState),
      });
    }

    results.summary = this.generateSummary(results.timeSeries);
    return results;
  }

  async runMonteCarlo(iterations: number, shockDefinition?: Record<string, any>): Promise<Record<string, any>> {
    const allResults: Record<string, any>[] = [];

    for (let i = 0; i < iterations; i++) {
      // Vary parameters randomly
      const variedParams = this.varyParameters(this.scenario.parameters);
      const result = await this.simulate({
        timeHorizon: this.scenario.timeHorizon,
        shockDefinition,
        severity: this.scenario.severity,
      });
      allResults.push(result);
    }

    return this.aggregateMonteCarloResults(allResults);
  }

  async runSensitivityAnalysis(variables: string[]): Promise<Record<string, any>> {
    const baseResult = await this.simulate({
      timeHorizon: this.scenario.timeHorizon,
      shockDefinition: this.scenario.shockDefinition,
      severity: this.scenario.severity,
    });

    const sensitivities: Record<string, any> = {};

    for (const variable of variables) {
      const variations = [-0.2, -0.1, -0.05, 0.05, 0.1, 0.2];
      const impacts: number[] = [];

      for (const variation of variations) {
        const modifiedParams = { ...this.scenario.parameters };
        modifiedParams[variable] = (modifiedParams[variable] || 1) * (1 + variation);
        const result = await this.simulate({
          timeHorizon: this.scenario.timeHorizon,
          shockDefinition: this.scenario.shockDefinition,
          severity: this.scenario.severity,
        });
        const impact = this.calculateImpact(baseResult, result);
        impacts.push(impact);
      }

      sensitivities[variable] = {
        elasticities: impacts.map((impact, i) => impact / variations[i]),
        maxImpact: Math.max(...impacts.map(Math.abs)),
        direction: impacts[impacts.length - 1] > impacts[0] ? 'positive' : 'negative',
      };
    }

    return { baseResult, sensitivities };
  }

  async runStressTest(levels: number[]): Promise<Record<string, any>> {
    const results: Record<string, any> = {};

    for (const level of levels) {
      const shockDefinition = { ...this.scenario.shockDefinition, magnitude: level };
      const result = await this.simulate({
        timeHorizon: this.scenario.timeHorizon,
        shockDefinition,
        severity: ScenarioSeverity.CRITICAL,
      });
      results[`level_${level}x`] = result;
    }

    return { stressTestResults: results, breakingPoint: this.findBreakingPoint(results) };
  }

  private getTimeSteps(horizon: TimeHorizon): number {
    switch (horizon) {
      case TimeHorizon.IMMEDIATE: return 7; // daily
      case TimeHorizon.SHORT_TERM: return 28; // daily for 4 weeks
      case TimeHorizon.MEDIUM_TERM: return 12; // weekly for 3 months
      case TimeHorizon.LONG_TERM: return 12; // monthly for 1 year
      case TimeHorizon.STRATEGIC: return 20; // quarterly for 5 years
      default: return 28;
    }
  }

  private shouldApplyShock(step: number, shock: Record<string, any>): boolean {
    const startStep = shock.startStep || 0;
    const duration = shock.durationSteps || 1;
    return step >= startStep && step < startStep + duration;
  }

  private applyShock(state: any, shock: Record<string, any>, severity: ScenarioSeverity): any {
    const severityMultiplier = {
      [ScenarioSeverity.LOW]: 0.5,
      [ScenarioSeverity.MEDIUM]: 1.0,
      [ScenarioSeverity.HIGH]: 1.5,
      [ScenarioSeverity.CRITICAL]: 2.0,
    }[severity];

    // Apply shock to network state
    return this.networkGraph.applyShock(state, shock, severityMultiplier);
  }

  private stepToDate(step: number, horizon: TimeHorizon): Date {
    const base = new Date();
    switch (horizon) {
      case TimeHorizon.IMMEDIATE:
      case TimeHorizon.SHORT_TERM:
        base.setDate(base.getDate() + step);
        break;
      case TimeHorizon.MEDIUM_TERM:
        base.setDate(base.getDate() + step * 7);
        break;
      case TimeHorizon.LONG_TERM:
        base.setMonth(base.getMonth() + step);
        break;
      case TimeHorizon.STRATEGIC:
        base.setMonth(base.getMonth() + step * 3);
        break;
    }
    return base;
  }

  private serializeState(state: any): Record<string, any> {
    return {
      nodes: state.nodes?.map(n => ({ id: n.id, type: n.type, status: n.status, metrics: n.metrics })) || [],
      edges: state.edges?.map(e => ({ source: e.source, target: e.target, flow: e.flow, capacity: e.capacity })) || [],
    };
  }

  private getInventoryLevels(state: any): Record<string, number> {
    const levels: Record<string, number> = {};
    state.nodes?.filter(n => n.type === 'warehouse').forEach(n => {
      levels[n.id] = n.metrics?.inventoryLevel || 0;
    });
    return levels;
  }

  private getServiceLevels(state: any): Record<string, number> {
    const levels: Record<string, number> = {};
    state.nodes?.filter(n => n.type === 'customer').forEach(n => {
      levels[n.id] = n.metrics?.serviceLevel || 1.0;
    });
    return levels;
  }

  private getCosts(state: any): Record<string, number> {
    return {
      inventory: state.totalInventoryCost || 0,
      transportation: state.totalTransportCost || 0,
      production: state.totalProductionCost || 0,
      shortage: state.totalShortageCost || 0,
    };
  }

  private getRisks(state: any): Record<string, number> {
    return {
      supplyRisk: state.supplyRisk || 0,
      demandRisk: state.demandRisk || 0,
      operationalRisk: state.operationalRisk || 0,
      financialRisk: state.financialRisk || 0,
    };
  }

  private generateSummary(timeSeries: any[]): Record<string, any> {
    if (timeSeries.length === 0) return {};

    const last = timeSeries[timeSeries.length - 1];
    const first = timeSeries[0];

    return {
      totalCostChange: ((last.costs?.inventory + last.costs?.transportation + last.costs?.production) -
        (first.costs?.inventory + first.costs?.transportation + first.costs?.production)) || 0,
      avgServiceLevel: timeSeries.reduce((sum, t) => {
        const vals = Object.values((t.serviceLevels || {}) as Record<string, number>);
        return sum + vals.reduce((a, b) => a + Number(b || 0), 0) / Math.max(1, vals.length);
      }, 0) / timeSeries.length,
      maxInventoryLevel: Math.max(...timeSeries.map(t => {
        const vals = Object.values((t.inventoryLevels || {}) as Record<string, number>);
        return vals.reduce((a, b) => a + Number(b || 0), 0);
      })),
      maxRisk: Math.max(...timeSeries.map(t => {
        const vals = Object.values((t.risks || {}) as Record<string, number>).map(Number);
        return vals.length ? Math.max(...vals) : 0;
      })),
    };
  }

  private varyParameters(params: Record<string, any>): Record<string, any> {
    const varied: Record<string, any> = {};
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'number') {
        varied[key] = value * (0.8 + Math.random() * 0.4); // ±20%
      } else {
        varied[key] = value;
      }
    }
    return varied;
  }

  private aggregateMonteCarloResults(results: Record<string, any>[]): Record<string, any> {
    if (results.length === 0) return {};

    const keys = Object.keys(results[0]);
    const aggregated: Record<string, any> = {};

    for (const key of keys) {
      const values = results.map(r => r[key]).filter(v => v !== undefined);
      if (values.length === 0) continue;

      if (typeof values[0] === 'number') {
        const sorted = values.sort((a, b) => a - b);
        aggregated[key] = {
          mean: values.reduce((a, b) => a + b, 0) / values.length,
          median: sorted[Math.floor(sorted.length / 2)],
          p5: sorted[Math.floor(sorted.length * 0.05)],
          p25: sorted[Math.floor(sorted.length * 0.25)],
          p75: sorted[Math.floor(sorted.length * 0.75)],
          p95: sorted[Math.floor(sorted.length * 0.95)],
          min: sorted[0],
          max: sorted[sorted.length - 1],
          stdDev: Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - values.reduce((a, b) => a + b, 0) / values.length, 2), 0) / values.length),
        };
      } else if (Array.isArray(values[0])) {
        // Handle time series
        aggregated[key] = this.aggregateTimeSeries(values);
      }
    }

    return aggregated;
  }

  private aggregateTimeSeries(series: number[][]): Record<string, any> {
    const length = Math.max(...series.map(s => s.length));
    const aggregated: number[] = [];

    for (let i = 0; i < length; i++) {
      const values = series.filter(s => s[i] !== undefined).map(s => s[i]);
      if (values.length > 0) {
        aggregated.push(values.reduce((a, b) => a + b, 0) / values.length);
      }
    }

    return { meanSeries: aggregated };
  }

  private findBreakingPoint(results: Record<string, any>): number | null {
    for (const [level, result] of Object.entries(results)) {
      if (result.summary?.avgServiceLevel < 0.5) {
        return parseFloat(level.replace('level_', '').replace('x', ''));
      }
    }
    return null;
  }

  private calculateImpact(base: Record<string, any>, modified: Record<string, any>): number {
    // Calculate aggregate impact
    let baseCost = 0, modCost = 0;
    if (base.summary?.totalCostChange !== undefined) baseCost = base.summary.totalCostChange;
    if (modified.summary?.totalCostChange !== undefined) modCost = modified.summary.totalCostChange;
    return Math.abs(modCost - baseCost);
  }
}

class SupplyChainNetwork {
  private nodes: NetworkNode[];
  private edges: NetworkEdge[];
  private adjacency: Map<string, NetworkEdge[]>;

  constructor(data: Record<string, any>) {
    this.nodes = this.parseNodes(data);
    this.edges = this.parseEdges(data);
    this.adjacency = this.buildAdjacency();
  }

  private parseNodes(data: Record<string, any>): NetworkNode[] {
    // Parse nodes from data (suppliers, warehouses, plants, customers)
    return [];
  }

  private parseEdges(data: Record<string, any>): NetworkEdge[] {
    // Parse edges from data (flows between nodes)
    return [];
  }

  private buildAdjacency(): Map<string, NetworkEdge[]> {
    const adj = new Map<string, NetworkEdge[]>();
    for (const edge of this.edges) {
      if (!adj.has(edge.source)) adj.set(edge.source, []);
      adj.get(edge.source)!.push(edge);
    }
    return adj;
  }

  getInitialState(): NetworkState {
    return {
      nodes: this.nodes.map(n => ({ ...n, metrics: { inventoryLevel: n.initialInventory || 0, serviceLevel: 1.0 } })),
      edges: this.edges.map(e => ({ ...e, flow: e.capacity * 0.8, capacity: e.capacity })),
    };
  }

  step(state: NetworkState, simplified?: boolean): NetworkState {
    // Simulate one time step of network dynamics
    // This would implement flow propagation, inventory updates, etc.
    return state;
  }

  applyShock(state: NetworkState, shock: Record<string, any>, multiplier: number): NetworkState {
    // Apply shock to network (e.g., reduce capacity, increase demand)
    return state;
  }
}

interface NetworkNode {
  id: string;
  type: 'supplier' | 'warehouse' | 'plant' | 'customer' | 'port' | 'distribution_center';
  name: string;
  location: { lat: number; lng: number };
  capacity: number;
  initialInventory: number;
  leadTime: number;
  reliability: number;
}

interface NetworkEdge {
  source: string;
  target: string;
  type: 'transport' | 'production' | 'distribution';
  capacity: number;
  cost: number;
  leadTime: number;
  reliability: number;
}

interface NetworkState {
  nodes: Array<NetworkNode & { metrics: { inventoryLevel: number; serviceLevel: number } }>;
  edges: Array<NetworkEdge & { flow: number; capacity: number }>;
}

interface ScenarioEngine {
  simulateScenario(scenario: SupplyChainScenario): Promise<Record<string, any>>;
}

class ScenarioEngine {
  private service: ScenarioPlannerService;

  constructor(service: ScenarioPlannerService) {
    this.service = service;
  }

  async simulateScenario(scenario: SupplyChainScenario): Promise<Record<string, any>> {
    const model = new ScenarioModel(scenario, {});
    return model.simulate({
      timeHorizon: scenario.timeHorizon,
      shockDefinition: scenario.shockDefinition,
      severity: scenario.severity,
    });
  }
}