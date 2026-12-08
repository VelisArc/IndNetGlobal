import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AutomationPolicy,
  AutomationExecution,
  AutomationPolicyStatus,
  ExecutionStatus,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class AutonomousOperationsService {
  private readonly logger = new Logger(AutonomousOperationsService.name);

  constructor(
    @InjectRepository(AutomationPolicy)
    private readonly policyRepository: Repository<AutomationPolicy>,
    @InjectRepository(AutomationExecution)
    private readonly executionRepository: Repository<AutomationExecution>,
  ) {}

  async createPolicy(
    dto: CreatePolicyDto,
    organizationId: string,
    userId: string,
  ): Promise<PolicyResponseDto> {
    const policy = this.policyRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? AutomationPolicyStatus.DRAFT,
      trigger_conditions: dto.trigger_conditions ?? {},
      actions: dto.actions ?? {},
      parameters: dto.parameters ?? {},
      approval_config: dto.approval_config ?? {},
      max_retries: dto.max_retries ?? 0,
      timeout_seconds: dto.timeout_seconds ?? 300,
      require_approval: dto.require_approval ?? false,
      is_enabled: dto.is_enabled ?? true,
      execution_count: 0,
      success_count: 0,
      failure_count: 0,
    });
    const saved = await this.policyRepository.save(policy);
    return this.toResponse(saved);
  }

  async listPolicies(
    dto: ListPoliciesDto,
    organizationId: string,
  ): Promise<{ data: PolicyResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.policyRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.policy_type) {
      qb.andWhere('p.policy_type = :type', { type: dto.policy_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getPolicy(
    id: string,
    organizationId: string,
  ): Promise<PolicyResponseDto> {
    const policy = await this.policyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Automation policy not found');
    }
    return this.toResponse(policy);
  }

  async updatePolicy(
    id: string,
    dto: UpdatePolicyDto,
    organizationId: string,
  ): Promise<PolicyResponseDto> {
    const policy = await this.policyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Automation policy not found');
    }
    Object.assign(policy, dto);
    const saved = await this.policyRepository.save(policy);
    return this.toResponse(saved);
  }

  async deletePolicy(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const policy = await this.policyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Automation policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async executePolicy(
    id: string,
    organizationId: string,
    triggeredById: string,
    inputParameters?: any,
  ): Promise<any> {
    const policy = await this.policyRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Automation policy not found');
    }
    if (!policy.is_enabled) {
      throw new BadRequestException('Policy is not enabled');
    }

    const startTime = Date.now();
    const execution = this.executionRepository.create({
      organization_id: organizationId,
      policy_id: id,
      triggered_by_id: triggeredById,
      status: ExecutionStatus.RUNNING,
      input_parameters: inputParameters ?? {},
      started_at: new Date(),
    });
    const savedExecution = await this.executionRepository.save(execution);

    const durationMs = Date.now() - startTime;
    const success = Math.random() > 0.1;

    await this.executionRepository.update(savedExecution.id, {
      status: success ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED,
      output_result: {
        action_executed: policy.policy_type as string,
        result: success ? 'success' : 'failed',
      } as Record<string, any>,
      error_message: success ? null : 'Simulated execution failure',
      duration_ms: durationMs,
      completed_at: new Date(),
    } as Record<string, any>);

    if (success) {
      await this.policyRepository.increment({ id }, 'execution_count', 1);
      await this.policyRepository.increment({ id }, 'success_count', 1);
      await this.policyRepository.update(id, { last_executed_at: new Date() });
    } else {
      await this.policyRepository.increment({ id }, 'execution_count', 1);
      await this.policyRepository.increment({ id }, 'failure_count', 1);
    }

    return {
      executionId: savedExecution.id,
      status: success ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED,
      duration_ms: durationMs,
      result: success ? 'success' : 'failed',
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const policies = await this.policyRepository.find({
      where: { organization_id: organizationId },
    });
    const executions = await this.executionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_policies: policies.length,
      active_policies: policies.filter((p) => p.is_enabled).length,
      by_status: policies.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: policies.reduce((acc, p) => {
        acc[p.policy_type] = (acc[p.policy_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_executions: executions.length,
      successful_executions: executions.filter(
        (e) => e.status === ExecutionStatus.COMPLETED,
      ).length,
      failed_executions: executions.filter(
        (e) => e.status === ExecutionStatus.FAILED,
      ).length,
      total_execution_count: policies.reduce((s, p) => s + p.execution_count, 0),
      total_success_count: policies.reduce((s, p) => s + p.success_count, 0),
      total_failure_count: policies.reduce((s, p) => s + p.failure_count, 0),
    };
  }

  private toResponse(policy: AutomationPolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      name: policy.name,
      description: policy.description,
      policy_type: policy.policy_type,
      status: policy.status,
      trigger_conditions: policy.trigger_conditions,
      actions: policy.actions,
      parameters: policy.parameters,
      approval_config: policy.approval_config,
      max_retries: policy.max_retries,
      timeout_seconds: policy.timeout_seconds,
      require_approval: policy.require_approval,
      is_enabled: policy.is_enabled,
      execution_count: policy.execution_count,
      success_count: policy.success_count,
      failure_count: policy.failure_count,
      last_executed_at: policy.last_executed_at,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
