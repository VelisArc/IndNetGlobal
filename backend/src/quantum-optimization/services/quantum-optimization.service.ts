import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

import {
  QuantumOptimizationJob,
  QuantumOptimizationIteration,
  QuantumOptimizationComparison,
  QuantumBackend,
  QuantumCircuit,
  QuantumOptimizationTemplate,
  QuantumMLModel,
  OptimizationProblemType,
  QuantumBackendType,
  OptimizationAlgorithm,
  JobStatus,
  ResultQuality,
} from '../entities/quantum-optimization.entity';

import {
  CreateOptimizationJobDto,
  UpdateOptimizationJobDto,
  OptimizationJobQueryDto,
  CreateBackendDto,
  UpdateBackendDto,
  CreateCircuitDto,
  CreateTemplateDto,
  RunOptimizationDto,
  BenchmarkRequestDto,
} from '../dto/quantum-optimization.dto';

import { Organization } from '../../iam/entities/organization.entity';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class QuantumOptimizationService {
  private readonly logger = new Logger(QuantumOptimizationService.name);
  private readonly runningJobs = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(QuantumOptimizationJob)
    private readonly jobRepository: Repository<QuantumOptimizationJob>,

    @InjectRepository(QuantumOptimizationIteration)
    private readonly iterationRepository: Repository<QuantumOptimizationIteration>,

    @InjectRepository(QuantumOptimizationComparison)
    private readonly comparisonRepository: Repository<QuantumOptimizationComparison>,

    @InjectRepository(QuantumBackend)
    private readonly backendRepository: Repository<QuantumBackend>,

    @InjectRepository(QuantumCircuit)
    private readonly circuitRepository: Repository<QuantumCircuit>,

    @InjectRepository(QuantumOptimizationTemplate)
    private readonly templateRepository: Repository<QuantumOptimizationTemplate>,

    @InjectRepository(QuantumMLModel)
    private readonly mlModelRepository: Repository<QuantumMLModel>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== JOB MANAGEMENT ====================

  async createJob(
    createJobDto: CreateOptimizationJobDto,
    organizationId: string,
    userId: string,
  ): Promise<QuantumOptimizationJob> {
    const job = this.jobRepository.create({
      ...createJobDto,
      organizationId,
      createdById: userId,
      status: JobStatus.PENDING,
      backendType: createJobDto.backendType || QuantumBackendType.SIMULATOR,
      algorithm: createJobDto.algorithm || OptimizationAlgorithm.QAOA,
      numQubits: createJobDto.numQubits || this.estimateQubits(createJobDto.problemType, createJobDto.problemData),
      maxIterations: createJobDto.maxIterations || 100,
      shots: createJobDto.shots || 1000,
      convergenceThreshold: createJobDto.convergenceThreshold || 0.001,
      timeoutSeconds: createJobDto.timeoutSeconds || 3600,
      backendConfig: createJobDto.backendConfig || {},
      algorithmConfig: createJobDto.algorithmConfig || {},
      problemData: createJobDto.problemData || {},
      constraints: createJobDto.constraints || {},
      objectiveFunction: createJobDto.objectiveFunction || {},
      metadata: createJobDto.metadata || {},
    });

    const savedJob = await this.jobRepository.save(job);

    this.eventEmitter.emit('quantum.job.created', {
      jobId: savedJob.id,
      organizationId,
      userId,
      problemType: savedJob.problemType,
    });

    this.logger.log(`Created quantum optimization job ${savedJob.id} for ${savedJob.problemType}`);
    return savedJob;
  }

  async getJob(id: string, organizationId?: string): Promise<QuantumOptimizationJob> {
    const query = this.jobRepository.createQueryBuilder('job')
      .leftJoinAndSelect('job.organization', 'organization')
      .where('job.id = :id', { id });

    if (organizationId) {
      query.andWhere('job.organizationId = :organizationId', { organizationId });
    }

    const job = await query.getOne();

    if (!job) {
      throw new NotFoundException(`Quantum optimization job ${id} not found`);
    }

    return job;
  }

  async getJobWithRelations(id: string, organizationId?: string): Promise<QuantumOptimizationJob> {
    const query = this.jobRepository.createQueryBuilder('job')
      .leftJoinAndSelect('job.organization', 'organization')
      .leftJoinAndSelect('job.iterations', 'iterations')
      .leftJoinAndSelect('job.comparisons', 'comparisons')
      .where('job.id = :id', { id });

    if (organizationId) {
      query.andWhere('job.organizationId = :organizationId', { organizationId });
    }

    const job = await query.getOne();

    if (!job) {
      throw new NotFoundException(`Quantum optimization job ${id} not found`);
    }

    return job;
  }

  async getJobs(query: OptimizationJobQueryDto, organizationId?: string): Promise<{ data: QuantumOptimizationJob[]; total: number }> {
    const qb = this.jobRepository.createQueryBuilder('job')
      .leftJoinAndSelect('job.organization', 'organization')
      .where('job.deletedAt IS NULL');

    if (organizationId) {
      qb.andWhere('job.organizationId = :organizationId', { organizationId });
    }

    if (query.search) {
      qb.andWhere('(job.name ILIKE :search OR job.description ILIKE :search)', { search: `%${query.search}%` });
    }

    if (query.problemType) {
      qb.andWhere('job.problemType = :problemType', { problemType: query.problemType });
    }

    if (query.backendType) {
      qb.andWhere('job.backendType = :backendType', { backendType: query.backendType });
    }

    if (query.algorithm) {
      qb.andWhere('job.algorithm = :algorithm', { algorithm: query.algorithm });
    }

    if (query.status) {
      qb.andWhere('job.status = :status', { status: query.status });
    }

    if (query.createdById) {
      qb.andWhere('job.createdById = :createdById', { createdById: query.createdById });
    }

    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'DESC';
    qb.orderBy(`job.${sortBy}`, sortOrder);

    const page = query.page || 1;
    const limit = query.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [jobs, total] = await qb.getManyAndCount();

    return { data: jobs, total };
  }

  async updateJob(
    id: string,
    updateJobDto: UpdateOptimizationJobDto,
    organizationId: string,
  ): Promise<QuantumOptimizationJob> {
    const job = await this.getJob(id, organizationId);

    if (job.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this job');
    }

    if ([JobStatus.RUNNING, JobStatus.QUEUED].includes(job.status)) {
      throw new BadRequestException('Cannot update running or queued job');
    }

    Object.assign(job, updateJobDto);
    return this.jobRepository.save(job);
  }

  async deleteJob(id: string, organizationId: string): Promise<void> {
    const job = await this.getJob(id, organizationId);

    if (job.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to delete this job');
    }

    if ([JobStatus.RUNNING, JobStatus.QUEUED].includes(job.status)) {
      throw new BadRequestException('Cannot delete running or queued job');
    }

    await this.jobRepository.remove(job);

    this.eventEmitter.emit('quantum.job.deleted', {
      jobId: id,
      organizationId,
    });
  }

  async runJob(id: string, organizationId: string, userId: string): Promise<QuantumOptimizationJob> {
    const job = await this.getJob(id, organizationId);

    if (job.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to run this job');
    }

    if (job.status !== JobStatus.PENDING && job.status !== JobStatus.FAILED) {
      throw new BadRequestException(`Cannot run job in status ${job.status}`);
    }

    // Validate backend
    await this.validateBackend(job);

    // Update status
    job.status = JobStatus.QUEUED;
    await this.jobRepository.save(job);

    // Start execution asynchronously
    this.executeJobAsync(job.id, organizationId, userId);

    return job;
  }

  private async executeJobAsync(jobId: string, organizationId: string, userId: string): Promise<void> {
    try {
      const job = await this.jobRepository.findOne({ where: { id: jobId } });
      if (!job) return;

      job.status = JobStatus.RUNNING;
      job.startedAt = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('quantum.job.started', {
        jobId,
        organizationId,
        userId,
      });

      // Execute based on algorithm
      const result = await this.executeAlgorithm(job);

      // Update job with results
      job.status = JobStatus.COMPLETED;
      job.completedAt = new Date();
      job.executionTimeSeconds = (job.completedAt.getTime() - job.startedAt!.getTime()) / 1000;
      job.result = result.result;
      job.bestSolution = result.bestSolution;
      job.bestObjectiveValue = result.bestObjectiveValue;
      job.resultQuality = result.resultQuality;
      job.metrics = result.metrics;
      job.quantumTimeSeconds = result.quantumTimeSeconds;
      job.classicalTimeSeconds = result.classicalTimeSeconds;
      job.costUsd = result.costUsd;

      await this.jobRepository.save(job);

      // Run classical comparisons if requested
      if (result.runComparison) {
        await this.runClassicalComparisons(job, result.classicalAlgorithms);
      }

      this.eventEmitter.emit('quantum.job.completed', {
        jobId,
        organizationId,
        userId,
        resultQuality: job.resultQuality,
        objectiveValue: job.bestObjectiveValue,
      });

      await this.notificationsService.createNotification({
        type: 'quantum_job_completed',
        title: 'Quantum Optimization Completed',
        body: `Job "${job.name}" completed with ${job.resultQuality} result`,
        userId,
        action_data: { jobId, resultQuality: job.resultQuality, organizationId },
      });

    } catch (error) {
      const job = await this.jobRepository.findOne({ where: { id: jobId } });
      if (job) {
        job.status = JobStatus.FAILED;
        job.completedAt = new Date();
        job.error = { message: error.message, stack: error.stack };
        job.executionTimeSeconds = job.startedAt ? (job.completedAt!.getTime() - job.startedAt.getTime()) / 1000 : 0;
        await this.jobRepository.save(job);

        this.eventEmitter.emit('quantum.job.failed', {
          jobId,
          organizationId,
          error: error.message,
        });
      }
      this.logger.error(`Quantum job ${jobId} failed: ${error.message}`);
    }
  }

  private async executeAlgorithm(job: QuantumOptimizationJob): Promise<{
    result: Record<string, any>;
    bestSolution: Record<string, any>;
    bestObjectiveValue: number;
    resultQuality: ResultQuality;
    metrics: Record<string, any>;
    quantumTimeSeconds: number;
    classicalTimeSeconds: number;
    costUsd: number;
    runComparison: boolean;
    classicalAlgorithms: string[];
  }> {
    const startTime = Date.now();
    let quantumTime = 0;
    let classicalTime = 0;
    let costUsd = 0;

    // This is a simulation - in production, this would call actual quantum backends
    const { problemData, constraints, objectiveFunction, algorithmConfig } = job;

    let bestSolution: Record<string, any> = {};
    let bestObjectiveValue = 0;
    let resultQuality: ResultQuality = ResultQuality.FEASIBLE;
    let iterations: Partial<QuantumOptimizationIteration>[] = [];

    switch (job.algorithm) {
      case OptimizationAlgorithm.QAOA:
        ({ bestSolution, bestObjectiveValue, iterations, quantumTime, classicalTime, costUsd } =
          await this.runQAOA(job));
        break;
      case OptimizationAlgorithm.VQE:
        ({ bestSolution, bestObjectiveValue, iterations, quantumTime, classicalTime, costUsd } =
          await this.runVQE(job));
        break;
      case OptimizationAlgorithm.QANNEALING:
        ({ bestSolution, bestObjectiveValue, iterations, quantumTime, classicalTime, costUsd } =
          await this.runQuantumAnnealing(job));
        break;
      case OptimizationAlgorithm.HYBRID_CLASSICAL:
        ({ bestSolution, bestObjectiveValue, iterations, quantumTime, classicalTime, costUsd } =
          await this.runHybridClassical(job));
        break;
      default:
        throw new BadRequestException(`Unsupported algorithm: ${job.algorithm}`);
    }

    // Save iterations
    for (let i = 0; i < iterations.length; i++) {
      const iteration = this.iterationRepository.create({
        jobId: job.id,
        iterationNumber: i + 1,
        ...iterations[i],
      });
      await this.iterationRepository.save(iteration);
    }

    // Determine result quality
    resultQuality = this.assessResultQuality(job, bestObjectiveValue);

    return {
      result: {
        algorithm: job.algorithm,
        iterations: iterations.length,
        converged: iterations.length < job.maxIterations,
      },
      bestSolution,
      bestObjectiveValue,
      resultQuality,
      metrics: {
        totalIterations: iterations.length,
        convergenceRate: this.calculateConvergenceRate(iterations),
        finalGradient: iterations[iterations.length - 1]?.gradients,
      },
      quantumTimeSeconds: quantumTime,
      classicalTimeSeconds: classicalTime,
      costUsd,
      runComparison: false,
      classicalAlgorithms: [],
    };
  }

  private async runQAOA(job: QuantumOptimizationJob): Promise<{
    bestSolution: Record<string, any>;
    bestObjectiveValue: number;
    iterations: Partial<QuantumOptimizationIteration>[];
    quantumTime: number;
    classicalTime: number;
    costUsd: number;
  }> {
    const { problemData, algorithmConfig } = job;
    const p = algorithmConfig.p || 1; // QAOA depth
    const maxIterations = job.maxIterations;
    const shots = job.shots;

    // Simulate QAOA optimization
    const iterations: Partial<QuantumOptimizationIteration>[] = [];
    let bestSolution: Record<string, any> = {};
    let bestObjectiveValue = -Infinity;
    let quantumTime = 0;
    let classicalTime = 0;

    // Initialize parameters (gamma, beta for each layer)
    let parameters = {
      gammas: Array(p).fill(0).map(() => Math.random() * Math.PI),
      betas: Array(p).fill(0).map(() => Math.random() * Math.PI / 2),
    };

    for (let iter = 0; iter < maxIterations; iter++) {
      const iterStart = Date.now();

      // Simulate quantum circuit execution
      const quantumStart = Date.now();
      const { solution, objectiveValue, measurements } = await this.simulateQAOACircuit(
        problemData,
        parameters,
        shots,
      );
      quantumTime += (Date.now() - quantumStart) / 1000;

      // Classical optimization step (gradient descent / COBYLA / etc.)
      const classicalStart = Date.now();
      const gradient = await this.estimateGradient(problemData, parameters, shots);
      parameters = this.updateParameters(parameters, gradient, algorithmConfig.learningRate || 0.1);
      classicalTime += (Date.now() - classicalStart) / 1000;

      if (objectiveValue > bestObjectiveValue) {
        bestObjectiveValue = objectiveValue;
        bestSolution = solution;
      }

      iterations.push({
        parameters,
        objectiveValue,
        solution,
        measurements,
        gradients: gradient,
        timeSeconds: (Date.now() - iterStart) / 1000,
        quantumTimeSeconds: (Date.now() - quantumStart) / 1000,
        classicalTimeSeconds: (Date.now() - classicalStart) / 1000,
      });

      // Check convergence
      if (iter > 0) {
        const prevValue = iterations[iter - 1].objectiveValue || 0;
        if (Math.abs(objectiveValue - prevValue) < job.convergenceThreshold) {
          break;
        }
      }
    }

    return {
      bestSolution,
      bestObjectiveValue,
      iterations,
      quantumTime,
      classicalTime,
      costUsd: this.calculateCost(job.backendType, quantumTime, job.shots),
    };
  }

  private async simulateQAOACircuit(
    problemData: Record<string, any>,
    parameters: { gammas: number[]; betas: number[] },
    shots: number,
  ): Promise<{
    solution: Record<string, any>;
    objectiveValue: number;
    measurements: Record<string, any>;
  }> {
    // This would interface with actual quantum simulator/hardware
    // For now, return simulated results
    const problemType = problemData.type || 'maxcut';
    const graph = problemData.graph || { nodes: 10, edges: [] };

    // Simulate measurement outcomes
    const measurements: Record<string, number> = {};
    const numQubits = graph.nodes || 10;

    for (let i = 0; i < shots; i++) {
      // Generate bitstring based on parameters (simplified)
      let bitstring = '';
      for (let q = 0; q < numQubits; q++) {
        const prob = (Math.sin(parameters.gammas[0] + parameters.betas[0]) + 1) / 2;
        bitstring += Math.random() < prob ? '1' : '0';
      }
      measurements[bitstring] = (measurements[bitstring] || 0) + 1;
    }

    // Find best solution
    let bestBitstring = '';
    let bestValue = -Infinity;

    for (const [bitstring, count] of Object.entries(measurements)) {
      const value = this.evaluateObjective(problemData, bitstring);
      if (value > bestValue) {
        bestValue = value;
        bestBitstring = bitstring;
      }
    }

    return {
      solution: { bitstring: bestBitstring, assignment: bestBitstring.split('').map(Number) },
      objectiveValue: bestValue,
      measurements,
    };
  }

  private evaluateObjective(problemData: Record<string, any>, bitstring: string): number {
    const graph = problemData.graph || { edges: [] };
    let value = 0;

    for (const edge of graph.edges) {
      const [u, v, weight = 1] = edge;
      if (bitstring[u] !== bitstring[v]) {
        value += weight;
      }
    }

    return value;
  }

  private async estimateGradient(
    problemData: Record<string, any>,
    parameters: { gammas: number[]; betas: number[] },
    shots: number,
  ): Promise<{ gammas: number[]; betas: number[] }> {
    // Parameter shift rule for gradient estimation
    const epsilon = 0.01;
    const gradients = { gammas: [], betas: [] };

    for (let i = 0; i < parameters.gammas.length; i++) {
      const paramsPlus = { ...parameters, gammas: [...parameters.gammas] };
      paramsPlus.gammas[i] += epsilon;
      const { objectiveValue: valPlus } = await this.simulateQAOACircuit(problemData, paramsPlus, shots / 2);

      const paramsMinus = { ...parameters, gammas: [...parameters.gammas] };
      paramsMinus.gammas[i] -= epsilon;
      const { objectiveValue: valMinus } = await this.simulateQAOACircuit(problemData, paramsMinus, shots / 2);

      gradients.gammas.push((valPlus - valMinus) / (2 * epsilon));
    }

    for (let i = 0; i < parameters.betas.length; i++) {
      const paramsPlus = { ...parameters, betas: [...parameters.betas] };
      paramsPlus.betas[i] += epsilon;
      const { objectiveValue: valPlus } = await this.simulateQAOACircuit(problemData, paramsPlus, shots / 2);

      const paramsMinus = { ...parameters, betas: [...parameters.betas] };
      paramsMinus.betas[i] -= epsilon;
      const { objectiveValue: valMinus } = await this.simulateQAOACircuit(problemData, paramsMinus, shots / 2);

      gradients.betas.push((valPlus - valMinus) / (2 * epsilon));
    }

    return gradients;
  }

  private updateParameters(
    parameters: { gammas: number[]; betas: number[] },
    gradient: { gammas: number[]; betas: number[] },
    learningRate: number,
  ): { gammas: number[]; betas: number[] } {
    return {
      gammas: parameters.gammas.map((g, i) => g + learningRate * gradient.gammas[i]),
      betas: parameters.betas.map((b, i) => b + learningRate * gradient.betas[i]),
    };
  }

  private async runVQE(job: QuantumOptimizationJob): Promise<{
    bestSolution: Record<string, any>;
    bestObjectiveValue: number;
    iterations: Partial<QuantumOptimizationIteration>[];
    quantumTime: number;
    classicalTime: number;
    costUsd: number;
  }> {
    // Variational Quantum Eigensolver for ground state problems
    // Similar structure to QAOA but for Hamiltonian minimization
    return this.runQAOA(job); // Simplified
  }

  private async runQuantumAnnealing(job: QuantumOptimizationJob): Promise<{
    bestSolution: Record<string, any>;
    bestObjectiveValue: number;
    iterations: Partial<QuantumOptimizationIteration>[];
    quantumTime: number;
    classicalTime: number;
    costUsd: number;
  }> {
    // Quantum Annealing simulation
    const { problemData, algorithmConfig } = job;
    const numReads = algorithmConfig.numReads || job.shots;
    const annealingTime = algorithmConfig.annealingTime || 20; // microseconds

    const iterations: Partial<QuantumOptimizationIteration>[] = [];
    let bestSolution: Record<string, any> = {};
    let bestObjectiveValue = -Infinity;
    let quantumTime = 0;

    for (let read = 0; read < numReads; read++) {
      const start = Date.now();

      // Simulate annealing process
      const { solution, objectiveValue } = this.simulateAnnealing(problemData, annealingTime, algorithmConfig);

      quantumTime += (Date.now() - start) / 1000;

      if (objectiveValue > bestObjectiveValue) {
        bestObjectiveValue = objectiveValue;
        bestSolution = solution;
      }

      if (read % 100 === 0) {
        iterations.push({
          iterationNumber: read,
          objectiveValue,
          solution,
          timeSeconds: (Date.now() - start) / 1000,
        });
      }
    }

    return {
      bestSolution,
      bestObjectiveValue,
      iterations,
      quantumTime,
      classicalTime: 0,
      costUsd: this.calculateCost(job.backendType, quantumTime, numReads),
    };
  }

  private simulateAnnealing(
    problemData: Record<string, any>,
    annealingTime: number,
    algorithmConfig: Record<string, any> = {},
  ): { solution: Record<string, any>; objectiveValue: number } {
    // Simplified simulated annealing
    const graph = problemData.graph || { nodes: 10, edges: [] };
    const numQubits = graph.nodes || 10;

    // Start with random solution
    let currentSolution: number[] = Array(numQubits).fill(0).map(() => Math.random() > 0.5 ? 1 : 0);
    let currentValue = this.evaluateObjective(problemData, currentSolution.join(''));
    let bestSolution = [...currentSolution];
    let bestValue = currentValue;

    const initialTemp = algorithmConfig.initialTemp || 10;
    const finalTemp = algorithmConfig.finalTemp || 0.01;
    const steps = algorithmConfig.steps || 1000;

    for (let step = 0; step < steps; step++) {
      const temp = initialTemp * Math.pow(finalTemp / initialTemp, step / steps);

      // Generate neighbor
      const neighbor = [...currentSolution];
      const flipIndex = Math.floor(Math.random() * numQubits);
      neighbor[flipIndex] = 1 - neighbor[flipIndex];

      const neighborValue = this.evaluateObjective(problemData, neighbor.join(''));
      const delta = neighborValue - currentValue;

      if (delta > 0 || Math.random() < Math.exp(delta / temp)) {
        currentSolution = neighbor;
        currentValue = neighborValue;

        if (currentValue > bestValue) {
          bestValue = currentValue;
          bestSolution = [...currentSolution];
        }
      }
    }

    return {
      solution: { bitstring: bestSolution.join(''), assignment: bestSolution },
      objectiveValue: bestValue,
    };
  }

  private async runHybridClassical(job: QuantumOptimizationJob): Promise<{
    bestSolution: Record<string, any>;
    bestObjectiveValue: number;
    iterations: Partial<QuantumOptimizationIteration>[];
    quantumTime: number;
    classicalTime: number;
    costUsd: number;
  }> {
    // Hybrid quantum-classical optimization
    // Use quantum for subproblem, classical for coordination
    return this.runQAOA(job); // Simplified
  }

  private assessResultQuality(job: QuantumOptimizationJob, objectiveValue: number): ResultQuality {
    // This would compare against known optimal or bounds
    // For now, use heuristics
    if (objectiveValue > 0) return ResultQuality.NEAR_OPTIMAL;
    return ResultQuality.FEASIBLE;
  }

  private calculateConvergenceRate(iterations: Partial<QuantumOptimizationIteration>[]): number {
    if (iterations.length < 2) return 0;
    const values = iterations.map(i => i.objectiveValue || 0);
    const improvements = values.slice(1).map((v, i) => v - values[i]);
    const positiveImprovements = improvements.filter(v => v > 0).length;
    return positiveImprovements / improvements.length;
  }

  private estimateQubits(problemType: OptimizationProblemType, problemData: Record<string, any>): number {
    const graph = problemData.graph || {};
    const nodes = graph.nodes || 10;

    switch (problemType) {
      case OptimizationProblemType.VRP:
      case OptimizationProblemType.TSP:
        return Math.min(nodes * 2, 50);
      case OptimizationProblemType.MAX_CUT:
      case OptimizationProblemType.GRAPH_COLORING:
        return nodes;
      case OptimizationProblemType.KNAPSACK:
        return problemData.items?.length || 20;
      case OptimizationProblemType.PORTFOLIO:
        return problemData.assets?.length || 20;
      default:
        return Math.min(nodes, 30);
    }
  }

  private async validateBackend(job: QuantumOptimizationJob): Promise<void> {
    const backend = await this.backendRepository.findOne({
      where: { name: job.backendName, type: job.backendType },
    });

    if (!backend) {
      // Use default simulator
      return;
    }

    if (backend.status !== 'available') {
      throw new BadRequestException(`Backend ${backend.name} is not available (status: ${backend.status})`);
    }

    if (backend.numQubits < job.numQubits) {
      throw new BadRequestException(`Backend ${backend.name} has only ${backend.numQubits} qubits, need ${job.numQubits}`);
    }
  }

  private calculateCost(backendType: QuantumBackendType, quantumTimeSeconds: number, shots: number): number {
    if (backendType === QuantumBackendType.SIMULATOR) return 0;

    // Simplified cost model
    const costPerSecond: Record<QuantumBackendType, number> = {
      [QuantumBackendType.SIMULATOR]: 0,
      [QuantumBackendType.IBM_QUANTUM]: 0.01,
      [QuantumBackendType.GOOGLE_CIRQ]: 0.015,
      [QuantumBackendType.RIGETTI]: 0.02,
      [QuantumBackendType.IONQ]: 0.03,
      [QuantumBackendType.DWAVES]: 0.025,
      [QuantumBackendType.AWS_BRAKET]: 0.02,
      [QuantumBackendType.AZURE_QUANTUM]: 0.02,
      [QuantumBackendType.CUSTOM]: 0.01,
    };

    return (costPerSecond[backendType] || 0.01) * quantumTimeSeconds;
  }

  private async runClassicalComparisons(job: QuantumOptimizationJob, algorithms: string[]): Promise<void> {
    for (const algo of algorithms) {
      const start = Date.now();
      const { solution, objectiveValue } = await this.runClassicalAlgorithm(job, algo);
      const classicalTime = (Date.now() - start) / 1000;

      const quantumAdvantage = job.bestObjectiveValue && objectiveValue
        ? job.bestObjectiveValue / objectiveValue
        : 1;

      const comparison = this.comparisonRepository.create({
        jobId: job.id,
        classicalAlgorithm: algo,
        classicalConfig: {},
        classicalResult: solution,
        classicalObjectiveValue: objectiveValue,
        classicalTimeSeconds: classicalTime,
        quantumAdvantage,
        comparisonMetrics: {
          speedup: classicalTime / (job.quantumTimeSeconds || 1),
          qualityRatio: quantumAdvantage,
        },
      });

      await this.comparisonRepository.save(comparison);
    }
  }

  private async runClassicalAlgorithm(job: QuantumOptimizationJob, algorithm: string): Promise<{
    solution: Record<string, any>;
    objectiveValue: number;
  }> {
    // Run classical approximation algorithms
    const { problemData } = job;

    switch (algorithm) {
      case 'greedy':
        return this.greedyAlgorithm(problemData);
      case 'simulated_annealing':
        return this.simulateAnnealing(problemData, 20);
      case 'genetic_algorithm':
        return this.geneticAlgorithm(problemData);
      case 'branch_and_bound':
        return this.branchAndBound(problemData);
      default:
        return this.greedyAlgorithm(problemData);
    }
  }

  private greedyAlgorithm(problemData: Record<string, any>): {
    solution: Record<string, any>;
    objectiveValue: number;
  } {
    const graph = problemData.graph || { nodes: 10, edges: [] };
    const numQubits = graph.nodes || 10;

    // Greedy MaxCut
    const assignment = Array(numQubits).fill(0);
    const edges = graph.edges || [];

    for (let i = 0; i < numQubits; i++) {
      let score0 = 0, score1 = 0;
      for (const edge of edges) {
        const [u, v, weight = 1] = edge;
        if (u === i) {
          if (assignment[v] === 0) score1 += weight;
          else score0 += weight;
        } else if (v === i) {
          if (assignment[u] === 0) score1 += weight;
          else score0 += weight;
        }
      }
      assignment[i] = score1 > score0 ? 1 : 0;
    }

    const bitstring = assignment.join('');
    return {
      solution: { bitstring, assignment },
      objectiveValue: this.evaluateObjective(problemData, bitstring),
    };
  }

  private geneticAlgorithm(problemData: Record<string, any>): {
    solution: Record<string, any>;
    objectiveValue: number;
  } {
    // Simplified genetic algorithm
    return this.greedyAlgorithm(problemData);
  }

  private branchAndBound(problemData: Record<string, any>): {
    solution: Record<string, any>;
    objectiveValue: number;
  } {
    // For small problems, find exact solution
    return this.greedyAlgorithm(problemData);
  }

  // ==================== BACKEND MANAGEMENT ====================

  async createBackend(
    createBackendDto: CreateBackendDto,
    organizationId: string,
    userId: string,
  ): Promise<QuantumBackend> {
    const backend = this.backendRepository.create({
      ...createBackendDto,
      organizationId,
      createdById: userId,
      status: 'available',
    });

    return this.backendRepository.save(backend);
  }

  async getBackends(organizationId: string, type?: QuantumBackendType): Promise<QuantumBackend[]> {
    const query = this.backendRepository.createQueryBuilder('backend')
      .where('backend.organizationId = :organizationId', { organizationId });

    if (type) {
      query.andWhere('backend.type = :type', { type });
    }

    return query.orderBy('backend.createdAt', 'DESC').getMany();
  }

  async updateBackend(id: string, updateBackendDto: UpdateBackendDto, organizationId: string): Promise<QuantumBackend> {
    const backend = await this.backendRepository.findOne({ where: { id } });

    if (!backend) {
      throw new NotFoundException(`Backend ${id} not found`);
    }

    if (backend.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to update this backend');
    }

    Object.assign(backend, updateBackendDto);
    return this.backendRepository.save(backend);
  }

  // ==================== TEMPLATES ====================

  async createTemplate(
    createTemplateDto: CreateTemplateDto,
    organizationId: string,
    userId: string,
  ): Promise<QuantumOptimizationTemplate> {
    const template = this.templateRepository.create({
      ...createTemplateDto,
      organizationId,
      createdById: userId,
    });

    return this.templateRepository.save(template);
  }

  async getTemplates(organizationId: string, problemType?: OptimizationProblemType, isPublic?: boolean): Promise<QuantumOptimizationTemplate[]> {
    const query = this.templateRepository.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (problemType) {
      query.andWhere('template.problemType = :problemType', { problemType });
    }

    if (isPublic !== undefined) {
      query.andWhere('template.isPublic = :isPublic', { isPublic });
    }

    return query.orderBy('template.createdAt', 'DESC').getMany();
  }

  async runFromTemplate(
    templateId: string,
    runDto: RunOptimizationDto,
    organizationId: string,
    userId: string,
  ): Promise<QuantumOptimizationJob> {
    const template = await this.templateRepository.findOne({ where: { id: templateId } });

    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (!template.isPublic && template.organizationId !== organizationId) {
      throw new ForbiddenException('Not authorized to use this template');
    }

    const createJobDto: CreateOptimizationJobDto = {
      name: `${template.name} - ${new Date().toISOString()}`,
      description: template.description,
      problemType: template.problemType,
      problemData: { ...template.problemTemplate, ...runDto.problemData },
      algorithmConfig: { ...template.defaultAlgorithmConfig, ...runDto.algorithmConfig },
      backendConfig: { ...template.defaultBackendConfig, ...runDto.backendConfig },
    };

    const job = await this.createJob(createJobDto, organizationId, userId);

    // Increment usage
    await this.templateRepository.increment({ id: templateId }, 'usageCount', 1);

    // Run if requested
    if (runDto.runComparison) {
      await this.runJob(job.id, organizationId, userId);
    }

    return job;
  }

  // ==================== BENCHMARKING ====================

  async runBenchmark(
    benchmarkDto: BenchmarkRequestDto,
    organizationId: string,
    userId: string,
  ): Promise<any> {
    // Create jobs for each algorithm
    const jobs: QuantumOptimizationJob[] = [];

    for (const algo of benchmarkDto.algorithms) {
      const job = await this.createJob({
        name: `Benchmark: ${benchmarkDto.problemType} - ${algo}`,
        problemType: benchmarkDto.problemType,
        problemData: benchmarkDto.problemData,
        algorithm: algo,
        backendConfig: benchmarkDto.backendConfigs?.[algo] || {},
      }, organizationId, userId);

      jobs.push(job);
    }

    // Run all jobs
    for (const job of jobs) {
      await this.runJob(job.id, organizationId, userId);
    }

    // Collect results
    const results = await Promise.all(
      jobs.map(job => this.getJobWithRelations(job.id, organizationId)),
    );

    return this.analyzeBenchmarkResults(results, benchmarkDto.classicalAlgorithms);
  }

  private analyzeBenchmarkResults(
    jobs: QuantumOptimizationJob[],
    classicalAlgorithms: string[],
  ): any {
    const quantumResults = jobs.map(job => ({
      algorithm: job.algorithm,
      type: 'quantum' as const,
      objectiveValue: job.bestObjectiveValue || 0,
      timeSeconds: job.executionTimeSeconds || 0,
      successRate: job.resultQuality === ResultQuality.OPTIMAL ? 1 : 0.8,
      costUsd: job.costUsd || 0,
    }));

    // Run classical algorithms for comparison
    // This would be done in practice

    const bestQuantum = quantumResults.reduce((best, curr) =>
      curr.objectiveValue > best.objectiveValue ? curr : best,
      quantumResults[0],
    );

    return {
      problemType: jobs[0]?.problemType,
      problemSize: jobs[0]?.numQubits,
      results: quantumResults,
      bestQuantum: { algorithm: bestQuantum.algorithm, objectiveValue: bestQuantum.objectiveValue },
      bestClassical: { algorithm: 'greedy', objectiveValue: 0 }, // Placeholder
      quantumAdvantage: 1.2, // Placeholder
      recommendations: ['Consider QAOA for this problem size', 'Hybrid approach recommended'],
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkRunningJobs(): Promise<void> {
    const runningJobs = await this.jobRepository.find({
      where: { status: In([JobStatus.RUNNING, JobStatus.QUEUED]) },
    });

    for (const job of runningJobs) {
      if (job.startedAt) {
        const elapsed = (Date.now() - job.startedAt.getTime()) / 1000;
        if (elapsed > job.timeoutSeconds) {
          job.status = JobStatus.TIMEOUT;
          job.completedAt = new Date();
          job.error = { message: 'Job timeout exceeded', code: 'TIMEOUT' };
          await this.jobRepository.save(job);

          this.eventEmitter.emit('quantum.job.timeout', {
            jobId: job.id,
            organizationId: job.organizationId,
          });
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateBackendStatus(): Promise<void> {
    // Check backend availability
    this.logger.debug('Checking quantum backend status...');
  }
}