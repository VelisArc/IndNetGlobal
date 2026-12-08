import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { ControlTowerService as SupplyChainControlTowerService } from '../../supply-chain-control-tower/services/control-tower.service';
import { RiskRadarService } from '../../risk-radar/risk-radar.service'
import { FinancialAnalyticsService } from '../../financial-analytics/financial-analytics.service'
import { PredictiveIntelligenceService } from './predictive-intelligence.service';
import { ScenarioEntity, ScenarioType, ScenarioStatus, ScenarioScope } from '../entities/scenario.entity';
import { PredictiveModelEntity } from '../entities/predictive-model.entity';

interface ScenarioPlanningConfig {
  organization_id: string;
  name: string;
  description?: string;
  scenario_type: ScenarioType;
  scope: ScenarioScope;
  base_assumptions: Record<string, any>;
  variable_parameters: Array<{
    name: string;
    type: 'continuous' | 'discrete' | 'categorical';
    min?: number;
    max?: number;
    values?: any[];
    distribution?: 'uniform' | 'normal' | 'triangular' | 'beta';
    distribution_params?: Record<string, number>;
    correlation_with?: Array<{ parameter: string; coefficient: number }>;
  }>;
  constraints?: Array<{ expression: string; type: 'hard' | 'soft'; penalty?: number }>;
  objectives?: Array<{ name: string; expression: string; direction: 'maximize' | 'minimize' | 'target'; weight: number; target_value?: number }>;
  simulation_config?: Record<string, any>;
  iterations?: number;
  tags?: string[];
}

export interface ScenarioResult {
  scenario_id: string;
  status: ScenarioStatus;
  summary_statistics: Record<string, any>;
  percentiles: Record<string, Record<string, number>>;
  optimal_parameters: Record<string, any>;
  pareto_frontier: any[];
  sensitivity_analysis: Record<string, any>;
  risk_metrics: Record<string, any>;
  convergence_data: Record<string, any>;
  execution_time_seconds: number;
  completed_iterations: number;
  failed_iterations: number;
}

export interface PredefinedScenario {
  name: string;
  description: string;
  scenario_type: ScenarioType;
  scope: ScenarioScope;
  assumptions: Record<string, any>;
  parameters: any[];
  objectives: any[];
}

@Injectable()
export class ScenarioPlanningService {
  private readonly logger = new Logger(ScenarioPlanningService.name);

