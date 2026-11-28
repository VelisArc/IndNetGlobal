import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import {
  Optimization,
  OptimizationType,
  OptimizationMethod,
  OptimizationObjective,
  OptimizationStatus,
  OptimizationRequest,
  OptimizationResult,
} from '../entities/optimization.entity';

interface OptimizationSolver {
  solve(problem: {
    objective: OptimizationObjective;
    objective_weights?: Record<string, number>;
    variables: Optimization['variables'];
    constraints: Optimization['constraints'];
    parameters: Record<string, any>;
    method: OptimizationMethod;
  }): Promise<{
    variable_values: Record<string, number>;
    objective_value: number;
    constraint_values: Record<string, number>;
    is_optimal: boolean;
    is_feasible: boolean;
    status?: 'optimal' | 'feasible' | 'infeasible';
    dual_values?: Record<string, number>;
    reduced_costs?: Record<string, number>;
    solver_info: {
      solver: string;
      version: string;
      iterations: number;
      nodes_explored?: number;
      gap?: number;
      solve_time_ms: number;
      memory_mb?: number;
    };
  }>;
}

@Injectable()
export class OptimizationService {
  private readonly logger = new Logger(OptimizationService.name);
  private solvers: Map<string, OptimizationSolver> = new Map();

  constructor(
    @InjectRepository(Optimization)
    private readonly optimizationRepo: Repository<Optimization>,
    @InjectDataSource() private readonly ds: DataSource,
  ) {
    this.initializeSolvers();
  }

  private initializeSolvers() {
    this.solvers.set(OptimizationMethod.LINEAR_PROGRAMMING, {
      solve: problem => this.simplexSolve(problem),
    });
    this.solvers.set(OptimizationMethod.INTEGER_PROGRAMMING, {
      solve: problem => this.branchAndBoundSolve(problem),
    });
    this.solvers.set(OptimizationMethod.MIXED_INTEGER_PROGRAMMING, {
      solve: problem => this.branchAndBoundSolve(problem),
    });
    this.solvers.set(OptimizationMethod.GENETIC_ALGORITHM, {
      solve: problem => this.geneticAlgorithmSolve(problem),
    });
    this.solvers.set(OptimizationMethod.SIMULATED_ANNEALING, {
      solve: problem => this.simulatedAnnealingSolve(problem),
    });
    this.solvers.set(OptimizationMethod.PARTICLE_SWARM, {
      solve: problem => this.particleSwarmSolve(problem),
    });
    this.solvers.set(OptimizationMethod.GRADIENT_DESCENT, {
      solve: problem => this.gradientDescentSolve(problem),
    });
    for (const method of Object.values(OptimizationMethod)) {
      if (!this.solvers.has(method)) {
        this.solvers.set(method, { solve: problem => this.heuristicSolve(problem) });
      }
    }
  }

  private getSolver(method: OptimizationMethod): OptimizationSolver {
    const solver = this.solvers.get(method);
    if (!solver) {
      throw new BadRequestException(`Optimization method '${method}' not supported`);
    }
    return solver;
  }

