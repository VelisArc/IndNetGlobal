import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SafetyPolicy,
  SafetyViolation,
  SafetyPolicyStatus,
  SafetyViolationAction,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class AiSafetyAlignmentService {
  private readonly logger = new Logger(AiSafetyAlignmentService.name);

  constructor(
    @InjectRepository(SafetyPolicy)
    private readonly policyRepository: Repository<SafetyPolicy>,
    @InjectRepository(SafetyViolation)
    private readonly violationRepository: Repository<SafetyViolation>,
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
      status: dto.status ?? SafetyPolicyStatus.DRAFT,
      default_action: dto.default_action ?? SafetyViolationAction.BLOCK,
      is_enabled: dto.is_enabled ?? true,
      violation_count: 0,
      blocked_count: 0,
      rules: dto.rules ?? {},
      allowed_patterns: dto.allowed_patterns ?? [],
      blocked_patterns: dto.blocked_patterns ?? [],
      action_config: dto.action_config ?? {},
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
      throw new NotFoundException('Safety policy not found');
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
      throw new NotFoundException('Safety policy not found');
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
      throw new NotFoundException('Safety policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async recordViolation(
    organizationId: string,
    policyId: string,
    inputText: string,
    matchedPattern: string,
    actionTaken: SafetyViolationAction,
    outputText?: string,
    userId?: string,
    metadata?: any,
  ): Promise<any> {
    const policy = await this.policyRepository.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Safety policy not found');
    }

    const violation = this.violationRepository.create({
      organization_id: organizationId,
      policy_id: policyId,
      user_id: userId,
      input_text: inputText,
      matched_pattern: matchedPattern,
      policy_type: policy.policy_type,
      action_taken: actionTaken,
      output_text: outputText,
      metadata: metadata ?? {},
    });
    const saved = await this.violationRepository.save(violation);

    await this.policyRepository.increment({ id: policyId }, 'violation_count', 1);
    if (actionTaken === SafetyViolationAction.BLOCK) {
      await this.policyRepository.increment({ id: policyId }, 'blocked_count', 1);
    }

    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const policies = await this.policyRepository.find({
      where: { organization_id: organizationId },
    });
    const violations = await this.violationRepository.find({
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
      total_violations: violations.length,
      total_policy_violations: policies.reduce(
        (s, p) => s + p.violation_count,
        0,
      ),
      total_blocked: policies.reduce((s, p) => s + p.blocked_count, 0),
      violations_by_action: violations.reduce((acc, v) => {
        acc[v.action_taken] = (acc[v.action_taken] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  private toResponse(policy: SafetyPolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      name: policy.name,
      description: policy.description,
      policy_type: policy.policy_type,
      status: policy.status,
      rules: policy.rules,
      allowed_patterns: policy.allowed_patterns,
      blocked_patterns: policy.blocked_patterns,
      default_action: policy.default_action,
      action_config: policy.action_config,
      is_enabled: policy.is_enabled,
      violation_count: policy.violation_count,
      blocked_count: policy.blocked_count,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
