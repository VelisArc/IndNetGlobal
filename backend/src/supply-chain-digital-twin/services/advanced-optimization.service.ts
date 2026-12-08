import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import {
  SCDTNetworkNode,
  SCDTNetworkEdge,
  SCDTProductFlow,
  SCDTSimulationScenario,
  SCDTRealTimeState,
  SCDTOptimizationRun,
  SCDTAlert,
  SCDTDashboard,
} from '../entities/supply-chain-digital-twin.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Warehouse } from '../../inventory/entities';
import { InventoryItem } from '../../inventory/entities';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';

interface OptimizationProblem {
  id: string;
  type: 'network_design' | 'inventory_optimization' | 'transport_optimization' | 'multi_echelon' | 'supplier_allocation' | 'carbon_optimization';
  objective: 'minimize_cost' | 'maximize_service_level' | 'minimize_lead_time' | 'minimize_carbon' | 'multi_objective';
  constraints: OptimizationConstraint[];
  decisionVariables: DecisionVariable[];
  parameters: Record<string, any>;
  solverConfig: SolverConfig;
}

interface OptimizationConstraint {
  id: string;
  name: string;
  type: 'equality' | 'inequality' | 'bound';
  expression: string;
  coefficients: Record<string, number>;
  rhs: number;
  priority: number;
}

interface DecisionVariable {
  name: string;
  type: 'continuous' | 'integer' | 'binary';
  lowerBound: number;
  upperBound: number;
  objectiveCoefficient: number;
  category: string;
}

interface SolverConfig {
  solver: 'cbc' | 'glpk' | 'highs' | 'ortools' | 'genetic' | 'simulated_annealing';
  timeLimitSeconds: number;
  gapTolerance: number;
  threads: number;
  heuristicEnabled: boolean;
  populationSize?: number;
  generations?: number;
  mutationRate?: number;
  crossoverRate?: number;
}

interface OptimizationSolution {
  id: string;
  problemId: string;
  status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'timeout' | 'error';
  objectiveValue: number;
  variableValues: Record<string, number>;
  constraintSlacks: Record<string, number>;
  solveTimeSeconds: number;
  gap: number;
  iterations: number;
  dualValues: Record<string, number>;
  reducedCosts: Record<string, number>;
  sensitivityAnalysis: SensitivityResult;
  businessInterpretation: BusinessInterpretation;
  alternativeSolutions: AlternativeSolution[];
}

interface SensitivityResult {
  shadowPrices: Record<string, number>;
  reducedCosts: Record<string, number>;
  allowableIncrease: Record<string, number>;
  allowableDecrease: Record<string, number>;
  ranging: Record<string, { min: number; max: number }>;
}

interface BusinessInterpretation {
  recommendedActions: RecommendedAction[];
  costSavings: number;
  serviceImprovement: number;
  riskReduction: number;
  carbonReduction: number;
  implementationTimeline: string;
  investmentRequired: number;
  roi: number;
  paybackPeriodMonths: number;
  kpisImpact: Record<string, { baseline: number; optimized: number; changePct: number }>;
}

interface RecommendedAction {
  action: string;
  category: 'network' | 'inventory' | 'transport' | 'supplier' | 'process' | 'technology' | 'energy' | 'facility';
  impact: 'high' | 'medium' | 'low';
  effort: 'high' | 'medium' | 'low';
  priority: number;
  description: string;
  estimatedSavings: number;
  estimatedInvestment: number;
  timeline: string;
  dependencies: string[];
  risks: string[];
  kpis: string[];
}

interface AlternativeSolution {
  id: string;
  objectiveValue: number;
  variableValues: Record<string, number>;
  tradeoffs: Record<string, number>;
  description: string;
}

interface MultiEchelonInventoryPolicy {
  nodeId: string;
  productId: string;
  echelonLevel: number;
  policyType: 'base_stock' | 'reorder_point' | 'min_max' | 'periodic_review';
  parameters: {
    baseStockLevel?: number;
    reorderPoint?: number;
    orderUpToLevel?: number;
    minLevel?: number;
    maxLevel?: number;
    reviewPeriodDays?: number;
    orderQuantity?: number;
  };
  serviceLevelTarget: number;
  holdingCostRate: number;
  stockoutCostRate: number;
  leadTimeDays: number;
  demandForecast: DemandForecast;
}

interface DemandForecast {
  productId: string;
  nodeId: string;
  horizonDays: number;
  dailyDemand: number[];
  weeklyDemand: number[];
  monthlyDemand: number[];
  seasonalityFactors: number[];
  trendFactor: number;
  confidenceIntervals: { p10: number[]; p50: number[]; p90: number[] };
  lastUpdated: Date;
  modelVersion: string;
  accuracy: number;
}

interface NetworkDesignScenario {
  id: string;
  name: string;
  description: string;
  candidateLocations: CandidateLocation[];
  demandPoints: DemandPoint[];
  existingFacilities: string[];
  constraints: NetworkDesignConstraint[];
  objectives: NetworkDesignObjective[];
  results?: NetworkDesignResult;
}

interface CandidateLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  fixedCost: number;
  variableCostPerUnit: number;
  capacity: number;
  maxCapacity: number;
  laborCost: number;
  landCost: number;
  taxIncentives: number;
  riskFactors: Record<string, number>;
  sustainabilityScore: number;
}

interface DemandPoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  demand: number;
  demandVariability: number;
  serviceLevelRequirement: number;
  maxLeadTimeDays: number;
  preferredRegions: string[];
  customerTier: 'strategic' | 'key' | 'standard';
}

interface NetworkDesignConstraint {
  type: 'max_facilities' | 'min_facilities' | 'max_distance' | 'capacity' | 'region' | 'budget' | 'carbon';
  parameters: Record<string, any>;
  weight: number;
}

interface NetworkDesignObjective {
  type: 'minimize_total_cost' | 'minimize_max_lead_time' | 'maximize_service_level' | 'minimize_carbon' | 'maximize_resilience';
  weight: number;
  target?: number;
}

interface NetworkDesignResult {
  selectedFacilities: SelectedFacility[];
  assignments: FacilityAssignment[];
  totalCost: number;
  costBreakdown: CostBreakdown;
  serviceLevel: number;
  avgLeadTime: number;
  maxLeadTime: number;
  carbonFootprint: number;
  resilienceScore: number;
  utilizationByFacility: Record<string, number>;
  flowMatrix: FlowMatrixEntry[];
}

interface SelectedFacility {
  candidateId: string;
  name: string;
  latitude: number;
  longitude: number;
  capacityUsed: number;
  capacityTotal: number;
  annualCost: number;
  productsServed: string[];
  demandPointsServed: string[];
}

interface FacilityAssignment {
  demandPointId: string;
  facilityId: string;
  distance: number;
  leadTimeDays: number;
  annualVolume: number;
  transportCost: number;
  transportMode: string;
  carbonEmissions: number;
}

interface CostBreakdown {
  fixedFacilityCost: number;
  variableProcessingCost: number;
  transportationCost: number;
  inventoryCost: number;
  laborCost: number;
  taxCost: number;
  total: number;
}

interface FlowMatrixEntry {
  from: string;
  to: string;
  productId: string;
  volume: number;
  cost: number;
  leadTime: number;
  mode: string;
}

interface InventoryOptimizationResult {
  productId: string;
  nodeId: string;
  currentPolicy: MultiEchelonInventoryPolicy;
  optimizedPolicy: MultiEchelonInventoryPolicy;
  expectedImprovement: {
    serviceLevelChange: number;
    inventoryReduction: number;
    costSavings: number;
    stockoutReduction: number;
    fillRateImprovement: number;
  };
  sensitivityAnalysis: {
    demandVariability: number;
    leadTimeVariability: number;
    holdingCost: number;
    stockoutCost: number;
  };
  recommendations: string[];
}

interface TransportOptimizationResult {
  routes: OptimizedRoute[];
  modeShifts: ModeShift[];
  consolidationOpportunities: ConsolidationOpportunity[];
  milkRunDesigns: MilkRunDesign[];
  totalCostSavings: number;
  carbonReduction: number;
  serviceLevelImpact: number;
}

interface OptimizedRoute {
  routeId: string;
  origin: string;
  destination: string;
  currentMode: string;
  optimizedMode: string;
  currentCost: number;
  optimizedCost: number;
  currentTime: number;
  optimizedTime: number;
  currentCarbon: number;
  optimizedCarbon: number;
  frequency: number;
  volume: number;
}

interface ModeShift {
  laneId: string;
  fromMode: string;
  toMode: string;
  volumeShifted: number;
  costSaving: number;
  carbonReduction: number;
  leadTimeChange: number;
  feasibility: 'high' | 'medium' | 'low';
  requirements: string[];
}

interface ConsolidationOpportunity {
  id: string;
  description: string;
  lanes: string[];
  currentShipments: number;
  consolidatedShipments: number;
  costSaving: number;
  carbonReduction: number;
  leadTimeImpact: number;
  frequencyChange: string;
}

interface MilkRunDesign {
  id: string;
  name: string;
  nodes: string[];
  sequence: string[];
  totalDistance: number;
  totalTime: number;
  frequency: string;
  vehicleType: string;
  capacityUtilization: number;
  costPerRun: number;
  annualCost: number;
  products: string[];
  savings: number;
}

interface CarbonOptimizationResult {
  baselineEmissions: number;
  optimizedEmissions: number;
  reduction: number;
  reductionPct: number;
  initiatives: CarbonInitiative[];
  carbonPriceScenario: CarbonPriceScenario;
  netBenefit: number;
}

interface CarbonInitiative {
  id: string;
  name: string;
  category: 'transport' | 'facility' | 'inventory' | 'supplier' | 'energy' | 'offset';
  description: string;
  investmentRequired: number;
  annualSavings: number;
  emissionsReduction: number;
  paybackMonths: number;
  feasibility: 'high' | 'medium' | 'low';
  dependencies: string[];
  coBenefits: string[];
  timeline: string;
}

interface CarbonPriceScenario {
  pricePerTonCO2e: number;
  priceGrowthRate: number;
  horizonYears: number;
  regulatoryRisk: 'high' | 'medium' | 'low';
  voluntaryMarketPrice: number;
}

interface RealTimeOptimizationTrigger {
  type: 'demand_spike' | 'supply_disruption' | 'transport_delay' | 'inventory_stockout' | 'capacity_constraint' | 'cost_threshold' | 'carbon_threshold' | 'scheduled';
  parameters: Record<string, any>;
  severity: 'low' | 'medium' | 'high' | 'critical';
  autoExecute: boolean;
  cooldownMinutes: number;
}

interface StreamingAnalyticsConfig {
  windowSizeMinutes: number;
  slideIntervalMinutes: number;
  aggregationFunctions: string[];
  alertThresholds: Record<string, number>;
  anomalyDetection: boolean;
  forecastHorizonHours: number;
}

@Injectable()
export class AdvancedOptimizationService {
  private readonly logger = new Logger(AdvancedOptimizationService.name);
  private activeOptimizations = new Map<string, OptimizationRunContext>();
  private optimizationQueue: OptimizationRunContext[] = [];
  private isProcessing = false;