  async createOptimization(request: OptimizationRequest): Promise<Optimization> {
    if (!Array.isArray(request.variables) || request.variables.length === 0) {
      throw new BadRequestException('At least one decision variable is required');
    }
    const variableNames = new Set<string>();
    for (const variable of request.variables) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(variable.name) || variableNames.has(variable.name)) {
        throw new BadRequestException(`Invalid or duplicate variable name: ${variable.name}`);
      }
      if (!Number.isFinite(variable.lower_bound) || !Number.isFinite(variable.upper_bound) || variable.lower_bound > variable.upper_bound) {
        throw new BadRequestException(`Invalid bounds for variable '${variable.name}'`);
      }
      if (variable.initial_value !== undefined && (!Number.isFinite(variable.initial_value) || variable.initial_value < variable.lower_bound || variable.initial_value > variable.upper_bound)) {
        throw new BadRequestException(`Initial value for '${variable.name}' must be inside its bounds`);
      }
      variableNames.add(variable.name);
    }
    if (!Array.isArray(request.constraints)) {
      throw new BadRequestException('constraints must be an array');
    }

    const optimization = this.optimizationRepo.create({
      id: randomUUID(),
      organizationId: request.organization_id,
      createdBy: request.created_by,
      name: request.name,
      description: request.description,
      type: request.type,
      method: request.method,
      objective: request.objective,
      objective_weights: request.objective_weights,
      variables: request.variables,
      constraints: request.constraints,
      parameters: request.parameters,
      solver_config: request.solver_config,
      tags: request.tags,
      status: OptimizationStatus.DRAFT,
    });

    const saved = await this.optimizationRepo.save(optimization);

    // Solve asynchronously
    this.solveOptimization(saved.id).catch(err => {
      this.logger.error(`Optimization ${saved.id} solving failed: ${err.message}`);
    });

    return saved;
  }

  private async solveOptimization(optimizationId: string): Promise<void> {
    const optimization = await this.optimizationRepo.findOne({ where: { id: optimizationId } });
    if (!optimization) return;

    try {
      optimization.status = OptimizationStatus.SOLVING;
      optimization.started_at = new Date();
      await this.optimizationRepo.save(optimization);

      const solver = this.getSolver(optimization.method);
      const result = await solver.solve({
        objective: optimization.objective,
        objective_weights: optimization.objective_weights,
        variables: optimization.variables,
        constraints: optimization.constraints,
        parameters: optimization.parameters,
        method: optimization.method,
      });

      // Sensitivity analysis
      const sensitivity = this.computeSensitivity(optimization, result);

      optimization.solution = result;
      optimization.solver_info = result.solver_info;
      optimization.sensitivity_analysis = sensitivity;
      result.status = result.is_feasible ? (result.is_optimal ? 'optimal' : 'feasible') : 'infeasible';
      optimization.status = result.is_feasible
        ? (result.is_optimal ? OptimizationStatus.SOLVED : OptimizationStatus.FEASIBLE)
        : OptimizationStatus.INFEASIBLE;
      optimization.completed_at = new Date();

      await this.optimizationRepo.save(optimization);
    } catch (error) {
      optimization.status = OptimizationStatus.FAILED;
      optimization.error_message = error instanceof Error ? error.message : String(error);
      optimization.completed_at = new Date();
      await this.optimizationRepo.save(optimization);
    }
  }

  private async simplexSolve(problem: any): Promise<any> {
    // This is a bounded candidate generator, not a simplex implementation.
    const variables = problem.variables as Optimization['variables'];
    const variableValues: Record<string, number> = {};
    const maximize = this.isMaximization(problem.objective);
    for (const v of variables) {
      const coefficient = problem.objective_weights?.[v.name] ?? v.objective_coefficient ?? 0;
      const preferUpperBound = maximize ? coefficient >= 0 : coefficient < 0;
      const candidate = v.initial_value ?? (preferUpperBound ? v.upper_bound : v.lower_bound) ?? 0;
      const bounded = Math.min(v.upper_bound ?? candidate, Math.max(v.lower_bound ?? candidate, candidate));
      variableValues[v.name] = v.type === 'integer' || v.type === 'semi_integer'
        ? Math.round(bounded)
        : v.type === 'binary'
          ? Math.round(Math.min(1, Math.max(0, bounded)))
          : bounded;
    }

    const { values: constraintValues, feasible: isFeasible } = this.evaluateConstraints(problem, variableValues);

    return {
      variable_values: variableValues,
      objective_value: this.calculateObjective(problem, variableValues),
      constraint_values: constraintValues,
      is_optimal: false,
      is_feasible: isFeasible,
      solver_info: {
        solver: 'Bounded candidate heuristic',
        version: '1.0',
        iterations: 1,
        solve_time_ms: 0,
      },
    };
  }

  private isMaximization(objective: OptimizationObjective): boolean {
    return [
      OptimizationObjective.MAXIMIZE_PROFIT,
      OptimizationObjective.MAXIMIZE_SERVICE_LEVEL,
      OptimizationObjective.MAXIMIZE_SUSTAINABILITY,
      OptimizationObjective.MAXIMIZE_THROUGHPUT,
      OptimizationObjective.MAXIMIZE_UTILIZATION,
    ].includes(objective);
  }

  private calculateObjective(problem: any, values: Record<string, number>): number {
    return problem.variables.reduce((total: number, variable: Optimization['variables'][number]) => {
      const coefficient = problem.objective_weights?.[variable.name] ?? variable.objective_coefficient ?? 0;
      return total + coefficient * (values[variable.name] ?? 0);
    }, 0);
  }

  private evaluateConstraints(
    problem: any,
    values: Record<string, number>,
  ): { values: Record<string, number>; feasible: boolean } {
    const constraintValues: Record<string, number> = {};
    let feasible = true;
    const tolerance = Number(problem.parameters?.feasibility_tolerance) || 1e-6;
    for (const constraint of problem.constraints as Optimization['constraints']) {
      const lhs = problem.variables.reduce((sum: number, variable: Optimization['variables'][number]) =>
        sum + this.extractCoefficient(constraint.expression, variable.name) * (values[variable.name] ?? 0), 0);
      constraintValues[constraint.name] = lhs;
      const satisfied = constraint.sense === '<='
        ? lhs <= constraint.rhs + tolerance
        : constraint.sense === '>='
          ? lhs >= constraint.rhs - tolerance
          : constraint.sense === '='
            ? Math.abs(lhs - constraint.rhs) <= tolerance
            : constraint.sense === '!=' && Math.abs(lhs - constraint.rhs) > tolerance;
      if (!satisfied) feasible = false;
    }
    return { values: constraintValues, feasible };
  }

  private async branchAndBoundSolve(problem: any): Promise<any> {
    // Simplified branch and bound
    return this.simplexSolve(problem);
  }

  private async geneticAlgorithmSolve(problem: any): Promise<any> {
    const popSize = 50;
    const generations = 100;
    const mutationRate = 0.1;
    const crossoverRate = 0.8;

    const variables = problem.variables;
    const n = variables.length;

    // Initialize population
    const population = Array.from({ length: popSize }, () => {
      const individual: Record<string, number> = {};
      for (const v of variables) {
        if (v.type === 'continuous') {
          individual[v.name] = v.lower_bound + Math.random() * (v.upper_bound - v.lower_bound);
        } else if (v.type === 'integer') {
          individual[v.name] = Math.floor(v.lower_bound + Math.random() * (v.upper_bound - v.lower_bound + 1));
        } else if (v.type === 'binary') {
          individual[v.name] = Math.random() > 0.5 ? 1 : 0;
        } else {
          individual[v.name] = v.initial_value ?? v.lower_bound;
        }
      }
      return individual;
    });

    const evaluate = (ind: Record<string, number>) => {
      if (!this.evaluateConstraints(problem, ind).feasible) return Number.NEGATIVE_INFINITY;
      const objective = this.calculateObjective(problem, ind);
      return this.isMaximization(problem.objective) ? objective : -objective;
    };

    let bestIndividual = population[0];
    let bestFitness = evaluate(bestIndividual);

    for (let gen = 0; gen < generations; gen++) {
      // Evaluate
      const fitness = population.map(ind => evaluate(ind));

      // Track best
      for (let i = 0; i < popSize; i++) {
        if (fitness[i] > bestFitness) {
          bestFitness = fitness[i];
          bestIndividual = { ...population[i] };
        }
      }

      // Selection (tournament)
      const newPopulation = [];
      for (let i = 0; i < popSize; i++) {
        const a = Math.floor(Math.random() * popSize);
        const b = Math.floor(Math.random() * popSize);
        const winner = fitness[a] > fitness[b] ? a : b;
        newPopulation.push({ ...population[winner] });
      }

      // Crossover
      for (let i = 0; i < popSize; i += 2) {
        if (Math.random() < crossoverRate && i + 1 < popSize) {
          const child1 = { ...newPopulation[i] };
          const child2 = { ...newPopulation[i + 1] };
          for (const v of variables) {
            if (Math.random() < 0.5) {
              [child1[v.name], child2[v.name]] = [child2[v.name], child1[v.name]];
            }
          }
          newPopulation[i] = child1;
          newPopulation[i + 1] = child2;
        }
      }

      // Mutation
      for (const ind of newPopulation) {
        for (const v of variables) {
          if (Math.random() < mutationRate) {
            if (v.type === 'continuous') {
              ind[v.name] = v.lower_bound + Math.random() * (v.upper_bound - v.lower_bound);
            } else if (v.type === 'integer') {
              ind[v.name] = Math.floor(v.lower_bound + Math.random() * (v.upper_bound - v.lower_bound + 1));
            } else if (v.type === 'binary') {
              ind[v.name] = 1 - ind[v.name];
            }
          }
        }
      }

      population.length = 0;
      population.push(...newPopulation);
    }

    // Build constraint values
    const constraintValues: Record<string, number> = {};
    for (const c of problem.constraints) {
      let lhs = 0;
      for (const v of variables) {
        lhs += this.extractCoefficient(c.expression, v.name) * bestIndividual[v.name];
      }
      constraintValues[c.name] = lhs;
    }

    const feasible = Number.isFinite(bestFitness);
    return {
      variable_values: bestIndividual,
      objective_value: feasible ? this.calculateObjective(problem, bestIndividual) : 0,
      constraint_values: constraintValues,
      is_optimal: false,
      is_feasible: feasible,
      solver_info: {
        solver: 'Genetic Algorithm',
        version: '1.0',
        iterations: generations,
        solve_time_ms: 1000,
      },
    };
  }

  private async simulatedAnnealingSolve(problem: any): Promise<any> {
    // Simplified SA
    return this.heuristicSolve(problem);
  }

  private async particleSwarmSolve(problem: any): Promise<any> {
    // Simplified PSO
    return this.heuristicSolve(problem);
  }

  private async gradientDescentSolve(problem: any): Promise<any> {
    // Only for continuous unconstrained problems
    return this.heuristicSolve(problem);
  }

  private async heuristicSolve(problem: any): Promise<any> {
    const variables = problem.variables as Optimization['variables'];
    const variableValues: Record<string, number> = {};

    for (const v of variables) {
      variableValues[v.name] = v.initial_value ?? v.lower_bound ?? 0;
    }

    const maximize = this.isMaximization(problem.objective);
    const isBetter = (candidate: number, current: number) => maximize ? candidate > current : candidate < current;
    let currentObjective = this.calculateObjective(problem, variableValues);
    const maxIterations = 1000;
    let iterations = 0;
    let improved = true;
    while (improved && iterations < maxIterations) {
      improved = false;
      for (const v of variables) {
        if (!['continuous', 'semi_continuous'].includes(v.type)) continue;
        const step = Math.max((v.upper_bound - v.lower_bound) * 0.01, 1e-6);
        for (const direction of [1, -1]) {
          const newValue = variableValues[v.name] + direction * step;
          if (newValue < v.lower_bound || newValue > v.upper_bound) continue;
          const oldValue = variableValues[v.name];
          variableValues[v.name] = newValue;
          const candidateObjective = this.calculateObjective(problem, variableValues);
          if (this.evaluateConstraints(problem, variableValues).feasible && isBetter(candidateObjective, currentObjective)) {
            currentObjective = candidateObjective;
            improved = true;
            iterations++;
            break;
          }
          variableValues[v.name] = oldValue;
        }
        if (iterations >= maxIterations) break;
      }
    }

    const { values: constraintValues, feasible } = this.evaluateConstraints(problem, variableValues);

    return {
      variable_values: variableValues,
      objective_value: this.calculateObjective(problem, variableValues),
      constraint_values: constraintValues,
      is_optimal: false,
      is_feasible: feasible,
      solver_info: {
        solver: 'Greedy Heuristic',
        version: '1.0',
        iterations,
        solve_time_ms: 0,
      },
    };
  }

  private extractCoefficient(expression: string, varName: string): number {
    let coefficient = 0;
    const terms = expression.matchAll(/([+-]?)\s*((?:\d+(?:\.\d*)?|\.\d+))?\s*\*?\s*([A-Za-z_][A-Za-z0-9_]*)/g);
    for (const term of terms) {
      if (term[3] !== varName) continue;
      const magnitude = term[2] === undefined ? 1 : Number(term[2]);
      coefficient += term[1] === '-' ? -magnitude : magnitude;
    }
    return coefficient;
  }
  private computeSensitivity(optimization: Optimization, result: any): Optimization['sensitivity_analysis'] {
    // Simplified sensitivity analysis
    return {
      shadow_prices: {},
      reduced_costs: {},
      constraint_ranges: {},
      variable_ranges: {},
    };
  }

  async listOptimizations(
    organizationId: string,
    options: { type?: OptimizationType; status?: OptimizationStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: Optimization[]; total: number }> {
    const qb = this.optimizationRepo
      .createQueryBuilder('o')
      .where('o.organizationId = :orgId', { orgId: organizationId });

    if (options.type) qb.andWhere('o.type = :type', { type: options.type });
    if (options.status) qb.andWhere('o.status = :status', { status: options.status });

    qb.orderBy('o.createdAt', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getOptimization(organizationId: string, optimizationId: string): Promise<Optimization> {
    const optimization = await this.optimizationRepo.findOne({
      where: { id: optimizationId, organizationId },
    });
    if (!optimization) throw new NotFoundException('Optimization not found');
    return optimization;
  }

  async getOptimizationResult(organizationId: string, optimizationId: string): Promise<OptimizationResult> {
    const optimization = await this.getOptimization(organizationId, optimizationId);

    if (optimization.status !== OptimizationStatus.SOLVED && optimization.status !== OptimizationStatus.FEASIBLE && optimization.status !== OptimizationStatus.TIMEOUT) {
      throw new BadRequestException(`Optimization not solved (status: ${optimization.status})`);
    }

    return {
      optimization,
      solution: optimization.solution,
      insights: this.generateInsights(optimization),
      recommendations: this.generateRecommendations(optimization),
    };
  }

  async runScenarios(
    organizationId: string,
    optimizationId: string,
    scenarios: Array<{ name: string; parameter_changes: Record<string, any> }>,
  ): Promise<Optimization['scenario_results']> {
    const optimization = await this.getOptimization(organizationId, optimizationId);

    if (!optimization.solution) {
      throw new BadRequestException('Base optimization not solved');
    }

    const results: Optimization['scenario_results'] = [];

    for (const scenario of scenarios) {
      const solver = this.getSolver(optimization.method);
      const scenarioSolution = await solver.solve({
        objective: optimization.objective,
        objective_weights: optimization.objective_weights,
        variables: optimization.variables,
        constraints: optimization.constraints,
        parameters: { ...(optimization.parameters || {}), ...scenario.parameter_changes },
        method: optimization.method,
      });

      const objChange = scenarioSolution.objective_value - optimization.solution.objective_value;
      const varChanges: Record<string, number> = {};
      for (const [k, v] of Object.entries(scenarioSolution.variable_values)) {
        varChanges[k] = v - (optimization.solution.variable_values[k] ?? 0);
      }

      results.push({
        name: scenario.name,
        parameter_changes: scenario.parameter_changes,
        solution: {
          ...scenarioSolution,
          status: scenarioSolution.is_feasible ? (scenarioSolution.is_optimal ? 'optimal' : 'feasible') : 'infeasible',
        },
        comparison: {
          objective_change: objChange,
          variable_changes: varChanges,
        },
      });
    }

    optimization.scenario_results = results;
    await this.optimizationRepo.save(optimization);

    return results;
  }

  private generateInsights(optimization: Optimization): string[] {
    const insights: string[] = [];
    if (!optimization.solution) return insights;

    insights.push(`Optimization ${optimization.solution.is_optimal ? 'solved to optimality' : 'completed'}`);
    insights.push(`Objective value: ${optimization.solution.objective_value.toFixed(2)}`);
    insights.push(`Solver: ${optimization.solver_info?.solver} (${optimization.solver_info?.iterations} iterations)`);
    insights.push(`Solve time: ${optimization.solver_info?.solve_time_ms}ms`);

    const bindingConstraints = Object.entries(optimization.solution.constraint_values || {})
      .filter(([name, value]) => {
        const constraint = optimization.constraints.find(c => c.name === name);
        return constraint && Math.abs(value - constraint.rhs) < 1e-3;
      });

    if (bindingConstraints.length > 0) {
      insights.push(`Binding constraints: ${bindingConstraints.map(([n]) => n).join(', ')}`);
    }

    return insights;
  }

  private generateRecommendations(optimization: Optimization): string[] {
    const recs: string[] = [];
    if (!optimization.solution) return recs;

    if (!optimization.solution.is_optimal) {
      recs.push('Consider using a more powerful solver or increasing time limit for optimality guarantee');
    }

    if (optimization.sensitivity_analysis?.shadow_prices) {
      for (const [constraint, price] of Object.entries(optimization.sensitivity_analysis.shadow_prices)) {
        if (price > 0) {
          recs.push(`Relaxing constraint "${constraint}" could improve objective by ${price} per unit`);
        }
      }
    }

    return recs;
  }
}