  constructor(
    @InjectRepository(ScenarioEntity)
    private readonly scenarioRepo: Repository<ScenarioEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly controlTower: SupplyChainControlTowerService,
    private readonly riskRadar: RiskRadarService,
    private readonly financialAnalytics: FinancialAnalyticsService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createScenario(config: ScenarioPlanningConfig): Promise<ScenarioEntity> {
    const scenario = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        ...config,
        organization_id: config.organization_id,
        status: ScenarioStatus.DRAFT,
        created_by: 'system',
      }),
    );

    this.eventEmitter.emit('predictive.scenario.created', scenario);
    return scenario;
  }

  async runScenario(scenarioId: string): Promise<ScenarioResult> {
    const scenario = await this.scenarioRepo.findOne({ where: { id: scenarioId } });
    if (!scenario) throw new Error('Scenario not found');
    if (scenario.status === ScenarioStatus.RUNNING) throw new Error('Scenario already running');

    scenario.status = ScenarioStatus.RUNNING;
    scenario.started_at = new Date();
    await this.scenarioRepo.save(scenario);

    try {
      const result = await this.executeScenarioSimulation(scenario);

      scenario.status = ScenarioStatus.COMPLETED;
      scenario.completed_at = new Date();
      scenario.results = result.results;
      scenario.summary_statistics = result.summary_statistics;
      scenario.percentiles = result.percentiles;
      scenario.optimal_parameters = result.optimal_parameters;
      scenario.pareto_frontier = result.pareto_frontier;
      scenario.sensitivity_analysis = result.sensitivity_analysis;
      scenario.risk_metrics = result.risk_metrics;
      scenario.convergence_data = result.convergence_data;
      scenario.execution_time_seconds = result.execution_time_seconds;
      scenario.completed_iterations = result.completed_iterations;
      scenario.failed_iterations = result.failed_iterations;

      await this.scenarioRepo.save(scenario);

      this.eventEmitter.emit('predictive.scenario.completed', { scenario_id: scenarioId, result });
      return result;
    } catch (error) {
      scenario.status = ScenarioStatus.FAILED;
      scenario.error_message = error.message;
      scenario.completed_at = new Date();
      await this.scenarioRepo.save(scenario);
      throw error;
    }
  }

  async runPredefinedScenario(
    organizationId: string,
    predefined: PredefinedScenario,
  ): Promise<ScenarioResult> {
    const scenario = await this.createScenario({
      organization_id: organizationId,
      name: predefined.name,
      description: predefined.description,
      scenario_type: predefined.scenario_type,
      scope: predefined.scope,
      base_assumptions: predefined.assumptions,
      variable_parameters: predefined.parameters as ScenarioPlanningConfig['variable_parameters'],
      objectives: predefined.objectives,
    });

    return this.runScenario(scenario.id);
  }

  async getScenarios(
    organizationId: string,
    filters: {
      scenario_type?: ScenarioType;
      scope?: ScenarioScope;
      status?: ScenarioStatus;
      limit?: number;
    } = {},
  ): Promise<{ data: ScenarioEntity[]; total: number }> {
    const query = this.scenarioRepo
      .createQueryBuilder('scenario')
      .where('scenario.organization_id = :organizationId', { organizationId });

    if (filters.scenario_type) {
      query.andWhere('scenario.scenario_type = :scenario_type', {
        scenario_type: filters.scenario_type,
      });
    }
    if (filters.scope) {
      query.andWhere('scenario.scope = :scope', { scope: filters.scope });
    }
    if (filters.status) {
      query.andWhere('scenario.status = :status', { status: filters.status });
    }

    query.orderBy('scenario.created_at', 'DESC').take(filters.limit || 100);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async compareScenarios(scenarioIds: string[]): Promise<{
    scenarios: Record<string, any>;
    comparison: Record<string, any>;
    recommendations: string[];
  }> {
    const scenarios = await this.scenarioRepo.find({
      where: { id: In(scenarioIds) },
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
        summary: scenario.summary_statistics,
      };
    }

    const objectiveNames = scenarios.flatMap(s => s.objectives?.map(o => o.name) || []).filter((v, i, a) => a.indexOf(v) === i);

    for (const objName of objectiveNames) {
      comparison.metrics_comparison[objName] = {};
      for (const scenario of scenarios) {
        if (scenario.summary_statistics?.[objName] !== undefined) {
          comparison.metrics_comparison[objName][scenario.id] = scenario.summary_statistics[objName];
        }
      }
    }

    if (scenarios.length >= 2) {
      comparison.statistical_significance = this.calculateSignificance(scenarios, objectiveNames);
    }

    const recommendations = this.generateRecommendations(scenarios, comparison);

    return { scenarios: comparison.scenarios, comparison, recommendations };
  }

  private async executeScenarioSimulation(scenario: ScenarioEntity): Promise<any> {
    const iterations = scenario.iterations;
    const results: any[] = [];
    let completed = 0;
    let failed = 0;
    const startTime = Date.now();

    for (let i = 0; i < iterations; i++) {
      try {
        const params = this.sampleParameters(scenario.variable_parameters, scenario.random_seed ? scenario.random_seed + i : undefined);
        const result = await this.evaluateScenario(scenario, params);
        results.push({ iteration: i, parameters: params, ...result });
        completed++;
      } catch (error) {
        failed++;
      }
    }

    return {
      results: results.slice(0, 1000),
      summary_statistics: this.calculateSummary(results, scenario.objectives),
      percentiles: this.calculatePercentiles(results, scenario.objectives),
      optimal_parameters: this.findOptimal(results, scenario.objectives),
      pareto_frontier: this.calculatePareto(results, scenario.objectives),
      sensitivity_analysis: this.sensitivityAnalysis(results, scenario.variable_parameters),
      risk_metrics: this.riskMetrics(results, scenario.objectives),
      convergence_data: this.convergenceData(results),
      execution_time_seconds: (Date.now() - startTime) / 1000,
      completed_iterations: completed,
      failed_iterations: failed,
    };
  }

  private sampleParameters(parameters: any[], seed?: number): Record<string, any> {
    const params: Record<string, any> = {};
    const random = seed ? this.seededRandom(seed) : Math.random;

    for (const param of parameters) {
      if (param.type === 'continuous') {
        if (param.distribution === 'normal') {
          const { mean = (param.min + param.max) / 2, std = (param.max - param.min) / 6 } = param.distribution_params || {};
          params[param.name] = this.clamp(this.boxMuller(random) * std + mean, param.min, param.max);
        } else if (param.distribution === 'triangular') {
          const { mode = (param.min + param.max) / 2 } = param.distribution_params || {};
          params[param.name] = this.triangularRandom(param.min, param.max, mode, random);
        } else if (param.distribution === 'beta') {
          const { alpha = 2, beta = 2 } = param.distribution_params || {};
          params[param.name] = this.betaRandom(alpha, beta, random) * (param.max - param.min) + param.min;
        } else {
          params[param.name] = param.min + random() * (param.max - param.min);
        }
      } else if (param.type === 'discrete') {
        params[param.name] = param.values?.[Math.floor(random() * (param.values?.length || 1))] ?? 0;
      } else if (param.type === 'categorical') {
        params[param.name] = param.values?.[Math.floor(random() * (param.values?.length || 1))] ?? '';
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

  private betaRandom(alpha: number, beta: number, random: () => number): number {
    const gammaAlpha = this.gammaRandom(alpha, random);
    const gammaBeta = this.gammaRandom(beta, random);
    return gammaAlpha / (gammaAlpha + gammaBeta);
  }

  private gammaRandom(shape: number, random: () => number): number {
    if (shape >= 1) {
      const d = shape - 1/3;
      const c = 1 / Math.sqrt(9 * d);
      while (true) {
        const x = this.boxMuller(random);
        const v = 1 + c * x;
        if (v <= 0) continue;
        const v3 = v * v * v;
        const u = random();
        if (u < 1 - 0.0331 * x * x * x * x) return d * v3;
        if (Math.log(u) < 0.5 * x * x + d * (1 - v3 + Math.log(v3))) return d * v3;
      }
    } else {
      return this.gammaRandom(shape + 1, random) * Math.pow(random(), 1/shape);
    }
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  private async evaluateScenario(scenario: ScenarioEntity, parameters: Record<string, any>): Promise<Record<string, number>> {
    const results: Record<string, number> = {};

    for (const objective of scenario.objectives) {
      try {
        let value = this.evaluateExpression(objective.expression, parameters);

        for (const constraint of scenario.constraints || []) {
          if (constraint.type === 'hard') {
            const cValue = this.evaluateExpression(constraint.expression, parameters);
            if (!this.checkConstraint(cValue, constraint)) {
              value = objective.direction === 'maximize' ? -Infinity : Infinity;
              break;
            }
          } else if (constraint.type === 'soft') {
            const cValue = this.evaluateExpression(constraint.expression, parameters);
            if (!this.checkConstraint(cValue, constraint)) {
              value -= constraint.penalty || 1000;
            }
          }
        }

        results[objective.name] = value;
      } catch {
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

  private calculateSummary(results: any[], objectives: any[]): Record<string, any> {
    const summary: Record<string, any> = {};

    for (const objective of objectives) {
      const values = results.map(r => r[objective.name]).filter(v => isFinite(v));
      if (values.length === 0) continue;

      const sorted = values.sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;

      summary[objective.name] = {
        count: values.length,
        mean,
        std: Math.sqrt(variance),
        min: sorted[0],
        max: sorted[sorted.length - 1],
        median: sorted[Math.floor(sorted.length / 2)],
      };
    }

    return summary;
  }

  private calculatePercentiles(results: any[], objectives: any[]): Record<string, Record<string, number>> {
    const percentiles: Record<string, Record<string, number>> = {};
    const ps = [1, 5, 10, 25, 50, 75, 90, 95, 99];

    for (const objective of objectives) {
      const values = results.map(r => r[objective.name]).filter(v => isFinite(v)).sort((a, b) => a - b);
      if (values.length === 0) continue;

      percentiles[objective.name] = {};
      for (const p of ps) {
        const idx = Math.floor((p / 100) * (values.length - 1));
        percentiles[objective.name][`p${p}`] = values[idx];
      }
    }

    return percentiles;
  }

  private findOptimal(results: any[], objectives: any[]): Record<string, any> {
    if (results.length === 0) return {};

    let best = results[0];
    let bestScore = this.scoreResult(best, objectives);

    for (const r of results) {
      const score = this.scoreResult(r, objectives);
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }

    return best.parameters || {};
  }

  private scoreResult(result: any, objectives: any[]): number {
    let score = 0;
    for (const obj of objectives) {
      const val = result[obj.name];
      if (!isFinite(val)) return -Infinity;
      if (obj.direction === 'maximize') score += val * obj.weight;
      else if (obj.direction === 'minimize') score -= val * obj.weight;
      else if (obj.direction === 'target') score -= Math.abs(val - obj.target_value) * obj.weight;
    }
    return score;
  }

  private calculatePareto(results: any[], objectives: any[]): any[] {
    if (objectives.length < 2) return [];

    const valid = results.filter(r => objectives.every(o => isFinite(r[o.name])));
    const pareto: any[] = [];

    for (const c of valid) {
      let dominated = false;
      for (const o of valid) {
        if (c === o) continue;
        let better = true, strictly = false;
        for (const obj of objectives) {
          const cv = c[obj.name], ov = o[obj.name];
          if (obj.direction === 'maximize') {
            if (ov > cv) { better = false; break; }
            if (ov > cv) strictly = true;
          } else {
            if (ov < cv) { better = false; break; }
            if (ov < cv) strictly = true;
          }
        }
        if (better && strictly) { dominated = true; break; }
      }
      if (!dominated) pareto.push(c);
    }

    return pareto.slice(0, 100);
  }

  private sensitivityAnalysis(results: any[], parameters: any[]): Record<string, any> {
    const sens: Record<string, any> = {};

    for (const param of parameters) {
      const pValues = results.map(r => r.parameters?.[param.name]).filter(v => v !== undefined);
      if (pValues.length < 10) continue;

      sens[param.name] = {};
      const objNames = Object.keys(results[0]).filter(k => k !== 'iteration' && k !== 'parameters');

      for (const obj of objNames) {
        const oValues = results.map(r => r[obj]).filter(v => isFinite(v));
        if (oValues.length !== pValues.length) continue;

        const corr = this.correlation(pValues, oValues);
        sens[param.name][obj] = { correlation: corr, sensitivity: Math.abs(corr) };
      }
    }

    return sens;
  }

  private correlation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;
    const sumX = x.slice(0, n).reduce((a, b) => a + b, 0);
    const sumY = y.slice(0, n).reduce((a, b) => a + b, 0);
    const sumXY = x.slice(0, n).reduce((a, b, i) => a + b * y[i], 0);
    const sumX2 = x.slice(0, n).reduce((a, b) => a + b * b, 0);
    const sumY2 = y.slice(0, n).reduce((a, b) => a + b * b, 0);
    const num = n * sumXY - sumX * sumY;
    const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    return den !== 0 ? num / den : 0;
  }

  private riskMetrics(results: any[], objectives: any[]): Record<string, any> {
    const risk: Record<string, any> = {};

    for (const obj of objectives) {
      const values = results.map(r => r[obj.name]).filter(v => isFinite(v)).sort((a, b) => a - b);
      if (values.length === 0) continue;

      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const std = Math.sqrt(values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length);

      risk[obj.name] = {
        var_95: values[Math.floor(0.05 * values.length)],
        var_99: values[Math.floor(0.01 * values.length)],
        cvar_95: values.slice(0, Math.floor(0.05 * values.length)).reduce((a, b) => a + b, 0) / Math.max(1, Math.floor(0.05 * values.length)),
        probability_loss: obj.direction === 'maximize' ? values.filter(v => v < 0).length / values.length : values.filter(v => v > 0).length / values.length,
        downside_deviation: Math.sqrt(values.filter(v => v < mean).reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, values.filter(v => v < mean).length)),
        sharpe: std !== 0 ? mean / std : 0,
      };
    }

    return risk;
  }

  private convergenceData(results: any[]): Record<string, any> {
    const conv: Record<string, any> = {};
    if (results.length === 0) return conv;

    const window = Math.max(100, Math.floor(results.length / 20));
    const objNames = Object.keys(results[0]).filter(k => k !== 'iteration' && k !== 'parameters');

    for (const name of objNames) {
      const means: number[] = [];
      for (let i = window; i < results.length; i += window) {
        const w = results.slice(i - window, i).map(r => r[name]).filter(v => isFinite(v));
        if (w.length > 0) means.push(w.reduce((a, b) => a + b, 0) / w.length);
      }
      conv[name] = means;
    }

    return conv;
  }

  private calculateSignificance(scenarios: ScenarioEntity[], metrics: string[]): Record<string, any> {
    const sig: Record<string, any> = {};

    for (const metric of metrics) {
      const values = scenarios
        .filter(s => s.summary_statistics?.[metric]?.mean !== undefined)
        .map(s => ({ id: s.id, mean: s.summary_statistics[metric].mean, std: s.summary_statistics[metric].std, count: s.summary_statistics[metric].count }));

      if (values.length < 2) continue;

      sig[metric] = {};
      for (let i = 0; i < values.length; i++) {
        for (let j = i + 1; j < values.length; j++) {
          const tStat = this.tTest(values[i], values[j]);
          const pValue = this.tTestPValue(tStat, values[i].count + values[j].count - 2);
          sig[metric][`${values[i].id}_vs_${values[j].id}`] = { t_statistic: tStat, p_value: pValue, significant: pValue < 0.05 };
        }
      }
    }

    return sig;
  }

  private tTest(a: { mean: number; std: number; count: number }, b: { mean: number; std: number; count: number }): number {
    const pooledStd = Math.sqrt(((a.count - 1) * a.std * a.std + (b.count - 1) * b.std * b.std) / (a.count + b.count - 2));
    const se = pooledStd * Math.sqrt(1 / a.count + 1 / b.count);
    return se !== 0 ? (a.mean - b.mean) / se : 0;
  }

  private tTestPValue(t: number, df: number): number {
    const x = df / (t * t + df);
    const a = df / 2;
    const b = 0.5;
    return this.betaIncomplete(x, a, b);
  }

  private betaIncomplete(x: number, a: number, b: number): number {
    if (x <= 0) return 1;
    if (x >= 1) return 0;
    const bt = Math.exp(this.logBeta(a, b));
    const betacf = this.continuedFraction(x, a, b);
    return 1 - bt * betacf / a;
  }

  private logBeta(a: number, b: number): number {
    return this.logGamma(a) + this.logGamma(b) - this.logGamma(a + b);
  }

  private logGamma(x: number): number {
    const coef = [76.18009173, -86.50532033, 24.01409822, -1.231739516, 0.120858003e-2, -0.536382e-5];
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let i = 0; i < 6; i++) ser += coef[i] / (x + i + 1);
    return tmp - Math.log(ser * Math.sqrt(2 * Math.PI) / x);
  }

  private continuedFraction(x: number, a: number, b: number): number {
    const maxIter = 100;
    const eps = 3e-7;
    let bm = 1, az = 1, am = 1, qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 / qab, h = d;

    for (let m = 1; m <= maxIter; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < eps) d = eps;
      c = 1 + aa / c;
      if (Math.abs(c) < eps) c = eps;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qab + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < eps) d = eps;
      c = 1 + aa / c;
      if (Math.abs(c) < eps) c = eps;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < eps) break;
    }
    return h;
  }

  private generateRecommendations(scenarios: ScenarioEntity[], comparison: any): string[] {
    const recommendations: string[] = [];

    if (scenarios.length < 2) return ['Run at least 2 scenarios for comparison'];

    const bestScenario = scenarios.reduce((best, current) => {
      const bestScore = this.scoreScenario(best);
      const currentScore = this.scoreScenario(current);
      return currentScore > bestScore ? current : best;
    });

    recommendations.push(`Scenario "${bestScenario.name}" shows the best overall performance based on weighted objectives`);

    for (const scenario of scenarios) {
      if (scenario.id !== bestScenario.id) {
        const gaps = this.identifyGaps(scenario, bestScenario);
        if (gaps.length > 0) {
          recommendations.push(`To improve "${scenario.name}", focus on: ${gaps.join(', ')}`);
        }
      }
    }

    return recommendations;
  }

  private scoreScenario(scenario: ScenarioEntity): number {
    if (!scenario.summary_statistics || !scenario.objectives) return 0;
    let score = 0;
    for (const obj of scenario.objectives) {
      const stats = scenario.summary_statistics[obj.name];
      if (!stats) continue;
      if (obj.direction === 'maximize') score += stats.mean * obj.weight;
      else if (obj.direction === 'minimize') score -= stats.mean * obj.weight;
      else if (obj.direction === 'target') score -= Math.abs(stats.mean - obj.target_value) * obj.weight;
    }
    return score;
  }

  private identifyGaps(scenario: ScenarioEntity, best: ScenarioEntity): string[] {
    const gaps: string[] = [];
    if (!scenario.summary_statistics || !best.summary_statistics) return gaps;

    for (const obj of scenario.objectives || []) {
      const current = scenario.summary_statistics[obj.name];
      const target = best.summary_statistics[obj.name];
      if (current && target) {
        const diff = obj.direction === 'maximize'
          ? (target.mean - current.mean) / Math.max(Math.abs(current.mean), 1)
          : (current.mean - target.mean) / Math.max(Math.abs(current.mean), 1);
        if (diff > 0.1) {
          gaps.push(`${obj.name} (gap: ${(diff * 100).toFixed(1)}%)`);
        }
      }
    }
    return gaps;
  }

  async getScenarioTemplates(): Promise<PredefinedScenario[]> {
    return [
      {
        name: 'Demand Surge Scenario',
        description: 'Model impact of 50% demand increase across all products',
        scenario_type: ScenarioType.WHAT_IF,
        scope: ScenarioScope.DEMAND,
        assumptions: { demand_multiplier: 1.5, lead_time_increase: 1.2 },
        parameters: [
          { name: 'demand_multiplier', type: 'continuous', min: 1.0, max: 2.0, distribution: 'normal', distribution_params: { mean: 1.5, std: 0.2 } },
        ],
        objectives: [
          { name: 'service_level', expression: 'min(1, inventory / demand)', direction: 'maximize', weight: 0.5 },
          { name: 'cost', expression: 'inventory * holding_cost + stockout * penalty', direction: 'minimize', weight: 0.5 },
        ],
      },
      {
        name: 'Supply Disruption Stress Test',
        description: 'Test resilience to major supplier disruption',
        scenario_type: ScenarioType.STRESS_TEST,
        scope: ScenarioScope.SUPPLY,
        assumptions: { supplier_outage: true, alternative_sourcing: true, inventory_buffer: 1.5 },
        parameters: [
          { name: 'outage_duration_days', type: 'continuous', min: 7, max: 90, distribution: 'triangular', distribution_params: { mode: 30 } },
          { name: 'alternative_lead_time', type: 'continuous', min: 14, max: 60, distribution: 'uniform' },
        ],
        objectives: [
          { name: 'continuity', expression: '1 - stockout_days / total_days', direction: 'maximize', weight: 0.6 },
          { name: 'cost_increase', expression: 'premium_freight + alternative_sourcing_premium', direction: 'minimize', weight: 0.4 },
        ],
      },
      {
        name: 'Price Volatility Monte Carlo',
        description: 'Assess impact of commodity price fluctuations',
        scenario_type: ScenarioType.MONTE_CARLO,
        scope: ScenarioScope.PRICE,
        assumptions: { commodity_volatility: 0.3, fx_volatility: 0.15, pass_through: 0.7 },
        parameters: [
          { name: 'commodity_price_change', type: 'continuous', min: -0.5, max: 0.5, distribution: 'normal', distribution_params: { mean: 0, std: 0.2 } },
          { name: 'fx_rate_change', type: 'continuous', min: -0.2, max: 0.2, distribution: 'normal', distribution_params: { mean: 0, std: 0.1 } },
        ],
        objectives: [
          { name: 'margin_impact', expression: 'revenue * (1 - cogs_change) - revenue', direction: 'maximize', weight: 0.5 },
          { name: 'cash_flow_impact', expression: 'working_capital_change', direction: 'maximize', weight: 0.5 },
        ],
      },
    ];
  }
}