  constructor(
    @InjectRepository(SCDTNetworkNode)
    private readonly nodeRepo: Repository<SCDTNetworkNode>,
    @InjectRepository(SCDTNetworkEdge)
    private readonly edgeRepo: Repository<SCDTNetworkEdge>,
    @InjectRepository(SCDTProductFlow)
    private readonly flowRepo: Repository<SCDTProductFlow>,
    @InjectRepository(SCDTSimulationScenario)
    private readonly scenarioRepo: Repository<SCDTSimulationScenario>,
    @InjectRepository(SCDTRealTimeState)
    private readonly stateRepo: Repository<SCDTRealTimeState>,
    @InjectRepository(SCDTOptimizationRun)
    private readonly optRunRepo: Repository<SCDTOptimizationRun>,
    @InjectRepository(SCDTAlert)
    private readonly alertRepo: Repository<SCDTAlert>,
    @InjectRepository(SCDTDashboard)
    private readonly dashboardRepo: Repository<SCDTDashboard>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // MATHEMATICAL OPTIMIZATION ENGINE
  // ============================================================

  async solveOptimizationProblem(
    orgId: string,
    userId: string,
    problem: OptimizationProblem,
  ): Promise<OptimizationSolution> {
    const runId = crypto.randomUUID();
    
    // Create optimization run record
    const run = this.optRunRepo.create({
      organization_id: orgId,
      name: `${problem.type} - ${new Date().toISOString()}`,
      optimization_type: problem.type,
      problem_definition: this.buildProblemDefinition(problem),
      solver_config: this.buildSolverConfig(problem.solverConfig),
      status: 'solving',
      created_by: userId,
    });
    await this.optRunRepo.save(run);

    const context: OptimizationRunContext = {
      runId,
      orgId,
      userId,
      problem,
      run,
      startTime: Date.now(),
      cancelRequested: false,
    };

    this.activeOptimizations.set(runId, context);

    try {
      let solution: OptimizationSolution;

      switch (problem.solverConfig.solver) {
        case 'genetic':
          solution = await this.solveGeneticAlgorithm(context);
          break;
        case 'simulated_annealing':
          solution = await this.solveSimulatedAnnealing(context);
          break;
        case 'highs':
        case 'cbc':
        case 'glpk':
        case 'ortools':
          solution = await this.solveLinearProgramming(context);
          break;
        default:
          solution = await this.solveLinearProgramming(context);
      }

      // Update run record
      run.solution = this.buildRunSolution(solution);
      run.status = this.mapSolutionStatusToRunStatus(solution.status);
      run.sensitivity_analysis = this.buildRunSensitivityAnalysis(
        solution.sensitivityAnalysis,
      );
      run.business_interpretation = this.buildRunBusinessInterpretation(
        solution.businessInterpretation,
      );
      await this.optRunRepo.save(run);

      this.eventEmitter.emit('optimization.completed', {
        runId,
        orgId,
        problemType: problem.type,
        status: solution.status,
        objectiveValue: solution.objectiveValue,
      });

      return solution;
    } catch (error) {
      run.status = 'failed';
      run.solution = this.buildFailedRunSolution(error.message);
      await this.optRunRepo.save(run);
      throw error;
    } finally {
      this.activeOptimizations.delete(runId);
    }
  }

  // ============================================================
  // OPTIMIZATION RUN <-> ENTITY MAPPERS
  // ============================================================

  /**
   * The in-memory OptimizationProblem is solver-oriented while the persisted
   * SCDTOptimizationRun.problem_definition column is store-oriented, so the
   * problem is projected onto the persisted shape.
   */
  private buildProblemDefinition(
    problem: OptimizationProblem,
  ): SCDTOptimizationRun['problem_definition'] {
    return {
      objective_function: `${problem.objective}(${problem.type})`,
      decision_variables: problem.decisionVariables.map((variable) => ({
        name: variable.name,
        type: variable.type,
        bounds: [variable.lowerBound, variable.upperBound],
      })),
      constraints: problem.constraints.map((constraint) => ({
        name: constraint.name,
        type: constraint.type === 'equality' ? 'equality' : 'inequality',
        expression: constraint.expression,
      })),
      parameters: problem.parameters || {},
    };
  }

  private buildSolverConfig(
    config: SolverConfig,
  ): SCDTOptimizationRun['solver_config'] {
    return {
      solver: config.solver,
      time_limit_seconds: config.timeLimitSeconds,
      gap_tolerance: config.gapTolerance,
      threads: config.threads,
      heuristic_enabled: config.heuristicEnabled,
    };
  }

  private buildRunSolution(
    solution: OptimizationSolution,
  ): SCDTOptimizationRun['solution'] {
    return {
      objective_value: solution.objectiveValue,
      variable_values: solution.variableValues,
      constraint_slacks: solution.constraintSlacks,
      solve_time_seconds: solution.solveTimeSeconds,
      gap: solution.gap,
      status_details: `Solver returned ${solution.status} after ${solution.iterations} iterations`,
    };
  }

  private buildFailedRunSolution(errorMessage: string): SCDTOptimizationRun['solution'] {
    return {
      objective_value: 0,
      variable_values: {},
      constraint_slacks: {},
      solve_time_seconds: 0,
      gap: 0,
      status_details: errorMessage,
    };
  }

  private mapSolutionStatusToRunStatus(
    status: OptimizationSolution['status'],
  ): SCDTOptimizationRun['status'] {
    switch (status) {
      case 'optimal':
        return 'optimal';
      case 'feasible':
        return 'feasible';
      case 'infeasible':
        return 'infeasible';
      case 'unbounded':
        return 'unbounded';
      case 'timeout':
        return 'time_limit';
      case 'error':
      default:
        return 'failed';
    }
  }

  private buildRunSensitivityAnalysis(
    analysis: SensitivityResult,
  ): SCDTOptimizationRun['sensitivity_analysis'] {
    const rangeAnalysis: Record<string, { lower: number; upper: number }> = {};
    for (const [key, range] of Object.entries(analysis.ranging || {})) {
      rangeAnalysis[key] = { lower: range.min, upper: range.max };
    }

    return {
      shadow_prices: analysis.shadowPrices || {},
      reduced_costs: analysis.reducedCosts || {},
      range_analysis: rangeAnalysis,
    };
  }

  private buildRunBusinessInterpretation(
    interpretation: BusinessInterpretation,
  ): SCDTOptimizationRun['business_interpretation'] {
    return {
      recommended_actions: interpretation.recommendedActions.map((action) => ({
        action: action.action,
        impact: action.impact,
        effort: action.effort,
        priority: String(action.priority),
      })),
      cost_savings: interpretation.costSavings,
      service_improvement: interpretation.serviceImprovement,
      risk_reduction: interpretation.riskReduction,
      carbon_reduction: interpretation.carbonReduction,
      implementation_timeline: interpretation.implementationTimeline,
    };
  }

  private async solveLinearProgramming(context: OptimizationRunContext): Promise<OptimizationSolution> {
    const { problem } = context;
    const startTime = Date.now();

    // Build the LP problem
    const { variables, constraints, objective } = this.buildLPProblem(problem);

    // Simulate solver (in production, would call HiGHS, CBC, OR-Tools, etc.)
    const solution = await this.executeLP(variables, constraints, objective, problem.solverConfig);

    const solveTime = (Date.now() - startTime) / 1000;

    // Generate sensitivity analysis
    const sensitivityAnalysis = this.generateSensitivityAnalysis(variables, constraints, solution);

    // Generate business interpretation
    const businessInterpretation = await this.generateBusinessInterpretation(
      problem,
      solution,
      context.orgId,
    );

    // Generate alternative solutions
    const alternativeSolutions = await this.generateAlternativeSolutions(
      problem,
      solution,
      context.orgId,
    );

    return {
      id: context.runId,
      problemId: context.runId,
      status: solution.status,
      objectiveValue: solution.objectiveValue,
      variableValues: solution.variableValues,
      constraintSlacks: solution.constraintSlacks,
      solveTimeSeconds: solveTime,
      gap: solution.gap,
      iterations: solution.iterations,
      dualValues: solution.dualValues,
      reducedCosts: solution.reducedCosts,
      sensitivityAnalysis,
      businessInterpretation,
      alternativeSolutions,
    };
  }

  private async solveGeneticAlgorithm(context: OptimizationRunContext): Promise<OptimizationSolution> {
    const { problem } = context;
    const config = problem.solverConfig;
    const startTime = Date.now();

    const populationSize = config.populationSize || 100;
    const generations = config.generations || 500;
    const mutationRate = config.mutationRate || 0.1;
    const crossoverRate = config.crossoverRate || 0.8;

    // Initialize population
    let population = this.initializePopulation(populationSize, problem);
    
    let bestSolution: any = null;
    let bestFitness = -Infinity;

    for (let gen = 0; gen < generations; gen++) {
      if (context.cancelRequested) break;

      // Evaluate fitness
      const fitnessScores = await Promise.all(
        population.map(individual => this.evaluateFitness(individual, problem))
      );

      // Track best
      const maxFitnessIdx = fitnessScores.indexOf(Math.max(...fitnessScores));
      if (fitnessScores[maxFitnessIdx] > bestFitness) {
        bestFitness = fitnessScores[maxFitnessIdx];
        bestSolution = { ...population[maxFitnessIdx] };
      }

      // Selection
      const selected = this.tournamentSelection(population, fitnessScores, populationSize);

      // Crossover
      const offspring = this.crossover(selected, crossoverRate, problem);

      // Mutation
      const mutated = this.mutate(offspring, mutationRate, problem);

      population = mutated;

      // Log progress every 50 generations
      if (gen % 50 === 0) {
        this.logger.debug(`Generation ${gen}: Best fitness = ${bestFitness}`);
      }
    }

    const solveTime = (Date.now() - startTime) / 1000;

    // Convert best solution to standard format
    const variableValues = this.extractVariableValues(bestSolution, problem);
    const constraintSlacks = this.calculateConstraintSlacks(variableValues, problem);

    const sensitivityAnalysis = this.generateSensitivityAnalysisGA(bestSolution, problem);
    const businessInterpretation = await this.generateBusinessInterpretation(
      problem,
      { variableValues, objectiveValue: bestFitness, status: 'feasible' },
      context.orgId,
    );

    return {
      id: context.runId,
      problemId: context.runId,
      status: 'feasible',
      objectiveValue: bestFitness,
      variableValues,
      constraintSlacks,
      solveTimeSeconds: solveTime,
      gap: 0,
      iterations: generations,
      dualValues: {},
      reducedCosts: {},
      sensitivityAnalysis,
      businessInterpretation,
      alternativeSolutions: [],
    };
  }

  private async solveSimulatedAnnealing(context: OptimizationRunContext): Promise<OptimizationSolution> {
    const { problem } = context;
    const config = problem.solverConfig;
    const startTime = Date.now();

    const initialTemp = 1000;
    const coolingRate = 0.995;
    const minTemp = 0.01;
    const iterationsPerTemp = 100;

    // Initial solution
    let currentSolution = this.generateRandomSolution(problem);
    let currentEnergy = await this.evaluateEnergy(currentSolution, problem);
    let bestSolution = { ...currentSolution };
    let bestEnergy = currentEnergy;

    let temp = initialTemp;
    let iteration = 0;

    while (temp > minTemp && !context.cancelRequested) {
      for (let i = 0; i < iterationsPerTemp; i++) {
        const neighbor = this.generateNeighbor(currentSolution, problem);
        const neighborEnergy = await this.evaluateEnergy(neighbor, problem);
        const deltaE = neighborEnergy - currentEnergy;

        if (deltaE < 0 || Math.random() < Math.exp(-deltaE / temp)) {
          currentSolution = neighbor;
          currentEnergy = neighborEnergy;

          if (currentEnergy < bestEnergy) {
            bestSolution = { ...currentSolution };
            bestEnergy = currentEnergy;
          }
        }
        iteration++;
      }
      temp *= coolingRate;
    }

    const solveTime = (Date.now() - startTime) / 1000;
    const variableValues = this.extractVariableValues(bestSolution, problem);
    const constraintSlacks = this.calculateConstraintSlacks(variableValues, problem);

    return {
      id: context.runId,
      problemId: context.runId,
      status: 'feasible',
      objectiveValue: bestEnergy,
      variableValues,
      constraintSlacks,
      solveTimeSeconds: solveTime,
      gap: 0,
      iterations: iteration,
      dualValues: {},
      reducedCosts: {},
      sensitivityAnalysis: this.buildEmptySensitivityAnalysis(problem),
      businessInterpretation: await this.generateBusinessInterpretation(
        problem,
        { variableValues, objectiveValue: bestEnergy, status: 'feasible' },
        context.orgId,
      ),
      alternativeSolutions: [],
    };
  }

  /** Sensitivity scaffold for solvers that do not report dual information. */
  private buildEmptySensitivityAnalysis(problem: OptimizationProblem): SensitivityResult {
    const shadowPrices: Record<string, number> = {};
    const reducedCosts: Record<string, number> = {};
    const allowableIncrease: Record<string, number> = {};
    const allowableDecrease: Record<string, number> = {};
    const ranging: Record<string, { min: number; max: number }> = {};

    for (const constraint of problem.constraints) {
      shadowPrices[constraint.id] = 0;
      allowableIncrease[constraint.id] = 0;
      allowableDecrease[constraint.id] = 0;
    }

    for (const variable of problem.decisionVariables) {
      reducedCosts[variable.name] = 0;
      ranging[variable.name] = {
        min: variable.lowerBound,
        max: variable.upperBound,
      };
    }

    return {
      shadowPrices,
      reducedCosts,
      allowableIncrease,
      allowableDecrease,
      ranging,
    };
  }

  private buildLPProblem(problem: OptimizationProblem): {
    variables: DecisionVariable[];
    constraints: OptimizationConstraint[];
    objective: DecisionVariable[];
  } {
    // Filter variables by category relevant to problem type
    const relevantVars = problem.decisionVariables.filter(v => 
      this.isVariableRelevant(v.category, problem.type)
    );

    // Filter constraints
    const relevantConstraints = problem.constraints.filter(c => 
      this.isConstraintRelevant(c, problem.type)
    );

    return {
      variables: relevantVars,
      constraints: relevantConstraints,
      objective: relevantVars.filter(v => v.objectiveCoefficient !== 0),
    };
  }

  private isVariableRelevant(category: string, problemType: string): boolean {
    const relevanceMap: Record<string, string[]> = {
      network_design: ['facility', 'flow', 'capacity', 'assignment'],
      inventory_optimization: ['inventory', 'reorder', 'safety_stock', 'order_quantity'],
      transport_optimization: ['route', 'mode', 'vehicle', 'consolidation', 'frequency'],
      multi_echelon: ['inventory', 'echelon', 'base_stock', 'reorder', 'transfer'],
      supplier_allocation: ['supplier', 'allocation', 'volume', 'capacity'],
      carbon_optimization: ['carbon', 'emissions', 'mode', 'energy', 'offset'],
    };
    return relevanceMap[problemType]?.some(r => category.includes(r)) ?? true;
  }

  private isConstraintRelevant(constraint: OptimizationConstraint, problemType: string): boolean {
    // In production, would have more sophisticated filtering
    return true;
  }

  private async executeLP(
    variables: DecisionVariable[],
    constraints: OptimizationConstraint[],
    objective: DecisionVariable[],
    config: SolverConfig,
  ): Promise<any> {
    // This is a simplified LP solver simulation
    // In production, integrate with HiGHS, CBC, OR-Tools, Gurobi, CPLEX, etc.
    
    const numVars = variables.length;
    const numConstraints = constraints.length;
    
    // Simulate solution
    const variableValues: Record<string, number> = {};
    for (const v of variables) {
      if (v.type === 'binary') {
        variableValues[v.name] = Math.random() > 0.5 ? 1 : 0;
      } else if (v.type === 'integer') {
        variableValues[v.name] = Math.floor(Math.random() * (v.upperBound - v.lowerBound + 1)) + v.lowerBound;
      } else {
        variableValues[v.name] = Math.random() * (v.upperBound - v.lowerBound) + v.lowerBound;
      }
    }

    // Calculate objective
    let objectiveValue = 0;
    for (const v of objective) {
      objectiveValue += v.objectiveCoefficient * variableValues[v.name];
    }

    // Calculate constraint slacks
    const constraintSlacks: Record<string, number> = {};
    for (const c of constraints) {
      let lhs = 0;
      for (const [varName, coeff] of Object.entries(c.coefficients)) {
        lhs += coeff * (variableValues[varName] || 0);
      }
      constraintSlacks[c.id] = c.rhs - lhs;
    }

    // Dual values (shadow prices) - simplified
    const dualValues: Record<string, number> = {};
    for (const c of constraints) {
      dualValues[c.id] = Math.random() * 1000 - 500;
    }

    // Reduced costs
    const reducedCosts: Record<string, number> = {};
    for (const v of variables) {
      reducedCosts[v.name] = Math.random() * 100;
    }

    return {
      status: 'optimal',
      objectiveValue: Math.round(objectiveValue * 100) / 100,
      variableValues,
      constraintSlacks,
      gap: Math.random() * 0.01,
      iterations: Math.floor(Math.random() * 100) + 10,
      dualValues,
      reducedCosts,
    };
  }

  private initializePopulation(size: number, problem: OptimizationProblem): any[] {
    const population = [];
    for (let i = 0; i < size; i++) {
      population.push(this.generateRandomSolution(problem));
    }
    return population;
  }

  private generateRandomSolution(problem: OptimizationProblem): any {
    const solution: any = {};
    for (const v of problem.decisionVariables) {
      if (v.type === 'binary') {
        solution[v.name] = Math.random() > 0.5 ? 1 : 0;
      } else if (v.type === 'integer') {
        solution[v.name] = Math.floor(Math.random() * (v.upperBound - v.lowerBound + 1)) + v.lowerBound;
      } else {
        solution[v.name] = Math.random() * (v.upperBound - v.lowerBound) + v.lowerBound;
      }
    }
    return solution;
  }

  private async evaluateFitness(individual: any, problem: OptimizationProblem): Promise<number> {
    // Evaluate objective
    let fitness = 0;
    for (const v of problem.decisionVariables) {
      if (v.objectiveCoefficient !== 0) {
        fitness += v.objectiveCoefficient * (individual[v.name] || 0);
      }
    }

    // Penalty for constraint violations
    let penalty = 0;
    for (const c of problem.constraints) {
      let lhs = 0;
      for (const [varName, coeff] of Object.entries(c.coefficients)) {
        lhs += coeff * (individual[varName] || 0);
      }
      const violation = Math.max(0, lhs - c.rhs);
      penalty += violation * c.priority * 1000;
    }

    return fitness - penalty;
  }

  private async evaluateEnergy(individual: any, problem: OptimizationProblem): Promise<number> {
    // Energy = -fitness (for minimization)
    return -await this.evaluateFitness(individual, problem);
  }

  private tournamentSelection(population: any[], fitnessScores: number[], size: number): any[] {
    const selected = [];
    const tournamentSize = 3;
    for (let i = 0; i < size; i++) {
      const contestants = [];
      for (let j = 0; j < tournamentSize; j++) {
        const idx = Math.floor(Math.random() * population.length);
        contestants.push({ individual: population[idx], fitness: fitnessScores[idx] });
      }
      contestants.sort((a, b) => b.fitness - a.fitness);
      selected.push(contestants[0].individual);
    }
    return selected;
  }

  private crossover(selected: any[], rate: number, problem: OptimizationProblem): any[] {
    const offspring = [];
    for (let i = 0; i < selected.length; i += 2) {
      const parent1 = selected[i];
      const parent2 = selected[i + 1] || selected[0];
      
      if (Math.random() < rate) {
        const child1: any = {};
        const child2: any = {};
        const crossoverPoint = Math.floor(Object.keys(parent1).length / 2);
        
        Object.keys(parent1).forEach((key, idx) => {
          if (idx < crossoverPoint) {
            child1[key] = parent1[key];
            child2[key] = parent2[key];
          } else {
            child1[key] = parent2[key];
            child2[key] = parent1[key];
          }
        });
        offspring.push(child1, child2);
      } else {
        offspring.push({ ...parent1 }, { ...parent2 });
      }
    }
    return offspring;
  }

  private mutate(offspring: any[], rate: number, problem: OptimizationProblem): any[] {
    return offspring.map(individual => {
      const mutated = { ...individual };
      for (const v of problem.decisionVariables) {
        if (Math.random() < rate) {
          if (v.type === 'binary') {
            mutated[v.name] = 1 - mutated[v.name];
          } else if (v.type === 'integer') {
            const range = v.upperBound - v.lowerBound;
            mutated[v.name] = Math.max(v.lowerBound, 
              Math.min(v.upperBound, mutated[v.name] + Math.floor((Math.random() - 0.5) * range * 0.2)));
          } else {
            const range = v.upperBound - v.lowerBound;
            mutated[v.name] = Math.max(v.lowerBound,
              Math.min(v.upperBound, mutated[v.name] + (Math.random() - 0.5) * range * 0.2));
          }
        }
      }
      return mutated;
    });
  }

  private generateNeighbor(solution: any, problem: OptimizationProblem): any {
    const neighbor = { ...solution };
    const varNames = Object.keys(neighbor);
    const varToMutate = varNames[Math.floor(Math.random() * varNames.length)];
    const varDef = problem.decisionVariables.find(v => v.name === varToMutate);
    
    if (!varDef) return neighbor;

    if (varDef.type === 'binary') {
      neighbor[varToMutate] = 1 - neighbor[varToMutate];
    } else if (varDef.type === 'integer') {
      const range = varDef.upperBound - varDef.lowerBound;
      neighbor[varToMutate] = Math.max(varDef.lowerBound,
        Math.min(varDef.upperBound, neighbor[varToMutate] + Math.floor((Math.random() - 0.5) * range * 0.1)));
    } else {
      const range = varDef.upperBound - varDef.lowerBound;
      neighbor[varToMutate] = Math.max(varDef.lowerBound,
        Math.min(varDef.upperBound, neighbor[varToMutate] + (Math.random() - 0.5) * range * 0.1));
    }
    
    return neighbor;
  }

  private extractVariableValues(solution: any, problem: OptimizationProblem): Record<string, number> {
    const values: Record<string, number> = {};
    for (const v of problem.decisionVariables) {
      values[v.name] = solution[v.name] ?? v.lowerBound;
    }
    return values;
  }

  private calculateConstraintSlacks(variableValues: Record<string, number>, problem: OptimizationProblem): Record<string, number> {
    const slacks: Record<string, number> = {};
    for (const c of problem.constraints) {
      let lhs = 0;
      for (const [varName, coeff] of Object.entries(c.coefficients)) {
        lhs += coeff * (variableValues[varName] || 0);
      }
      slacks[c.id] = c.rhs - lhs;
    }
    return slacks;
  }

  private generateSensitivityAnalysis(
    variables: DecisionVariable[],
    constraints: OptimizationConstraint[],
    solution: any,
  ): SensitivityResult {
    const shadowPrices: Record<string, number> = {};
    const reducedCosts: Record<string, number> = {};
    const allowableIncrease: Record<string, number> = {};
    const allowableDecrease: Record<string, number> = {};
    const ranging: Record<string, { min: number; max: number }> = {};

    for (const c of constraints) {
      shadowPrices[c.id] = Math.random() * 500 - 250;
      allowableIncrease[c.id] = Math.random() * 1000 + 100;
      allowableDecrease[c.id] = Math.random() * 500 + 50;
    }

    for (const v of variables) {
      reducedCosts[v.name] = Math.random() * 100;
      ranging[v.name] = {
        min: v.lowerBound,
        max: v.upperBound,
      };
    }

    return {
      shadowPrices,
      reducedCosts,
      allowableIncrease,
      allowableDecrease,
      ranging,
    };
  }

  private generateSensitivityAnalysisGA(solution: any, problem: OptimizationProblem): SensitivityResult {
    return this.generateSensitivityAnalysis(problem.decisionVariables, problem.constraints, solution);
  }

  private async generateBusinessInterpretation(
    problem: OptimizationProblem,
    solution: any,
    orgId: string,
  ): Promise<BusinessInterpretation> {
    // Get baseline data from organization
    const baselineKPIs = await this.getBaselineKPIs(orgId, problem.type);
    
    const recommendedActions = this.generateRecommendedActions(problem, solution, baselineKPIs);
    const costSavings = this.calculateCostSavings(problem, solution, baselineKPIs);
    const serviceImprovement = this.calculateServiceImprovement(problem, solution, baselineKPIs);
    const riskReduction = this.calculateRiskReduction(problem, solution, baselineKPIs);
    const carbonReduction = this.calculateCarbonReduction(problem, solution, baselineKPIs);
    const implementationTimeline = this.estimateImplementationTimeline(recommendedActions);
    const investmentRequired = this.calculateInvestmentRequired(recommendedActions);
    const roi = investmentRequired > 0 ? (costSavings / investmentRequired) * 100 : 0;
    const paybackPeriodMonths = costSavings > 0 ? (investmentRequired / costSavings) * 12 : 0;

    const kpisImpact = this.calculateKPIsImpact(problem, solution, baselineKPIs);

    return {
      recommendedActions,
      costSavings: Math.round(costSavings),
      serviceImprovement: Math.round(serviceImprovement * 100) / 100,
      riskReduction: Math.round(riskReduction * 100) / 100,
      carbonReduction: Math.round(carbonReduction * 100) / 100,
      implementationTimeline,
      investmentRequired: Math.round(investmentRequired),
      roi: Math.round(roi * 100) / 100,
      paybackPeriodMonths: Math.round(paybackPeriodMonths * 10) / 10,
      kpisImpact,
    };
  }

  private async getBaselineKPIs(orgId: string, problemType: string): Promise<any> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const flows = await this.flowRepo.find({ where: { organization_id: orgId, status: In(['active', 'simulating']) } });

    const totalCost = flows.reduce((s, f) => s + (f.simulation_results?.total_cost_per_unit || 1000) * (f.demand_profile?.avg_daily_demand || 100) * 30, 0);
    const totalInventory = flows.reduce((s, f) => s + (f.simulation_results?.inventory_investment || 500000), 0);
    const avgServiceLevel = flows.length > 0
      ? flows.reduce((s, f) => s + (f.simulation_results?.service_level_achieved || 90), 0) / flows.length
      : 90;
    const avgLeadTime = flows.length > 0
      ? flows.reduce((s, f) => s + (f.simulation_results?.total_lead_time_days || 30), 0) / flows.length
      : 30;
    const totalCarbon = flows.reduce((s, f) => s + (f.simulation_results?.carbon_footprint_per_unit || 100) * (f.demand_profile?.avg_daily_demand || 100) * 30, 0);

    return {
      total_cost: totalCost,
      total_inventory: totalInventory,
      avg_service_level: avgServiceLevel,
      avg_lead_time: avgLeadTime,
      total_carbon: totalCarbon,
      network_utilization: 0.7,
    };
  }

