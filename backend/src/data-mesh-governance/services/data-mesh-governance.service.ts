import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DataGovernancePolicy,
  DataGovernanceViolation,
  DataGovernancePolicyStatus,
  PolicyEnforcementLevel,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class DataMeshGovernanceService {
  private readonly logger = new Logger(DataMeshGovernanceService.name);

  constructor(
    @InjectRepository(DataGovernancePolicy)
    private readonly policyRepository: Repository<DataGovernancePolicy>,
    @InjectRepository(DataGovernanceViolation)
    private readonly violationRepository: Repository<DataGovernanceViolation>,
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
      status: dto.status ?? DataGovernancePolicyStatus.DRAFT,
      enforcement_level: dto.enforcement_level ?? PolicyEnforcementLevel.AUDIT,
      rules: dto.rules ?? {},
      conditions: dto.conditions ?? {},
      actions: dto.actions ?? {},
      applicable_domains: dto.applicable_domains ?? [],
      applicable_roles: dto.applicable_roles ?? [],
      exemptions: dto.exemptions ?? [],
      owner_team: dto.owner_team ?? '',
      reviewer_team: dto.reviewer_team ?? '',
      violation_count: 0,
      waiver_count: 0,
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
      throw new NotFoundException('Data governance policy not found');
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
      throw new NotFoundException('Data governance policy not found');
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
      throw new NotFoundException('Data governance policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async recordViolation(
    organizationId: string,
    policyId: string,
    description: string,
    severity: string,
    dataAsset?: string,
    domain?: string,
    context?: any,
    remediation?: any,
    userId?: string,
  ): Promise<any> {
    const policy = await this.policyRepository.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Data governance policy not found');
    }

    const violation = this.violationRepository.create({
      organization_id: organizationId,
      policy_id: policyId,
      user_id: userId,
      violation_description: description,
      severity,
      data_asset: dataAsset,
      domain,
      context: context ?? {},
      remediation: remediation ?? {},
      status: 'open',
    });
    const saved = await this.violationRepository.save(violation);

    await this.policyRepository.increment({ id: policyId }, 'violation_count', 1);

    return saved;
  }

  async resolveViolation(
    violationId: string,
    organizationId: string,
    userId: string,
  ): Promise<any> {
    const violation = await this.violationRepository.findOne({
      where: { id: violationId, organization_id: organizationId },
    });
    if (!violation) {
      throw new NotFoundException('Violation not found');
    }
    violation.status = 'resolved';
    violation.resolved_at = new Date();
    violation.resolved_by_id = userId;
    const saved = await this.violationRepository.save(violation);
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
      enabled_policies: policies.filter((p) => p.is_enabled).length,
      by_status: policies.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: policies.reduce((acc, p) => {
        acc[p.policy_type] = (acc[p.policy_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_enforcement: policies.reduce((acc, p) => {
        acc[p.enforcement_level] = (acc[p.enforcement_level] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_violations: violations.length,
      total_policy_violations: policies.reduce(
        (s, p) => s + p.violation_count,
        0,
      ),
      total_waivers: policies.reduce((s, p) => s + p.waiver_count, 0),
      open_violations: violations.filter((v) => v.status === 'open').length,
      resolved_violations: violations.filter(
        (v) => v.status === 'resolved',
      ).length,
    };
  }

  private toResponse(policy: DataGovernancePolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      name: policy.name,
      description: policy.description,
      policy_type: policy.policy_type,
      status: policy.status,
      enforcement_level: policy.enforcement_level,
      rules: policy.rules,
      conditions: policy.conditions,
      actions: policy.actions,
      applicable_domains: policy.applicable_domains,
      applicable_roles: policy.applicable_roles,
      exemptions: policy.exemptions,
      owner_team: policy.owner_team,
      reviewer_team: policy.reviewer_team,
      violation_count: policy.violation_count,
      waiver_count: policy.waiver_count,
      last_reviewed_at: policy.last_reviewed_at,
      next_review_due: policy.next_review_due,
      is_enabled: policy.is_enabled,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
