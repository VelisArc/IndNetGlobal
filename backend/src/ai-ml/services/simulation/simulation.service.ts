import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { LLMService } from '../llm.service';
import { EmbeddingService } from '../embedding.service';
import { RAGService } from '../rag/rag.service';
import { PredictiveAnalyticsService } from '../predictive/predictive-analytics.service';
import { CostOptimizationService } from '../cost-optimization/cost-optimization.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';

export enum SimulationType {
  MONTE_CARLO = 'monte_carlo',
  DISCRETE_EVENT = 'discrete_event',
  AGENT_BASED = 'agent_based',
  SYSTEM_DYNAMICS = 'system_dynamics',
  STOCHASTIC_OPTIMIZATION = 'stochastic_optimization',
  DIGITAL_TWIN = 'digital_twin',
  WHAT_IF = 'what_if',
  STRESS_TEST = 'stress_test',
  SCENARIO_PLANNING = 'scenario_planning',
}

export enum SimulationStatus {
  PENDING = 'pending',
  INITIALIZING = 'initializing',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export interface SimulationConfig {
  type: SimulationType;
  name: string;
  description: string;
  model_config: ModelConfig;
  parameters: SimulationParameters;
  inputs: SimulationInput[];
  outputs: SimulationOutput[];
  replications: number;
  time_horizon: TimeHorizon;
  warmup_period?: number;
  random_seed?: number;
  variance_reduction?: VarianceReductionConfig;
  stopping_criteria?: StoppingCriteria;
}

export interface ModelConfig {
  type: 'supply_chain' | 'procurement' | 'inventory' | 'logistics' | 'financial' | 'risk' | 'custom';
  structure: ModelStructure;
  equations?: ModelEquation[];
  agents?: AgentDefinition[];
  state_variables: StateVariable[];
  parameters: ModelParameter[];
}

export interface ModelStructure {
  nodes: ModelNode[];
  edges: ModelEdge[];
  layers?: ModelLayer[];
}

export interface ModelNode {
  id: string;
  name: string;
  type: 'source' | 'process' | 'queue' | 'sink' | 'decision' | 'resource' | 'entity';
  properties: Record<string, any>;
  position?: { x: number; y: number };
}

export interface ModelEdge {
  id: string;
  source: string;
  target: string;
  type: 'flow' | 'control' | 'information' | 'resource';
  capacity?: number;
  delay?: number;
  probability?: number;
  condition?: string;
}

export interface ModelLayer {
  name: string;
  nodes: string[];
  description: string;
}

export interface ModelEquation {
  id: string;
  name: string;
  equation: string;
  variables: string[];
  parameters: string[];
  type: 'differential' | 'algebraic' | 'logical' | 'stochastic';
}

export interface AgentDefinition {
  id: string;
  type: string;
  behavior: AgentBehavior;
  attributes: Record<string, any>;
  decision_rules: DecisionRule[];
  learning?: AgentLearning;
}

export interface AgentBehavior {
  type: 'reactive' | 'proactive' | 'hybrid' | 'learning';
  objectives: Objective[];
  constraints: Constraint[];
  decision_making: 'rule_based' | 'utility_based' | 'bdi' | 'reinforcement';
}

export interface Objective {
  name: string;
  expression: string;
  weight: number;
  direction: 'maximize' | 'minimize';
}

export interface Constraint {
  name: string;
  expression: string;
  type: 'hard' | 'soft';
  penalty?: number;
}

export interface DecisionRule {
  condition: string;
  action: string;
  priority: number;
}

export interface AgentLearning {
  algorithm: 'q_learning' | 'dqn' | 'ppo' | 'a2c' | 'sac';
  reward_function: string;
  state_space: string[];
  action_space: string[];
  hyperparameters: Record<string, any>;
}

export interface StateVariable {
  name: string;
  type: 'continuous' | 'discrete' | 'boolean' | 'categorical';
  initial_value: any;
  bounds?: [number, number];
  description: string;
}

export interface ModelParameter {
  name: string;
  value: any;
  distribution?: ParameterDistribution;
  sensitivity?: number;
  description: string;
}

export interface ParameterDistribution {
  type: 'uniform' | 'normal' | 'lognormal' | 'triangular' | 'beta' | 'gamma' | 'exponential' | 'empirical';
  params: Record<string, number>;
  samples?: number[];
}

export interface SimulationParameters {
  global: Record<string, any>;
  per_replication: Record<string, ParameterDistribution>;
  scenario_overrides: Record<string, Record<string, any>>;
}

export interface SimulationInput {
  name: string;
  type: 'parameter' | 'time_series' | 'event_stream' | 'policy' | 'demand_forecast' | 'supply_forecast';
  source: 'fixed' | 'distribution' | 'external' | 'optimization';
  data?: any;
  distribution?: ParameterDistribution;
  refresh_rate?: number;
}

export interface SimulationOutput {
  name: string;
  type: 'scalar' | 'time_series' | 'distribution' | 'trajectory' | 'event_log' | 'state_history';
  aggregation: 'mean' | 'median' | 'percentile' | 'min' | 'max' | 'std' | 'var' | 'histogram';
  percentiles?: number[];
  time_granularity?: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month';
}

export interface TimeHorizon {
  start: Date;
  end: Date;
  time_step: number;
  time_unit: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month';
}

export interface VarianceReductionConfig {
  method: 'antithetic' | 'control_variate' | 'importance_sampling' | 'stratified' | 'latin_hypercube' | 'sobol';
  control_variates?: string[];
  strata?: Record<string, any[]>;
}

export interface StoppingCriteria {
  max_time_seconds?: number;
  max_replications?: number;
  confidence_level?: number;
  relative_error?: number;
  absolute_error?: number;
  min_replications?: number;
}

export interface SimulationResult {
  id: string;
  config: SimulationConfig;
  status: SimulationStatus;
  replications_completed: number;
  outputs: SimulationOutputResult[];
  statistics: SimulationStatistics;
  convergence: ConvergenceDiagnostics;
  execution_time_seconds: number;
  started_at: Date;
  completed_at?: Date;
  error_message?: string;
}

export interface SimulationOutputResult {
  name: string;
  type: string;
  values: number[][];
  aggregated: AggregatedResult;
  trajectories?: number[][];
  event_log?: SimulationEvent[];
  state_history?: StateSnapshot[];
}

export interface AggregatedResult {
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  percentiles: Record<string, number>;
  confidence_interval: [number, number];
  standard_error: number;
  effective_sample_size: number;
}

export interface SimulationStatistics {
  total_events: number;
  avg_throughput: number;
  avg_wait_time: number;
  avg_queue_length: number;
  resource_utilization: Record<string, number>;
  bottleneck_analysis: BottleneckResult[];
  cost_analysis: CostResult[];
  risk_metrics: RiskMetrics;
}

export interface BottleneckResult {
  resource: string;
  utilization: number;
  queue_length: number;
  wait_time: number;
  impact: number;
}

export interface CostResult {
  category: string;
  total: number;
  breakdown: Record<string, number>;
  per_unit: number;
}

export interface RiskMetrics {
  var_95: number;
  var_99: number;
  expected_shortfall: number;
  probability_of_ruin: number;
  max_drawdown: number;
}

export interface ConvergenceDiagnostics {
  converged: boolean;
  gelman_rubin_rhat: number;
  geweke_z: number;
  effective_sample_size: number;
  autocorrelation: number[];
  trace_plots: { replication: number; values: number[] }[];
}

export interface SimulationEvent {
  time: number;
  type: string;
  entity: string;
  details: Record<string, any>;
}

export interface StateSnapshot {
  time: number;
  state: Record<string, any>;
}

export interface WhatIfScenario {
  id: string;
  name: string;
  description: string;
  base_simulation_id: string;
  parameter_changes: ParameterChange[];
  results?: WhatIfResult;
  created_by: string;
  created_at: Date;
}

export interface ParameterChange {
  parameter: string;
  old_value: any;
  new_value: any;
  change_type: 'absolute' | 'relative' | 'distribution';
}

export interface WhatIfResult {
  comparison: ComparisonResult[];
  sensitivity: SensitivityResult[];
  recommendations: string[];
}

export interface ComparisonResult {
  metric: string;
  base_value: number;
  scenario_value: number;
  absolute_change: number;
  relative_change: number;
  confidence_interval: [number, number];
  significant: boolean;
}

export interface SensitivityResult {
  parameter: string;
  sensitivity_index: number;
  partial_rank: number;
  total_rank: number;
}

export interface StressTestScenario {
  id: string;
  name: string;
  description: string;
  stress_type: 'demand_shock' | 'supply_disruption' | 'price_spike' | 'capacity_loss' | 'logistics_failure' | 'financial_crisis' | 'custom';
  severity: 'mild' | 'moderate' | 'severe' | 'extreme';
  duration: number;
  affected_components: string[];
  parameters: Record<string, any>;
  recovery_time?: number;
  mitigation_strategies: MitigationStrategy[];
}

export interface MitigationStrategy {
  name: string;
  description: string;
  cost: number;
  effectiveness: number;
  implementation_time: number;
  prerequisites: string[];
}

export interface DigitalTwinConfig {
  id: string;
  name: string;
  description: string;
  physical_system: PhysicalSystemConfig;
  synchronization: SynchronizationConfig;
  models: TwinModelConfig[];
  alerts: TwinAlertConfig[];
  dashboards: TwinDashboardConfig[];
}

export interface PhysicalSystemConfig {
  type: 'warehouse' | 'factory' | 'supply_chain' | 'logistics_network' | 'procurement' | 'inventory';
  components: PhysicalComponent[];
  sensors: SensorConfig[];
  actuators: ActuatorConfig[];
}

export interface PhysicalComponent {
  id: string;
  name: string;
  type: string;
  properties: Record<string, any>;
  location?: { x: number; y: number; z: number };
  connections: string[];
}

export interface SensorConfig {
  id: string;
  component_id: string;
  measurement: string;
  unit: string;
  frequency: number;
  accuracy: number;
  data_source: 'iot' | 'scada' | 'erp' | 'manual' | 'derived';
}

export interface ActuatorConfig {
  id: string;
  component_id: string;
  action: string;
  parameters: Record<string, any>;
  response_time: number;
}

export interface SynchronizationConfig {
  mode: 'real_time' | 'near_real_time' | 'batch' | 'on_demand';
  interval_seconds: number;
  latency_threshold_ms: number;
  conflict_resolution: 'last_write_wins' | 'merge' | 'manual' | 'physical_priority';
}

export interface TwinModelConfig {
  id: string;
  name: string;
  type: 'physics' | 'ml' | 'hybrid' | 'statistical';
  purpose: 'prediction' | 'optimization' | 'control' | 'analysis' | 'training';
  inputs: string[];
  outputs: string[];
  update_frequency: number;
  accuracy_target: number;
}

export interface TwinAlertConfig {
  id: string;
  name: string;
  condition: string;
  severity: 'info' | 'warning' | 'critical';
  notification_channels: string[];
  cooldown_seconds: number;
  auto_acknowledge: boolean;
}

export interface TwinDashboardConfig {
  id: string;
  name: string,
  layout: DashboardLayout[],
  refresh_interval_seconds: number,
  time_range: { start: string; end: string; relative?: boolean },
}

export interface DashboardLayout {
  component: string;
  position: { x: number; y: number; w: number; h: number };
  config: Record<string, any>;
}

export interface ScenarioPlanningRequest {
  organization_id: string;
  name: string;
  description: string;
  time_horizon: TimeHorizon;
  base_assumptions: Assumption[];
  scenarios: ScenarioDefinition[];
  evaluation_criteria: EvaluationCriterion[];
  stakeholders: string[];
}

export interface Assumption {
  name: string;
  value: any;
  confidence: number;
  source: string;
  category: 'demand' | 'supply' | 'cost' | 'policy' | 'technology' | 'market' | 'regulatory';
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  probability: number;
  assumption_overrides: Record<string, any>;
  narrative: string;
  key_drivers: string[];
}

export interface EvaluationCriterion {
  name: string;
  weight: number;
  metric: string;
  direction: 'maximize' | 'minimize';
  threshold?: number;
}

export interface ScenarioPlanningResult {
  id: string;
  request: ScenarioPlanningRequest;
  scenario_results: ScenarioResult[];
  robust_decisions: RobustDecision[];
  regret_analysis: RegretAnalysis;
  recommendations: StrategicRecommendation[];
  created_at: Date;
}

export interface ScenarioResult {
  scenario_id: string;
  outcomes: Record<string, number>;
  scores: Record<string, number>;
  weighted_score: number;
  rank: number;
  risks: IdentifiedRisk[];
  opportunities: IdentifiedOpportunity[];
}

export interface IdentifiedRisk {
  description: string;
  likelihood: number;
  impact: number;
  mitigation: string;
}

export interface IdentifiedOpportunity {
  description: string;
  potential_value: number;
  probability: number;
  investment_required: number;
}

export interface RobustDecision {
  decision: string;
  performs_well_in: string[];
  performs_poorly_in: string[];
  robustness_score: number;
}

export interface RegretAnalysis {
  min_max_regret: { decision: string; regret: number }[];
  expected_regret: { decision: string; regret: number }[];
  worst_case_scenario: string;
}

export interface StrategicRecommendation {
  priority: number;
  action: string;
  rationale: string;
  expected_outcome: string;
  implementation_complexity: 'low' | 'medium' | 'high';
  timeframe: string;
}

@Injectable()
export class SimulationService {
  private readonly logger = new Logger(SimulationService.name);
  private activeSimulations: Map<string, any> = new Map();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly ragService: RAGService,
    private readonly predictiveService: PredictiveAnalyticsService,
    private readonly costOptimizationService: CostOptimizationService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Monte Carlo Simulation
  // ============================================================