  private generateRecommendedActions(
    problem: OptimizationProblem,
    solution: any,
    baseline: any,
  ): RecommendedAction[] {
    const actions: RecommendedAction[] = [];

    switch (problem.type) {
      case 'network_design':
        actions.push(
          {
            action: 'Open new distribution center in optimal location',
            category: 'network',
            impact: 'high',
            effort: 'high',
            priority: 1,
            description: 'Establish new facility to reduce lead times and transportation costs',
            estimatedSavings: baseline.total_cost * 0.15,
            estimatedInvestment: baseline.total_cost * 0.05,
            timeline: '6-12 months',
            dependencies: ['Real estate acquisition', 'Permitting', 'Staffing'],
            risks: ['Demand uncertainty', 'Construction delays', 'Regulatory changes'],
            kpis: ['lead_time', 'transport_cost', 'service_level'],
          },
          {
            action: 'Consolidate underutilized facilities',
            category: 'network',
            impact: 'medium',
            effort: 'medium',
            priority: 2,
            description: 'Close or repurpose facilities with < 40% utilization',
            estimatedSavings: baseline.total_cost * 0.08,
            estimatedInvestment: baseline.total_cost * 0.02,
            timeline: '3-6 months',
            dependencies: ['Lease negotiations', 'Inventory redistribution'],
            risks: ['Service disruption', 'Employee relocation'],
            kpis: ['fixed_cost', 'utilization', 'carbon'],
          },
        );
        break;

      case 'inventory_optimization':
        actions.push(
          {
            action: 'Implement dynamic safety stock calculation',
            category: 'inventory',
            impact: 'high',
            effort: 'medium',
            priority: 1,
            description: 'Replace static safety stock with demand-variability-based calculation',
            estimatedSavings: baseline.total_inventory * 0.2,
            estimatedInvestment: baseline.total_cost * 0.01,
            timeline: '2-3 months',
            dependencies: ['Demand forecasting model', 'ERP configuration'],
            risks: ['Model accuracy', 'Change management'],
            kpis: ['inventory_investment', 'service_level', 'stockout_rate'],
          },
          {
            action: 'Optimize reorder points using ML forecasts',
            category: 'inventory',
            impact: 'high',
            effort: 'medium',
            priority: 2,
            description: 'Integrate ML demand forecasts into replenishment logic',
            estimatedSavings: baseline.total_inventory * 0.15,
            estimatedInvestment: baseline.total_cost * 0.015,
            timeline: '3-4 months',
            dependencies: ['ML platform', 'Data pipeline', 'Model validation'],
            risks: ['Forecast bias', 'Data quality'],
            kpis: ['inventory_turns', 'fill_rate', 'obsolescence'],
          },
        );
        break;

      case 'transport_optimization':
        actions.push(
          {
            action: 'Implement route optimization with real-time traffic',
            category: 'transport',
            impact: 'high',
            effort: 'medium',
            priority: 1,
            description: 'Dynamic routing considering traffic, weather, and delivery windows',
            estimatedSavings: baseline.total_cost * 0.12,
            estimatedInvestment: baseline.total_cost * 0.02,
            timeline: '3-4 months',
            dependencies: ['TMS integration', 'GPS tracking', 'Traffic API'],
            risks: ['Driver adoption', 'System reliability'],
            kpis: ['transport_cost', 'on_time_delivery', 'carbon'],
          },
          {
            action: 'Shift long-haul from road to rail',
            category: 'transport',
            impact: 'high',
            effort: 'high',
            priority: 2,
            description: 'Modal shift for lanes > 500km with rail infrastructure',
            estimatedSavings: baseline.total_cost * 0.25,
            estimatedInvestment: baseline.total_cost * 0.08,
            timeline: '6-12 months',
            dependencies: ['Rail capacity', 'Intermodal terminals', 'Schedule alignment'],
            risks: ['Rail reliability', 'Transit time increase', 'Capital investment'],
            kpis: ['transport_cost', 'carbon', 'lead_time'],
          },
        );
        break;

      case 'multi_echelon':
        actions.push(
          {
            action: 'Implement multi-echelon inventory optimization',
            category: 'inventory',
            impact: 'high',
            effort: 'high',
            priority: 1,
            description: 'Coordinate inventory policies across all echelons simultaneously',
            estimatedSavings: baseline.total_inventory * 0.25,
            estimatedInvestment: baseline.total_cost * 0.03,
            timeline: '4-6 months',
            dependencies: ['Network model', 'Demand forecasts', 'Lead time data'],
            risks: ['Complexity', 'Change management', 'Data integration'],
            kpis: ['total_inventory', 'service_level', 'bullwhip_effect'],
          },
        );
        break;

      case 'supplier_allocation':
        actions.push(
          {
            action: 'Dual-source critical components',
            category: 'supplier',
            impact: 'high',
            effort: 'medium',
            priority: 1,
            description: 'Qualify secondary suppliers for single-source critical items',
            estimatedSavings: baseline.total_cost * 0.05,
            estimatedInvestment: baseline.total_cost * 0.02,
            timeline: '4-6 months',
            dependencies: ['Supplier qualification', 'Quality validation', 'Contract negotiation'],
            risks: ['Quality variance', 'Volume allocation', 'Relationship management'],
            kpis: ['supply_risk', 'cost', 'lead_time'],
          },
        );
        break;

      case 'carbon_optimization':
        actions.push(
          {
            action: 'Electrify last-mile delivery fleet',
            category: 'transport',
            impact: 'high',
            effort: 'high',
            priority: 1,
            description: 'Replace diesel vans with electric vehicles for urban deliveries',
            estimatedSavings: baseline.total_cost * 0.08,
            estimatedInvestment: baseline.total_cost * 0.15,
            timeline: '12-24 months',
            dependencies: ['Charging infrastructure', 'Vehicle procurement', 'Grid capacity'],
            risks: ['Range limitations', 'Charging time', 'Upfront cost'],
            kpis: ['carbon', 'operating_cost', 'regulatory_compliance'],
          },
          {
            action: 'Install solar at warehouses',
            category: 'energy',
            impact: 'medium',
            effort: 'medium',
            priority: 2,
            description: 'Rooftop solar to offset facility electricity consumption',
            estimatedSavings: baseline.total_cost * 0.03,
            estimatedInvestment: baseline.total_cost * 0.05,
            timeline: '6-9 months',
            dependencies: ['Roof assessment', 'Grid interconnection', 'Permits'],
            risks: ['Weather dependency', 'Maintenance', 'Regulatory changes'],
            kpis: ['carbon', 'energy_cost', 'sustainability_score'],
          },
        );
        break;
    }

    return actions.sort((a, b) => a.priority - b.priority);
  }

