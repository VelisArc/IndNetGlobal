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
  ChaosExperimentEntity,
  ExperimentType,
  ExperimentStatus,
  BlastRadiusType,
  SteadyStateStatus,
  ExperimentRunEntity,
  ExperimentActionEntity,
  GameDayEntity,
  GameDayExperimentEntity,
  ChaosTargetEntity,
  SafetyPolicyEntity,
} from '../entities/chaos-engineering.entity';

import {
  CreateExperimentDto,
  UpdateExperimentDto,
  RunExperimentDto,
  CreateGameDayDto,
  CreateChaosTargetDto,
  CreateSafetyPolicyDto,
} from '../dto/chaos-engineering.dto';

@Injectable()
export class ChaosEngineeringService {
  private readonly logger = new Logger(ChaosEngineeringService.name);

  constructor(
    @InjectRepository(ChaosExperimentEntity)
    private readonly experimentRepository: Repository<ChaosExperimentEntity>,
    @InjectRepository(ExperimentRunEntity)
    private readonly runRepository: Repository<ExperimentRunEntity>,
    @InjectRepository(ExperimentActionEntity)
    private readonly actionRepository: Repository<ExperimentActionEntity>,
    @InjectRepository(GameDayEntity)
    private readonly gameDayRepository: Repository<GameDayEntity>,
    @InjectRepository(GameDayExperimentEntity)
    private readonly gameDayExperimentRepository: Repository<GameDayExperimentEntity>,
    @InjectRepository(ChaosTargetEntity)
    private readonly targetRepository: Repository<ChaosTargetEntity>,
    @InjectRepository(SafetyPolicyEntity)
    private readonly safetyPolicyRepository: Repository<SafetyPolicyEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== EXPERIMENT MANAGEMENT ====================

  async createExperiment(dto: CreateExperimentDto, userId: string): Promise<ChaosExperimentEntity> {
    const existing = await this.experimentRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Experiment with name '${dto.name}' already exists`);
    }

    // Validate safety policy
    await this.validateSafetyPolicy(dto.safety, dto.metadata.environment);

    const experiment = this.experimentRepository.create({
      ...dto,
      hypothesis: dto.hypothesis,
      blastRadius: dto.blastRadius,
      parameters: dto.parameters || {},
      schedule: dto.schedule || { type: 'once' },
      safety: dto.safety,
      steadyState: dto.steadyState,
      metadata: {
        ...dto.metadata,
        owner: userId,
      },
      status: ExperimentStatus.DRAFT,
    });

    const saved = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('experiment.created', {
      experimentId: saved.id,
      name: saved.name,
      type: saved.type,
      owner: userId,
    });

    this.logger.log(`Created chaos experiment: ${saved.name} (${saved.id})`);
    return saved;
  }

  async getExperiment(id: string): Promise<ChaosExperimentEntity> {
    const experiment = await this.experimentRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['runs', 'actions'],
    });

    if (!experiment) {
      throw new NotFoundException(`Experiment with id '${id}' not found`);
    }

    return experiment;
  }

  async listExperiments(filters?: {
    status?: ExperimentStatus;
    type?: ExperimentType;
    owner?: string;
    environment?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: ChaosExperimentEntity[]; total: number }> {
    const qb = this.experimentRepository.createQueryBuilder('e')
      .where('e.deletedAt IS NULL');

    if (filters?.status) {
      qb.andWhere('e.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      qb.andWhere('e.type = :type', { type: filters.type });
    }

    if (filters?.owner) {
      qb.andWhere('e.metadata->>\'owner\' = :owner', { owner: filters.owner });
    }

    if (filters?.environment) {
      qb.andWhere('e.metadata->>\'environment\' = :environment', { environment: filters.environment });
    }

    const total = await qb.getCount();

    const items = await qb
      .orderBy('e.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 20)
      .getMany();

    return { items, total };
  }

  async updateExperiment(id: string, dto: UpdateExperimentDto, userId: string): Promise<ChaosExperimentEntity> {
    const experiment = await this.getExperiment(id);

    // Check ownership
    if (experiment.metadata?.owner !== userId) {
      // In production, check admin role
    }

    Object.assign(experiment, dto);

    if (dto.hypothesis) {
      experiment.hypothesis = dto.hypothesis;
    }

    if (dto.blastRadius) {
      experiment.blastRadius = dto.blastRadius;
    }

    if (dto.parameters) {
      experiment.parameters = { ...experiment.parameters, ...dto.parameters };
    }

    if (dto.schedule) {
      experiment.schedule = dto.schedule;
    }

    if (dto.safety) {
      await this.validateSafetyPolicy(dto.safety, experiment.metadata?.environment);
      experiment.safety = dto.safety;
    }

    if (dto.steadyState) {
      experiment.steadyState = dto.steadyState;
    }

    if (dto.metadata) {
      experiment.metadata = { ...experiment.metadata, ...dto.metadata };
    }

    const saved = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('experiment.updated', {
      experimentId: saved.id,
      changes: dto,
    });

    return saved;
  }

  async runExperiment(dto: RunExperimentDto, userId: string): Promise<ExperimentRunEntity> {
    const experiment = await this.getExperiment(dto.experimentId);

    if (experiment.status === ExperimentStatus.DRAFT) {
      throw new BadRequestException('Experiment must be approved before running');
    }

    if (experiment.safety?.requireApproval && !experiment.safety?.approvedBy) {
      throw new ForbiddenException('Experiment requires approval before running');
    }

    // Check if there's already a running experiment for this target
    const runningRuns = await this.runRepository.count({
      where: {
        experimentId: dto.experimentId,
        status: In(['pending', 'running']),
      },
    });

    if (runningRuns > 0) {
      throw new BadRequestException('An experiment is already running for this target');
    }

    // Create run
    const run = this.runRepository.create({
      experimentId: dto.experimentId,
      status: 'pending',
      triggeredBy: {
        type: 'manual',
        userId,
      },
      parametersUsed: { ...experiment.parameters, ...dto.parameters },
      blastRadiusSnapshot: await this.resolveBlastRadius(experiment.blastRadius, dto.blastRadiusOverride),
    });

    const saved = await this.runRepository.save(run);

    // Execute experiment asynchronously
    this.executeExperiment(saved.id, experiment);

    this.eventEmitter.emit('experiment.runStarted', {
      runId: saved.id,
      experimentId: dto.experimentId,
      triggeredBy: userId,
    });

    return saved;
  }

  private async executeExperiment(runId: string, experiment: ChaosExperimentEntity): Promise<void> {
    const run = await this.runRepository.findOne({ where: { id: runId } });
    if (!run) return;

    run.status = 'running';
    run.startedAt = new Date();
    await this.runRepository.save(run);

    try {
      // Verify steady state before
      const steadyStateBefore = await this.verifySteadyState(experiment.steadyState);
      run.steadyStateBefore = {
        met: steadyStateBefore.met,
        metrics: steadyStateBefore.metrics,
        checkedAt: new Date(),
      };
      await this.runRepository.save(run);

      if (!steadyStateBefore.met && experiment.safety?.autoAbort) {
        await this.abortRun(runId, 'Steady state not met before experiment start');
        return;
      }

      // Execute injection actions
      await this.executeInjectionActions(runId, experiment);

      // Monitor during experiment
      await this.monitorExperiment(runId, experiment);

      // Execute rollback/verification actions
      await this.executeRollbackActions(runId, experiment);

      // Verify steady state after
      const steadyStateAfter = await this.verifySteadyState(experiment.steadyState);
      run.steadyStateAfter = {
        met: steadyStateAfter.met,
        metrics: steadyStateAfter.metrics,
        checkedAt: new Date(),
      };

      // Evaluate hypothesis
      const hypothesisResult = await this.evaluateHypothesis(experiment, steadyStateBefore, steadyStateAfter);

      run.status = 'completed';
      run.endedAt = new Date();
      run.durationSeconds = Math.round((run.endedAt.getTime() - run.startedAt!.getTime()) / 1000);
      run.results = {
        hypothesisConfirmed: hypothesisResult.confirmed,
        confidenceScore: hypothesisResult.confidence,
        observations: hypothesisResult.observations,
        metricsSnapshot: hypothesisResult.metricsSnapshot,
        events: hypothesisResult.events,
      };

      await this.runRepository.save(run);

      // Update experiment results
      experiment.results = {
        steadyStateBefore: steadyStateBefore.met ? SteadyStateStatus.MET : SteadyStateStatus.VIOLATED,
        steadyStateAfter: steadyStateAfter.met ? SteadyStateStatus.MET : SteadyStateStatus.VIOLATED,
        steadyStateViolations: steadyStateAfter.violations || [],
        hypothesisConfirmed: hypothesisResult.confirmed,
        confidenceScore: hypothesisResult.confidence,
        observations: hypothesisResult.observations,
        metricsSnapshot: hypothesisResult.metricsSnapshot,
        startedAt: run.startedAt!,
        endedAt: run.endedAt!,
        durationSeconds: run.durationSeconds!,
      };
      experiment.status = ExperimentStatus.COMPLETED;
      await this.experimentRepository.save(experiment);

      this.eventEmitter.emit('experiment.completed', {
        runId,
        experimentId: experiment.id,
        hypothesisConfirmed: hypothesisResult.confirmed,
      });

    } catch (error) {
      await this.abortRun(runId, error.message);
      throw error;
    }
  }

  private async resolveBlastRadius(
    blastRadius: any,
    override?: any
  ): Promise<any> {
    if (override) return override;

    // In production, resolve target instances based on blast radius type
    // For now, return mock data
    return {
      type: blastRadius.type,
      target: blastRadius.target,
      affectedInstances: ['instance-1', 'instance-2'],
      affectedServices: ['service-a', 'service-b'],
    };
  }

  private async verifySteadyState(steadyState: any): Promise<any> {
    // In production, query Prometheus/metrics system
    // For now, return mock data
    const metrics: Record<string, any> = {};
    const violations: any[] = [];

    for (const metric of steadyState.metrics) {
      const actualValue = metric.expectedValue + (Math.random() - 0.5) * metric.tolerance * 2;
      const passed = Math.abs(actualValue - metric.expectedValue) <= metric.tolerance;

      metrics[metric.name] = {
        expected: metric.expectedValue,
        actual: actualValue,
        passed,
      };

      if (!passed) {
        violations.push({
          metric: metric.name,
          expectedValue: metric.expectedValue,
          actualValue,
          deviation: Math.abs(actualValue - metric.expectedValue),
          timestamp: new Date(),
        });
      }
    }

    return {
      met: violations.length === 0,
      metrics,
      violations,
    };
  }

  private async executeInjectionActions(runId: string, experiment: ChaosExperimentEntity): Promise<void> {
    // Create injection action
    const action = this.actionRepository.create({
      experimentId: experiment.id,
      runId,
      actionType: 'inject',
      target: experiment.blastRadius.target,
      parameters: experiment.parameters,
      status: 'executing',
      startedAt: new Date(),
    });

    await this.actionRepository.save(action);

    // In production, execute the actual chaos injection
    // For now, simulate
    await new Promise(resolve => setTimeout(resolve, 5000));

    action.status = 'completed';
    action.completedAt = new Date();
    action.result = {
      success: true,
      output: 'Chaos injected successfully',
      durationMs: 5000,
    };
    await this.actionRepository.save(action);

    this.eventEmitter.emit('chaos.injected', {
      runId,
      experimentId: experiment.id,
      type: experiment.type,
      target: experiment.blastRadius.target,
    });
  }

  private async monitorExperiment(runId: string, experiment: ChaosExperimentEntity): Promise<void> {
    const run = await this.runRepository.findOne({ where: { id: runId } });
    if (!run) return;

    const maxDuration = experiment.schedule?.maxDurationMinutes || 30;
    const endTime = Date.now() + maxDuration * 60 * 1000;

    const checkInterval = 10000; // 10 seconds
    const events: any[] = [];

    while (Date.now() < endTime) {
      await new Promise(resolve => setTimeout(resolve, checkInterval));

      // Check safety conditions
      const safetyCheck = await this.checkSafetyConditions(experiment.safety, runId);
      run.safetyEvents = run.safetyEvents || [];
      run.safetyEvents.push({
        timestamp: new Date(),
        condition: 'auto_check',
        triggered: safetyCheck.triggered,
        action: safetyCheck.action,
        details: safetyCheck.details,
      });

      if (safetyCheck.action === 'abort_experiment') {
        await this.abortRun(runId, `Safety condition triggered: ${safetyCheck.details}`);
        return;
      }

      // Record metrics snapshot
      events.push({
        timestamp: new Date(),
        type: 'metrics_snapshot',
        message: 'Periodic metrics collection',
        severity: 'info',
        source: 'monitor',
      });
    }

    run.results = {
      ...run.results,
      events,
    };
    await this.runRepository.save(run);
  }

  private async checkSafetyConditions(safety: any, runId: string): Promise<any> {
    // In production, query metrics and evaluate conditions
    // For now, return safe
    return {
      triggered: false,
      action: 'none',
      details: 'All safety checks passed',
    };
  }

  private async executeRollbackActions(runId: string, experiment: ChaosExperimentEntity): Promise<void> {
    // Create rollback action
    const action = this.actionRepository.create({
      experimentId: experiment.id,
      runId,
      actionType: 'rollback',
      target: experiment.blastRadius.target,
      parameters: { rollbackPlan: experiment.safety?.rollbackPlan },
      status: 'executing',
      startedAt: new Date(),
    });

    await this.actionRepository.save(action);

    // In production, execute rollback
    await new Promise(resolve => setTimeout(resolve, 3000));

    action.status = 'completed';
    action.completedAt = new Date();
    action.result = {
      success: true,
      output: 'Rollback completed successfully',
      durationMs: 3000,
    };
    await this.actionRepository.save(action);

    this.eventEmitter.emit('chaos.rolledBack', {
      runId,
      experimentId: experiment.id,
    });
  }

  private async evaluateHypothesis(
    experiment: ChaosExperimentEntity,
    before: any,
    after: any
  ): Promise<any> {
    // Simplified hypothesis evaluation
    const violations = after.violations || [];
    const confirmed = violations.length === 0;

    return {
      confirmed,
      confidence: confirmed ? 0.9 : 0.3,
      observations: confirmed
        ? ['System maintained steady state under chaos conditions']
        : ['System deviated from steady state', ...violations.map(v => `${v.metric} violated`)],
      metricsSnapshot: { before: before.metrics, after: after.metrics },
      events: [],
    };
  }

  private async abortRun(runId: string, reason: string): Promise<void> {
    const run = await this.runRepository.findOne({ where: { id: runId } });
    if (!run) return;

    run.status = 'aborted';
    run.abortedAt = new Date();
    run.abortReason = reason;
    run.endedAt = new Date();
    if (run.startedAt) {
      run.durationSeconds = Math.round((run.endedAt.getTime() - run.startedAt.getTime()) / 1000);
    }
    await this.runRepository.save(run);

    this.eventEmitter.emit('experiment.aborted', {
      runId,
      reason,
    });
  }

  private async validateSafetyPolicy(safety: any, environment?: string): Promise<void> {
    if (!environment) return;

    const policies = await this.safetyPolicyRepository.find({
      where: { environment, enabled: true, deletedAt: IsNull() },
      order: { priority: 'DESC' },
    });

    for (const policy of policies) {
      for (const rule of policy.rules) {
        // Check if experiment safety configuration complies with policy
        if (rule.severity === 'critical' && rule.action === 'abort_experiment') {
          if (!safety.autoAbort) {
            throw new BadRequestException(
              `Safety policy "${policy.name}" requires autoAbort to be enabled`
            );
          }
        }
      }
    }
  }

  async approveExperiment(id: string, userId: string): Promise<ChaosExperimentEntity> {
    const experiment = await this.getExperiment(id);

    experiment.safety = {
      ...experiment.safety,
      approvedBy: userId,
      approvedAt: new Date(),
    };
    experiment.status = ExperimentStatus.SCHEDULED;

    const saved = await this.experimentRepository.save(experiment);

    this.eventEmitter.emit('experiment.approved', {
      experimentId: saved.id,
      approvedBy: userId,
    });

    return saved;
  }

  // ==================== GAME DAY MANAGEMENT ====================

  async createGameDay(dto: CreateGameDayDto, userId: string): Promise<GameDayEntity> {
    const gameDay = this.gameDayRepository.create({
      ...dto,
      objectives: dto.objectives,
      participants: dto.participants,
      schedule: dto.schedule,
      metadata: {
        ...dto.metadata,
        owner: userId,
      },
      status: 'planned',
    });

    const saved = await this.gameDayRepository.save(gameDay);

    // Link experiments
    for (let i = 0; i < dto.objectives.length; i++) {
      for (const expId of dto.objectives[i].experimentIds) {
        await this.gameDayExperimentRepository.save(this.gameDayExperimentRepository.create({
          gameDayId: saved.id,
          experimentId: expId,
          order: i,
          status: 'pending',
        }));
      }
    }

    this.eventEmitter.emit('gameDay.created', {
      gameDayId: saved.id,
      name: saved.name,
    });

    return saved;
  }

  async startGameDay(gameDayId: string): Promise<GameDayEntity> {
    const gameDay = await this.gameDayRepository.findOne({
      where: { id: gameDayId, deletedAt: IsNull() },
      relations: ['experiments', 'experiments.experiment'],
    });

    if (!gameDay) {
      throw new NotFoundException(`Game day with id '${gameDayId}' not found`);
    }

    gameDay.status = 'in_progress';
    gameDay.startedAt = new Date();
    await this.gameDayRepository.save(gameDay);

    // Run experiments in sequence
    for (const session of gameDay.schedule?.sessions || []) {
      for (const expId of session.experimentIds) {
        const gde = gameDay.experiments.find(e => e.experimentId === expId);
        if (gde && gde.status === 'pending') {
          gde.status = 'running';
          await this.gameDayExperimentRepository.save(gde);

          try {
            const run = await this.runExperiment({ experimentId: expId }, 'game_day_system');
            gde.runId = run.id;
            gde.status = 'completed';
            gde.results = { passed: true, observations: [], actionItems: [] };
          } catch (error) {
            gde.status = 'failed';
            gde.results = { passed: false, observations: [error.message], actionItems: [] };
          }
          await this.gameDayExperimentRepository.save(gde);
        }
      }
    }

    gameDay.status = 'completed';
    gameDay.completedAt = new Date();
    gameDay.results = {
      objectivesMet: gameDay.experiments.filter(e => e.results?.passed).length,
      objectivesTotal: gameDay.objectives?.length || 0,
      experimentsRun: gameDay.experiments.length,
      experimentsPassed: gameDay.experiments.filter(e => e.results?.passed).length,
      experimentsFailed: gameDay.experiments.filter(e => !e.results?.passed).length,
      keyFindings: [],
      actionItems: [],
    };
    await this.gameDayRepository.save(gameDay);

    this.eventEmitter.emit('gameDay.completed', {
      gameDayId,
      results: gameDay.results,
    });

    return gameDay;
  }

  // ==================== CHAOS TARGETS ====================

  async createTarget(dto: CreateChaosTargetDto): Promise<ChaosTargetEntity> {
    const existing = await this.targetRepository.findOne({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Target with name '${dto.name}' already exists`);
    }

