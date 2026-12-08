import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import {
  ChaosExperiment,
  ChaosExperimentRun,
  ChaosGameDay,
  ChaosGameDayExperiment,
  ChaosEnvironment,
  ChaosSafetyRule,
  ChaosMetric,
  ChaosBlastRadiusAnalysis,
  ChaosReliabilityScore,
  ChaosExperimentType,
  ChaosExperimentStatus,
  ChaosTargetType,
  ChaosSeverity,
  GameDayStatus,
  GameDayPhase,
} from '../entities/chaos-engineering.entity';
import {
  CreateChaosExperimentDto,
  UpdateChaosExperimentDto,
  ApproveChaosExperimentDto,
  TriggerChaosExperimentDto,
  ChaosExperimentFilterDto,
  CreateGameDayDto,
  UpdateGameDayDto,
  GameDayFilterDto,
  AddGameDayExperimentDto,
  CreateEnvironmentDto,
  UpdateEnvironmentDto,
  CreateSafetyRuleDto,
  UpdateSafetyRuleDto,
  SafetyRuleFilterDto,
  BlastRadiusAnalysisDto,
  RecordMetricsDto,
} from '../dto/chaos-engineering.dto';
import { Organization, User } from '../../iam/entities';

@Injectable()
export class ChaosEngineeringService {
  constructor(
    @InjectRepository(ChaosExperiment)
    private readonly experimentRepository: Repository<ChaosExperiment>,
    @InjectRepository(ChaosExperimentRun)
    private readonly experimentRunRepository: Repository<ChaosExperimentRun>,
    @InjectRepository(ChaosGameDay)
    private readonly gameDayRepository: Repository<ChaosGameDay>,
    @InjectRepository(ChaosGameDayExperiment)
    private readonly gameDayExperimentRepository: Repository<ChaosGameDayExperiment>,
    @InjectRepository(ChaosEnvironment)
    private readonly environmentRepository: Repository<ChaosEnvironment>,
    @InjectRepository(ChaosSafetyRule)
    private readonly safetyRuleRepository: Repository<ChaosSafetyRule>,
    @InjectRepository(ChaosMetric)
    private readonly metricRepository: Repository<ChaosMetric>,
    @InjectRepository(ChaosBlastRadiusAnalysis)
    private readonly blastRadiusRepository: Repository<ChaosBlastRadiusAnalysis>,
    @InjectRepository(ChaosReliabilityScore)
    private readonly reliabilityScoreRepository: Repository<ChaosReliabilityScore>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  // ==================== CHAOS EXPERIMENTS ====================

  async createExperiment(
    organizationId: string,
    userId: string,
    dto: CreateChaosExperimentDto,
  ): Promise<ChaosExperiment> {
    const experiment = this.experimentRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
      status: dto.requiresApproval ? ChaosExperimentStatus.DRAFT : ChaosExperimentStatus.SCHEDULED,
    });

    const savedExperiment = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('chaos.experiment.created', {
      experimentId: savedExperiment.id,
      organizationId,
      userId,
      experimentType: dto.experimentType,
      targetType: dto.targetType,
      targetId: dto.targetId,
    });