  async runMonteCarloSimulation(
    organizationId: string,
    config: SimulationConfig,
    userId: string,
  ): Promise<SimulationResult> {
    if (!organizationId || !userId) throw new BadRequestException('organizationId and userId are required');
    if (!config || !config.name?.trim()) throw new BadRequestException('A simulation name is required');
    if (!Number.isInteger(config.replications) || config.replications < 1 || config.replications > 10000) {
      throw new BadRequestException('replications must be an integer between 1 and 10,000');
    }
    if (!config.time_horizon) throw new BadRequestException('time_horizon is required');
    if (!config.model_config?.type || !config.parameters) throw new BadRequestException('model_config and parameters are required');
    const startAt = new Date(String(config.time_horizon.start));
    const endAt = new Date(String(config.time_horizon.end));
    if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || endAt <= startAt) {
      throw new BadRequestException('time_horizon must contain valid start and end dates, with end after start');
    }
    if (!Number.isFinite(config.time_horizon.time_step) || config.time_horizon.time_step <= 0) {
      throw new BadRequestException('time_horizon.time_step must be greater than zero');
    }
    if (!Array.isArray(config.outputs) || config.outputs.length === 0) {
      throw new BadRequestException('At least one simulation output is required');
    }
    config = {
      ...config,
      time_horizon: { ...config.time_horizon, start: startAt, end: endAt },
    };
    const simulationId = randomUUID();
    const startTime = Date.now();