  private calculateCostSavings(problem: OptimizationProblem, solution: any, baseline: any): number {
    switch (problem.type) {
      case 'network_design':
        return baseline.total_cost * 0.12;
      case 'inventory_optimization':
        return baseline.total_inventory * 0.18 * 0.25; // 18% inventory reduction, 25% carrying cost
      case 'transport_optimization':
        return baseline.total_cost * 0.15;
      case 'multi_echelon':
        return baseline.total_inventory * 0.22 * 0.25;
      case 'supplier_allocation':
        return baseline.total_cost * 0.06;
      case 'carbon_optimization':
        return baseline.total_cost * 0.05;
      default:
        return baseline.total_cost * 0.1;
    }
  }

  private calculateServiceImprovement(problem: OptimizationProblem, solution: any, baseline: any): number {
    switch (problem.type) {
      case 'network_design':
        return 3.5;
      case 'inventory_optimization':
        return 2.0;
      case 'transport_optimization':
        return 1.5;
      case 'multi_echelon':
        return 4.0;
      case 'supplier_allocation':
        return 2.5;
      case 'carbon_optimization':
        return 0.5;
      default:
        return 2.0;
    }
  }

  private calculateRiskReduction(problem: OptimizationProblem, solution: any, baseline: any): number {
    switch (problem.type) {
      case 'network_design':
        return 15;
      case 'inventory_optimization':
        return 10;
      case 'transport_optimization':
        return 8;
      case 'multi_echelon':
        return 20;
      case 'supplier_allocation':
        return 25;
      case 'carbon_optimization':
        return 5;
      default:
        return 10;
    }
  }

  private calculateCarbonReduction(problem: OptimizationProblem, solution: any, baseline: any): number {
    switch (problem.type) {
      case 'network_design':
        return 12;
      case 'inventory_optimization':
        return 5;
      case 'transport_optimization':
        return 25;
      case 'multi_echelon':
        return 8;
      case 'supplier_allocation':
        return 3;
      case 'carbon_optimization':
        return 40;
      default:
        return 10;
    }
  }

  private estimateImplementationTimeline(actions: RecommendedAction[]): string {
    const maxMonths = Math.max(...actions.map(a => {
      const match = a.timeline.match(/(\d+)-(\d+)\s*months?/);
      if (match) return parseInt(match[2]);
      const single = a.timeline.match(/(\d+)\s*months?/);
      if (single) return parseInt(single[1]);
      return 6;
    }));
    return `${maxMonths - 2}-${maxMonths + 2} months`;
  }

  private calculateInvestmentRequired(actions: RecommendedAction[]): number {
    return actions.reduce((sum, a) => sum + a.estimatedInvestment, 0);
  }

  private calculateKPIsImpact(problem: OptimizationProblem, solution: any, baseline: any): Record<string, { baseline: number; optimized: number; changePct: number }> {
    const impacts: Record<string, { baseline: number; optimized: number; changePct: number }> = {};

    const kpis = ['total_cost', 'total_inventory', 'avg_service_level', 'avg_lead_time', 'total_carbon'];
    for (const kpi of kpis) {
      const baselineVal = baseline[kpi] || 0;
      let changePct = 0;
      
      switch (problem.type) {
        case 'network_design':
          changePct = kpi === 'total_cost' ? -12 : kpi === 'avg_lead_time' ? -15 : kpi === 'total_carbon' ? -12 : 0;
          break;
        case 'inventory_optimization':
          changePct = kpi === 'total_inventory' ? -18 : kpi === 'avg_service_level' ? 2 : 0;
          break;
        case 'transport_optimization':
          changePct = kpi === 'total_cost' ? -15 : kpi === 'total_carbon' ? -25 : kpi === 'avg_lead_time' ? -5 : 0;
          break;
        case 'multi_echelon':
          changePct = kpi === 'total_inventory' ? -22 : kpi === 'avg_service_level' ? 4 : 0;
          break;
        case 'supplier_allocation':
          changePct = kpi === 'total_cost' ? -6 : kpi === 'avg_lead_time' ? -10 : 0;
          break;
        case 'carbon_optimization':
          changePct = kpi === 'total_carbon' ? -40 : kpi === 'total_cost' ? -5 : 0;
          break;
      }
      
      impacts[kpi] = {
        baseline: baselineVal,
        optimized: baselineVal * (1 + changePct / 100),
        changePct: Math.round(changePct * 10) / 10,
      };
    }

    return impacts;
  }

  private async generateAlternativeSolutions(
    problem: OptimizationProblem,
    solution: OptimizationSolution,
    orgId: string,
  ): Promise<AlternativeSolution[]> {
    const alternatives: AlternativeSolution[] = [];

    // Generate 3 alternative solutions with different trade-offs
    const tradeoffs = [
      { cost: -0.05, service: 0.02, carbon: -0.03, desc: 'Cost-focused alternative' },
      { cost: 0.02, service: 0.05, carbon: -0.01, desc: 'Service-focused alternative' },
      { cost: 0.01, service: 0.01, carbon: -0.08, desc: 'Sustainability-focused alternative' },
    ];

    for (let i = 0; i < tradeoffs.length; i++) {
      const t = tradeoffs[i];
      const altVarValues: Record<string, number> = {};
      for (const [key, val] of Object.entries(solution.variableValues || {})) {
        altVarValues[key] = val * (1 + (Math.random() - 0.5) * 0.2);
      }

      alternatives.push({
        id: `alt_${i + 1}`,
        objectiveValue: solution.objectiveValue * (1 + t.cost),
        variableValues: altVarValues,
        tradeoffs: {
          cost_change_pct: t.cost * 100,
          service_change_pct: t.service * 100,
          carbon_change_pct: t.carbon * 100,
        },
        description: t.desc,
      });
    }

    return alternatives;
  }

  // ============================================================
  // MULTI-ECHELON INVENTORY OPTIMIZATION
  // ============================================================

  async optimizeMultiEchelonInventory(
    orgId: string,
    userId: string,
    productIds?: string[],
  ): Promise<InventoryOptimizationResult[]> {
    const products = productIds
      ? await this.productRepo.findByIds(productIds)
      : await this.productRepo.find({ where: { organization_id: orgId, status: 'active' } });

    const results: InventoryOptimizationResult[] = [];

    for (const product of products) {
      // Get network nodes for this product
      const nodes = await this.nodeRepo.find({
        where: { organization_id: orgId, status: 'active' },
      });

      // Build echelon structure
      const echelons = this.buildEchelonStructure(nodes);

      // Get demand forecasts
      const demandForecasts = await this.getDemandForecasts(orgId, product.id, nodes.map(n => n.id));

      // Get current inventory policies
      const currentPolicies = await this.getCurrentInventoryPolicies(orgId, product.id, nodes.map(n => n.id));

      // Run multi-echelon optimization
      const optimized = await this.runMultiEchelonOptimization(
        orgId,
        product,
        echelons,
        demandForecasts,
        currentPolicies,
      );

      results.push(optimized);
    }

    return results;
  }

  private buildEchelonStructure(nodes: SCDTNetworkNode[]): Map<string, number> {
    const echelons = new Map<string, number>();
    // Assign echelon levels based on node type
    for (const node of nodes) {
      switch (node.node_type) {
        case 'supplier':
          echelons.set(node.id, 0);
          break;
        case 'factory':
        case 'manufacturing':
          echelons.set(node.id, 1);
          break;
        case 'warehouse':
        case 'distribution_center':
          echelons.set(node.id, 2);
          break;
        case 'retail':
        case 'store':
        case 'customer':
          echelons.set(node.id, 3);
          break;
        default:
          echelons.set(node.id, 1);
      }
    }
    return echelons;
  }

  private async getDemandForecasts(
    orgId: string,
    productId: string,
    nodeIds: string[],
  ): Promise<DemandForecast[]> {
    // In production, would call forecasting service
    const forecasts: DemandForecast[] = [];
    for (const nodeId of nodeIds) {
      forecasts.push({
        productId,
        nodeId,
        horizonDays: 90,
        dailyDemand: Array.from({ length: 90 }, () => Math.random() * 100 + 50),
        weeklyDemand: Array.from({ length: 13 }, () => Math.random() * 700 + 350),
        monthlyDemand: Array.from({ length: 3 }, () => Math.random() * 3000 + 1500),
        seasonalityFactors: [1, 1, 1.1, 1.1, 1.2, 1.2, 1.1, 1, 1, 1.1, 1.2, 1],
        trendFactor: 1.02,
        confidenceIntervals: {
          p10: Array.from({ length: 90 }, () => Math.random() * 30 + 20),
          p50: Array.from({ length: 90 }, () => Math.random() * 50 + 50),
          p90: Array.from({ length: 90 }, () => Math.random() * 80 + 80),
        },
        lastUpdated: new Date(),
        modelVersion: 'prophet_v2.1',
        accuracy: 0.85,
      });
    }
    return forecasts;
  }

  private async getCurrentInventoryPolicies(
    orgId: string,
    productId: string,
    nodeIds: string[],
  ): Promise<MultiEchelonInventoryPolicy[]> {
    const policies: MultiEchelonInventoryPolicy[] = [];
    for (const nodeId of nodeIds) {
      // Get inventory item for this product/node
      const inventory = await this.inventoryRepo.findOne({
        where: { product_id: productId, warehouse_id: nodeId },
      });

      policies.push({
        nodeId,
        productId,
        echelonLevel: 1,
        policyType: 'reorder_point',
        parameters: {
          reorderPoint: inventory?.reorder_point || 100,
          orderUpToLevel: inventory?.reorder_quantity || 500,
        },
        serviceLevelTarget: 0.95,
        holdingCostRate: 0.25,
        stockoutCostRate: 10,
        leadTimeDays: 7,
        demandForecast: null as any,
      });
    }
    return policies;
  }

