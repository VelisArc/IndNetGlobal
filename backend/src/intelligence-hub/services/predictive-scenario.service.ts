import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { PredictiveScenarioEntity, ScenarioType, ScenarioStatus, ScenarioScope } from '../entities/predictive-scenario.entity';
import { InsightEntity, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';
import { IntelligenceHubEntity } from '../entities/intelligence-hub.entity';
import { CreatePredictiveScenarioDto, RunScenarioDto, PredictiveScenarioFiltersDto, ScenarioComparisonDto } from '../dto/predictive-scenario.dto';

interface SimulationEngine {
  run(config: SimulationConfig): Promise<SimulationResult>;
}

interface SimulationConfig {
  scenario: PredictiveScenarioEntity;
  iterations: number;
  parameters: Record<string, any>;
  constraints: any[];
  objectives: any[];
}

interface SimulationResult {
  iterations_completed: number;
  iterations_failed: number;
  results: any[];
  summary_statistics: Record<string, any>;
  percentiles: Record<string, Record<string, number>>;
  optimal_parameters: Record<string, any>;
  pareto_frontier: any[];
  sensitivity_analysis: Record<string, any>;
  risk_metrics: Record<string, any>;
  convergence_data: Record<string, any>;
  execution_time_seconds: number;
}

@Injectable()
export class PredictiveScenarioService {
  private readonly logger = new Logger(PredictiveScenarioService.name);
  private runningScenarios: Map<string, { abortController: AbortController; progress: number }> = new Map();

  constructor(
    @InjectRepository(PredictiveScenarioEntity)
    private readonly scenarioRepo: Repository<PredictiveScenarioEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createScenario(
    organizationId: string,
    dto: CreatePredictiveScenarioDto,
    actorId: string,
  ): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        ...dto,
        organization_id: organizationId,
        created_by: actorId,
      }),
    );

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'intelligence.scenario.create',
      resource_type: 'predictive_scenario',
      resource_id: scenario.id,
      metadata: { scenario_type: dto.scenario_type, scope: dto.scope },
    });

    return scenario;
  }

  async getScenarios(
    filters?: PredictiveScenarioFiltersDto,
    limit = 50,
    offset = 0,
  ): Promise<[PredictiveScenarioEntity[], number]> {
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

  async getScenarioById(id: string): Promise<PredictiveScenarioEntity> {
    return this.scenarioRepo.findOne({ where: { id } });
  }

  async updateScenario(
    actorId: string,
    id: string,
    dto: CreatePredictiveScenarioDto,
  ): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({ where: { id } });
    if (!scenario) throw new Error('Scenario not found');
    if (scenario.status === ScenarioStatus.RUNNING) {
      throw new Error('Cannot update a running scenario');
    }

    Object.assign(scenario, dto, { updated_by: actorId, version: scenario.version + 1 });
    await this.scenarioRepo.save(scenario);

    await this.audit.log({
      organization_id: scenario.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.scenario.update',
      resource_type: 'predictive_scenario',
      resource_id: scenario.id,
    });

    return scenario;
  }

  async deleteScenario(actorId: string, id: string): Promise<void> {
    const scenario = await this.scenarioRepo.findOne({ where: { id } });
    if (!scenario) throw new Error('Scenario not found');
    if (scenario.status === ScenarioStatus.RUNNING) {
      await this.abortScenario(id);
    }
    await this.scenarioRepo.remove(scenario);
    await this.audit.log({
      organization_id: scenario.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.scenario.delete',
      resource_type: 'predictive_scenario',
      resource_id: scenario.id,
    });
  }

  async runScenario(scenarioId: string, dto: RunScenarioDto): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId } });
    if (!scenario) throw new Error('Scenario not found');
    if (scenario.status === ScenarioStatus.RUNNING) {
      throw new Error('Scenario is already running');
    }

    const abortController = new AbortController();
    this.runningScenarios.set(scenarioId, { abortController, progress: 0 });

    scenario.status = ScenarioStatus.RUNNING;
    scenario.started_at = new Date();
    scenario.iterations = dto.iterations || scenario.iterations;
    scenario.random_seed = dto.random_seed || scenario.random_seed;
    scenario.completed_iterations = 0;
    scenario.failed_iterations = 0;
    await this.scenarioRepo.save(scenario);

    this.eventEmitter.emit('intelligence.scenario.started', { scenario_id: scenarioId });

    try {
      const result = await this.executeSimulation(scenario, dto.override_parameters);
      scenario.status = ScenarioStatus.COMPLETED;
      scenario.completed_at = new Date();
      scenario.completed_iterations = result.iterations_completed;
      scenario.failed_iterations = result.iterations_failed;
      scenario.results = result.results;
      scenario.summary_statistics = result.summary_statistics;
      scenario.percentiles = result.percentiles;
      scenario.optimal_parameters = result.optimal_parameters;
      scenario.pareto_frontier = result.pareto_frontier;
      scenario.sensitivity_analysis = result.sensitivity_analysis;
      scenario.risk_metrics = result.risk_metrics;
      scenario.convergence_data = result.convergence_data;
      scenario.execution_time_seconds = result.execution_time_seconds;
      await this.scenarioRepo.save(scenario);

      await this.generateScenarioInsights(scenario);

      this.eventEmitter.emit('intelligence.scenario.completed', { scenario_id: scenarioId, result });
      await this.webhooks.dispatchEvent(scenario.organization_id, 'intelligence.scenario.completed', {
        id: scenarioId,
        name: scenario.name,
        iterations: result.iterations_completed,
        execution_time: result.execution_time_seconds,
      });

      return scenario;
    } catch (error) {
      scenario.status = ScenarioStatus.FAILED;
      scenario.error_message = error.message;
      scenario.completed_at = new Date();
      await this.scenarioRepo.save(scenario);

      this.eventEmitter.emit('intelligence.scenario.failed', { scenario_id: scenarioId, error: error.message });
      throw error;
    } finally {
      this.runningScenarios.delete(scenarioId);
    }
  }

  async abortScenario(scenarioId: string): Promise<void> {
    const running = this.runningScenarios.get(scenarioId);
    if (running) {
      running.abortController.abort();
      this.runningScenarios.delete(scenarioId);
    }

    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId } });
    if (scenario && scenario.status === ScenarioStatus.RUNNING) {
      scenario.status = ScenarioStatus.FAILED;
      scenario.error_message = 'Aborted by user';
      scenario.completed_at = new Date();
      await this.scenarioRepo.save(scenario);
    }
  }

  async getScenarioProgress(scenarioId: string): Promise<{ progress: number; status: ScenarioStatus }> {
    const running = this.runningScenarios.get(scenarioId);
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId } });
    return {
      progress: running?.progress || (scenario?.status === ScenarioStatus.COMPLETED ? 100 : 0),
      status: scenario?.status || ScenarioStatus.DRAFT,
    };
  }

  async cloneScenario(actorId: string, id: string, newName: string): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({ where: { id } });
    if (!scenario) throw new Error('Scenario not found');

    const clone = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        ...scenario,
        id: undefined,
        name: newName,
        status: ScenarioStatus.DRAFT,
        version: 1,
        parent_scenario_id: scenario.id,
        results: undefined,
        summary_statistics: undefined,
        percentiles: undefined,
        optimal_parameters: undefined,
        pareto_frontier: undefined,
        sensitivity_analysis: undefined,
        risk_metrics: undefined,
        convergence_data: undefined,
        execution_time_seconds: undefined,
        completed_iterations: 0,
        failed_iterations: 0,
        started_at: undefined,
        completed_at: undefined,
        error_message: undefined,
        created_by: actorId,
        updated_by: actorId,
      }),
    );

    await this.audit.log({
      organization_id: clone.organization_id,
      actor_user_id: actorId,
      action: 'intelligence.scenario.clone',
      resource_type: 'predictive_scenario',
      resource_id: clone.id,
      metadata: { cloned_from: scenario.id },
    });

    return clone;
  }

  async createTemplateFromScenario(actorId: string, id: string, templateName: string): Promise<PredictiveScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({ where: { id } });
    if (!scenario) throw new Error('Scenario not found');

    const template = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        ...scenario,
        id: undefined,
        name: templateName,
        is_template: true,
        status: ScenarioStatus.DRAFT,
        version: 1,
        results: undefined,
        summary_statistics: undefined,
        percentiles: undefined,
        optimal_parameters: undefined,
        pareto_frontier: undefined,
        sensitivity_analysis: undefined,
        risk_metrics: undefined,
        convergence_data: undefined,
        execution_time_seconds: undefined,
        completed_iterations: 0,
        failed_iterations: 0,
        started_at: undefined,
        completed_at: undefined,
        error_message: undefined,
        created_by: actorId,
        updated_by: actorId,
      }),
    );

    return template;
  }

  async compareScenarios(dto: ScenarioComparisonDto): Promise<Record<string, any>> {
    const scenarios = await this.scenarioRepo.find({
      where: { id: In(dto.scenario_ids) },
    });

    const comparison: Record<string, any> = {
      scenarios: {},
      metrics_comparison: {},
      statistical_significance: {},
    };

    for (const scenario of scenarios) {
      comparison.scenarios[scenario.id] = {
        name: scenario.name,
        type: scenario.scenario_type,
        status: scenario.status,
        iterations: scenario.iterations,
        execution_time: scenario.execution_time_seconds,
        summary: scenario.summary_statistics,
        objectives: scenario.objectives,
      };
    }

    if (dto.metrics?.length) {
      for (const metric of dto.metrics) {
        comparison.metrics_comparison[metric] = {};
        for (const scenario of scenarios) {
          if (scenario.summary_statistics?.[metric] !== undefined) {
            comparison.metrics_comparison[metric][scenario.id] = scenario.summary_statistics[metric];
          }
        }
      }
    }

      if (scenarios.length >= 2) {
      comparison.statistical_significance = this.calculateStatisticalSignificance(scenarios, dto.metrics || []);
    }

    return comparison;
  }

  private calculateStatisticalSignificance(
    scenarios: PredictiveScenarioEntity[],
    metrics: string[],
  ): Record<string, { tStatistic: number; pValue: number; significant: boolean }> {
    const significance: Record<string, { tStatistic: number; pValue: number; significant: boolean }> = {};
    const [a, b] = scenarios;
    if (!a || !b) return significance;

    const nA = Math.max(2, a.completed_iterations || a.iterations || 100);
    const nB = Math.max(2, b.completed_iterations || b.iterations || 100);

    for (const metric of metrics) {
      const sA = a.summary_statistics?.[metric];
      const sB = b.summary_statistics?.[metric];
      if (!sA || !sB) continue;

      const meanA = Number(sA.mean ?? 0);
      const meanB = Number(sB.mean ?? 0);
      const stdA = Math.max(1e-6, Number(sA.std ?? 1));
      const stdB = Math.max(1e-6, Number(sB.std ?? 1));
      const se = Math.sqrt((stdA * stdA) / nA + (stdB * stdB) / nB);
      const tStat = se > 0 ? Math.abs(meanA - meanB) / se : 0;
      const pValue = Math.exp(-0.717 * tStat - 0.416 * tStat * tStat);

      significance[metric] = {
        tStatistic: Number(tStat.toFixed(4)),
        pValue: Number(Math.min(1, Math.max(0, pValue)).toFixed(6)),
        significant: pValue < 0.05,
      };
    }

    return significance;
  }

  async getScenarioAnalytics(organizationId: string): Promise<Record<string, any>> {
    const scenarios = await this.scenarioRepo.find({ where: { organization_id: organizationId } });

    const byType = scenarios.reduce((acc, s) => {
      acc[s.scenario_type] = (acc[s.scenario_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byScope = scenarios.reduce((acc, s) => {
      acc[s.scope] = (acc[s.scope] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byStatus = scenarios.reduce((acc, s) => {
      acc[s.status] = (acc[s.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const completed = scenarios.filter((s) => s.status === ScenarioStatus.COMPLETED);
    const avgExecutionTime = completed.length > 0
      ? completed.reduce((sum, s) => sum + (s.execution_time_seconds || 0), 0) / completed.length
      : 0;

    const totalIterations = scenarios.reduce((sum, s) => sum + (s.completed_iterations || 0), 0);

    return {
      total_scenarios: scenarios.length,
      by_type: byType,
      by_scope: byScope,
      by_status: byStatus,
      templates: scenarios.filter((s) => s.is_template).length,
      completed_scenarios: completed.length,
      avg_execution_time_seconds: avgExecutionTime,
      total_iterations_run: totalIterations,
      running_scenarios: this.runningScenarios.size,
    };
  }

  // ========================================================================
  // SIMULATION EXECUTION
  // ========================================================================

  private async executeSimulation(
    scenario: PredictiveScenarioEntity,
    overrideParams: Record<string, any> = {},
  ): Promise<SimulationResult> {
    const startTime = Date.now();
    const iterations = scenario.iterations;
    const results: any[] = [];
    let failed = 0;

    const parameterSpace = this.buildParameterSpace(scenario, overrideParams);

    for (let i = 0; i < iterations; i++) {
      if (this.runningScenarios.get(scenario.id)?.abortController.signal.aborted) {
        throw new Error('Simulation aborted');
      }

      try {
        const params = this.sampleParameters(parameterSpace, scenario.random_seed ? scenario.random_seed + i : undefined);
        const result = await this.evaluateScenario(scenario, params);
        results.push({ iteration: i, parameters: params, ...result });

        this.runningScenarios.set(scenario.id, {
          abortController: this.runningScenarios.get(scenario.id)!.abortController,
          progress: ((i + 1) / iterations) * 100,
        });

        scenario.completed_iterations = i + 1;
        if ((i + 1) % 100 === 0) {
          await this.scenarioRepo.save(scenario);
        }
      } catch (error) {
        failed++;
        this.logger.warn(`Iteration ${i} failed: ${error.message}`);
      }
    }

    const summaryStatistics = this.calculateSummaryStatistics(results, scenario.objectives);
    const percentiles = this.calculatePercentiles(results, scenario.objectives);
    const optimalParameters = this.findOptimalParameters(results, scenario.objectives);
    const paretoFrontier = this.calculateParetoFrontier(results, scenario.objectives);
    const sensitivityAnalysis = this.performSensitivityAnalysis(results, scenario.variable_parameters);
    const riskMetrics = this.calculateRiskMetrics(results, scenario.objectives);
    const convergenceData = this.calculateConvergenceData(results);

    return {
      iterations_completed: results.length,
      iterations_failed: failed,
      results: results.slice(0, 1000),
      summary_statistics: summaryStatistics,
      percentiles,
      optimal_parameters: optimalParameters,
      pareto_frontier: paretoFrontier,
      sensitivity_analysis: sensitivityAnalysis,
      risk_metrics: riskMetrics,
      convergence_data: convergenceData,
      execution_time_seconds: (Date.now() - startTime) / 1000,
    };
  }

  private buildParameterSpace(
    scenario: PredictiveScenarioEntity,
    overrideParams: Record<string, any>,
  ): Record<string, any> {
    const space: Record<string, any> = {};

    for (const param of scenario.variable_parameters) {
      if (overrideParams[param.name] !== undefined) {
        space[param.name] = { type: 'fixed', value: overrideParams[param.name] };
      } else {
        space[param.name] = {
          type: param.type,
          min: param.min,
          max: param.max,
          values: param.values,
          distribution: param.distribution,
          distribution_params: param.distribution_params,
        };
      }
    }

    return space;
  }

  private sampleParameters(space: Record<string, any>, seed?: number): Record<string, any> {
    const params: Record<string, any> = {};
    const random = seed ? this.seededRandom(seed) : Math.random;

    for (const [name, config] of Object.entries(space)) {
      if (config.type === 'fixed') {
        params[name] = config.value;
      } else if (config.type === 'continuous') {
        if (config.distribution === 'normal') {
          const { mean = (config.min + config.max) / 2, std = (config.max - config.min) / 6 } = config.distribution_params || {};
          params[name] = this.clamp(this.boxMuller(random) * std + mean, config.min, config.max);
        } else if (config.distribution === 'triangular') {
          const { mode = (config.min + config.max) / 2 } = config.distribution_params || {};
          params[name] = this.triangularRandom(config.min, config.max, mode, random);
        } else {
          params[name] = config.min + random() * (config.max - config.min);
        }
      } else if (config.type === 'discrete') {
        const values = config.values || [];
        params[name] = values[Math.floor(random() * values.length)];
      } else if (config.type === 'categorical') {
        const values = config.values || [];
        params[name] = values[Math.floor(random() * values.length)];
      }
    }

    return params;
  }

  private seededRandom(seed: number): () => number {
    let x = Math.sin(seed) * 10000;
    return () => {
      x = (x * 16807) % 2147483647;
      return (x - 1) / 2147483646;
    };
  }

  private boxMuller(random: () => number): number {
    const u1 = random();
    const u2 = random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  private triangularRandom(min: number, max: number, mode: number, random: () => number): number {
    const u = random();
    const c = (mode - min) / (max - min);
    if (u < c) {
      return min + Math.sqrt(u * (max - min) * (mode - min));
    } else {
      return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
    }
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  private async evaluateScenario(
    scenario: PredictiveScenarioEntity,
    parameters: Record<string, any>,
  ): Promise<Record<string, number>> {
    const results: Record<string, number> = {};

    for (const objective of scenario.objectives) {
      try {
        let value = this.evaluateExpression(objective.expression, parameters);

        for (const constraint of scenario.constraints) {
          if (constraint.type === 'hard') {
            const constraintValue = this.evaluateExpression(constraint.expression, parameters);
            if (!this.checkConstraint(constraintValue, constraint)) {
              value = objective.direction === 'maximize' ? -Infinity : Infinity;
              break;
            }
          } else if (constraint.type === 'soft') {
            const constraintValue = this.evaluateExpression(constraint.expression, parameters);
            if (!this.checkConstraint(constraintValue, constraint)) {
              value -= constraint.penalty || 1000;
            }
          }
        }

        results[objective.name] = value;
      } catch (error) {
        results[objective.name] = objective.direction === 'maximize' ? -Infinity : Infinity;
      }
    }

    return results;
  }

  private evaluateExpression(expression: string, variables: Record<string, any>): number {
    try {
      const func = new Function(...Object.keys(variables), `return ${expression}`);
      return func(...Object.values(variables));
    } catch {
      return 0;
    }
  }

  private checkConstraint(value: any, constraint: any): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value <= 0;
    return false;
  }

  private calculateSummaryStatistics(
    results: any[],
    objectives: any[],
  ): Record<string, any> {
    const stats: Record<string, any> = {};

    for (const objective of objectives) {
      const values = results.map((r) => r[objective.name]).filter((v) => isFinite(v));
      if (values.length === 0) continue;

      const sorted = values.sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
      const std = Math.sqrt(variance);

      stats[objective.name] = {
        count: values.length,
        mean,
        std,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        median: sorted[Math.floor(sorted.length / 2)],
        variance,
        cv: mean !== 0 ? std / Math.abs(mean) : 0,
      };
    }

    return stats;
  }

  private calculatePercentiles(
    results: any[],
    objectives: any[],
  ): Record<string, Record<string, number>> {
    const percentiles: Record<string, Record<string, number>> = {};
    const percentileValues = [1, 5, 10, 25, 50, 75, 90, 95, 99];

    for (const objective of objectives) {
      const values = results.map((r) => r[objective.name]).filter((v) => isFinite(v)).sort((a, b) => a - b);
      if (values.length === 0) continue;

      percentiles[objective.name] = {};
      for (const p of percentileValues) {
        const index = Math.floor((p / 100) * (values.length - 1));
        percentiles[objective.name][`p${p}`] = values[index];
      }
    }

    return percentiles;
  }

  private findOptimalParameters(
    results: any[],
    objectives: any[],
  ): Record<string, any> {
    if (results.length === 0) return {};

    let bestResult = results[0];
    let bestScore = this.calculateObjectiveScore(bestResult, objectives);

    for (const result of results) {
      const score = this.calculateObjectiveScore(result, objectives);
      if (score > bestScore) {
        bestScore = score;
        bestResult = result;
      }
    }

    return bestResult.parameters || {};
  }

  private calculateObjectiveScore(result: any, objectives: any[]): number {
    let score = 0;
    for (const objective of objectives) {
      const value = result[objective.name];
      if (!isFinite(value)) return -Infinity;
      if (objective.direction === 'maximize') {
        score += value * objective.weight;
      } else if (objective.direction === 'minimize') {
        score -= value * objective.weight;
      } else if (objective.direction === 'target') {
        score -= Math.abs(value - objective.target_value) * objective.weight;
      }
    }
    return score;
  }

  private calculateParetoFrontier(results: any[], objectives: any[]): any[] {
    if (objectives.length < 2) return [];

    const validResults = results.filter((r) => objectives.every((o) => isFinite(r[o.name])));
    const frontier: any[] = [];

    for (const candidate of validResults) {
      let dominated = false;
      for (const other of validResults) {
        if (candidate === other) continue;
        let betterOrEqual = true;
        let strictlyBetter = false;
        for (const objective of objectives) {
          const cVal = candidate[objective.name];
          const oVal = other[objective.name];
          if (objective.direction === 'maximize') {
            if (oVal > cVal) { betterOrEqual = false; break; }
            if (oVal > cVal) strictlyBetter = true;
          } else {
            if (oVal < cVal) { betterOrEqual = false; break; }
            if (oVal < cVal) strictlyBetter = true;
          }
        }
        if (betterOrEqual && strictlyBetter) {
          dominated = true;
          break;
        }
      }
      if (!dominated) {
        frontier.push(candidate);
      }
    }

    return frontier.slice(0, 100);
  }

  private performSensitivityAnalysis(
    results: any[],
    parameters: any[],
  ): Record<string, any> {
    const sensitivity: Record<string, any> = {};

    for (const param of parameters) {
      const paramName = param.name;
      const values = results.map((r) => r.parameters?.[paramName]).filter((v) => v !== undefined);
      const objectives = results.map((r) => {
        const obj: Record<string, number> = {};
        for (const key of Object.keys(r)) {
          if (key !== 'parameters' && key !== 'iteration' && typeof r[key] === 'number') {
            obj[key] = r[key];
          }
        }
        return obj;
      });

      if (values.length < 10) continue;

      sensitivity[paramName] = {};
      for (const objKey of Object.keys(objectives[0] || {})) {
        const objValues = objectives.map((o) => o[objKey]).filter((v) => isFinite(v));
        if (objValues.length !== values.length) continue;

        const correlation = this.calculateCorrelation(values, objValues);
        sensitivity[paramName][objKey] = {
          correlation,
          sensitivity_index: Math.abs(correlation),
        };
      }
    }

    return sensitivity;
  }

  private calculateCorrelation(x: number[], y: number[]): number {
    const n = x.length;
    if (n < 2) return 0;

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((a, b, i) => a + b * y[i], 0);
    const sumX2 = x.reduce((a, b) => a + b * b, 0);
    const sumY2 = y.reduce((a, b) => a + b * b, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

    return denominator !== 0 ? numerator / denominator : 0;
  }

  private calculateRiskMetrics(
    results: any[],
    objectives: any[],
  ): Record<string, any> {
    const risk: Record<string, any> = {};

    for (const objective of objectives) {
      const values = results.map((r) => r[objective.name]).filter((v) => isFinite(v)).sort((a, b) => a - b);
      if (values.length === 0) continue;

      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const std = Math.sqrt(values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length);

      risk[objective.name] = {
        var_95: values[Math.floor(0.05 * values.length)],
        var_99: values[Math.floor(0.01 * values.length)],
        cvar_95: values.slice(0, Math.floor(0.05 * values.length)).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(0.05 * values.length)),
        probability_of_loss: objective.direction === 'maximize' ? values.filter((v) => v < 0).length / values.length : values.filter((v) => v > 0).length / values.length,
        downside_deviation: Math.sqrt(values.filter((v) => v < mean).reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, values.filter((v) => v < mean).length)),
        sharpe_ratio: std !== 0 ? mean / std : 0,
      };
    }

    return risk;
  }

  private calculateConvergenceData(results: any[]): Record<string, any> {
    const windowSize = Math.max(100, Math.floor(results.length / 20));
    const convergence: Record<string, number[]> = {};

    for (const objective of Object.keys(results[0] || {})) {
      if (objective === 'parameters' || objective === 'iteration') continue;
      const values: number[] = [];
      for (let i = windowSize; i < results.length; i += windowSize) {
        const window = results.slice(i - windowSize, i).map((r) => r[objective]).filter((v) => isFinite(v));
        if (window.length > 0) {
          values.push(window.reduce((a, b) => a + b, 0) / window.length);
        }
      }
      convergence[objective] = values;
    }

    return convergence;
  }

  private async generateScenarioInsights(scenario: PredictiveScenarioEntity): Promise<void> {
    if (!scenario.summary_statistics) return;

    for (const [metric, stats] of Object.entries(scenario.summary_statistics)) {
      const insight = await this.insightRepo.save(
        this.insightRepo.create({
          organization_id: scenario.organization_id,
          module_type: 'cross_module',
          insight_type: InsightType.PREDICTION,
          severity: InsightSeverity.MEDIUM,
          status: InsightStatus.NEW,
          source: InsightSource.PREDICTIVE_MODEL,
          title: `Scenario "${scenario.name}": ${metric} projection`,
          description: `Monte Carlo simulation (${scenario.completed_iterations} iterations) projects ${metric} with mean ${stats.mean?.toFixed(2) || 'N/A'}, std ${stats.std?.toFixed(2) || 'N/A'}, range [${stats.min?.toFixed(2) || 'N/A'}, ${stats.max?.toFixed(2) || 'N/A'}].`,
          summary: `Scenario projection: ${metric} = ${stats.mean?.toFixed(2) || 'N/A'} ± ${stats.std?.toFixed(2) || 'N/A'}`,
          recommendation: 'Use scenario results for strategic planning. Consider risk metrics (VaR, CVaR) for downside protection.',
          impact_score: 70,
          confidence_score: 80,
          urgency_score: 30,
          data_points: [{ label: 'mean', value: stats.mean }, { label: 'std', value: stats.std }, { label: 'min', value: stats.min }, { label: 'max', value: stats.max }],
          valid_from: new Date(),
          valid_until: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
          tags: ['auto-generated', 'scenario', scenario.id, metric],
          metadata: { scenario_id: scenario.id, auto_generated: true },
        }),
      );
      this.eventEmitter.emit('intelligence.insight.created', insight);
    }
  }
}