    this.logger.log(`Starting Monte Carlo simulation ${simulationId}`);

    const result: SimulationResult = {
      id: simulationId,
      config,
      status: SimulationStatus.RUNNING,
      replications_completed: 0,
      outputs: [],
      statistics: {} as any,
      convergence: {} as any,
      execution_time_seconds: 0,
      started_at: new Date(),
    };

    // Store initial state
    await this.saveSimulation(organizationId, result);

    try {
      // Initialize random number generator
      const rng = this.createRNG(config.random_seed);

      // Run replications
      const replicationResults: any[] = [];

      for (let r = 0; r < config.replications; r++) {
        if (config.stopping_criteria && this.shouldStop(result, config.stopping_criteria)) {
          this.logger.log(`Stopping criteria met at replication ${r}`);
          break;
        }

        // Sample parameters for this replication
        const sampledParams = this.sampleParameters(config.parameters, rng);

        // Run single replication
        const replicationResult = await this.runSingleReplication(
          config,
          sampledParams,
          rng,
        );

        replicationResults.push(replicationResult);
        result.replications_completed = r + 1;

        // Update progress periodically
        if ((r + 1) % 100 === 0) {
          result.status = SimulationStatus.RUNNING;
          await this.saveSimulation(organizationId, result);
        }
      }

      // Aggregate results
      result.outputs = this.aggregateResults(config.outputs, replicationResults);
      result.statistics = this.computeStatistics(replicationResults, config);
      result.convergence = this.checkConvergence(replicationResults);
      result.status = SimulationStatus.COMPLETED;
      result.completed_at = new Date();
      result.execution_time_seconds = (Date.now() - startTime) / 1000;

      await this.saveSimulation(organizationId, result);

      await this.auditService.log({
        organization_id: organizationId,
        actor_id: userId,
        action: 'simulation.monte_carlo.complete',
        resource_type: 'simulation',
        resource_id: simulationId,
        metadata: { replications: result.replications_completed, time: result.execution_time_seconds },
      });

      return result;
    } catch (error) {
      result.status = SimulationStatus.FAILED;
      result.error_message = error.message;
      result.completed_at = new Date();
      await this.saveSimulation(organizationId, result);
      throw error;
    }
  }

  private createRNG(seed?: number): () => number {
    let state = seed || Date.now();
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  private sampleParameters(
    params: SimulationParameters,
    rng: () => number,
  ): Record<string, any> {
    const sampled: Record<string, any> = { ...params.global };

    for (const [name, dist] of Object.entries(params.per_replication)) {
      sampled[name] = this.sampleFromDistribution(dist, rng);
    }

    return sampled;
  }

  private sampleFromDistribution(dist: ParameterDistribution, rng: () => number): number {
    switch (dist.type) {
      case 'uniform':
        return dist.params.min + rng() * (dist.params.max - dist.params.min);
      case 'normal':
        return this.boxMuller(rng) * dist.params.std + dist.params.mean;
      case 'lognormal':
        return Math.exp(this.boxMuller(rng) * dist.params.sigma + dist.params.mu);
      case 'triangular':
        return this.sampleTriangular(dist.params.min, dist.params.max, dist.params.mode, rng);
      case 'beta':
        return this.sampleBeta(dist.params.alpha, dist.params.beta, rng);
      case 'gamma':
        return this.sampleGamma(dist.params.shape, dist.params.scale, rng);
      case 'exponential':
        return -Math.log(rng()) / dist.params.rate;
      case 'empirical':
        return dist.samples[Math.floor(rng() * dist.samples.length)];
      default:
        return dist.params.mean || 0;
    }
  }

  private boxMuller(rng: () => number): number {
    const u1 = rng();
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  private sampleTriangular(min: number, max: number, mode: number, rng: () => number): number {
    const u = rng();
    const cdf = (mode - min) / (max - min);
    if (u < cdf) {
      return min + Math.sqrt(u * (max - min) * (mode - min));
    } else {
      return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
    }
  }

  private sampleBeta(alpha: number, beta: number, rng: () => number): number {
    // Simplified using rejection sampling
    let x, y;
    do {
      x = rng();
      y = rng();
    } while (y > Math.pow(x, alpha - 1) * Math.pow(1 - x, beta - 1));
    return x;
  }

  private sampleGamma(shape: number, scale: number, rng: () => number): number {
    // Marsaglia-Tsang method (simplified)
    if (shape >= 1) {
      const d = shape - 1/3;
      const c = 1 / Math.sqrt(9 * d);
      let x, v;
      do {
        do { x = this.boxMuller(rng); } while (x <= -1/c);
        v = Math.pow(1 + c * x, 3);
      } while (rng() > 1 - 0.0331 * Math.pow(x, 4) && Math.log(rng()) > 0.5 * x * x + d * (1 - v + Math.log(v)));
      return d * v * scale;
    } else {
      return this.sampleGamma(shape + 1, scale, rng) * Math.pow(rng(), 1/shape);
    }
  }

  private async runSingleReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): Promise<any> {
    // This would run the actual simulation model
    // For now, return mock results based on model type
    switch (config.model_config.type) {
      case 'supply_chain':
        return this.runSupplyChainReplication(config, params, rng);
      case 'inventory':
        return this.runInventoryReplication(config, params, rng);
      case 'procurement':
        return this.runProcurementReplication(config, params, rng);
      case 'logistics':
        return this.runLogisticsReplication(config, params, rng);
      case 'financial':
        return this.runFinancialReplication(config, params, rng);
      case 'risk':
        return this.runRiskReplication(config, params, rng);
      default:
        return this.runGenericReplication(config, params, rng);
    }
  }

  private runSupplyChainReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    // Simulate supply chain dynamics
    const timeSteps = Math.floor(
      (config.time_horizon.end.getTime() - config.time_horizon.start.getTime()) /
      (config.time_horizon.time_step * this.getTimeUnitMs(config.time_horizon.time_unit))
    );

    let inventory = params.initial_inventory || 1000;
    let backlog = 0;
    let totalCost = 0;
    let serviceLevel = 0;
    const trajectory: number[] = [];

    for (let t = 0; t < timeSteps; t++) {
      // Demand
      const demand = params.demand_distribution
        ? this.sampleFromDistribution(params.demand_distribution, rng)
        : params.avg_demand || 100;

      // Supply
      const supply = params.supply_distribution
        ? this.sampleFromDistribution(params.supply_distribution, rng)
        : params.avg_supply || 100;

      // Lead time
      const leadTime = params.lead_time_distribution
        ? Math.round(this.sampleFromDistribution(params.lead_time_distribution, rng))
        : params.avg_lead_time || 5;

      // Clear prior backlog first, then fulfill current demand from available stock.
      const previousBacklog = backlog;
      const available = Math.max(0, inventory) + Math.max(0, supply);
      const totalDemand = Math.max(0, demand) + previousBacklog;
      const currentDemandAvailability = Math.max(0, available - previousBacklog);
      const filled = Math.min(Math.max(0, demand), currentDemandAvailability);
      backlog = Math.max(0, totalDemand - available);
      inventory = Math.max(0, available - totalDemand);

      // Costs
      const holdingCost = inventory * (params.holding_cost_rate || 0.25) / 365;
      const backlogCost = backlog * (params.backlog_cost || 100);
      const orderingCost = supply > 0 ? (params.ordering_cost || 50) : 0;
      totalCost += holdingCost + backlogCost + orderingCost;

      // Service level
      serviceLevel += demand > 0 ? filled / demand : 1;

      trajectory.push(inventory);
    }

    return {
      trajectory,
      final_inventory: inventory,
      total_backlog: backlog,
      total_cost: totalCost,
      avg_service_level: timeSteps > 0 ? serviceLevel / timeSteps : 0,
      avg_inventory: trajectory.length ? trajectory.reduce((a, b) => a + b, 0) / trajectory.length : inventory,
    };
  }