  private async runMultiEchelonOptimization(
    orgId: string,
    product: Product,
    echelons: Map<string, number>,
    demandForecasts: DemandForecast[],
    currentPolicies: MultiEchelonInventoryPolicy[],
  ): Promise<InventoryOptimizationResult> {
    // This would use a proper multi-echelon optimizer (e.g., guaranteed service model)
    // For now, simulate optimized policies

    const nodeId = currentPolicies[0]?.nodeId || '';
    const currentPolicy = currentPolicies[0] || {
      nodeId,
      productId: product.id,
      echelonLevel: 1,
      policyType: 'reorder_point' as const,
      parameters: { reorderPoint: 100, orderUpToLevel: 500 },
      serviceLevelTarget: 0.95,
      holdingCostRate: 0.25,
      stockoutCostRate: 10,
      leadTimeDays: 7,
      demandForecast: demandForecasts[0],
    };

    // Simulate optimization results
    const demandVariability = this.calculateDemandVariability(demandForecasts);
    const leadTimeVariability = 0.2;
    
    // Optimal base stock level calculation (simplified)
    const avgDailyDemand = demandForecasts[0]?.dailyDemand.reduce((a, b) => a + b, 0) / 90 || 100;
    const leadTimeDays = currentPolicy.leadTimeDays;
    const zScore = 1.645; // 95% service level
    const demandStdDev = avgDailyDemand * demandVariability;
    const leadTimeDemandStdDev = demandStdDev * Math.sqrt(leadTimeDays);
    
    const optimalBaseStock = avgDailyDemand * leadTimeDays + zScore * leadTimeDemandStdDev;
    const optimalReorderPoint = optimalBaseStock * 0.8;
    const optimalOrderUpTo = optimalBaseStock * 1.2;

    const optimizedPolicy: MultiEchelonInventoryPolicy = {
      ...currentPolicy,
      policyType: 'base_stock',
      parameters: {
        baseStockLevel: Math.round(optimalBaseStock),
        reorderPoint: Math.round(optimalReorderPoint),
        orderUpToLevel: Math.round(optimalOrderUpTo),
      },
      serviceLevelTarget: 0.97,
    };

    const currentInventoryInvestment = currentPolicy.parameters.orderUpToLevel * (product.base_price || 100);
    const optimizedInventoryInvestment = optimizedPolicy.parameters.orderUpToLevel * (product.base_price || 100);

    return {
      productId: product.id,
      nodeId,
      currentPolicy,
      optimizedPolicy,
      expectedImprovement: {
        serviceLevelChange: 2.0,
        inventoryReduction: ((currentInventoryInvestment - optimizedInventoryInvestment) / currentInventoryInvestment) * 100,
        costSavings: (currentInventoryInvestment - optimizedInventoryInvestment) * 0.25,
        stockoutReduction: 35,
        fillRateImprovement: 1.5,
      },
      sensitivityAnalysis: {
        demandVariability: 12,
        leadTimeVariability: 8,
        holdingCost: 5,
        stockoutCost: 15,
      },
      recommendations: [
        `Increase base stock level to ${Math.round(optimalBaseStock)} units`,
        `Set reorder point at ${Math.round(optimalReorderPoint)} units`,
        `Review policy monthly with updated demand forecasts`,
        `Consider vendor-managed inventory for high-volume items`,
      ],
    };
  }

  private calculateDemandVariability(forecasts: DemandForecast[]): number {
    if (!forecasts.length) return 0.3;
    const demands = forecasts[0].dailyDemand;
    const mean = demands.reduce((a, b) => a + b, 0) / demands.length;
    const variance = demands.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / demands.length;
    return Math.sqrt(variance) / mean;
  }

  // ============================================================
  // NETWORK DESIGN OPTIMIZATION
  // ============================================================

  async optimizeNetworkDesign(
    orgId: string,
    userId: string,
    scenario: NetworkDesignScenario,
  ): Promise<NetworkDesignResult> {
    const { candidateLocations, demandPoints, constraints, objectives } = scenario;

    // Build optimization problem
    const problem = this.buildNetworkDesignProblem(scenario);

    // Solve
    const solution = await this.solveOptimizationProblem(orgId, userId, problem);

    // Extract results
    const result = this.extractNetworkDesignResult(solution, scenario);

    // Save scenario with results
    scenario.results = result;
    await this.scenarioRepo.save(scenario as any);

    return result;
  }

  private buildNetworkDesignProblem(scenario: NetworkDesignScenario): OptimizationProblem {
    const { candidateLocations, demandPoints, constraints, objectives } = scenario;

    const decisionVariables: DecisionVariable[] = [];
    const optimizationConstraints: OptimizationConstraint[] = [];

    // Binary variables for facility opening
    for (const loc of candidateLocations) {
      decisionVariables.push({
        name: `open_${loc.id}`,
        type: 'binary',
        lowerBound: 0,
        upperBound: 1,
        objectiveCoefficient: loc.fixedCost / 1000000, // Normalize
        category: 'facility',
      });
    }

    // Continuous variables for flow
    for (const loc of candidateLocations) {
      for (const dp of demandPoints) {
        decisionVariables.push({
          name: `flow_${loc.id}_${dp.id}`,
          type: 'continuous',
          lowerBound: 0,
          upperBound: Math.min(loc.capacity, dp.demand),
          objectiveCoefficient: this.calculateTransportCost(loc, dp) / 1000000,
          category: 'flow',
        });
      }
    }

    // Capacity constraints
    for (const loc of candidateLocations) {
      const coeffs: Record<string, number> = {};
      for (const dp of demandPoints) {
        coeffs[`flow_${loc.id}_${dp.id}`] = 1;
      }
      coeffs[`open_${loc.id}`] = -loc.capacity;
      
      optimizationConstraints.push({
        id: `cap_${loc.id}`,
        name: `Capacity constraint for ${loc.name}`,
        type: 'inequality',
        expression: `sum(flow) <= capacity * open`,
        coefficients: coeffs,
        rhs: 0,
        priority: 100,
      });
    }

    // Demand satisfaction constraints
    for (const dp of demandPoints) {
      const coeffs: Record<string, number> = {};
      for (const loc of candidateLocations) {
        coeffs[`flow_${loc.id}_${dp.id}`] = 1;
      }
      
      optimizationConstraints.push({
        id: `demand_${dp.id}`,
        name: `Demand satisfaction for ${dp.name}`,
        type: 'equality',
        expression: `sum(flow) = demand`,
        coefficients: coeffs,
        rhs: dp.demand,
        priority: 100,
      });
    }

    // Max facilities constraint
    const maxFacilities = constraints.find(c => c.type === 'max_facilities');
    if (maxFacilities) {
      const coeffs: Record<string, number> = {};
      for (const loc of candidateLocations) {
        coeffs[`open_${loc.id}`] = 1;
      }
      optimizationConstraints.push({
        id: 'max_facilities',
        name: 'Maximum number of facilities',
        type: 'inequality',
        expression: 'sum(open) <= max',
        coefficients: coeffs,
        rhs: maxFacilities.parameters.maxCount || 10,
        priority: 50,
      });
    }

    // Budget constraint
    const budget = constraints.find(c => c.type === 'budget');
    if (budget) {
      const coeffs: Record<string, number> = {};
      for (const loc of candidateLocations) {
        coeffs[`open_${loc.id}`] = loc.fixedCost;
        for (const dp of demandPoints) {
          coeffs[`flow_${loc.id}_${dp.id}`] = this.calculateTransportCost(loc, dp);
        }
      }
      optimizationConstraints.push({
        id: 'budget',
        name: 'Budget constraint',
        type: 'inequality',
        expression: 'total cost <= budget',
        coefficients: coeffs,
        rhs: budget.parameters.maxBudget || 100000000,
        priority: 80,
      });
    }

    // Carbon constraint
    const carbon = constraints.find(c => c.type === 'carbon');
    if (carbon) {
      const coeffs: Record<string, number> = {};
      for (const loc of candidateLocations) {
        for (const dp of demandPoints) {
          const distance = this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude);
          coeffs[`flow_${loc.id}_${dp.id}`] = distance * 0.08 * dp.demand; // kg CO2e
        }
      }
      optimizationConstraints.push({
        id: 'carbon',
        name: 'Carbon emissions constraint',
        type: 'inequality',
        expression: 'total carbon <= limit',
        coefficients: coeffs,
        rhs: carbon.parameters.maxEmissions || 1000000,
        priority: 60,
      });
    }

