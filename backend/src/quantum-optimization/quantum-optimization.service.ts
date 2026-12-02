import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { QuantumOptimizationJob, OptimizationStatus, QuantumOptimizationType } from './entities/quantum-optimization-job.entity';
import { CreateOptimizationJobDto, OptimizationResultDto } from './dto/create-optimization.dto';
import { QuantumOptimizerEngine } from './engines/quantum-optimizer.engine';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class QuantumOptimizationService {
  private readonly logger = new Logger(QuantumOptimizationService.name);

  constructor(
    @InjectRepository(QuantumOptimizationJob)
    private readonly jobRepository: Repository<QuantumOptimizationJob>,
    private readonly optimizerEngine: QuantumOptimizerEngine,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createJob(
    organizationId: string,
    userId: string,
    data: CreateOptimizationJobDto,
  ): Promise<QuantumOptimizationJob> {
    const job = this.jobRepository.create({
      organization_id: organizationId,
      executed_by: userId,
      optimization_type: data.optimization_type,
      problem_definition: data.problem_definition,
      constraints: data.constraints,
      parameters: data.parameters,
      objective_weights: data.objective_weights,
      max_iterations: data.max_iterations,
      timeout_seconds: data.timeout_seconds,
      status: OptimizationStatus.PENDING,
    });

    const saved = await this.jobRepository.save(job);

    this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'optimization_job_created',
      resource_type: 'quantum_optimization_job',
      resource_id: saved.id,
      metadata: { optimization_type: data.optimization_type },
    });

    this.eventEmitter.emit('optimization.job.queued', { job: saved });

    this.processJobBackground(saved.id).catch(err => {
      this.logger.error(`Job processing failed: ${err.message}`);
    });

    return saved;
  }

  async getJob(
    organizationId: string,
    jobId: string,
  ): Promise<QuantumOptimizationJob> {
    const job = await this.jobRepository.findOne({
      where: { id: jobId, organization_id: organizationId },
    });

    if (!job) {
      throw new NotFoundException('Optimization job not found');
    }

    return job;
  }

  async getJobs(
    organizationId: string,
    options: {
      status?: OptimizationStatus;
      type?: QuantumOptimizationType;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QuantumOptimizationJob[]; total: number }> {
    const { status, type, page = 1, limit = 20 } = options;

    const qb = this.jobRepository
      .createQueryBuilder('job')
      .where('job.organization_id = :orgId', { orgId: organizationId });

    if (status) qb.andWhere('job.status = :status', { status });
    if (type) qb.andWhere('job.optimization_type = :type', { type });

    const [data, total] = await qb
      .orderBy('job.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async updateJob(
    organizationId: string,
    jobId: string,
    data: Partial<{ status: OptimizationStatus }>,
  ): Promise<QuantumOptimizationJob> {
    const job = await this.getJob(organizationId, jobId);
    Object.assign(job, data);
    return this.jobRepository.save(job);
  }

  async deleteJob(
    organizationId: string,
    jobId: string,
  ): Promise<void> {
    const job = await this.getJob(organizationId, jobId);
    await this.jobRepository.remove(job);

    this.auditService.log({
      organization_id: organizationId,
      action: 'optimization_job_deleted',
      resource_type: 'quantum_optimization_job',
      resource_id: jobId,
    });
  }

  async getResults(
    organizationId: string,
    jobId: string,
  ): Promise<OptimizationResultDto> {
    const job = await this.getJob(organizationId, jobId);

    return {
      job_id: job.id,
      status: job.status,
      solution: job.solution,
      objective_value: job.objective_value,
      metrics: job.metrics,
      convergence_history: job.convergence_history,
      sensitivity_analysis: job.sensitivity_analysis,
      execution_time_ms: job.execution_time_ms,
    };
  }

  async compareSolutions(
    organizationId: string,
    jobIds: string[],
  ): Promise<{
    dominant: string | null;
    comparison: Array<{ jobId: string; objectiveValue: number; dominance: number }>;
  }> {
    const jobs = await this.jobRepository.find({
      where: { 
        id: In(jobIds),
        organization_id: organizationId,
        status: OptimizationStatus.COMPLETED,
      },
    });

    if (jobs.length < 2) {
      return { dominant: null, comparison: [] };
    }

    const comparison = jobs.map(job => ({
      jobId: job.id,
      objectiveValue: job.objective_value || 0,
      dominance: 0,
    }));

    for (let i = 0; i < comparison.length; i++) {
      for (let j = 0; j < comparison.length; j++) {
        if (i !== j && (comparison[j].objectiveValue || 0) < (comparison[i].objectiveValue || 0)) {
          comparison[i].dominance += 1;
        }
      }
    }

    const dominant = comparison.reduce((max, curr) => 
      curr.dominance > max.dominance ? curr : max
    , comparison[0]);

    return {
      dominant: dominant.dominance > 0 ? dominant.jobId : null,
      comparison,
    };
  }

  async predictOptimalParameters(
    organizationId: string,
    problemType: QuantumOptimizationType,
  ): Promise<{ recommended: any; rationale: string }> {
    const parameterProfiles: Record<QuantumOptimizationType, any> = {
      [QuantumOptimizationType.ROUTING]: {
        max_iterations: 1000,
        timeout_seconds: 600,
        num_shots: 20000,
      },
      [QuantumOptimizationType.SCHEDULING]: {
        max_iterations: 2000,
        timeout_seconds: 900,
        num_shots: 50000,
      },
      [QuantumOptimizationType.PORTFOLIO]: {
        max_iterations: 500,
        timeout_seconds: 300,
        num_shots: 10000,
      },
      [QuantumOptimizationType.RESOURCE_ALLOCATION]: {
        max_iterations: 800,
        timeout_seconds: 400,
        num_shots: 15000,
      },
      [QuantumOptimizationType.NETWORK_DESIGN]: {
        max_iterations: 1500,
        timeout_seconds: 720,
        num_shots: 30000,
      },
      [QuantumOptimizationType.SUPPLY_CHAIN]: {
        max_iterations: 1200,
        timeout_seconds: 600,
        num_shots: 25000,
      },
      [QuantumOptimizationType.INVENTORY]: {
        max_iterations: 600,
        timeout_seconds: 300,
        num_shots: 10000,
      },
      [QuantumOptimizationType.PRICING]: {
        max_iterations: 400,
        timeout_seconds: 180,
        num_shots: 5000,
      },
    };

    return {
      recommended: parameterProfiles[problemType] || parameterProfiles[QuantumOptimizationType.SUPPLY_CHAIN],
      rationale: `Based on historical performance data for ${problemType} problems`,
    };
  }

  private async processJobBackground(jobId: string): Promise<void> {
    let job = await this.jobRepository.findOne({ where: { id: jobId } });
    if (!job) return;

    job.status = OptimizationStatus.QUEUED;
    await this.jobRepository.save(job);

    const progressCallback = (progress: number, message: string) => {
      this.logger.log(`Job ${jobId} progress: ${progress * 100}% - ${message}`);
    };

    try {
      job.status = OptimizationStatus.RUNNING;
      job.start_time = new Date();
      await this.jobRepository.save(job);

      this.auditService.log({
        organization_id: job.organization_id,
        action: 'optimization_job_started',
        resource_type: 'quantum_optimization_job',
        resource_id: jobId,
      });

      const result = await this.optimizerEngine.optimize(
        job,
        progressCallback,
      );

      job.status = result.success ? OptimizationStatus.COMPLETED : OptimizationStatus.FAILED;
      job.solution = result.solution;
      job.objective_value = result.objectiveValue;
      job.metrics = result.metrics;
      job.convergence_history = result.convergenceHistory;
      job.sensitivity_analysis = result.sensitivityAnalysis;
      job.end_time = new Date();
      job.execution_time_ms = job.end_time.getTime() - job.start_time.getTime();

      if (!result.success) {
        job.error_message = result.errorMessage;
      }

      await this.jobRepository.save(job);

      job = await this.jobRepository.findOne({ where: { id: jobId } });

      this.eventEmitter.emit('optimization.job.completed', { 
        job,
        result: {
          objectiveValue: result.objectiveValue,
          solution: result.solution,
        },
      });

    } catch (error) {
      job.status = OptimizationStatus.FAILED;
      job.error_message = error.message;
      job.end_time = new Date();
      await this.jobRepository.save(job);

      this.eventEmitter.emit('optimization.job.failed', { job, error: error.message });
    }
  }

  @Cron('0 3 * * *')
  async cleanupCompletedJobs(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    await this.jobRepository
      .createQueryBuilder()
      .delete()
      .where('status = :status', { status: OptimizationStatus.COMPLETED })
      .andWhere('created_at < :cutoff', { cutoff: cutoffDate })
      .execute();
  }
}