    const target = this.targetRepository.create({
      ...dto,
      connection: dto.connection || { type: 'kubectl', config: {} },
      capabilities: dto.capabilities || {},
      metadata: dto.metadata || {},
    });

    const saved = await this.targetRepository.save(target);

    this.eventEmitter.emit('target.created', {
      targetId: saved.id,
      name: saved.name,
      type: saved.type,
    });

    return saved;
  }

  async healthCheckTarget(targetId: string): Promise<ChaosTargetEntity> {
    const target = await this.targetRepository.findOne({
      where: { id: targetId, deletedAt: IsNull() },
    });

    if (!target) {
      throw new NotFoundException(`Target with id '${targetId}' not found`);
    }

    // In production, perform actual health check
    target.lastHealthCheck = new Date();
    target.healthStatus = {
      healthy: true,
      reachable: true,
      agentVersion: '1.0.0',
    };

    await this.targetRepository.save(target);

    return target;
  }

  // ==================== SAFETY POLICIES ====================

  async createSafetyPolicy(dto: CreateSafetyPolicyDto): Promise<SafetyPolicyEntity> {
    const policy = this.safetyPolicyRepository.create({
      ...dto,
      rules: dto.rules,
      enabled: true,
    });

    const saved = await this.safetyPolicyRepository.save(policy);
    return saved;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async checkScheduledExperiments(): Promise<void> {
    const now = new Date();
    const experiments = await this.experimentRepository
      .createQueryBuilder('e')
      .where('e.status = :status', { status: ExperimentStatus.SCHEDULED })
      .andWhere('e.schedule.type = :type', { type: 'recurring' })
      .andWhere('e.schedule.cronExpression IS NOT NULL')
      .andWhere('e.deletedAt IS NULL')
      .getMany();

    for (const experiment of experiments) {
      // In production, use cron library to check if it's time to run
      this.logger.debug(`Checking scheduled experiment: ${experiment.id}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldRuns(): Promise<void> {
    const retentionDays = this.configService.get('CHAOS_RUN_RETENTION_DAYS', 90);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.runRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoff', { cutoff })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} old experiment runs`);
  }
}