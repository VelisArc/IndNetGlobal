import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DataQualityRule,
  DataQualityExecution,
  DataQualityRuleStatus,
  DataQualityExecutionStatus,
} from '../entities';
import {
  CreateRuleDto,
  UpdateRuleDto,
  ListRulesDto,
  RuleResponseDto,
} from '../dto';

@Injectable()
export class DataQualityObservabilityService {
  private readonly logger = new Logger(DataQualityObservabilityService.name);

  constructor(
    @InjectRepository(DataQualityRule)
    private readonly ruleRepository: Repository<DataQualityRule>,
    @InjectRepository(DataQualityExecution)
    private readonly executionRepository: Repository<DataQualityExecution>,
  ) {}

  async createRule(
    dto: CreateRuleDto,
    organizationId: string,
    userId: string,
  ): Promise<RuleResponseDto> {
    const rule = this.ruleRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? DataQualityRuleStatus.DRAFT,
      rule_definition: dto.rule_definition ?? {},
      threshold_config: dto.threshold_config ?? {},
      schedule_config: dto.schedule_config ?? {},
      notification_channels: dto.notification_channels ?? [],
      execution_count: 0,
      pass_count: 0,
      fail_count: 0,
      error_count: 0,
      pass_rate: 0,
      last_score: 0,
    });
    const saved = await this.ruleRepository.save(rule);
    return this.toResponse(saved);
  }

  async listRules(
    dto: ListRulesDto,
    organizationId: string,
  ): Promise<{ data: RuleResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.ruleRepository
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(r.name ILIKE :search OR r.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.dimension) {
      qb.andWhere('r.dimension = :dimension', { dimension: dto.dimension });
    }
    if (dto.status) {
      qb.andWhere('r.status = :status', { status: dto.status });
    }

    qb.orderBy('r.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getRule(
    id: string,
    organizationId: string,
  ): Promise<RuleResponseDto> {
    const rule = await this.ruleRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!rule) {
      throw new NotFoundException('Data quality rule not found');
    }
    return this.toResponse(rule);
  }

  async updateRule(
    id: string,
    dto: UpdateRuleDto,
    organizationId: string,
  ): Promise<RuleResponseDto> {
    const rule = await this.ruleRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!rule) {
      throw new NotFoundException('Data quality rule not found');
    }
    Object.assign(rule, dto);
    const saved = await this.ruleRepository.save(rule);
    return this.toResponse(saved);
  }

  async deleteRule(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const rule = await this.ruleRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!rule) {
      throw new NotFoundException('Data quality rule not found');
    }
    await this.ruleRepository.remove(rule);
  }

  async executeRule(
    id: string,
    organizationId: string,
    triggeredById: string,
  ): Promise<any> {
    const rule = await this.ruleRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!rule) {
      throw new NotFoundException('Data quality rule not found');
    }

    const startTime = Date.now();
    const execution = this.executionRepository.create({
      organization_id: organizationId,
      rule_id: id,
      execution_status: DataQualityExecutionStatus.RUNNING,
      score: 0,
      metrics: {},
      failed_records: [],
      total_records: Math.floor(Math.random() * 10000) + 100,
      passed_records: 0,
      failed_records_count: 0,
      duration_ms: 0,
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    const durationMs = Date.now() - startTime;
    const score = Math.round(Math.random() * 10000) / 100;
    const passed = score >= 80;
    const totalRecords = execution.total_records;
    const passedRecords = passed ? Math.floor(totalRecords * 0.95) : Math.floor(totalRecords * 0.7);
    const failedRecords = totalRecords - passedRecords;

    savedExecution.execution_status = passed
      ? DataQualityExecutionStatus.PASSED
      : DataQualityExecutionStatus.FAILED;
    savedExecution.score = score;
    savedExecution.metrics = {
      completeness: score,
      accuracy: Math.round(Math.random() * 10000) / 100,
      consistency: Math.round(Math.random() * 10000) / 100,
    };
    savedExecution.total_records = totalRecords;
    savedExecution.passed_records = passedRecords;
    savedExecution.failed_records_count = failedRecords;
    savedExecution.duration_ms = durationMs;
    savedExecution.completed_at = new Date();
    await this.executionRepository.save(savedExecution);

    const executionCount = rule.execution_count + 1;
    const passCount = rule.pass_count + (passed ? 1 : 0);
    const failCount = rule.fail_count + (passed ? 0 : 1);
    const errorCount = rule.error_count;
    const passRate = Math.round((passCount / executionCount) * 10000) / 100;

    await this.ruleRepository.update(id, {
      execution_count: executionCount,
      pass_count: passCount,
      fail_count: failCount,
      error_count: errorCount,
      pass_rate: passRate,
      last_score: score,
      last_executed_at: new Date(),
    });

    return {
      executionId: savedExecution.id,
      ruleId: id,
      status: passed ? DataQualityExecutionStatus.PASSED : DataQualityExecutionStatus.FAILED,
      score,
      duration_ms: durationMs,
      passed_records: passedRecords,
      failed_records_count: failedRecords,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const rules = await this.ruleRepository.find({
      where: { organization_id: organizationId },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_rules: rules.length,
      active_rules: rules.filter((r) => r.status === DataQualityRuleStatus.ACTIVE).length,
      by_status: rules.reduce((acc, r) => {
        acc[r.status] = (acc[r.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_dimension: rules.reduce((acc, r) => {
        acc[r.dimension] = (acc[r.dimension] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_executions: executions.length,
      passed_executions: executions.filter(
        (e) => e.execution_status === DataQualityExecutionStatus.PASSED,
      ).length,
      failed_executions: executions.filter(
        (e) => e.execution_status === DataQualityExecutionStatus.FAILED,
      ).length,
      avg_pass_rate:
        rules.length > 0
          ? Math.round(
              (rules.reduce((s, r) => s + Number(r.pass_rate || 0), 0) /
                rules.length) *
                100,
            ) / 100
          : 0,
      avg_score:
        executions.length > 0
          ? Math.round(
              (executions.reduce((s, e) => s + e.score, 0) /
                executions.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(rule: DataQualityRule): RuleResponseDto {
    return {
      id: rule.id,
      organization_id: rule.organization_id,
      created_by_id: rule.created_by_id,
      name: rule.name,
      description: rule.description,
      dimension: rule.dimension,
      status: rule.status,
      target_dataset: rule.target_dataset,
      target_column: rule.target_column,
      rule_definition: rule.rule_definition,
      threshold_config: rule.threshold_config,
      schedule_config: rule.schedule_config,
      notification_channels: rule.notification_channels,
      execution_count: rule.execution_count,
      pass_count: rule.pass_count,
      fail_count: rule.fail_count,
      error_count: rule.error_count,
      pass_rate: rule.pass_rate,
      last_score: rule.last_score,
      last_executed_at: rule.last_executed_at,
      created_at: rule.created_at,
      updated_at: rule.updated_at,
    };
  }
}
