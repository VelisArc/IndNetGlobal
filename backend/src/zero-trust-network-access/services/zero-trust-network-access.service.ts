import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  TrustPolicy,
  TrustEvaluation,
  PolicyStatus,
  Decision,
  TrustLevel,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class ZeroTrustNetworkAccessService {
  private readonly logger = new Logger(ZeroTrustNetworkAccessService.name);

  constructor(
    @InjectRepository(TrustPolicy)
    private readonly policyRepository: Repository<TrustPolicy>,
    @InjectRepository(TrustEvaluation)
    private readonly evaluationRepository: Repository<TrustEvaluation>,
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
      status: dto.status ?? PolicyStatus.DRAFT,
      default_decision: dto.default_decision ?? Decision.DENY,
      policy_conditions: dto.policy_conditions ?? {},
      allowed_identities: dto.allowed_identities ?? [],
      denied_identities: dto.denied_identities ?? [],
      allowed_devices: dto.allowed_devices ?? [],
      denied_devices: dto.denied_devices ?? [],
      allowed_networks: dto.allowed_networks ?? [],
      denied_networks: dto.denied_networks ?? [],
      allowed_applications: dto.allowed_applications ?? [],
      denied_applications: dto.denied_applications ?? [],
      allowed_data_categories: dto.allowed_data_categories ?? [],
      denied_data_categories: dto.denied_data_categories ?? [],
      session_config: dto.session_config ?? {},
      risk_config: dto.risk_config ?? {},
      exceptions: dto.exceptions ?? [],
      priority: dto.priority ?? 0,
      evaluation_count: 0,
      allow_count: 0,
      deny_count: 0,
      challenge_count: 0,
      is_enabled: dto.is_enabled ?? true,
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
      qb.andWhere('(p.policy_name ILIKE :search OR p.description ILIKE :search)', {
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
      throw new NotFoundException('Trust policy not found');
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
      throw new NotFoundException('Trust policy not found');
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
      throw new NotFoundException('Trust policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async evaluateTrust(
    policyId: string,
    organizationId: string,
    userId: string,
    requestContext: any,
    trustFactors: any,
  ): Promise<any> {
    const policy = await this.policyRepository.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Trust policy not found');
    }

    const startTime = Date.now();
    const trustScore = Math.round(Math.random() * 10000) / 100;
    const trustLevel =
      trustScore > 80 ? TrustLevel.TRUSTED : trustScore > 50 ? TrustLevel.NEUTRAL : TrustLevel.UNTRUSTED;
    const decision =
      trustScore > 70 ? Decision.ALLOW : trustScore > 30 ? Decision.CHALLENGE : Decision.DENY;

    const evaluation = this.evaluationRepository.create({
      organization_id: organizationId,
      policy_id: policyId,
      user_id: userId,
      decision,
      trust_level: trustLevel,
      trust_score: trustScore,
      request_context: JSON.stringify(requestContext),
      evaluation_factors: trustFactors,
      matched_conditions: {},
      reason: `Trust score ${trustScore}% for ${trustLevel} trust level`,
      metadata: {},
      duration_ms: Date.now() - startTime,
    });
    const saved = await this.evaluationRepository.save(evaluation);

    policy.evaluation_count += 1;
    if (decision === Decision.ALLOW) {
      policy.allow_count += 1;
    } else if (decision === Decision.DENY) {
      policy.deny_count += 1;
    } else {
      policy.challenge_count += 1;
    }
    policy.last_evaluated_at = new Date();
    await this.policyRepository.save(policy);

    return {
      evaluationId: saved.id,
      decision,
      trust_level: trustLevel,
      trust_score: trustScore,
      reason: saved.reason,
      duration_ms: saved.duration_ms,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const policies = await this.policyRepository.find({
      where: { organization_id: organizationId },
    });
    const evaluations = await this.evaluationRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_policies: policies.length,
      enabled_policies: policies.filter((p) => p.is_enabled).length,
      by_status: policies.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: policies.reduce((acc, p) => {
        acc[p.policy_type] = (acc[p.policy_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_default_decision: policies.reduce((acc, p) => {
        acc[p.default_decision] = (acc[p.default_decision] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_evaluations: evaluations.length,
      allow_evaluations: evaluations.filter(
        (e) => e.decision === Decision.ALLOW,
      ).length,
      deny_evaluations: evaluations.filter(
        (e) => e.decision === Decision.DENY,
      ).length,
      challenge_evaluations: evaluations.filter(
        (e) => e.decision === Decision.CHALLENGE,
      ).length,
      total_policy_evaluations: policies.reduce(
        (s, p) => s + p.evaluation_count,
        0,
      ),
      total_policy_allows: policies.reduce((s, p) => s + p.allow_count, 0),
      total_policy_denies: policies.reduce((s, p) => s + p.deny_count, 0),
      avg_trust_score:
        evaluations.length > 0
          ? Math.round(
              (evaluations.reduce((s, e) => s + e.trust_score, 0) /
                evaluations.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(policy: TrustPolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      policy_name: policy.policy_name,
      description: policy.description,
      policy_type: policy.policy_type,
      status: policy.status,
      policy_conditions: policy.policy_conditions,
      default_decision: policy.default_decision,
      allowed_identities: policy.allowed_identities,
      denied_identities: policy.denied_identities,
      allowed_devices: policy.allowed_devices,
      denied_devices: policy.denied_devices,
      allowed_networks: policy.allowed_networks,
      denied_networks: policy.denied_networks,
      allowed_applications: policy.allowed_applications,
      denied_applications: policy.denied_applications,
      allowed_data_categories: policy.allowed_data_categories,
      denied_data_categories: policy.denied_data_categories,
      session_config: policy.session_config,
      risk_config: policy.risk_config,
      exceptions: policy.exceptions,
      priority: policy.priority,
      evaluation_count: policy.evaluation_count,
      allow_count: policy.allow_count,
      deny_count: policy.deny_count,
      challenge_count: policy.challenge_count,
      last_evaluated_at: policy.last_evaluated_at,
      is_enabled: policy.is_enabled,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