    return savedExperiment;
  }

  async getExperimentById(id: string, organizationId: string): Promise<ChaosExperiment> {
    const experiment = await this.experimentRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'runs'],
    });

    if (!experiment) {
      throw new NotFoundException(`Chaos experiment with ID ${id} not found`);
    }

    return experiment;
  }

  async getExperiments(
    organizationId: string,
    filter: ChaosExperimentFilterDto,
  ): Promise<{ experiments: ChaosExperiment[]; total: number }> {
    const queryBuilder = this.experimentRepository
      .createQueryBuilder('experiment')
      .where('experiment.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('experiment.status = :status', { status: filter.status });
    }

    if (filter.experimentType) {
      queryBuilder.andWhere('experiment.experimentType = :experimentType', { experimentType: filter.experimentType });
    }

    if (filter.targetType) {
      queryBuilder.andWhere('experiment.targetType = :targetType', { targetType: filter.targetType });
    }

    if (filter.targetId) {
      queryBuilder.andWhere('experiment.targetId = :targetId', { targetId: filter.targetId });
    }

    if (filter.severity) {
      queryBuilder.andWhere('experiment.severity = :severity', { severity: filter.severity });
    }

    if (filter.isAutomated !== undefined) {
      queryBuilder.andWhere('experiment.isAutomated = :isAutomated', { isAutomated: filter.isAutomated });
    }

    if (filter.isRecurring !== undefined) {
      queryBuilder.andWhere('experiment.isRecurring = :isRecurring', { isRecurring: filter.isRecurring });
    }

    if (filter.gameDayId) {
      queryBuilder.andWhere('experiment.gameDayId = :gameDayId', { gameDayId: filter.gameDayId });
    }

    if (filter.createdBy) {
      queryBuilder.andWhere('experiment.createdBy = :createdBy', { createdBy: filter.createdBy });
    }

    if (filter.startDate) {
      queryBuilder.andWhere('experiment.createdAt >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('experiment.createdAt <= :endDate', { endDate: filter.endDate });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const experiments = await queryBuilder
      .orderBy(`experiment.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { experiments, total };
  }

  async updateExperiment(
    id: string,
    organizationId: string,
    dto: UpdateChaosExperimentDto,
  ): Promise<ChaosExperiment> {
    const experiment = await this.getExperimentById(id, organizationId);

    // Prevent updates to running/completed experiments
    if ([ChaosExperimentStatus.RUNNING, ChaosExperimentStatus.COMPLETED].includes(experiment.status)) {
      throw new BadRequestException('Cannot update a running or completed experiment');
    }

    Object.assign(experiment, dto);
    return this.experimentRepository.save(experiment);
  }

  async approveExperiment(
    id: string,
    organizationId: string,
    dto: ApproveChaosExperimentDto,
  ): Promise<ChaosExperiment> {
    const experiment = await this.getExperimentById(id, organizationId);

    if (experiment.status !== ChaosExperimentStatus.DRAFT) {
      throw new BadRequestException('Only draft experiments can be approved');
    }

    experiment.status = ChaosExperimentStatus.SCHEDULED;
    experiment.approvedBy = dto.approvedBy;
    experiment.approvedAt = new Date();
    experiment.approvalNotes = dto.approvalNotes ?? '';

    const savedExperiment = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('chaos.experiment.approved', {
      experimentId: experiment.id,
      organizationId,
      approvedBy: dto.approvedBy,
    });

    return savedExperiment;
  }

  async triggerExperiment(
    id: string,
    organizationId: string,
    dto: TriggerChaosExperimentDto,
  ): Promise<ChaosExperimentRun> {
    const experiment = await this.getExperimentById(id, organizationId);

    if (experiment.status === ChaosExperimentStatus.DRAFT) {
      throw new BadRequestException('Experiment must be approved before triggering');
    }

    if (experiment.status === ChaosExperimentStatus.RUNNING) {
      throw new BadRequestException('Experiment is already running');
    }

    if (experiment.status === ChaosExperimentStatus.ARCHIVED) {
      throw new BadRequestException('Cannot trigger an archived experiment');
    }

    // Check safety rules
    await this.checkSafetyRules(experiment, organizationId);

    // Create experiment run
    const run = this.experimentRunRepository.create({
      experimentId: experiment.id,
      organizationId,
      triggeredBy: dto.triggeredBy,
      isManualTrigger: dto.isManualTrigger,
      parameters: dto.customParameters || experiment.parameters,
      status: ChaosExperimentStatus.RUNNING,
      startedAt: new Date(),
    });

    const savedRun = await this.experimentRunRepository.save(run);

    // Update experiment
    experiment.status = ChaosExperimentStatus.RUNNING;
    experiment.startedAt = new Date();
    experiment.runCount += 1;
    await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('chaos.experiment.triggered', {
      experimentId: experiment.id,
      runId: savedRun.id,
      organizationId,
      triggeredBy: dto.triggeredBy,
      experimentType: experiment.experimentType,
      targetType: experiment.targetType,
      targetId: experiment.targetId,
    });

    // In a real implementation, this would trigger the actual chaos injection
    // For now, we'll simulate async processing
    this.simulateExperimentExecution(savedRun.id, experiment);

    return savedRun;
  }

  async abortExperimentRun(runId: string, organizationId: string): Promise<ChaosExperimentRun> {
    const run = await this.experimentRunRepository.findOne({
      where: { id: runId, organizationId },
      relations: ['experiment'],
    });

    if (!run) {
      throw new NotFoundException(`Experiment run with ID ${runId} not found`);
    }

    if (run.status !== ChaosExperimentStatus.RUNNING) {
      throw new BadRequestException('Can only abort running experiments');
    }

    run.status = ChaosExperimentStatus.ABORTED;
    run.completedAt = new Date();
    if (run.startedAt) {
      run.durationSeconds = Math.floor((run.completedAt.getTime() - run.startedAt.getTime()) / 1000);
    }

    await this.experimentRunRepository.save(run);

    // Update experiment status if no other runs are running
    const runningRuns = await this.experimentRunRepository.count({
      where: { experimentId: run.experimentId, status: ChaosExperimentStatus.RUNNING },
    });

    if (runningRuns === 0) {
      const experiment = await this.experimentRepository.findOne({
        where: { id: run.experimentId },
      });
      if (experiment) {
        experiment.status = ChaosExperimentStatus.SCHEDULED;
        await this.experimentRepository.save(experiment);
      }
    }

    this.eventEmitter.emit('chaos.experiment.aborted', {
      experimentId: run.experimentId,
      runId,
      organizationId,
    });

    return run;
  }

  async completeExperimentRun(
    runId: string,
    organizationId: string,
    results: any,
    metrics: any,
    findings: any[],
    recommendations: any[],
  ): Promise<ChaosExperimentRun> {
    const run = await this.experimentRunRepository.findOne({
      where: { id: runId, organizationId },
      relations: ['experiment'],
    });

    if (!run) {
      throw new NotFoundException(`Experiment run with ID ${runId} not found`);
    }

    run.status = ChaosExperimentStatus.COMPLETED;
    run.completedAt = new Date();
    run.durationSeconds = Math.floor((run.completedAt.getTime() - run.startedAt.getTime()) / 1000);
    run.results = results;
    run.metrics = metrics;
    run.findings = findings;
    run.observations = results.observations || [];

    await this.experimentRunRepository.save(run);

    // Update experiment
    const experiment = run.experiment;
    experiment.successCount += 1;
    experiment.status = ChaosExperimentStatus.SCHEDULED;
    experiment.results = results;
    experiment.metrics = metrics;
    experiment.findings = findings;
    experiment.recommendations = recommendations;
    await this.experimentRepository.save(experiment);

    // Record reliability score
    await this.updateReliabilityScore(experiment, organizationId);

    this.eventEmitter.emit('chaos.experiment.completed', {
      experimentId: experiment.id,
      runId,
      organizationId,
      success: true,
    });

    return run;
  }

  async failExperimentRun(
    runId: string,
    organizationId: string,
    errorMessage: string,
    errorDetails: any,
  ): Promise<ChaosExperimentRun> {
    const run = await this.experimentRunRepository.findOne({
      where: { id: runId, organizationId },
      relations: ['experiment'],
    });

    if (!run) {
      throw new NotFoundException(`Experiment run with ID ${runId} not found`);
    }

    run.status = ChaosExperimentStatus.FAILED;
    run.completedAt = new Date();
    run.durationSeconds = Math.floor((run.completedAt.getTime() - run.startedAt.getTime()) / 1000);
    run.errorMessage = errorMessage;
    run.errorDetails = errorDetails;

    await this.experimentRunRepository.save(run);

    // Update experiment
    const experiment = run.experiment;
    experiment.failureCount += 1;
    experiment.status = ChaosExperimentStatus.SCHEDULED;
    experiment.errorMessage = errorMessage;
    experiment.errorDetails = errorDetails;
    await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('chaos.experiment.failed', {
      experimentId: experiment.id,
      runId,
      organizationId,
      error: errorMessage,
    });

    return run;
  }

  async deleteExperiment(id: string, organizationId: string): Promise<void> {
    const experiment = await this.getExperimentById(id, organizationId);

    if (experiment.status === ChaosExperimentStatus.RUNNING) {
      throw new BadRequestException('Cannot delete a running experiment');
    }

    await this.experimentRepository.remove(experiment);
  }

  async getExperimentRuns(
    experimentId: string,
    organizationId: string,
  ): Promise<ChaosExperimentRun[]> {
    return this.experimentRunRepository.find({
      where: { experimentId, organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  // ==================== GAME DAYS ====================

  async createGameDay(
    organizationId: string,
    userId: string,
    dto: CreateGameDayDto,
  ): Promise<ChaosGameDay> {
    const gameDay = this.gameDayRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
      status: GameDayStatus.PLANNING,
      currentPhase: GameDayPhase.PREPARATION,
    });

    return this.gameDayRepository.save(gameDay);
  }

  async getGameDayById(id: string, organizationId: string): Promise<ChaosGameDay> {
    const gameDay = await this.gameDayRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'experiments', 'experiments.experiment'],
    });

    if (!gameDay) {
      throw new NotFoundException(`Game day with ID ${id} not found`);
    }

    return gameDay;
  }

  async getGameDays(
    organizationId: string,
    filter: GameDayFilterDto,
  ): Promise<{ gameDays: ChaosGameDay[]; total: number }> {
    const queryBuilder = this.gameDayRepository
      .createQueryBuilder('gameDay')
      .where('gameDay.organizationId = :organizationId', { organizationId });

    if (filter.status) {
      queryBuilder.andWhere('gameDay.status = :status', { status: filter.status });
    }

    if (filter.currentPhase) {
      queryBuilder.andWhere('gameDay.currentPhase = :currentPhase', { currentPhase: filter.currentPhase });
    }

    if (filter.createdBy) {
      queryBuilder.andWhere('gameDay.createdBy = :createdBy', { createdBy: filter.createdBy });
    }

    if (filter.facilitatorId) {
      queryBuilder.andWhere('gameDay.facilitatorId = :facilitatorId', { facilitatorId: filter.facilitatorId });
    }

    if (filter.startDate) {
      queryBuilder.andWhere('gameDay.createdAt >= :startDate', { startDate: filter.startDate });
    }

    if (filter.endDate) {
      queryBuilder.andWhere('gameDay.createdAt <= :endDate', { endDate: filter.endDate });
    }

    const total = await queryBuilder.getCount();

    const page = filter.page || 1;
    const limit = filter.limit || 20;

    const gameDays = await queryBuilder
      .orderBy(`gameDay.${filter.sortBy || 'createdAt'}`, filter.sortOrder || 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { gameDays, total };
  }

  async updateGameDay(
    id: string,
    organizationId: string,
    dto: UpdateGameDayDto,
  ): Promise<ChaosGameDay> {
    const gameDay = await this.getGameDayById(id, organizationId);
    Object.assign(gameDay, dto);
    return this.gameDayRepository.save(gameDay);
  }

  async startGameDay(id: string, organizationId: string, facilitatorId: string): Promise<ChaosGameDay> {
    const gameDay = await this.getGameDayById(id, organizationId);

    if (gameDay.status !== GameDayStatus.SCHEDULED && gameDay.status !== GameDayStatus.PLANNING) {
      throw new BadRequestException('Game day must be scheduled or in planning to start');
    }

    gameDay.status = GameDayStatus.IN_PROGRESS;
    gameDay.currentPhase = GameDayPhase.EXECUTION;
    gameDay.startedAt = new Date();
    gameDay.facilitatorId = facilitatorId;

    return this.gameDayRepository.save(gameDay);
  }

  async completeGameDay(id: string, organizationId: string): Promise<ChaosGameDay> {
    const gameDay = await this.getGameDayById(id, organizationId);

    if (gameDay.status !== GameDayStatus.IN_PROGRESS) {
      throw new BadRequestException('Game day must be in progress to complete');
    }

    gameDay.status = GameDayStatus.COMPLETED;
    gameDay.currentPhase = GameDayPhase.RETROSPECTIVE;
    gameDay.completedAt = new Date();

    return this.gameDayRepository.save(gameDay);
  }

  async addGameDayExperiment(
    gameDayId: string,
    organizationId: string,
    dto: AddGameDayExperimentDto,
  ): Promise<ChaosGameDayExperiment> {
    const gameDay = await this.getGameDayById(gameDayId, organizationId);

    const experiment = await this.experimentRepository.findOne({
      where: { id: dto.experimentId, organizationId },
    });

    if (!experiment) {
      throw new NotFoundException(`Experiment with ID ${dto.experimentId} not found`);
    }

    const gameDayExperiment = this.gameDayExperimentRepository.create({
      gameDayId,
      experimentId: dto.experimentId,
      sequenceOrder: dto.sequenceOrder,
      customParameters: dto.customParameters,
      scheduledAt: dto.scheduledAt,
      status: ChaosExperimentStatus.SCHEDULED,
    });

    return this.gameDayExperimentRepository.save(gameDayExperiment);
  }

  async removeGameDayExperiment(
    gameDayId: string,
    organizationId: string,
    experimentId: string,
  ): Promise<void> {
    const gameDayExperiment = await this.gameDayExperimentRepository.findOne({
      where: { gameDayId, experimentId },
    });

    if (!gameDayExperiment) {
      throw new NotFoundException('Game day experiment not found');
    }

    await this.gameDayExperimentRepository.remove(gameDayExperiment);
  }

  async deleteGameDay(id: string, organizationId: string): Promise<void> {
    const gameDay = await this.getGameDayById(id, organizationId);

    if (gameDay.status === GameDayStatus.IN_PROGRESS) {
      throw new BadRequestException('Cannot delete an in-progress game day');
    }

    await this.gameDayRepository.remove(gameDay);
  }

  // ==================== ENVIRONMENTS ====================

  async createEnvironment(
    organizationId: string,
    userId: string,
    dto: CreateEnvironmentDto,
  ): Promise<ChaosEnvironment> {
    const environment = this.environmentRepository.create({
      ...dto,
      organizationId,
      createdBy: userId,
    });

    return this.environmentRepository.save(environment);
  }

  async getEnvironmentById(id: string, organizationId: string): Promise<ChaosEnvironment> {
    const environment = await this.environmentRepository.findOne({
      where: { id, organizationId },
      relations: ['organization', 'safetyRules'],
    });

    if (!environment) {
      throw new NotFoundException(`Environment with ID ${id} not found`);
    }

    return environment;
  }

  async getEnvironments(organizationId: string): Promise<ChaosEnvironment[]> {
    return this.environmentRepository.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async updateEnvironment(
    id: string,
    organizationId: string,
    dto: UpdateEnvironmentDto,
  ): Promise<ChaosEnvironment> {
    const environment = await this.getEnvironmentById(id, organizationId);
    Object.assign(environment, dto);
    return this.environmentRepository.save(environment);
  }

  async deleteEnvironment(id: string, organizationId: string): Promise<void> {
    const environment = await this.getEnvironmentById(id, organizationId);
    await this.environmentRepository.remove(environment);
  }

  // ==================== SAFETY RULES ====================

  async createSafetyRule(
    organizationId: string,
    dto: CreateSafetyRuleDto,
  ): Promise<ChaosSafetyRule> {
    const rule = this.safetyRuleRepository.create({
      ...dto,
      organizationId,
    });

    return this.safetyRuleRepository.save(rule);
  }

  async getSafetyRules(
    organizationId: string,
    filter: SafetyRuleFilterDto,
  ): Promise<ChaosSafetyRule[]> {
    const queryBuilder = this.safetyRuleRepository
      .createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId })
      .andWhere('rule.isEnabled = :isEnabled', { isEnabled: true });

    if (filter.ruleType) {
      queryBuilder.andWhere('rule.ruleType = :ruleType', { ruleType: filter.ruleType });
    }

    if (filter.environmentId) {
      queryBuilder.andWhere('rule.environmentId = :environmentId', { environmentId: filter.environmentId });
    }

    return queryBuilder.orderBy('rule.priority', 'DESC').getMany();
  }

  async updateSafetyRule(
    id: string,
    organizationId: string,
    dto: UpdateSafetyRuleDto,
  ): Promise<ChaosSafetyRule> {
    const rule = await this.safetyRuleRepository.findOne({
      where: { id, organizationId },
    });

    if (!rule) {
      throw new NotFoundException(`Safety rule with ID ${id} not found`);
    }

    Object.assign(rule, dto);
    return this.safetyRuleRepository.save(rule);
  }

  async deleteSafetyRule(id: string, organizationId: string): Promise<void> {
    const rule = await this.safetyRuleRepository.findOne({
      where: { id, organizationId },
    });

    if (!rule) {
      throw new NotFoundException(`Safety rule with ID ${id} not found`);
    }

    await this.safetyRuleRepository.remove(rule);
  }

  // ==================== BLAST RADIUS ANALYSIS ====================

  async analyzeBlastRadius(
    organizationId: string,
    userId: string,
    dto: BlastRadiusAnalysisDto,
  ): Promise<ChaosBlastRadiusAnalysis> {
    // This would integrate with service mesh, Kubernetes, etc. to analyze blast radius
    // For now, return mock analysis

    const analysis = this.blastRadiusRepository.create({
      experimentId: dto.experimentId,
      targetType: dto.targetType,
      targetId: dto.targetId,
      affectedServices: [
        { serviceId: 'service-a', impact: 'high', reason: 'Direct dependency' },
        { serviceId: 'service-b', impact: 'medium', reason: 'Shared database' },
      ],
      affectedDependencies: [
        { dependencyId: 'db-primary', type: 'database', impact: 'high' },
        { dependencyId: 'cache-redis', type: 'cache', impact: 'medium' },
      ],
      estimatedImpact: {
        availabilityImpact: '15%',
        latencyImpact: '200ms',
        errorRateImpact: '5%',
        affectedUsers: 10000,
      },
      mitigationStrategies: [
        { strategy: 'Circuit breaker', priority: 1 },
        { strategy: 'Fallback responses', priority: 2 },
        { strategy: 'Graceful degradation', priority: 3 },
      ],
      organizationId,
      analyzedBy: userId,
    });

    return this.blastRadiusRepository.save(analysis);
  }

  async getBlastRadiusAnalyses(
    organizationId: string,
    targetType?: string,
    targetId?: string,
  ): Promise<ChaosBlastRadiusAnalysis[]> {
    const queryBuilder = this.blastRadiusRepository
      .createQueryBuilder('analysis')
      .where('analysis.organizationId = :organizationId', { organizationId });

    if (targetType) {
      queryBuilder.andWhere('analysis.targetType = :targetType', { targetType });
    }

    if (targetId) {
      queryBuilder.andWhere('analysis.targetId = :targetId', { targetId });
    }

    return queryBuilder.orderBy('analysis.createdAt', 'DESC').getMany();
  }

  // ==================== METRICS ====================

  async recordMetrics(
    organizationId: string,
    dto: RecordMetricsDto,
  ): Promise<ChaosMetric[]> {
    const metrics = dto.metrics.map((metric) =>
      this.metricRepository.create({
        ...metric,
        experimentRunId: dto.experimentRunId,
      }),
    );

    return this.metricRepository.save(metrics);
  }

  async getMetrics(
    experimentRunId: string,
    metricName?: string,
  ): Promise<ChaosMetric[]> {
    const queryBuilder = this.metricRepository
      .createQueryBuilder('metric')
      .where('metric.experimentRunId = :experimentRunId', { experimentRunId });

    if (metricName) {
      queryBuilder.andWhere('metric.metricName = :metricName', { metricName });
    }

    return queryBuilder.orderBy('metric.timestamp', 'ASC').getMany();
  }

  // ==================== RELIABILITY SCORES ====================

  async updateReliabilityScore(
    experiment: ChaosExperiment,
    organizationId: string,
  ): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let score = await this.reliabilityScoreRepository.findOne({
      where: {
        date: today,
        organizationId,
        serviceId: experiment.targetId,
      },
    });

    if (!score) {
      score = this.reliabilityScoreRepository.create({
        date: today,
        organizationId,
        serviceId: experiment.targetId,
        serviceName: experiment.targetName,
        availabilityScore: 100,
        latencyScore: 100,
        errorRateScore: 100,
        throughputScore: 100,
        overallScore: 100,
      });
    }

    score.experimentsRun += 1;
    if (experiment.status === ChaosExperimentStatus.COMPLETED) {
      score.experimentsPassed += 1;
    } else {
      score.experimentsFailed += 1;
    }

    // Recalculate overall score based on experiment results
    const passRate = score.experimentsPassed / score.experimentsRun;
    score.overallScore = Math.round(passRate * 100);

    await this.reliabilityScoreRepository.save(score);
  }

  async getReliabilityScores(
    organizationId: string,
    serviceId?: string,
    days: number = 30,
  ): Promise<ChaosReliabilityScore[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const queryBuilder = this.reliabilityScoreRepository
      .createQueryBuilder('score')
      .where('score.organizationId = :organizationId', { organizationId })
      .andWhere('score.date >= :startDate', { startDate });

    if (serviceId) {
      queryBuilder.andWhere('score.serviceId = :serviceId', { serviceId });
    }

    return queryBuilder.orderBy('score.date', 'DESC').getMany();
  }

  // ==================== SAFETY CHECKS ====================

  private async checkSafetyRules(
    experiment: ChaosExperiment,
    organizationId: string,
  ): Promise<void> {
    const rules = await this.getSafetyRules(organizationId, {
      environmentId: experiment.targetId, // This would need proper environment mapping
    });

    for (const rule of rules) {
      // Evaluate rule condition against experiment parameters
      const shouldAbort = this.evaluateSafetyRule(rule, experiment);
      if (shouldAbort) {
        throw new BadRequestException(
          `Safety rule "${rule.name}" triggered: ${JSON.stringify(rule.action)}`,
        );
      }
    }
  }

  private evaluateSafetyRule(rule: ChaosSafetyRule, experiment: ChaosExperiment): boolean {
    // This would evaluate the rule condition against the experiment
    // For now, return false (no safety violations)
    return false;
  }

  // ==================== SIMULATION ====================

  private async simulateExperimentExecution(runId: string, experiment: ChaosExperiment): Promise<void> {
    // Simulate async execution
    setTimeout(async () => {
      try {
        // Simulate experiment execution
        const results = {
          success: true,
          observations: [
            { timestamp: new Date(), message: 'Experiment started' },
            { timestamp: new Date(), message: 'Fault injected' },
            { timestamp: new Date(), message: 'System recovered' },
          ],
        };

        const metrics = {
          latency: { p50: 100, p95: 250, p99: 500 },
          errorRate: 0.01,
          throughput: 1000,
        };

        await this.completeExperimentRun(runId, experiment.organizationId, results, metrics, [], []);
      } catch (error) {
        await this.failExperimentRun(runId, experiment.organizationId, error.message, {});
      }
    }, 5000); // Simulate 5 second experiment
  }
}