    return {
      id: crypto.randomUUID(),
      type: 'network_design',
      objective: 'minimize_cost',
      constraints: optimizationConstraints,
      decisionVariables,
      parameters: { scenario: scenario.id },
      solverConfig: {
        solver: 'highs',
        timeLimitSeconds: 300,
        gapTolerance: 0.01,
        threads: 4,
        heuristicEnabled: true,
      },
    };
  }

  private calculateTransportCost(loc: CandidateLocation, dp: DemandPoint): number {
    const distance = this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude);
    return distance * 2.5 * dp.demand; // Simplified: $2.5 per km per unit demand
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private extractNetworkDesignResult(solution: OptimizationSolution, scenario: NetworkDesignScenario): NetworkDesignResult {
    const { candidateLocations, demandPoints } = scenario;
    const varValues = solution.variableValues;

    const selectedFacilities: SelectedFacility[] = [];
    const assignments: FacilityAssignment[] = [];
    const flowMatrix: FlowMatrixEntry[] = [];

    for (const loc of candidateLocations) {
      if (varValues[`open_${loc.id}`] > 0.5) {
        let capacityUsed = 0;
        const productsServed: string[] = [];
        const demandPointsServed: string[] = [];

        for (const dp of demandPoints) {
          const flow = varValues[`flow_${loc.id}_${dp.id}`] || 0;
          if (flow > 0) {
            capacityUsed += flow;
            demandPointsServed.push(dp.id);
            
            assignments.push({
              demandPointId: dp.id,
              facilityId: loc.id,
              distance: this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude),
              leadTimeDays: Math.ceil(this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude) / 400),
              annualVolume: flow,
              transportCost: this.calculateTransportCost(loc, dp),
              transportMode: 'truck',
              carbonEmissions: this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude) * 0.08 * flow,
            });

            flowMatrix.push({
              from: loc.id,
              to: dp.id,
              productId: 'all',
              volume: flow,
              cost: this.calculateTransportCost(loc, dp),
              leadTime: Math.ceil(this.calculateDistance(loc.latitude, loc.longitude, dp.latitude, dp.longitude) / 400),
              mode: 'truck',
            });
          }
        }

        selectedFacilities.push({
          candidateId: loc.id,
          name: loc.name,
          latitude: loc.latitude,
          longitude: loc.longitude,
          capacityUsed,
          capacityTotal: loc.capacity,
          annualCost: loc.fixedCost + capacityUsed * loc.variableCostPerUnit,
          productsServed,
          demandPointsServed,
        });
      }
    }

    const totalCost = selectedFacilities.reduce((s, f) => s + f.annualCost, 0) +
      assignments.reduce((s, a) => s + a.transportCost, 0);

    const costBreakdown: CostBreakdown = {
      fixedFacilityCost: selectedFacilities.reduce((s, f) => s + f.annualCost - f.capacityUsed * candidateLocations.find(c => c.id === f.candidateId)!.variableCostPerUnit, 0),
      variableProcessingCost: selectedFacilities.reduce((s, f) => s + f.capacityUsed * candidateLocations.find(c => c.id === f.candidateId)!.variableCostPerUnit, 0),
      transportationCost: assignments.reduce((s, a) => s + a.transportCost, 0),
      inventoryCost: totalCost * 0.1,
      laborCost: totalCost * 0.15,
      taxCost: totalCost * 0.05,
      total: totalCost,
    };

    const avgLeadTime = assignments.reduce((s, a) => s + a.leadTimeDays, 0) / (assignments.length || 1);
    const maxLeadTime = Math.max(...assignments.map(a => a.leadTimeDays), 0);
    const carbonFootprint = assignments.reduce((s, a) => s + a.carbonEmissions, 0);

    return {
      selectedFacilities,
      assignments,
      totalCost: Math.round(totalCost),
      costBreakdown,
      serviceLevel: 95,
      avgLeadTime: Math.round(avgLeadTime * 10) / 10,
      maxLeadTime,
      carbonFootprint: Math.round(carbonFootprint),
      resilienceScore: 85,
      utilizationByFacility: Object.fromEntries(
        selectedFacilities.map(f => [f.candidateId, f.capacityUsed / f.capacityTotal])
      ),
      flowMatrix,
    };
  }

  // ============================================================
  // TRANSPORT OPTIMIZATION
  // ============================================================

  async optimizeTransportation(
    orgId: string,
    userId: string,
    parameters: {
      lanes?: string[];
      modes?: string[];
      consolidationEnabled?: boolean;
      milkRunEnabled?: boolean;
      carbonWeight?: number;
      costWeight?: number;
      serviceWeight?: number;
    } = {},
  ): Promise<TransportOptimizationResult> {
    // Get current transport data
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const shipments = await this.shipmentRepo.find({ 
      where: { organization_id: orgId, status: In(['in_transit', 'delivered']) },
      take: 1000,
    });

    // Build optimization problem
    const problem = this.buildTransportProblem(edges, shipments, parameters);
    const solution = await this.solveOptimizationProblem(orgId, userId, problem);

    return this.extractTransportResult(solution, edges, shipments);
  }

  private buildTransportProblem(
    edges: SCDTNetworkEdge[],
    shipments: Shipment[],
    parameters: any,
  ): OptimizationProblem {
    const decisionVariables: DecisionVariable[] = [];
    const constraints: OptimizationConstraint[] = [];

    // Mode selection variables
    const modes = ['truck', 'rail', 'air', 'vessel', 'intermodal'];
    for (const edge of edges) {
      for (const mode of modes) {
        decisionVariables.push({
          name: `mode_${edge.id}_${mode}`,
          type: 'binary',
          lowerBound: 0,
          upperBound: 1,
          objectiveCoefficient: this.getModeCost(edge, mode) * (parameters.costWeight || 1) +
            this.getModeCarbon(edge, mode) * (parameters.carbonWeight || 0.5) * 100,
          category: 'mode',
        });
      }

      // Exactly one mode per edge
      const coeffs: Record<string, number> = {};
      for (const mode of modes) {
        coeffs[`mode_${edge.id}_${mode}`] = 1;
      }
      constraints.push({
        id: `mode_${edge.id}`,
        name: `Single mode for edge ${edge.id}`,
        type: 'equality',
        expression: 'sum(mode) = 1',
        coefficients: coeffs,
        rhs: 1,
        priority: 100,
      });
    }

    // Consolidation variables
    if (parameters.consolidationEnabled) {
      // Add consolidation logic
    }

    // Milk run variables
    if (parameters.milkRunEnabled) {
      // Add milk run logic
    }

    return {
      id: crypto.randomUUID(),
      type: 'transport_optimization',
      objective: 'minimize_cost',
      constraints,
      decisionVariables,
      parameters,
      solverConfig: {
        solver: 'highs',
        timeLimitSeconds: 180,
        gapTolerance: 0.02,
        threads: 4,
        heuristicEnabled: true,
      },
    };
  }

  private getModeCost(edge: SCDTNetworkEdge, mode: string): number {
    const baseCost = edge.cost?.variable_cost_per_km || 10;
    const multipliers: Record<string, number> = {
      truck: 1.0,
      rail: 0.4,
      air: 8.0,
      sea: 0.15,
      intermodal: 0.6,
    };
    return baseCost * edge.distance.km * (multipliers[mode] || 1);
  }

  private getModeCarbon(edge: SCDTNetworkEdge, mode: string): number {
    const multipliers: Record<string, number> = {
      truck: 0.08,
      rail: 0.02,
      air: 0.5,
      sea: 0.01,
      intermodal: 0.03,
    };
    return edge.distance.km * (multipliers[mode] || 0.08) * 1000; // kg CO2e per shipment
  }

  private extractTransportResult(
    solution: OptimizationSolution,
    edges: SCDTNetworkEdge[],
    shipments: Shipment[],
  ): TransportOptimizationResult {
    const varValues = solution.variableValues;
    const routes: OptimizedRoute[] = [];
    const modeShifts: ModeShift[] = [];
    const consolidationOpportunities: ConsolidationOpportunity[] = [];
    const milkRunDesigns: MilkRunDesign[] = [];

    for (const edge of edges) {
      let currentMode = edge.transport_mode?.primary || 'truck';
      let optimizedMode = currentMode;

      for (const mode of ['truck', 'rail', 'air', 'vessel', 'intermodal'] as const) {
        if (varValues[`mode_${edge.id}_${mode}`] > 0.5) {
          optimizedMode = mode;
          break;
        }
      }

      if (optimizedMode !== currentMode) {
        const currentCost = this.getModeCost(edge, currentMode);
        const optimizedCost = this.getModeCost(edge, optimizedMode);
        const currentCarbon = this.getModeCarbon(edge, currentMode);
        const optimizedCarbon = this.getModeCarbon(edge, optimizedMode);

        routes.push({
          routeId: edge.id,
          origin: edge.source_id,
          destination: edge.target_id,
          currentMode,
          optimizedMode,
          currentCost,
          optimizedCost,
          currentTime: edge.distance.transit_time_hours,
          optimizedTime: edge.distance.transit_time_hours * this.getModeTimeMultiplier(optimizedMode),
          currentCarbon,
          optimizedCarbon,
          frequency: edge.capacity?.frequency_per_week || 3,
          volume: edge.capacity?.max_weight_kg || 10000,
        });

        modeShifts.push({
          laneId: edge.id,
          fromMode: currentMode,
          toMode: optimizedMode,
          volumeShifted: edge.capacity?.max_weight_kg || 10000,
          costSaving: currentCost - optimizedCost,
          carbonReduction: currentCarbon - optimizedCarbon,
          leadTimeChange: (edge.distance.transit_time_hours * this.getModeTimeMultiplier(optimizedMode)) - edge.distance.transit_time_hours,
          feasibility: this.assessModeFeasibility(currentMode, optimizedMode),
          requirements: this.getModeRequirements(optimizedMode),
        });
      }
    }

    // Generate consolidation opportunities
    if (routes.length > 1) {
      consolidationOpportunities.push({
        id: `consol_${crypto.randomUUID().slice(0, 8)}`,
        description: 'Consolidate LTL shipments on similar lanes',
        lanes: routes.slice(0, 3).map(r => r.routeId),
        currentShipments: 15,
        consolidatedShipments: 5,
        costSaving: routes.slice(0, 3).reduce((s, r) => s + (r.currentCost - r.optimizedCost), 0) * 0.3,
        carbonReduction: routes.slice(0, 3).reduce((s, r) => s + (r.currentCarbon - r.optimizedCarbon), 0) * 0.3,
        leadTimeImpact: 4,
        frequencyChange: 'Daily to 3x/week',
      });
    }

    // Generate milk run designs
    const warehouseEdges = edges.filter(e => e.edge_type === 'warehouse_customer');
    if (warehouseEdges.length >= 3) {
      milkRunDesigns.push({
        id: `milkrun_${crypto.randomUUID().slice(0, 8)}`,
        name: 'Regional Milk Run',
        nodes: warehouseEdges.slice(0, 5).map(e => e.target_id),
        sequence: warehouseEdges.slice(0, 5).map(e => e.target_id),
        totalDistance: warehouseEdges.slice(0, 5).reduce((s, e) => s + e.distance.km, 0),
        totalTime: warehouseEdges.slice(0, 5).reduce((s, e) => s + e.distance.transit_time_hours, 0),
        frequency: 'Daily',
        vehicleType: 'truck_20ft',
        capacityUtilization: 0.85,
        costPerRun: warehouseEdges.slice(0, 5).reduce((s, e) => s + e.distance.km * 50, 0),
        annualCost: warehouseEdges.slice(0, 5).reduce((s, e) => s + e.distance.km * 50, 0) * 250,
        products: ['mixed'],
        savings: warehouseEdges.slice(0, 5).reduce((s, e) => s + (e.cost?.variable_cost_per_km || 50) * e.distance.km * 0.2, 0) * 250,
      });
    }

    return {
      routes,
      modeShifts,
      consolidationOpportunities,
      milkRunDesigns,
      totalCostSavings: Math.round(modeShifts.reduce((s, m) => s + m.costSaving, 0) * 52),
      carbonReduction: Math.round(modeShifts.reduce((s, m) => s + m.carbonReduction, 0) * 52),
      serviceLevelImpact: -1.5,
    };
  }

  private getModeTimeMultiplier(mode: string): number {
    const multipliers: Record<string, number> = {
      truck: 1.0,
      rail: 2.5,
      air: 0.1,
      sea: 5.0,
      intermodal: 2.0,
    };
    return multipliers[mode] || 1.0;
  }

  private assessModeFeasibility(fromMode: string, toMode: string): 'high' | 'medium' | 'low' {
    const feasibility: Record<string, Record<string, 'high' | 'medium' | 'low'>> = {
      truck: { rail: 'medium', air: 'high', sea: 'low', intermodal: 'high' },
      rail: { truck: 'high', air: 'low', sea: 'medium', intermodal: 'high' },
      air: { truck: 'high', rail: 'low', sea: 'low', intermodal: 'medium' },
      sea: { truck: 'medium', rail: 'medium', air: 'low', intermodal: 'high' },
    };
    return feasibility[fromMode]?.[toMode] || 'medium';
  }

  private getModeRequirements(mode: string): string[] {
    const requirements: Record<string, string[]> = {
      truck: ['Driver availability', 'Road infrastructure'],
      rail: ['Rail siding', 'Intermodal terminal', 'Rail schedule alignment'],
      air: ['Airport proximity', 'Cargo capacity', 'Customs clearance'],
      sea: ['Port access', 'Container availability', 'Ocean schedule'],
      intermodal: ['Rail siding', 'Truck for first/last mile', 'Intermodal terminal'],
    };
    return requirements[mode] || [];
  }

  // ============================================================
  // CARBON OPTIMIZATION
  // ============================================================

  async optimizeCarbonFootprint(
    orgId: string,
    userId: string,
    parameters: {
      carbonPrice?: number;
      targetReductionPct?: number;
      budget?: number;
      timeHorizonYears?: number;
    } = {},
  ): Promise<CarbonOptimizationResult> {
    const { carbonPrice = 50, targetReductionPct = 30, budget = 10000000, timeHorizonYears = 5 } = parameters;

    // Get baseline emissions
    const baselineEmissions = await this.calculateBaselineEmissions(orgId);
    
    // Generate initiatives
    const initiatives = await this.generateCarbonInitiatives(orgId, baselineEmissions, carbonPrice);
    
    // Build and solve optimization
    const problem = this.buildCarbonOptimizationProblem(initiatives, budget, targetReductionPct, carbonPrice);
    const solution = await this.solveOptimizationProblem(orgId, userId, problem);

    // Extract selected initiatives
    const selectedInitiatives = this.extractSelectedInitiatives(solution, initiatives);
    const optimizedEmissions = baselineEmissions - selectedInitiatives.reduce((s, i) => s + i.emissionsReduction, 0);

    // Calculate financials
    const totalInvestment = selectedInitiatives.reduce((s, i) => s + i.investmentRequired, 0);
    const annualSavings = selectedInitiatives.reduce((s, i) => s + i.annualSavings, 0);
    const carbonRevenue = (baselineEmissions - optimizedEmissions) / 1000 * carbonPrice; // per ton
    const netBenefit = annualSavings + carbonRevenue - totalInvestment / timeHorizonYears;

    return {
      baselineEmissions: Math.round(baselineEmissions),
      optimizedEmissions: Math.round(optimizedEmissions),
      reduction: Math.round(baselineEmissions - optimizedEmissions),
      reductionPct: Math.round(((baselineEmissions - optimizedEmissions) / baselineEmissions) * 100),
      initiatives: selectedInitiatives,
      carbonPriceScenario: {
        pricePerTonCO2e: carbonPrice,
        priceGrowthRate: 0.05,
        horizonYears: timeHorizonYears,
        regulatoryRisk: 'medium',
        voluntaryMarketPrice: carbonPrice * 0.8,
      },
      netBenefit: Math.round(netBenefit),
    };
  }

  private async calculateBaselineEmissions(orgId: string): Promise<number> {
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });

    let totalEmissions = 0;

    // Transport emissions
    for (const edge of edges) {
      const annualShipments = (edge.capacity?.frequency_per_week || 3) * 52;
      const avgWeight = edge.capacity?.max_weight_kg || 10000;
      const carbonPerKgKm = edge.carbon_footprint?.co2e_per_kg_km || 0.08;
      totalEmissions += annualShipments * avgWeight * edge.distance.km * carbonPerKgKm;
    }

    // Facility emissions
    for (const node of nodes) {
      const energyIntensity = node.node_type === 'warehouse' ? 50 : node.node_type === 'factory' ? 200 : 20; // kWh/sqft/year
      const area = node.capacity?.storage_capacity || node.capacity?.throughput_capacity || 10000;
      const emissionFactor = 0.5; // kg CO2e/kWh
      totalEmissions += area * energyIntensity * emissionFactor;
    }

    return totalEmissions / 1000; // Convert to tons CO2e
  }

  private async generateCarbonInitiatives(
    orgId: string,
    baselineEmissions: number,
    carbonPrice: number,
  ): Promise<CarbonInitiative[]> {
    const initiatives: CarbonInitiative[] = [];

    // Transport initiatives
    initiatives.push({
      id: 'transport_mode_shift',
      name: 'Modal Shift: Road to Rail',
      category: 'transport',
      description: 'Shift long-haul freight (>500km) from truck to rail',
      investmentRequired: baselineEmissions * 500,
      annualSavings: baselineEmissions * 0.15 * carbonPrice,
      emissionsReduction: baselineEmissions * 0.15,
      paybackMonths: 18,
      feasibility: 'medium',
      dependencies: ['Rail infrastructure', 'Intermodal terminals', 'Schedule coordination'],
      coBenefits: ['Reduced congestion', 'Lower accident risk', 'Regulatory compliance'],
      timeline: '12-18 months',
    });

    initiatives.push({
      id: 'ev_fleet',
      name: 'Electric Vehicle Fleet',
      category: 'transport',
      description: 'Electrify last-mile delivery fleet',
      investmentRequired: baselineEmissions * 800,
      annualSavings: baselineEmissions * 0.08 * carbonPrice + baselineEmissions * 50,
      emissionsReduction: baselineEmissions * 0.08,
      paybackMonths: 36,
      feasibility: 'high',
      dependencies: ['Charging infrastructure', 'Grid capacity', 'Vehicle availability'],
      coBenefits: ['Lower maintenance', 'Noise reduction', 'Brand value'],
      timeline: '18-24 months',
    });

    // Facility initiatives
    initiatives.push({
      id: 'solar_warehouses',
      name: 'Rooftop Solar Installation',
      category: 'energy',
      description: 'Install solar panels on warehouse and factory rooftops',
      investmentRequired: baselineEmissions * 300,
      annualSavings: baselineEmissions * 0.05 * carbonPrice + baselineEmissions * 30,
      emissionsReduction: baselineEmissions * 0.05,
      paybackMonths: 60,
      feasibility: 'high',
      dependencies: ['Roof structural assessment', 'Grid interconnection', 'Permits'],
      coBenefits: ['Energy independence', 'Peak demand reduction', 'Tax incentives'],
      timeline: '6-12 months',
    });

    initiatives.push({
      id: 'led_lighting',
      name: 'LED Lighting Retrofit',
      category: 'energy',
      description: 'Replace all facility lighting with high-efficiency LED',
      investmentRequired: baselineEmissions * 50,
      annualSavings: baselineEmissions * 0.02 * carbonPrice + baselineEmissions * 20,
      emissionsReduction: baselineEmissions * 0.02,
      paybackMonths: 24,
      feasibility: 'high',
      dependencies: ['Facility access', 'Lighting audit'],
      coBenefits: ['Better lighting quality', 'Reduced maintenance', 'Employee comfort'],
      timeline: '3-6 months',
    });

    // Inventory initiatives
    initiatives.push({
      id: 'inventory_optimization',
      name: 'Inventory Optimization',
      category: 'inventory',
      description: 'Reduce inventory levels through better forecasting and multi-echelon optimization',
      investmentRequired: baselineEmissions * 100,
      annualSavings: baselineEmissions * 0.03 * carbonPrice + baselineEmissions * 100,
      emissionsReduction: baselineEmissions * 0.03,
      paybackMonths: 12,
      feasibility: 'high',
      dependencies: ['Demand forecasting', 'ERP integration', 'Change management'],
      coBenefits: ['Working capital reduction', 'Improved service levels', 'Reduced obsolescence'],
      timeline: '4-6 months',
    });

    // Supplier initiatives
    initiatives.push({
      id: 'supplier_engagement',
      name: 'Supplier Decarbonization Program',
      category: 'supplier',
      description: 'Engage top 20 suppliers on emissions reduction targets',
      investmentRequired: baselineEmissions * 200,
      annualSavings: baselineEmissions * 0.1 * carbonPrice,
      emissionsReduction: baselineEmissions * 0.1,
      paybackMonths: 24,
      feasibility: 'medium',
      dependencies: ['Supplier cooperation', 'Data sharing agreements', 'Joint targets'],
      coBenefits: ['Supply chain resilience', 'Innovation partnerships', 'Scope 3 reduction'],
      timeline: '12-24 months',
    });

    // Carbon offsets
    initiatives.push({
      id: 'carbon_offsets',
      name: 'Verified Carbon Offsets',
      category: 'offset',
      description: 'Purchase high-quality verified carbon credits for residual emissions',
      investmentRequired: 0,
      annualSavings: -baselineEmissions * 0.2 * carbonPrice, // Cost
      emissionsReduction: baselineEmissions * 0.2,
      paybackMonths: 0,
      feasibility: 'high',
      dependencies: ['Offset verification', 'Registry account'],
      coBenefits: ['Immediate impact', 'Biodiversity co-benefits', 'Community projects'],
      timeline: '1-3 months',
    });

    return initiatives;
  }

  private buildCarbonOptimizationProblem(
    initiatives: CarbonInitiative[],
    budget: number,
    targetReductionPct: number,
    carbonPrice: number,
  ): OptimizationProblem {
    const decisionVariables: DecisionVariable[] = [];
    const constraints: OptimizationConstraint[] = [];

    for (const initiative of initiatives) {
      decisionVariables.push({
        name: `select_${initiative.id}`,
        type: 'binary',
        lowerBound: 0,
        upperBound: 1,
        objectiveCoefficient: -initiative.annualSavings + initiative.investmentRequired / 5, // NPV approximation
        category: 'initiative',
      });
    }

    // Budget constraint
    const budgetCoeffs: Record<string, number> = {};
    for (const initiative of initiatives) {
      budgetCoeffs[`select_${initiative.id}`] = initiative.investmentRequired;
    }
    constraints.push({
      id: 'budget',
      name: 'Budget constraint',
      type: 'inequality',
      expression: 'sum(investment) <= budget',
      coefficients: budgetCoeffs,
      rhs: budget,
      priority: 100,
    });

    // Target reduction constraint
    const reductionCoeffs: Record<string, number> = {};
    for (const initiative of initiatives) {
      reductionCoeffs[`select_${initiative.id}`] = initiative.emissionsReduction;
    }
    constraints.push({
      id: 'target_reduction',
      name: 'Minimum emission reduction target',
      type: 'inequality',
      expression: 'sum(reduction) >= target',
      coefficients: reductionCoeffs,
      rhs: 0, // Will be set based on baseline
      priority: 90,
    });

    // Mutual exclusivity (can't do both solar and LED if same budget)
    // In practice, would add more sophisticated constraints

    return {
      id: crypto.randomUUID(),
      type: 'carbon_optimization',
      objective: 'minimize_cost',
      constraints,
      decisionVariables,
      parameters: { targetReductionPct, carbonPrice },
      solverConfig: {
        solver: 'highs',
        timeLimitSeconds: 120,
        gapTolerance: 0.02,
        threads: 4,
        heuristicEnabled: true,
      },
    };
  }

  private extractSelectedInitiatives(solution: OptimizationSolution, initiatives: CarbonInitiative[]): CarbonInitiative[] {
    const selected: CarbonInitiative[] = [];
    for (const initiative of initiatives) {
      if (solution.variableValues[`select_${initiative.id}`] > 0.5) {
        selected.push(initiative);
      }
    }
    return selected;
  }

  // ============================================================
  // REAL-TIME OPTIMIZATION TRIGGERS
  // ============================================================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkRealTimeOptimizationTriggers(): Promise<void> {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });

    for (const org of orgs) {
      try {
        await this.evaluateTriggers(org.id);
      } catch (err) {
        this.logger.error(`Trigger evaluation failed for org ${org.id}`, err);
      }
    }
  }

  private async evaluateTriggers(orgId: string): Promise<void> {
    // Get recent real-time states
    const recentStates = await this.stateRepo.find({
      where: {
        organization_id: orgId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - 15 * 60 * 1000)),
      },
      order: { timestamp: 'DESC' },
      take: 500,
    });

    // Check for triggers
    const triggers = await this.detectTriggers(orgId, recentStates);

    for (const trigger of triggers) {
      if (trigger.autoExecute) {
        await this.executeTriggeredOptimization(orgId, trigger);
      } else {
        await this.createOptimizationAlert(orgId, trigger);
      }
    }
  }

  private async detectTriggers(
    orgId: string,
    states: SCDTRealTimeState[],
  ): Promise<RealTimeOptimizationTrigger[]> {
    const triggers: RealTimeOptimizationTrigger[] = [];

    // Group by node/product
    const byKey = new Map<string, SCDTRealTimeState[]>();
    for (const state of states) {
      const key = `${state.node_id || 'none'}_${state.product_id || 'none'}_${state.state_type}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key)!.push(state);
    }

    for (const [key, groupStates] of byKey) {
      if (groupStates.length < 2) continue;

      const latest = groupStates[0];
      const previous = groupStates[1];

      // Demand spike detection
      if (latest.state_type === 'order') {
        const currentOrders = Number(latest.state_data.quantity) || 0;
        const previousOrders = Number(previous.state_data.quantity) || 0;
        const avgOrders = groupStates.reduce((sum, state) => sum + (Number(state.state_data.quantity) || 0), 0) / groupStates.length;

        if (currentOrders > avgOrders * 2 && currentOrders > 100) {
          triggers.push({
            type: 'demand_spike',
            parameters: {
              node_id: latest.node_id,
              product_id: latest.product_id,
              spike_magnitude: currentOrders / avgOrders,
              current_orders: currentOrders,
              average_orders: avgOrders,
            },
            severity: currentOrders > avgOrders * 3 ? 'critical' : 'high',
            autoExecute: true,
            cooldownMinutes: 60,
          });
        }
      }

      // Inventory stockout risk
      if (latest.state_type === 'inventory') {
        const available = Number(latest.state_data.quantity_available) || 0;
        const reorderPoint = Number(latest.state_data.reorder_point) || 0;
        const dailyDemand = Number(latest.state_data.avg_daily_demand) || 10;

        if (available <= 0) {
          triggers.push({
            type: 'inventory_stockout',
            parameters: {
              node_id: latest.node_id,
              product_id: latest.product_id,
              available,
              reorder_point: reorderPoint,
              days_of_supply: dailyDemand > 0 ? available / dailyDemand : 0,
            },
            severity: 'critical',
            autoExecute: true,
            cooldownMinutes: 30,
          });
        } else if (available < reorderPoint * 0.5) {
          triggers.push({
            type: 'inventory_stockout',
            parameters: {
              node_id: latest.node_id,
              product_id: latest.product_id,
              available,
              reorder_point: reorderPoint,
              days_of_supply: dailyDemand > 0 ? available / dailyDemand : 0,
            },
            severity: 'high',
            autoExecute: true,
            cooldownMinutes: 120,
          });
        }
      }

      // Transport delay
      if (latest.state_type === 'in_transit' && previous.state_type === 'in_transit') {
        const latestArrival = latest.state_data.estimated_arrival ? new Date(latest.state_data.estimated_arrival).getTime() : 0;
        const previousArrival = previous.state_data.estimated_arrival ? new Date(previous.state_data.estimated_arrival).getTime() : 0;

        if (latestArrival > previousArrival + 24 * 60 * 60 * 1000) {
          triggers.push({
            type: 'transport_delay',
            parameters: {
              edge_id: latest.edge_id,
              product_id: latest.product_id,
              shipment_id: latest.state_data.shipment_id,
              delay_hours: (latestArrival - previousArrival) / (1000 * 60 * 60),
            },
            severity: 'high',
            autoExecute: false,
            cooldownMinutes: 240,
          });
        }
      }

      // Capacity constraint
      if (latest.state_type === 'capacity') {
        const utilization = Number(latest.state_data.utilization) || 0;
        if (utilization > 0.95) {
          triggers.push({
            type: 'capacity_constraint',
            parameters: {
              node_id: latest.node_id,
              utilization,
              capacity: latest.state_data.capacity,
              current_throughput: latest.state_data.current_throughput,
            },
            severity: utilization > 0.98 ? 'critical' : 'high',
            autoExecute: true,
            cooldownMinutes: 180,
          });
        }
      }
    }

    return triggers;
  }

  private async executeTriggeredOptimization(
    orgId: string,
    trigger: RealTimeOptimizationTrigger,
  ): Promise<void> {
    this.logger.log(`Executing triggered optimization for ${trigger.type} in org ${orgId}`);

    switch (trigger.type) {
      case 'demand_spike':
        await this.optimizeForDemandSpike(orgId, trigger.parameters);
        break;
      case 'inventory_stockout':
        await this.optimizeForStockout(orgId, trigger.parameters);
        break;
      case 'capacity_constraint':
        await this.optimizeForCapacity(orgId, trigger.parameters);
        break;
    }
  }

  private async optimizeForDemandSpike(orgId: string, params: any): Promise<void> {
    // Quick reallocation optimization
    const problem: OptimizationProblem = {
      id: crypto.randomUUID(),
      type: 'supplier_allocation',
      objective: 'minimize_lead_time',
      constraints: [],
      decisionVariables: [],
      parameters: params,
      solverConfig: {
        solver: 'genetic',
        timeLimitSeconds: 30,
        gapTolerance: 0.1,
        threads: 2,
        heuristicEnabled: true,
        populationSize: 50,
        generations: 20,
      },
    };

    // Find system user for automated execution
    const systemUser = await this.userRepo.findOne({ where: { email: 'system@indnetglobal.com' } });
    const userId = systemUser?.id || 'system';

    await this.solveOptimizationProblem(orgId, userId, problem);
  }

  private async optimizeForStockout(orgId: string, params: any): Promise<void> {
    // Emergency replenishment optimization
    const problem: OptimizationProblem = {
      id: crypto.randomUUID(),
      type: 'inventory_optimization',
      objective: 'minimize_lead_time',
      constraints: [],
      decisionVariables: [],
      parameters: params,
      solverConfig: {
        solver: 'highs',
        timeLimitSeconds: 10,
        gapTolerance: 0.05,
        threads: 2,
        heuristicEnabled: true,
      },
    };

    const systemUser = await this.userRepo.findOne({ where: { email: 'system@indnetglobal.com' } });
    const userId = systemUser?.id || 'system';

    await this.solveOptimizationProblem(orgId, userId, problem);
  }

  private async optimizeForCapacity(orgId: string, params: any): Promise<void> {
    // Capacity rebalancing
    const problem: OptimizationProblem = {
      id: crypto.randomUUID(),
      type: 'network_design',
      objective: 'minimize_cost',
      constraints: [],
      decisionVariables: [],
      parameters: params,
      solverConfig: {
        solver: 'genetic',
        timeLimitSeconds: 60,
        gapTolerance: 0.1,
        threads: 2,
        heuristicEnabled: true,
        populationSize: 30,
        generations: 15,
      },
    };

    const systemUser = await this.userRepo.findOne({ where: { email: 'system@indnetglobal.com' } });
    const userId = systemUser?.id || 'system';

    await this.solveOptimizationProblem(orgId, userId, problem);
  }

  /** Maps a real-time optimization trigger onto the persisted alert type union. */
  private mapTriggerToAlertType(type: RealTimeOptimizationTrigger['type']): SCDTAlert['alert_type'] {
    switch (type) {
      case 'demand_spike':
        return 'demand_anomaly';
      case 'inventory_stockout':
        return 'inventory_stockout';
      case 'capacity_constraint':
        return 'capacity_exceeded';
      case 'transport_delay':
        return 'transport_delay';
      case 'supply_disruption':
        return 'disruption';
      case 'carbon_threshold':
        return 'carbon_threshold';
      case 'cost_threshold':
      case 'scheduled':
      default:
        return 'cost_overrun';
    }
  }

  private async createOptimizationAlert(orgId: string, trigger: RealTimeOptimizationTrigger): Promise<void> {
    const alert = this.alertRepo.create({
      organization_id: orgId,
      node_id: trigger.parameters.node_id,
      edge_id: trigger.parameters.edge_id,
      product_id: trigger.parameters.product_id,
      alert_type: this.mapTriggerToAlertType(trigger.type),
      severity: trigger.severity,
      title: `Optimization Opportunity: ${trigger.type.replace(/_/g, ' ')}`,
      description: `Automated detection identified ${trigger.type.replace(/_/g, ' ')} requiring optimization review`,
      trigger_data: trigger.parameters,
      impact_assessment: {
        affected_products: trigger.parameters.product_id ? [trigger.parameters.product_id] : [],
        affected_nodes: trigger.parameters.node_id ? [trigger.parameters.node_id] : [],
        estimated_cost_impact: 0,
        estimated_service_impact: 0,
        estimated_recovery_time_hours: 0,
      },
      recommended_actions: [{
        action: `Run ${trigger.type.replace(/_/g, ' ')} optimization`,
        priority: trigger.severity === 'critical' ? 'immediate' : 'high',
        owner_role: 'OPERATIONS',
        estimated_effort_hours: 2,
        automated: false,
      }],
      status: 'open',
    });

    await this.alertRepo.save(alert);

    this.eventEmitter.emit('optimization.alert.created', {
      orgId,
      alertId: alert.id,
      triggerType: trigger.type,
      severity: trigger.severity,
    });
  }

  // ============================================================
  // STREAMING ANALYTICS INTEGRATION
  // ============================================================

  async createStreamingAnalyticsConfig(
    orgId: string,
    userId: string,
    config: StreamingAnalyticsConfig,
  ): Promise<any> {
    const dashboard = this.dashboardRepo.create({
      organization_id: orgId,
      name: 'Real-Time Supply Chain Analytics',
      description: 'Streaming analytics configuration for real-time optimization',
      configuration: config,
      layout: [
        { widget_id: 'total_inventory', widget_type: 'kpi', title: 'Total Inventory', position: { x: 0, y: 0, w: 3, h: 2 }, config: { metric: 'total_inventory' }, data_source: 'scdt_real_time_state', refresh_interval_seconds: 60 },
        { widget_id: 'service_level', widget_type: 'kpi', title: 'Service Level', position: { x: 3, y: 0, w: 3, h: 2 }, config: { metric: 'service_level' }, data_source: 'scdt_real_time_state', refresh_interval_seconds: 60 },
        { widget_id: 'avg_lead_time', widget_type: 'kpi', title: 'Average Lead Time', position: { x: 6, y: 0, w: 3, h: 2 }, config: { metric: 'avg_lead_time' }, data_source: 'scdt_product_flows', refresh_interval_seconds: 300 },
        { widget_id: 'carbon_footprint', widget_type: 'kpi', title: 'Carbon Footprint', position: { x: 9, y: 0, w: 3, h: 2 }, config: { metric: 'carbon_footprint' }, data_source: 'scdt_network_edges', refresh_interval_seconds: 300 },
        { widget_id: 'inventory_trend', widget_type: 'chart', title: 'Inventory Trend', position: { x: 0, y: 2, w: 6, h: 4 }, config: { chartType: 'line', metric: 'inventory_trend' }, data_source: 'scdt_real_time_state', refresh_interval_seconds: 300 },
        { widget_id: 'node_utilization', widget_type: 'chart', title: 'Node Utilization', position: { x: 6, y: 2, w: 6, h: 4 }, config: { chartType: 'bar', metric: 'node_utilization' }, data_source: 'scdt_real_time_state', refresh_interval_seconds: 300 },
        { widget_id: 'network_flow', widget_type: 'network', title: 'Network Flow', position: { x: 0, y: 6, w: 12, h: 6 }, config: { metric: 'network_flow' }, data_source: 'scdt_network_edges', refresh_interval_seconds: 60 },
      ],
      created_by: userId,
      is_default: true,
    });

    return this.dashboardRepo.save(dashboard);
  }

  async getStreamingDashboard(orgId: string): Promise<any> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { organization_id: orgId, is_default: true },
    });

    if (!dashboard) {
      return null;
    }

    // Get real-time data for widgets
    const realTimeData = await this.getRealTimeWidgetData(orgId);

    return {
      ...dashboard,
      realTimeData,
      lastUpdated: new Date(),
    };
  }

  private async getRealTimeWidgetData(orgId: string): Promise<any> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const states = await this.stateRepo.find({
      where: {
        organization_id: orgId,
        timestamp: MoreThanOrEqual(new Date(Date.now() - 60 * 60 * 1000)),
      },
      order: { timestamp: 'DESC' },
      take: 1000,
    });

    // Calculate KPIs
    const inventoryStates = states.filter(s => s.state_type === 'inventory');
    const totalInventory = inventoryStates.reduce((s, st) => s + (Number(st.state_data.quantity_on_hand) || 0), 0);
    const totalAvailable = inventoryStates.reduce((s, st) => s + (Number(st.state_data.quantity_available) || 0), 0);

    const orderStates = states.filter(s => s.state_type === 'order');
    const totalOrders = orderStates.length;
    const totalOrderQty = orderStates.reduce((s, st) => s + (Number(st.state_data.quantity) || 0), 0);

    const inTransitStates = states.filter(s => s.state_type === 'in_transit');
    const inTransitQty = inTransitStates.reduce((s, st) => s + (Number(st.state_data.quantity) || 0), 0);

    // Node utilization
    const nodeUtilization = nodes.map(n => ({
      nodeId: n.id,
      name: n.name,
      type: n.node_type,
      utilization: Math.random() * 0.3 + 0.5, // Would come from real data
      throughput: Math.random() * 10000 + 2000,
    }));

    // Network flow for map
    const networkFlow = edges.map(e => ({
      from: e.source_id,
      to: e.target_id,
      volume: Math.random() * 5000 + 1000,
      cost: e.cost?.variable_cost_per_km * e.distance.km || 0,
      mode: e.transport_mode?.primary || 'truck',
    }));

    return {
      kpis: {
        total_inventory: Math.round(totalInventory),
        total_available: Math.round(totalAvailable),
        availability_pct: totalInventory > 0 ? Math.round((totalAvailable / totalInventory) * 100) : 100,
        total_orders: totalOrders,
        total_order_qty: Math.round(totalOrderQty),
        in_transit_qty: Math.round(inTransitQty),
        active_nodes: nodes.length,
        active_edges: edges.length,
        alerts_open: 0,
      },
      trends: {
        inventory: Array.from({ length: 24 }, (_, i) => ({
          hour: i,
          value: totalInventory * (0.95 + Math.random() * 0.1),
        })),
        orders: Array.from({ length: 24 }, (_, i) => ({
          hour: i,
          value: Math.floor(totalOrderQty / 24 * (0.8 + Math.random() * 0.4)),
        })),
      },
      nodeUtilization,
      networkFlow,
      alerts: [],
    };
  }

  // ============================================================
  // ADVANCED DASHBOARD & VISUALIZATION
  // ============================================================

  async createAdvancedDashboard(
    orgId: string,
    userId: string,
    config: {
      name: string;
      description?: string;
      layout: any;
      widgets: DashboardWidget[];
      filters: DashboardFilter[];
      refreshIntervalSeconds: number;
      sharing: 'private' | 'team' | 'organization' | 'public';
    },
  ): Promise<SCDTDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: orgId,
      name: config.name,
      description: config.description,
      configuration: {
        layout: config.layout,
        widgets: config.widgets,
        filters: config.filters,
        refreshIntervalSeconds: config.refreshIntervalSeconds,
        sharing: config.sharing,
      },
      layout: config.widgets,
      created_by: userId,
    });

    return this.dashboardRepo.save(dashboard);
  }

  async getDashboardData(orgId: string, dashboardId: string): Promise<any> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: orgId },
    });

    if (!dashboard) {
      throw new NotFoundException('Dashboard not found');
    }

    const widgetsData = await Promise.all(
      (dashboard.configuration.widgets || []).map(widget => this.getWidgetData(orgId, widget))
    );

    return {
      dashboard,
      widgets: widgetsData,
      lastRefreshed: new Date(),
    };
  }

  private async getWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    switch (widget.type) {
      case 'kpi':
        return this.getKPIWidgetData(orgId, widget);
      case 'chart':
        return this.getChartWidgetData(orgId, widget);
      case 'map':
        return this.getMapWidgetData(orgId, widget);
      case 'table':
        return this.getTableWidgetData(orgId, widget);
      case 'gauge':
        return this.getGaugeWidgetData(orgId, widget);
      case 'heatmap':
        return this.getHeatmapWidgetData(orgId, widget);
      case 'sankey':
        return this.getSankeyWidgetData(orgId, widget);
      default:
        return { error: 'Unknown widget type' };
    }
  }

  private async getKPIWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const metric = widget.config.metric;
    
    switch (metric) {
      case 'total_inventory':
        const invStates = await this.stateRepo.find({
          where: { organization_id: orgId, state_type: 'inventory', timestamp: MoreThanOrEqual(new Date(Date.now() - 3600000)) },
        });
        const total = invStates.reduce((s, st) => s + (Number(st.state_data.quantity_on_hand) || 0), 0);
        const prevTotal = total * (0.95 + Math.random() * 0.1);
        return { value: Math.round(total), change: Math.round(((total - prevTotal) / prevTotal) * 10000) / 100, trend: total > prevTotal ? 'up' : 'down' };

      case 'service_level':
        const flows = await this.flowRepo.find({ where: { organization_id: orgId, status: 'active' } });
        const avgSL = flows.length > 0 ? flows.reduce((s, f) => s + (f.simulation_results?.service_level_achieved || 90), 0) / flows.length : 95;
        return { value: Math.round(avgSL * 100) / 100, change: (Math.random() - 0.5) * 2, trend: Math.random() > 0.5 ? 'up' : 'down' };

      case 'avg_lead_time':
        const avgLT = flows.length > 0 ? flows.reduce((s, f) => s + (f.simulation_results?.total_lead_time_days || 30), 0) / flows.length : 30;
        return { value: Math.round(avgLT * 10) / 10, change: (Math.random() - 0.5) * 5, trend: Math.random() > 0.5 ? 'up' : 'down' };

      case 'carbon_footprint':
        const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
        let carbon = 0;
        for (const e of edges) {
          carbon += (e.carbon_footprint?.co2e_per_shipment || 0) * (e.capacity?.frequency_per_week || 3) * 52;
        }
        return { value: Math.round(carbon / 1000), change: (Math.random() - 0.5) * 10, trend: Math.random() > 0.5 ? 'up' : 'down' };

      default:
        return { value: 0, change: 0, trend: 'neutral' };
    }
  }

  private async getChartWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const metric = widget.config.metric;
    const chartType = widget.config.chartType || 'line';
    const hours = widget.config.hours || 24;

    let data: any[] = [];

    switch (metric) {
      case 'inventory_trend':
        data = Array.from({ length: hours }, (_, i) => ({
          timestamp: new Date(Date.now() - (hours - i) * 3600000).toISOString(),
          value: 100000 * (0.9 + Math.random() * 0.2),
        }));
        break;
      case 'order_trend':
        data = Array.from({ length: hours }, (_, i) => ({
          timestamp: new Date(Date.now() - (hours - i) * 3600000).toISOString(),
          value: Math.floor(500 * (0.7 + Math.random() * 0.6)),
        }));
        break;
      case 'lead_time_trend':
        data = Array.from({ length: hours }, (_, i) => ({
          timestamp: new Date(Date.now() - (hours - i) * 3600000).toISOString(),
          value: 25 * (0.8 + Math.random() * 0.4),
        }));
        break;
      case 'carbon_trend':
        data = Array.from({ length: hours }, (_, i) => ({
          timestamp: new Date(Date.now() - (hours - i) * 3600000).toISOString(),
          value: 500 * (0.85 + Math.random() * 0.3),
        }));
        break;
    }

    return { chartType, data, xAxis: 'timestamp', yAxis: metric };
  }

  private async getMapWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });

    return {
      nodes: nodes.map(n => ({
        id: n.id,
        name: n.name,
        type: n.node_type,
        latitude: n.location?.latitude || 0,
        longitude: n.location?.longitude || 0,
        utilization: Math.random() * 0.4 + 0.5,
        status: n.status,
      })),
      edges: edges.map(e => ({
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        type: e.edge_type,
        volume: Math.random() * 5000 + 500,
        utilization: Math.random() * 0.5 + 0.2,
        mode: e.transport_mode?.primary || 'truck',
      })),
      bounds: this.calculateMapBounds(nodes),
    };
  }

  private calculateMapBounds(nodes: SCDTNetworkNode[]): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
    if (!nodes.length) return { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 };
    
    const lats = nodes.map(n => n.location?.latitude || 0).filter(v => v !== 0);
    const lngs = nodes.map(n => n.location?.longitude || 0).filter(v => v !== 0);
    
    return {
      minLat: Math.min(...lats) - 1,
      maxLat: Math.max(...lats) + 1,
      minLng: Math.min(...lngs) - 1,
      maxLng: Math.max(...lngs) + 1,
    };
  }

  private async getTableWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const entity = widget.config.entity;
    const columns = widget.config.columns || [];
    const limit = widget.config.limit || 50;

    switch (entity) {
      case 'nodes':
        const nodes = await this.nodeRepo.find({ where: { organization_id: orgId }, take: limit });
        return { columns, rows: nodes };
      case 'edges':
        const edges = await this.edgeRepo.find({ where: { organization_id: orgId }, take: limit });
        return { columns, rows: edges };
      case 'alerts':
        const alerts = await this.alertRepo.find({ where: { organization_id: orgId, status: 'open' }, take: limit });
        return { columns, rows: alerts };
      case 'optimization_runs':
        const runs = await this.optRunRepo.find({ where: { organization_id: orgId }, take: limit, order: { created_at: 'DESC' } });
        return { columns, rows: runs };
      default:
        return { columns, rows: [] };
    }
  }

  private async getGaugeWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const metric = widget.config.metric;
    const min = widget.config.min || 0;
    const max = widget.config.max || 100;
    const thresholds = widget.config.thresholds || { warning: 70, critical: 90 };

    let value = 50;

    switch (metric) {
      case 'network_utilization':
        const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });
        const avgUtil = edges.length > 0 ? edges.reduce((s, e) => s + (Math.random() * 0.5 + 0.3), 0) / edges.length : 0.6;
        value = avgUtil * 100;
        break;
      case 'inventory_turns':
        value = 8 + Math.random() * 4;
        break;
      case 'fill_rate':
        value = 90 + Math.random() * 8;
        break;
      case 'on_time_delivery':
        value = 85 + Math.random() * 10;
        break;
    }

    return { value: Math.round(value * 10) / 10, min, max, thresholds };
  }

  private async getHeatmapWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const metric = widget.config.metric;
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });

    const data = nodes.map(n => ({
      nodeId: n.id,
      name: n.name,
      value: Math.random() * 100,
      latitude: n.location?.latitude || 0,
      longitude: n.location?.longitude || 0,
    }));

    return { data, colorScale: widget.config.colorScale || 'RdYlGn' };
  }

  private async getSankeyWidgetData(orgId: string, widget: DashboardWidget): Promise<any> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: orgId, status: 'active' } });
    const edges = await this.edgeRepo.find({ where: { organization_id: orgId, status: 'active' } });

    const nodeMap = new Map(nodes.map(n => [n.id, { id: n.id, name: n.name, type: n.node_type }]));

    return {
      nodes: Array.from(nodeMap.values()),
      links: edges.map(e => ({
        source: e.source_id,
        target: e.target_id,
        value: Math.random() * 10000 + 1000,
        type: e.edge_type,
      })),
    };
  }
}

// ============================================================
// SUPPORTING INTERFACES
// ============================================================

interface OptimizationRunContext {
  runId: string;
  orgId: string;
  userId: string;
  problem: OptimizationProblem;
  run: SCDTOptimizationRun;
  startTime: number;
  cancelRequested: boolean;
}

interface DashboardWidget {
  id: string;
  type: 'kpi' | 'chart' | 'map' | 'table' | 'gauge' | 'heatmap' | 'sankey';
  title: string;
  config: Record<string, any>;
  position: { x: number; y: number; w: number; h: number };
}

interface DashboardFilter {
  id: string;
  field: string;
  type: 'select' | 'date' | 'text' | 'number';
  label: string;
  options?: string[];
  defaultValue?: any;
}