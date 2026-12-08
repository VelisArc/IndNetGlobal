import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AutomationProcess,
  ProcessExecution,
  ProcessStatus,
  ExecutionStatus,
} from '../entities';
import {
  CreateProcessDto,
  UpdateProcessDto,
  ListProcessesDto,
  ProcessResponseDto,
} from '../dto';

@Injectable()
export class IntelligentProcessAutomationService {
  private readonly logger = new Logger(IntelligentProcessAutomationService.name);

  constructor(
    @InjectRepository(AutomationProcess)
    private readonly processRepository: Repository<AutomationProcess>,
    @InjectRepository(ProcessExecution)
    private readonly executionRepository: Repository<ProcessExecution>,
  ) {}

  async createProcess(
    dto: CreateProcessDto,
    organizationId: string,
    userId: string,
  ): Promise<ProcessResponseDto> {
    const steps = dto.steps ?? [];
    const process = this.processRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? ProcessStatus.DRAFT,
      process_definition: dto.process_definition ?? {},
      steps,
      trigger_config: dto.trigger_config ?? {},
      conditions: dto.conditions ?? {},
      ai_config: dto.ai_config ?? {},
      integrations: dto.integrations ?? [],
      max_executions_per_day: dto.max_executions_per_day ?? 100,
      timeout_seconds: dto.timeout_seconds ?? 300,
      retry_count: dto.retry_count ?? 3,
      require_human_approval: dto.require_human_approval ?? false,
      is_enabled: dto.is_enabled ?? true,
      total_executions: 0,
      successful_executions: 0,
      failed_executions: 0,
      success_rate: 0,
      avg_execution_time_ms: 0,
    });
    const saved = await this.processRepository.save(process);
    return this.toResponse(saved);
  }

  async listProcesses(
    dto: ListProcessesDto,
    organizationId: string,
  ): Promise<{ data: ProcessResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.processRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.process_type) {
      qb.andWhere('p.process_type = :type', { type: dto.process_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getProcess(
    id: string,
    organizationId: string,
  ): Promise<ProcessResponseDto> {
    const process = await this.processRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!process) {
      throw new NotFoundException('Automation process not found');
    }
    return this.toResponse(process);
  }

  async updateProcess(
    id: string,
    dto: UpdateProcessDto,
    organizationId: string,
  ): Promise<ProcessResponseDto> {
    const process = await this.processRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!process) {
      throw new NotFoundException('Automation process not found');
    }
    Object.assign(process, dto);
    const saved = await this.processRepository.save(process);
    return this.toResponse(saved);
  }

  async deleteProcess(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const process = await this.processRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!process) {
      throw new NotFoundException('Automation process not found');
    }
    await this.processRepository.remove(process);
  }

  async executeProcess(
    id: string,
    organizationId: string,
    triggeredById: string,
    inputData?: any,
  ): Promise<any> {
    const process = await this.processRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!process) {
      throw new NotFoundException('Automation process not found');
    }
    if (!process.is_enabled) {
      throw new BadRequestException('Process is not enabled');
    }

    const startTime = Date.now();
    const execution = this.executionRepository.create({
      organization_id: organizationId,
      process_id: id,
      triggered_by_id: triggeredById,
      execution_status: ExecutionStatus.RUNNING,
      input_data: inputData ?? {},
      output_data: {},
      step_results: [],
      total_steps: process.steps.length,
      completed_steps: 0,
      failed_steps: 0,
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    const steps = process.steps ?? [];
    const stepResults = steps.map((step: any, idx: number) => {
      const stepSuccess = Math.random() > 0.1;
      return {
        step_id: step.id || `step-${idx}`,
        step_name: step.name || `Step ${idx + 1}`,
        status: stepSuccess ? 'completed' : 'failed',
        duration_ms: Math.floor(Math.random() * 5000) + 100,
        output: stepSuccess ? { result: 'success' } : { error: 'Step failed' },
        error: stepSuccess ? null : 'Simulated step failure',
      };
    });

    const completedSteps = stepResults.filter(
      (s) => s.status === 'completed',
    ).length;
    const failedSteps = stepResults.filter(
      (s) => s.status === 'failed',
    ).length;
    const executionSuccess = failedSteps === 0;
    const durationMs = Date.now() - startTime;

    await this.executionRepository.update(savedExecution.id, {
      execution_status: executionSuccess ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED,
      output_data: {
        result: executionSuccess ? 'success' : 'partial_failure',
        steps_completed: completedSteps,
      } as any,
      step_results: stepResults as any,
      completed_steps: completedSteps,
      failed_steps: failedSteps,
      duration_ms: durationMs,
      error_message: executionSuccess ? null : 'One or more steps failed',
      completed_at: new Date(),
    });

    const totalExecutions = process.total_executions + 1;
    const successfulExecutions = process.successful_executions + (executionSuccess ? 1 : 0);
    const failedExecutions = process.failed_executions + (executionSuccess ? 0 : 1);
    const successRate = Math.round((successfulExecutions / totalExecutions) * 10000) / 100;
    const avgTime = Math.round(
      ((process.avg_execution_time_ms * process.total_executions + durationMs) / totalExecutions) * 100
    ) / 100;

    await this.processRepository.update(id, {
      total_executions: totalExecutions,
      successful_executions: successfulExecutions,
      failed_executions: failedExecutions,
      success_rate: successRate,
      avg_execution_time_ms: avgTime,
      last_executed_at: new Date(),
    });

    return {
      executionId: savedExecution.id,
      processId: id,
      status: executionSuccess ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED,
      completed_steps: completedSteps,
      failed_steps: failedSteps,
      duration_ms: durationMs,
      step_results: stepResults,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const processes = await this.processRepository.find({
      where: { organization_id: organizationId },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_processes: processes.length,
      enabled_processes: processes.filter((p) => p.is_enabled).length,
      by_status: processes.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: processes.reduce((acc, p) => {
        acc[p.process_type] = (acc[p.process_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_executions: executions.length,
      successful_executions: executions.filter(
        (e) => e.execution_status === ExecutionStatus.COMPLETED,
      ).length,
      failed_executions: executions.filter(
        (e) => e.execution_status === ExecutionStatus.FAILED,
      ).length,
      total_process_executions: processes.reduce(
        (s, p) => s + p.total_executions,
        0,
      ),
      avg_success_rate:
        processes.length > 0
          ? Math.round(
              (processes.reduce((s, p) => s + Number(p.success_rate || 0), 0) /
                processes.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(process: AutomationProcess): ProcessResponseDto {
    return {
      id: process.id,
      organization_id: process.organization_id,
      created_by_id: process.created_by_id,
      name: process.name,
      description: process.description,
      process_type: process.process_type,
      status: process.status,
      process_definition: process.process_definition,
      steps: process.steps,
      trigger_config: process.trigger_config,
      conditions: process.conditions,
      ai_config: process.ai_config,
      integrations: process.integrations,
      max_executions_per_day: process.max_executions_per_day,
      timeout_seconds: process.timeout_seconds,
      retry_count: process.retry_count,
      require_human_approval: process.require_human_approval,
      is_enabled: process.is_enabled,
      total_executions: process.total_executions,
      successful_executions: process.successful_executions,
      failed_executions: process.failed_executions,
      success_rate: process.success_rate,
      avg_execution_time_ms: process.avg_execution_time_ms,
      last_executed_at: process.last_executed_at,
      created_at: process.created_at,
      updated_at: process.updated_at,
    };
  }
}
