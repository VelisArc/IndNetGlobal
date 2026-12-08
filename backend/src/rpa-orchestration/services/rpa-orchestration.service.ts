import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  RpaBot,
  RpaExecution,
  BotStatus,
  ExecutionStatus,
} from '../entities';
import {
  CreateBotDto,
  UpdateBotDto,
  ListBotsDto,
  BotResponseDto,
} from '../dto';
import { BotTrigger } from '../entities/rpa-bot.entity';

@Injectable()
export class RpaOrchestrationService {
  private readonly logger = new Logger(RpaOrchestrationService.name);

  constructor(
    @InjectRepository(RpaBot)
    private readonly botRepository: Repository<RpaBot>,
    @InjectRepository(RpaExecution)
    private readonly executionRepository: Repository<RpaExecution>,
  ) {}

  async createBot(
    dto: CreateBotDto,
    organizationId: string,
    userId: string,
  ): Promise<BotResponseDto> {
    const steps = dto.steps ?? [];
    const bot = this.botRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? BotStatus.DRAFT,
      trigger: dto.trigger ?? BotTrigger.MANUAL,
      automation_config: dto.automation_config ?? {},
      trigger_config: dto.trigger_config ?? {},
      steps,
      error_handling_config: dto.error_handling_config ?? {},
      notifications_config: dto.notifications_config ?? {},
      required_applications: dto.required_applications ?? [],
      credentials: dto.credentials ?? [],
      max_retries: dto.max_retries ?? 3,
      timeout_seconds: dto.timeout_seconds ?? 300,
      is_enabled: dto.is_enabled ?? true,
      total_executions: 0,
      successful_executions: 0,
      failed_executions: 0,
      success_rate: 0,
      avg_execution_time_ms: 0,
      last_execution_time_ms: 0,
    });
    const saved = await this.botRepository.save(bot);
    return this.toResponse(saved);
  }

  async listBots(
    dto: ListBotsDto,
    organizationId: string,
  ): Promise<{ data: BotResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.botRepository
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(b.bot_name ILIKE :search OR b.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.bot_type) {
      qb.andWhere('b.bot_type = :type', { type: dto.bot_type });
    }
    if (dto.status) {
      qb.andWhere('b.status = :status', { status: dto.status });
    }

    qb.orderBy('b.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getBot(
    id: string,
    organizationId: string,
  ): Promise<BotResponseDto> {
    const bot = await this.botRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bot) {
      throw new NotFoundException('RPA bot not found');
    }
    return this.toResponse(bot);
  }

  async updateBot(
    id: string,
    dto: UpdateBotDto,
    organizationId: string,
  ): Promise<BotResponseDto> {
    const bot = await this.botRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bot) {
      throw new NotFoundException('RPA bot not found');
    }
    Object.assign(bot, dto);
    const saved = await this.botRepository.save(bot);
    return this.toResponse(saved);
  }

  async deleteBot(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const bot = await this.botRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bot) {
      throw new NotFoundException('RPA bot not found');
    }
    await this.botRepository.remove(bot);
  }

  async executeBot(
    id: string,
    organizationId: string,
    triggeredById: string,
    inputData?: any,
  ): Promise<any> {
    const bot = await this.botRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bot) {
      throw new NotFoundException('RPA bot not found');
    }
    if (!bot.is_enabled) {
      throw new BadRequestException('Bot is not enabled');
    }

    const startTime = Date.now();
    const execution = this.executionRepository.create({
      organization_id: organizationId,
      bot_id: id,
      triggered_by_id: triggeredById,
      execution_status: ExecutionStatus.RUNNING,
      input_data: inputData ?? {},
      output_data: {},
      step_results: [],
      total_steps: bot.steps.length,
      completed_steps: 0,
      failed_steps: 0,
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    const steps = bot.steps ?? [];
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
      },
      step_results: stepResults,
      completed_steps: completedSteps,
      failed_steps: failedSteps,
      duration_ms: durationMs,
      error_message: executionSuccess ? null : 'One or more steps failed',
      completed_at: new Date(),
    });

    const totalExecutions = bot.total_executions + 1;
    const successfulExecutions = bot.successful_executions + (executionSuccess ? 1 : 0);
    const failedExecutions = bot.failed_executions + (executionSuccess ? 0 : 1);
    const successRate = Math.round((successfulExecutions / totalExecutions) * 10000) / 100;
    const avgTime = Math.round(
      ((bot.avg_execution_time_ms * bot.total_executions + durationMs) / totalExecutions) * 100
    ) / 100;

    await this.botRepository.update(id, {
      total_executions: totalExecutions,
      successful_executions: successfulExecutions,
      failed_executions: failedExecutions,
      success_rate: successRate,
      avg_execution_time_ms: avgTime,
      last_execution_time_ms: durationMs,
      last_executed_at: new Date(),
    });

    return {
      executionId: savedExecution.id,
      botId: id,
      status: executionSuccess ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED,
      completed_steps: completedSteps,
      failed_steps: failedSteps,
      duration_ms: durationMs,
      step_results: stepResults,
    };
  }

  async scheduleBot(
    id: string,
    organizationId: string,
    nextRun: Date,
  ): Promise<any> {
    const bot = await this.botRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bot) {
      throw new NotFoundException('RPA bot not found');
    }
    bot.next_scheduled_run = nextRun;
    const saved = await this.botRepository.save(bot);
    return { botId: saved.id, next_scheduled_run: saved.next_scheduled_run };
  }

  async getStats(organizationId: string): Promise<any> {
    const bots = await this.botRepository.find({
      where: { organization_id: organizationId },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_bots: bots.length,
      enabled_bots: bots.filter((b) => b.is_enabled).length,
      running_bots: bots.filter((b) => b.status === BotStatus.RUNNING).length,
      by_status: bots.reduce((acc, b) => {
        acc[b.status] = (acc[b.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: bots.reduce((acc, b) => {
        acc[b.bot_type] = (acc[b.bot_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_executions: executions.length,
      successful_executions: executions.filter(
        (e) => e.execution_status === ExecutionStatus.COMPLETED,
      ).length,
      failed_executions: executions.filter(
        (e) => e.execution_status === ExecutionStatus.FAILED,
      ).length,
      total_bot_executions: bots.reduce((s, b) => s + b.total_executions, 0),
      avg_success_rate:
        bots.length > 0
          ? Math.round(
              (bots.reduce((s, b) => s + Number(b.success_rate || 0), 0) /
                bots.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(bot: RpaBot): BotResponseDto {
    return {
      id: bot.id,
      organization_id: bot.organization_id,
      created_by_id: bot.created_by_id,
      bot_name: bot.bot_name,
      description: bot.description,
      bot_type: bot.bot_type,
      status: bot.status,
      trigger: bot.trigger,
      automation_config: bot.automation_config,
      trigger_config: bot.trigger_config,
      steps: bot.steps,
      error_handling_config: bot.error_handling_config,
      notifications_config: bot.notifications_config,
      required_applications: bot.required_applications,
      credentials: bot.credentials,
      max_retries: bot.max_retries,
      timeout_seconds: bot.timeout_seconds,
      is_enabled: bot.is_enabled,
      total_executions: bot.total_executions,
      successful_executions: bot.successful_executions,
      failed_executions: bot.failed_executions,
      success_rate: bot.success_rate,
      avg_execution_time_ms: bot.avg_execution_time_ms,
      last_execution_time_ms: bot.last_execution_time_ms,
      last_executed_at: bot.last_executed_at,
      next_scheduled_run: bot.next_scheduled_run,
      created_at: bot.created_at,
      updated_at: bot.updated_at,
    };
  }
}