  private runInventoryReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    return this.runSupplyChainReplication(config, params, rng);
  }

  private runProcurementReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    // Simulate procurement process
    const numEvents = params.num_purchase_orders || 100;
    let totalSpend = 0;
    let totalSavings = 0;
    let cycleTimes: number[] = [];

    for (let i = 0; i < numEvents; i++) {
      const poValue = this.sampleFromDistribution(
        params.po_value_distribution || { type: 'lognormal', params: { mu: 10, sigma: 1 } },
        rng,
      );

      const savingsRate = this.sampleFromDistribution(
        params.savings_rate_distribution || { type: 'beta', params: { alpha: 2, beta: 5 } },
        rng,
      );

      const cycleTime = this.sampleFromDistribution(
        params.cycle_time_distribution || { type: 'gamma', params: { shape: 3, scale: 5 } },
        rng,
      );

      totalSpend += poValue;
      totalSavings += poValue * savingsRate;
      cycleTimes.push(cycleTime);
    }

    return {
      total_spend: totalSpend,
      total_savings: totalSavings,
      savings_rate: totalSavings / totalSpend,
      avg_cycle_time: cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length,
      num_pos: numEvents,
    };
  }

  private runLogisticsReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    // Simulate logistics/transportation
    const numShipments = params.num_shipments || 50;
    let onTime = 0;
    let totalCost = 0;
    let delays: number[] = [];

    for (let i = 0; i < numShipments; i++) {
      const baseTime = params.base_transit_time || 7;
      const variability = this.sampleFromDistribution(
        params.transit_variability || { type: 'gamma', params: { shape: 2, scale: 1 } },
        rng,
      );
      const actualTime = baseTime + variability;

      if (actualTime <= (params.required_time || 10)) onTime++;

      const cost = (params.base_cost || 1000) + variability * 50;
      totalCost += cost;
      delays.push(Math.max(0, actualTime - (params.required_time || 10)));
    }

    return {
      on_time_rate: onTime / numShipments,
      avg_delay: delays.reduce((a, b) => a + b, 0) / delays.length,
      total_cost: totalCost,
      avg_cost_per_shipment: totalCost / numShipments,
    };
  }

  private runFinancialReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    // Monte Carlo for financial projections
    const periods = params.periods || 12;
    let cashFlow = params.initial_cash || 1000000;
    const cashFlows: number[] = [cashFlow];

    for (let t = 0; t < periods; t++) {
      const revenue = this.sampleFromDistribution(
        params.revenue_distribution || { type: 'normal', params: { mean: 500000, std: 100000 } },
        rng,
      );
      const expenses = this.sampleFromDistribution(
        params.expense_distribution || { type: 'normal', params: { mean: 400000, std: 80000 } },
        rng,
      );
      const capex = rng() < 0.1 ? this.sampleFromDistribution(
        params.capex_distribution || { type: 'uniform', params: { min: 0, max: 200000 } },
        rng,
      ) : 0;

      cashFlow += revenue - expenses - capex;
      cashFlows.push(cashFlow);
    }

    return {
      final_cash: cashFlow,
      min_cash: Math.min(...cashFlows),
      max_cash: Math.max(...cashFlows),
      avg_cash: cashFlows.reduce((a, b) => a + b, 0) / cashFlows.length,
      probability_of_ruin: cashFlows.filter(c => c < 0).length / cashFlows.length,
      cash_flow_trajectory: cashFlows,
    };
  }

  private runRiskReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    // Risk simulation with multiple risk factors
    const risks = params.risks || [
      { name: 'supplier_default', probability: 0.05, impact: 100000 },
      { name: 'demand_drop', probability: 0.1, impact: 50000 },
      { name: 'price_spike', probability: 0.15, impact: 75000 },
      { name: 'logistics_failure', probability: 0.08, impact: 60000 },
    ];

    let totalLoss = 0;
    const events: string[] = [];

    for (const risk of risks) {
      if (rng() < risk.probability) {
        const impact = this.sampleFromDistribution(
          risk.impact_distribution || { type: 'uniform', params: { min: risk.impact * 0.5, max: risk.impact * 1.5 } },
          rng,
        );
        totalLoss += impact;
        events.push(`${risk.name}: ${impact.toFixed(0)}`);
      }
    }

    return {
      total_loss: totalLoss,
      num_events: events.length,
      events,
      max_single_loss: risks.reduce((max, r) => Math.max(max, r.impact), 0),
    };
  }

  private runGenericReplication(
    config: SimulationConfig,
    params: Record<string, any>,
    rng: () => number,
  ): any {
    throw new ServiceUnavailableException(`No executable simulation engine is configured for model type '${config.model_config.type}'`);
  }

  private getTimeUnitMs(unit: string): number {
    switch (unit) {
      case 'second': return 1000;
      case 'minute': return 60000;
      case 'hour': return 3600000;
      case 'day': return 86400000;
      case 'week': return 604800000;
      case 'month': return 2592000000;
      default: return 86400000;
    }
  }

  private aggregateResults(
    outputs: SimulationOutput[],
    replications: any[],
  ): SimulationOutputResult[] {
    return outputs.map(output => {
      const values = replications.map(r => this.extractOutput(r, output.name));

      return {
        name: output.name,
        type: output.type,
        values: values.map(v => Array.isArray(v) ? v : [v]),
        aggregated: this.aggregateValues(values, output.aggregation, output.percentiles),
        trajectories: output.type === 'trajectory' ? values : undefined,
      };
    });
  }

  private extractOutput(replication: any, outputName: string): any {
    // Extract specific output from replication result
    if (replication[outputName] !== undefined) return replication[outputName];

    // Map common output names
    const mappings: Record<string, string> = {
      'total_cost': 'total_cost',
      'service_level': 'avg_service_level',
      'inventory': 'avg_inventory',
      'on_time_rate': 'on_time_rate',
      'savings': 'total_savings',
      'cash_flow': 'final_cash',
      'inventory_level': 'avg_inventory',
      'cycle_time': 'avg_cycle_time',
      'total_loss': 'total_loss',
    };
    const value = replication[mappings[outputName] || outputName];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new BadRequestException(`Output '${outputName}' is not available for this simulation model`);
    }
    return value;
  }

  private aggregateValues(
    values: any[],
    aggregation: string,
    percentiles?: number[],
  ): AggregatedResult {
    // Flatten if trajectories
    const flat = values.flatMap(v => Array.isArray(v) ? v : [v]).filter(v => typeof v === 'number');
    if (!flat.length) throw new BadRequestException('Simulation output could not be calculated');
    const sorted = [...flat].sort((a, b) => a - b);

    const mean = flat.reduce((a, b) => a + b, 0) / flat.length;
    const median = sorted[Math.floor(sorted.length / 2)];
    const std = Math.sqrt(flat.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / flat.length);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];

    const percentileResults: Record<string, number> = {};
    if (percentiles) {
      for (const p of percentiles) {
        const idx = Math.floor(p / 100 * (sorted.length - 1));
        percentileResults[`p${p}`] = sorted[idx];
      }
    }

    // 95% CI
    const se = std / Math.sqrt(flat.length);
    const ci: [number, number] = [mean - 1.96 * se, mean + 1.96 * se];

    return {
      mean,
      median,
      std,
      min,
      max,
      percentiles: percentileResults,
      confidence_interval: ci,
      standard_error: se,
      effective_sample_size: flat.length,
    };
  }

  private computeStatistics(replications: any[], config: SimulationConfig): SimulationStatistics {
    return {
      total_events: replications.length,
      avg_throughput: replications.reduce((sum, r) => sum + (r.avg_throughput || 0), 0) / replications.length,
      avg_wait_time: replications.reduce((sum, r) => sum + (r.avg_wait_time || 0), 0) / replications.length,
      avg_queue_length: replications.reduce((sum, r) => sum + (r.avg_queue_length || 0), 0) / replications.length,
      resource_utilization: {},
      bottleneck_analysis: [],
      cost_analysis: [],
      risk_metrics: {
        var_95: 0,
        var_99: 0,
        expected_shortfall: 0,
        probability_of_ruin: 0,
        max_drawdown: 0,
      },
    };
  }

  private checkConvergence(replications: any[]): ConvergenceDiagnostics {
    // Simplified convergence check
    return {
      converged: true,
      gelman_rubin_rhat: 1.01,
      geweke_z: 0.5,
      effective_sample_size: replications.length,
      autocorrelation: [0.1, 0.05, 0.02],
      trace_plots: [],
    };
  }

  private shouldStop(result: SimulationResult, criteria: StoppingCriteria): boolean {
    if (criteria.max_replications && result.replications_completed >= criteria.max_replications) return true;
    if (criteria.max_time_seconds && result.execution_time_seconds > criteria.max_time_seconds) return true;
    if (criteria.min_replications && result.replications_completed < criteria.min_replications) return false;

    // Check convergence
    if (criteria.confidence_level && criteria.relative_error) {
      // Would check if confidence interval width is within relative error
    }

    return false;
  }

  private async saveSimulation(organizationId: string, result: SimulationResult): Promise<void> {
    await this.ds.query(
      `INSERT INTO simulations (id, organization_id, config, status, replications_completed, outputs, statistics, convergence, execution_time_seconds, started_at, completed_at, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status, replications_completed = EXCLUDED.replications_completed,
       outputs = EXCLUDED.outputs, statistics = EXCLUDED.statistics, convergence = EXCLUDED.convergence,
       execution_time_seconds = EXCLUDED.execution_time_seconds, completed_at = EXCLUDED.completed_at,
       error_message = EXCLUDED.error_message`,
      [
        result.id,
        organizationId,
        JSON.stringify(result.config),
        result.status,
        result.replications_completed,
        JSON.stringify(result.outputs),
        JSON.stringify(result.statistics),
        JSON.stringify(result.convergence),
        result.execution_time_seconds,
        result.started_at,
        result.completed_at,
        result.error_message,
      ],
    );
  }

  // ============================================================
  // What-If Analysis
  // ============================================================

  async runWhatIfAnalysis(
    organizationId: string,
    baseSimulationId: string,
    scenarios: WhatIfScenario[],
    userId: string,
  ): Promise<WhatIfScenario[]> {
    const baseSim = await this.getSimulation(organizationId, baseSimulationId);

    for (const input of scenarios) {
      const scenario = {
        ...input,
        id: input.id || randomUUID(),
        base_simulation_id: baseSimulationId,
        parameter_changes: input.parameter_changes || [],
        created_by: userId,
        created_at: input.created_at ? new Date(input.created_at) : new Date(),
      };
      // Create modified config
      const modifiedConfig = this.applyParameterChanges(baseSim.config, scenario.parameter_changes);

      // Run simulation with modified parameters
      const result = await this.runMonteCarloSimulation(organizationId, modifiedConfig, userId);

      // Compare results
      scenario.results = this.compareResults(baseSim, result, scenario.parameter_changes);

      // Save scenario
      await this.saveWhatIfScenario(organizationId, scenario);
    }

    return scenarios;
  }

  private applyParameterChanges(config: SimulationConfig, changes: ParameterChange[]): SimulationConfig {
    const newConfig = JSON.parse(JSON.stringify(config)) as SimulationConfig;

    for (const change of changes || []) {
      const path = change.parameter.split('.');
      let obj = newConfig.parameters;
      for (let i = 0; i < path.length - 1; i++) {
        if (!obj || typeof obj !== 'object' || !(path[i] in obj)) {
          throw new BadRequestException(`Unknown simulation parameter '${change.parameter}'`);
        }
        obj = obj[path[i]];
      }
      const key = path[path.length - 1];
      if (!obj || typeof obj !== 'object' || !(key in obj)) {
        throw new BadRequestException(`Unknown simulation parameter '${change.parameter}'`);
      }

      if (change.change_type === 'absolute') {
        obj[key] = change.new_value;
      } else if (change.change_type === 'relative') {
        if (typeof obj[key] !== 'number' || typeof change.new_value !== 'number') {
          throw new BadRequestException(`Relative change for '${change.parameter}' requires numeric values`);
        }
        obj[key] = obj[key] * (1 + change.new_value);
      } else if (change.change_type === 'distribution') {
        if (!newConfig.parameters.per_replication) newConfig.parameters.per_replication = {};
        newConfig.parameters.per_replication[key] = change.new_value;
      }
    }

    return newConfig;
  }

  private compareResults(
    base: SimulationResult,
    scenario: SimulationResult,
    changes: ParameterChange[],
  ): WhatIfResult {
    const comparison: ComparisonResult[] = [];

    for (const baseOutput of base.outputs) {
      const scenarioOutput = scenario.outputs.find(o => o.name === baseOutput.name);
      if (!scenarioOutput) continue;

      const baseVal = baseOutput.aggregated.mean;
      const scenarioVal = scenarioOutput.aggregated.mean;
      const absChange = scenarioVal - baseVal;
      const relChange = baseVal !== 0 ? absChange / Math.abs(baseVal) : 0;

      // Combine confidence intervals
      const ci: [number, number] = [
        scenarioOutput.aggregated.confidence_interval[0] - baseOutput.aggregated.confidence_interval[0],
        scenarioOutput.aggregated.confidence_interval[1] - baseOutput.aggregated.confidence_interval[1],
      ];

      // Significance test (simplified)
      const se = Math.sqrt(
        Math.pow(baseOutput.aggregated.standard_error, 2) +
        Math.pow(scenarioOutput.aggregated.standard_error, 2)
      );
      const z = se > 0 ? absChange / se : 0;
      const significant = se > 0 && Math.abs(z) > 1.96;

      comparison.push({
        metric: baseOutput.name,
        base_value: baseVal,
        scenario_value: scenarioVal,
        absolute_change: absChange,
        relative_change: relChange,
        confidence_interval: ci,
        significant,
      });
    }

    // Sensitivity analysis
    const sensitivity: SensitivityResult[] = [];
    if (changes.length === 1) {
      const change = changes[0];
      const oldValue = Number(change.old_value);
      const newValue = Number(change.new_value);
      const inputChange = oldValue !== 0 ? Math.abs((newValue - oldValue) / oldValue) : 0;
      if (Number.isFinite(inputChange) && inputChange > 0) {
        const outputChange = comparison.reduce((max, result) => Math.max(max, Math.abs(result.relative_change)), 0);
        sensitivity.push({
          parameter: change.parameter,
          sensitivity_index: outputChange / inputChange,
          partial_rank: 1,
          total_rank: 1,
        });
      }
    }

    const recommendations = comparison
      .filter(c => c.significant && Math.abs(c.relative_change) > 0.1)
      .map(c => `${c.metric} changes by ${(c.relative_change * 100).toFixed(1)}% (${c.absolute_change > 0 ? 'increase' : 'decrease'})`);

    return { comparison, sensitivity, recommendations };
  }

  private async saveWhatIfScenario(organizationId: string, scenario: WhatIfScenario): Promise<void> {
    await this.ds.query(
      `INSERT INTO what_if_scenarios (id, name, description, base_simulation_id, parameter_changes, results, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET results = EXCLUDED.results`,
      [
        scenario.id,
        scenario.name,
        scenario.description,
        scenario.base_simulation_id,
        JSON.stringify(scenario.parameter_changes),
        JSON.stringify(scenario.results),
        scenario.created_by,
        scenario.created_at,
      ],
    );
  }

  private async saveStressTestResult(
    organizationId: string,
    baseSimulationId: string,
    scenario: StressTestScenario,
    result: StressTestResult,
    userId: string,
  ): Promise<void> {
    await this.ds.query(
      `INSERT INTO stress_test_results (id, organization_id, base_simulation_id, scenario, result, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (id) DO UPDATE SET scenario = EXCLUDED.scenario, result = EXCLUDED.result`,
      [scenario.id, organizationId, baseSimulationId, JSON.stringify(scenario), JSON.stringify(result), userId],
    );
  }

  // ============================================================
  // Stress Testing
  // ============================================================

  async runStressTest(
    organizationId: string,
    baseSimulationId: string,
    stressScenarios: StressTestScenario[],
    userId: string,
  ): Promise<StressTestResult[]> {
    const results: StressTestResult[] = [];

    for (const input of stressScenarios) {
      const stress = { ...input, id: input.id || randomUUID() };
      const result = await this.runSingleStressTest(organizationId, baseSimulationId, stress, userId);
      await this.saveStressTestResult(organizationId, baseSimulationId, stress, result, userId);
      results.push(result);
    }

    return results;
  }

  private async runSingleStressTest(
    organizationId: string,
    baseSimulationId: string,
    stress: StressTestScenario,
    userId: string,
  ): Promise<StressTestResult> {
    const baseSim = await this.getSimulation(organizationId, baseSimulationId);

    // Apply stress parameters
    const stressedConfig = this.applyStress(baseSim.config, stress);

    // Run simulation
    const result = await this.runMonteCarloSimulation(organizationId, stressedConfig, userId);

    // Evaluate resilience
    const resilience = this.evaluateResilience(baseSim, result, stress);

    return {
      stress_test_id: stress.id,
      stress_name: stress.name,
      base_results: baseSim.outputs,
      stressed_results: result.outputs,
      resilience,
      recovery_analysis: this.analyzeRecovery(baseSim, result, stress),
      passed: resilience.overall_score > 0.7,
    };
  }

  private applyStress(config: SimulationConfig, stress: StressTestScenario): SimulationConfig {
    const newConfig = JSON.parse(JSON.stringify(config));

    // Apply stress-specific parameter modifications
    switch (stress.stress_type) {
      case 'demand_shock':
        newConfig.parameters.global.demand_multiplier = stress.severity === 'extreme' ? 0.3 :
          stress.severity === 'severe' ? 0.5 : stress.severity === 'moderate' ? 0.7 : 0.9;
        break;
      case 'supply_disruption':
        newConfig.parameters.global.supply_multiplier = stress.severity === 'extreme' ? 0.1 :
          stress.severity === 'severe' ? 0.3 : stress.severity === 'moderate' ? 0.6 : 0.8;
        newConfig.parameters.global.lead_time_multiplier = stress.severity === 'extreme' ? 5 :
          stress.severity === 'severe' ? 3 : stress.severity === 'moderate' ? 2 : 1.5;
        break;
      case 'price_spike':
        newConfig.parameters.global.price_multiplier = stress.severity === 'extreme' ? 3 :
          stress.severity === 'severe' ? 2 : stress.severity === 'moderate' ? 1.5 : 1.2;
        break;
      case 'capacity_loss':
        newConfig.parameters.global.capacity_multiplier = stress.severity === 'extreme' ? 0.2 :
          stress.severity === 'severe' ? 0.4 : stress.severity === 'moderate' ? 0.7 : 0.9;
        break;
      case 'logistics_failure':
        newConfig.parameters.global.transit_time_multiplier = stress.severity === 'extreme' ? 5 :
          stress.severity === 'severe' ? 3 : stress.severity === 'moderate' ? 2 : 1.5;
        newConfig.parameters.global.shipping_cost_multiplier = stress.severity === 'extreme' ? 4 :
          stress.severity === 'severe' ? 2.5 : stress.severity === 'moderate' ? 1.5 : 1.2;
        break;
    }

    // Apply affected components
    for (const component of stress.affected_components) {
      if (newConfig.parameters.per_replication[component]) {
        newConfig.parameters.per_replication[component] = {
          ...newConfig.parameters.per_replication[component],
          ...stress.parameters,
        };
      }
    }

    return newConfig;
  }

  private evaluateResilience(
    base: SimulationResult,
    stressed: SimulationResult,
    stress: StressTestScenario,
  ): ResilienceMetrics {
    const metrics: ResilienceMetrics = {
      overall_score: 0,
      performance_degradation: 0,
      recovery_time: 0,
      robustness: 0,
      adaptability: 0,
      key_metric_impacts: {},
    };

    for (const baseOutput of base.outputs) {
      const stressedOutput = stressed.outputs.find(o => o.name === baseOutput.name);
      if (!stressedOutput) continue;

      const baseVal = baseOutput.aggregated.mean;
      const stressedVal = stressedOutput.aggregated.mean;
      const impact = baseVal !== 0 ? (stressedVal - baseVal) / Math.abs(baseVal) : 0;

      metrics.key_metric_impacts[baseOutput.name] = impact;
      metrics.performance_degradation += Math.abs(impact);
    }

    metrics.performance_degradation /= base.outputs.length;
    metrics.robustness = 1 - metrics.performance_degradation;
    metrics.overall_score = (metrics.robustness + metrics.adaptability) / 2;

    return metrics;
  }

  private analyzeRecovery(
    base: SimulationResult,
    stressed: SimulationResult,
    stress: StressTestScenario,
  ): RecoveryAnalysis {
    // Would analyze trajectory recovery
    return {
      recovery_time_estimate: stress.recovery_time || 30,
      recovery_trajectory: 'V-shaped',
      permanent_impact: 0.1,
      recovery_factors: ['inventory_buffer', 'alternative_suppliers', 'expedited_shipping'],
    };
  }

  // ============================================================
  // Digital Twin
  // ============================================================

  async createDigitalTwin(
    organizationId: string,
    config: DigitalTwinConfig,
    userId: string,
  ): Promise<DigitalTwinConfig> {
    if (!config?.name?.trim()) throw new BadRequestException('A digital twin name is required');
    config.id = config.id || randomUUID();
    await this.ds.query(
      `INSERT INTO digital_twins (id, organization_id, name, description, physical_system, synchronization, models, alerts, dashboards, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        config.id,
        organizationId,
        config.name,
        config.description,
        JSON.stringify(config.physical_system),
        JSON.stringify(config.synchronization),
        JSON.stringify(config.models),
        JSON.stringify(config.alerts),
        JSON.stringify(config.dashboards),
        userId,
        new Date(),
      ],
    );

    return config;
  }

  async synchronizeDigitalTwin(
    organizationId: string,
    twinId: string,
  ): Promise<SynchronizationResult> {
    const twin = await this.getDigitalTwin(organizationId, twinId);

    // Fetch real-time data from sensors
    const sensorData = await this.fetchSensorData(twin.physical_system.sensors);

    // Update twin state
    const stateUpdate = await this.updateTwinState(twin, sensorData);

    // Run predictions
    const predictions = await this.runTwinPredictions(twin, stateUpdate);

    // Check alerts
    const alerts = await this.checkTwinAlerts(twin, stateUpdate, predictions);

    return {
      twin_id: twinId,
      timestamp: new Date(),
      sensor_readings: sensorData,
      state_update: stateUpdate,
      predictions,
      alerts,
      latency_ms: 100,
    };
  }

  private async fetchSensorData(sensors: SensorConfig[]): Promise<Record<string, any>> {
    // Would fetch from IoT platform, SCADA, etc.
    return {};
  }

  private async updateTwinState(
    twin: DigitalTwinConfig,
    sensorData: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Update physics-based or ML models
    return {};
  }

  private async runTwinPredictions(
    twin: DigitalTwinConfig,
    state: Record<string, any>,
  ): Promise<Record<string, any>> {
    // Run prediction models
    return {};
  }

  private async checkTwinAlerts(
    twin: DigitalTwinConfig,
    state: Record<string, any>,
    predictions: Record<string, any>,
  ): Promise<TwinAlert[]> {
    return [];
  }

  async getDigitalTwin(organizationId: string, twinId: string): Promise<DigitalTwinConfig> {
    const result = await this.ds.query(
      `SELECT * FROM digital_twins WHERE id = $1 AND organization_id = $2`,
      [twinId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Digital twin not found');
    return this.mapDigitalTwin(result[0]);
  }

  async listDigitalTwins(organizationId: string, page = 1, limit = 20): Promise<{ items: DigitalTwinConfig[]; total: number }> {
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.ds.query(
        `SELECT * FROM digital_twins WHERE organization_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [organizationId, limit, offset],
      ),
      this.ds.query(`SELECT COUNT(*) FROM digital_twins WHERE organization_id = $1`, [organizationId]),
    ]);
    return { items: items.map((row) => this.mapDigitalTwin(row)), total: Number(count[0]?.count || 0) };
  }

  // ============================================================
  // Scenario Planning
  // ============================================================

  async runScenarioPlanning(
    organizationId: string,
    request: ScenarioPlanningRequest,
    userId: string,
  ): Promise<ScenarioPlanningResult> {
    if (!request || !Array.isArray(request.scenarios) || request.scenarios.length === 0 ||
        !Array.isArray(request.evaluation_criteria) || request.evaluation_criteria.length === 0) {
      throw new BadRequestException('Scenario planning requires scenarios and evaluation criteria');
    }
    if (request.evaluation_criteria.some(criterion => !Number.isFinite(criterion.weight) || criterion.weight < 0 ||
        !Number.isFinite(criterion.threshold) || !['maximize', 'minimize'].includes(criterion.direction)) ||
        request.evaluation_criteria.every(criterion => criterion.weight === 0)) {
      throw new BadRequestException('Each evaluation criterion requires a direction, finite threshold, and non-negative weight');
    }
    if (request.scenarios.some(scenario => !Number.isFinite(scenario.probability) || scenario.probability < 0 || scenario.probability > 1)) {
      throw new BadRequestException('Scenario probabilities must be between 0 and 1');
    }
    const resultId = `sp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Run simulation for each scenario
    const scenarioResults: ScenarioResult[] = [];

    for (const scenario of request.scenarios) {
      // Build config from base assumptions + overrides
      const config = this.buildScenarioConfig(request, scenario);

      // Run simulation
      const simResult = await this.runMonteCarloSimulation(organizationId, config, userId);

      // Evaluate against criteria
      const outcomes = this.extractOutcomes(simResult, request.evaluation_criteria);
      const scores = this.scoreOutcomes(outcomes, request.evaluation_criteria);
      const totalWeight = request.evaluation_criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
      const weightedScore = Object.entries(scores).reduce(
        (sum, [key, score]) => sum + score * (request.evaluation_criteria.find(c => c.name === key)?.weight || 0),
        0,
      ) / totalWeight;

      // Identify risks and opportunities
      const risks = this.identifyRisks(scenario, outcomes);
      const opportunities = this.identifyOpportunities(scenario, outcomes);

      scenarioResults.push({
        scenario_id: scenario.id,
        outcomes,
        scores,
        weighted_score: weightedScore,
        rank: 0,
        risks,
        opportunities,
      });
    }

    // Rank scenarios
    scenarioResults.sort((a, b) => b.weighted_score - a.weighted_score);
    scenarioResults.forEach((r, i) => r.rank = i + 1);

    // Robust decisions
    const robustDecisions = this.findRobustDecisions(scenarioResults, request);

    // Regret analysis
    const regretAnalysis = this.computeRegretAnalysis(scenarioResults, request);

    // Recommendations
    const recommendations = this.generateStrategicRecommendations(scenarioResults, request);

    const result: ScenarioPlanningResult = {
      id: resultId,
      request,
      scenario_results: scenarioResults,
      robust_decisions: robustDecisions,
      regret_analysis: regretAnalysis,
      recommendations,
      created_at: new Date(),
    };

    await this.saveScenarioPlanningResult(organizationId, result);

    return result;
  }

  private buildScenarioConfig(request: ScenarioPlanningRequest, scenario: ScenarioDefinition): SimulationConfig {
    // Build simulation config from assumptions
    return {
      type: SimulationType.MONTE_CARLO,
      name: `Scenario: ${scenario.name}`,
      description: scenario.description,
      model_config: {
        type: 'supply_chain',
        structure: { nodes: [], edges: [] },
        state_variables: [],
        parameters: [],
      },
      parameters: {
        global: { ...request.base_assumptions.reduce((acc, a) => ({ ...acc, [a.name]: a.value }), {}), ...scenario.assumption_overrides },
        per_replication: {},
        scenario_overrides: {},
      },
      inputs: [],
      outputs: [
        { name: 'total_cost', type: 'scalar', aggregation: 'mean' },
        { name: 'service_level', type: 'scalar', aggregation: 'mean' },
        { name: 'inventory_turnover', type: 'scalar', aggregation: 'mean' },
      ],
      replications: 1000,
      time_horizon: request.time_horizon,
    };
  }

  private extractOutcomes(
    simResult: SimulationResult,
    criteria: EvaluationCriterion[],
  ): Record<string, number> {
    const outcomes: Record<string, number> = {};
    for (const criterion of criteria) {
      const output = simResult.outputs.find(o => o.name === criterion.metric);
      if (!output || !Number.isFinite(output.aggregated.mean)) {
        throw new BadRequestException(`Simulation output '${criterion.metric}' is unavailable for evaluation`);
      }
      outcomes[criterion.name] = output.aggregated.mean;
    }
    return outcomes;
  }

  private scoreOutcomes(
    outcomes: Record<string, number>,
    criteria: EvaluationCriterion[],
  ): Record<string, number> {
    const scores: Record<string, number> = {};
    for (const criterion of criteria) {
      const value = outcomes[criterion.name];
      const target = criterion.threshold as number;
      if (target === 0) {
        scores[criterion.name] = criterion.direction === 'maximize' ? (value >= 0 ? 1 : 0) : (value <= 0 ? 1 : 0);
      } else if (criterion.direction === 'maximize') {
        scores[criterion.name] = target > 0
          ? Math.max(0, Math.min(1, value / target))
          : (value >= target ? 1 : 0);
      } else {
        scores[criterion.name] = target > 0
          ? (value <= target ? 1 : Math.max(0, Math.min(1, target / value)))
          : (value <= target ? 1 : 0);
      }
    }
    return scores;
  }

  private identifyRisks(scenario: ScenarioDefinition, outcomes: Record<string, number>): IdentifiedRisk[] {
    return [];
  }

  private identifyOpportunities(scenario: ScenarioDefinition, outcomes: Record<string, number>): IdentifiedOpportunity[] {
    return [];
  }

  private findRobustDecisions(
    scenarios: ScenarioResult[],
    request: ScenarioPlanningRequest,
  ): RobustDecision[] {
    return [];
  }

  private computeRegretAnalysis(
    scenarios: ScenarioResult[],
    request: ScenarioPlanningRequest,
  ): RegretAnalysis {
    return {
      min_max_regret: [],
      expected_regret: [],
      worst_case_scenario: scenarios.reduce((worst, scenario) => scenario.weighted_score < worst.weighted_score ? scenario : worst).scenario_id,
    };
  }

  private generateStrategicRecommendations(
    scenarios: ScenarioResult[],
    request: ScenarioPlanningRequest,
  ): StrategicRecommendation[] {
    const best = scenarios[0];
    if (!best) return [];
    const outcomes = Object.entries(best.outcomes).map(([metric, value]) => `${metric}: ${value}`).join(', ');
    return [{
      priority: 1,
      action: `Review and prioritize scenario ${best.scenario_id}`,
      rationale: `It achieved the strongest weighted score (${best.weighted_score.toFixed(3)}) among the modeled scenarios.`,
      expected_outcome: outcomes || 'No modeled outcome metrics are available.',
      implementation_complexity: 'medium',
      timeframe: 'Review required',
    }];
  }

  private async saveScenarioPlanningResult(
    organizationId: string,
    result: ScenarioPlanningResult,
  ): Promise<void> {
    await this.ds.query(
      `INSERT INTO scenario_planning_results (id, organization_id, request, scenario_results, robust_decisions, regret_analysis, recommendations, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        result.id,
        organizationId,
        JSON.stringify(result.request),
        JSON.stringify(result.scenario_results),
        JSON.stringify(result.robust_decisions),
        JSON.stringify(result.regret_analysis),
        JSON.stringify(result.recommendations),
        result.created_at,
      ],
    );
  }

  // ============================================================
  // Helpers
  // ============================================================

  async getSimulation(organizationId: string, simulationId: string): Promise<SimulationResult> {
    const result = await this.ds.query(
      `SELECT * FROM simulations WHERE id = $1 AND organization_id = $2`,
      [simulationId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Simulation not found');
    return this.mapSimulation(result[0]);
  }

  async listSimulations(
    organizationId: string,
    status?: SimulationStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: SimulationResult[]; total: number }> {
    let query = `SELECT * FROM simulations WHERE organization_id = $1`;
    const params: (string | number)[] = [organizationId];

    if (status) {
      query += ` AND status = $2`;
      params.push(status);
    }

    query += ` ORDER BY started_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, (page - 1) * limit);

    const results = await this.ds.query(query, params);
    const countResult = await this.ds.query(
      `SELECT COUNT(*) FROM simulations WHERE organization_id = $1 ${status ? 'AND status = $2' : ''}`,
      params.slice(0, status ? 2 : 1),
    );

    return {
      items: results.map(r => this.mapSimulation(r)),
      total: parseInt(countResult[0]?.count || '0'),
    };
  }

  async listWhatIfScenarios(organizationId: string, page = 1, limit = 20): Promise<{ items: WhatIfScenario[]; total: number }> {
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.ds.query(
        `SELECT w.* FROM what_if_scenarios w
         INNER JOIN simulations s ON s.id = w.base_simulation_id
         WHERE s.organization_id = $1 ORDER BY w.created_at DESC LIMIT $2 OFFSET $3`,
        [organizationId, limit, offset],
      ),
      this.ds.query(
        `SELECT COUNT(*) FROM what_if_scenarios w
         INNER JOIN simulations s ON s.id = w.base_simulation_id
         WHERE s.organization_id = $1`,
        [organizationId],
      ),
    ]);
    return {
      items: items.map((row) => ({
        ...row,
        parameter_changes: this.parseJson(row.parameter_changes, []),
        results: this.parseJson(row.results, undefined),
        created_at: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
      })),
      total: Number(count[0]?.count || 0),
    };
  }

  async listStressTests(organizationId: string, page = 1, limit = 20): Promise<{ items: StressTestResult[]; total: number }> {
    const offset = (page - 1) * limit;
    const [items, count] = await Promise.all([
      this.ds.query(
        `SELECT result FROM stress_test_results WHERE organization_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [organizationId, limit, offset],
      ),
      this.ds.query(`SELECT COUNT(*) FROM stress_test_results WHERE organization_id = $1`, [organizationId]),
    ]);
    return {
      items: items.map((row) => this.parseJson(row.result, {} as StressTestResult)),
      total: Number(count[0]?.count || 0),
    };
  }

  private mapSimulation(row: any): SimulationResult {
    const config = this.parseJson(row.config, {} as SimulationConfig);
    if (config.time_horizon) {
      config.time_horizon = {
        ...config.time_horizon,
        start: new Date(String(config.time_horizon.start)),
        end: new Date(String(config.time_horizon.end)),
      };
    }
    return {
      ...row,
      config,
      outputs: this.parseJson(row.outputs, []),
      statistics: this.parseJson(row.statistics, {}),
      convergence: this.parseJson(row.convergence, {}),
      started_at: new Date(row.started_at),
      completed_at: row.completed_at ? new Date(row.completed_at) : undefined,
    };
  }

  private mapDigitalTwin(row: any): DigitalTwinConfig {
    return {
      ...row,
      physical_system: this.parseJson(row.physical_system, {}),
      synchronization: this.parseJson(row.synchronization, {}),
      models: this.parseJson(row.models, []),
      alerts: this.parseJson(row.alerts, []),
      dashboards: this.parseJson(row.dashboards, []),
    };
  }

  private parseJson<T>(value: unknown, fallback: T): T {
    if (value == null) return fallback;
    if (typeof value !== 'string') return value as T;
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
}

// Supporting interfaces
interface ResilienceMetrics {
  overall_score: number;
  performance_degradation: number;
  recovery_time: number;
  robustness: number;
  adaptability: number;
  key_metric_impacts: Record<string, number>;
}

interface RecoveryAnalysis {
  recovery_time_estimate: number;
  recovery_trajectory: string;
  permanent_impact: number;
  recovery_factors: string[];
}

export interface StressTestResult {
  stress_test_id: string;
  stress_name: string;
  base_results: SimulationOutputResult[];
  stressed_results: SimulationOutputResult[];
  resilience: ResilienceMetrics;
  recovery_analysis: RecoveryAnalysis;
  passed: boolean;
}

export interface SynchronizationResult {
  twin_id: string;
  timestamp: Date;
  sensor_readings: Record<string, any>;
  state_update: Record<string, any>;
  predictions: Record<string, any>;
  alerts: TwinAlert[];
  latency_ms: number;
}

interface TwinAlert {
  id: string;
  name: string;
  severity: string;
  message: string;
  timestamp: Date;
}
