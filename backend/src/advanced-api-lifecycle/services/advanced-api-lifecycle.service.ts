import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ApiLifecyclePolicy,
  ApiLifecycleVersion,
  ApiLifecycleStage,
  ApiLifecyclePolicyStatus,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class AdvancedApiLifecycleService {
  private readonly logger = new Logger(AdvancedApiLifecycleService.name);

  constructor(
    @InjectRepository(ApiLifecyclePolicy)
    private readonly policyRepository: Repository<ApiLifecyclePolicy>,
    @InjectRepository(ApiLifecycleVersion)
    private readonly versionRepository: Repository<ApiLifecycleVersion>,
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
      stage: dto.stage ?? ApiLifecycleStage.DESIGN,
      status: dto.status ?? ApiLifecyclePolicyStatus.ACTIVE,
      versions: dto.versions ?? [],
      consumer_count: 0,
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
    if (dto.stage) {
      qb.andWhere('p.stage = :stage', { stage: dto.stage });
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
      throw new NotFoundException('API lifecycle policy not found');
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
      throw new NotFoundException('API lifecycle policy not found');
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
      throw new NotFoundException('API lifecycle policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async getStats(organizationId: string): Promise<any> {
    const policies = await this.policyRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_policies: policies.length,
      by_stage: policies.reduce((acc, p) => {
        acc[p.stage] = (acc[p.stage] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: policies.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_consumers: policies.reduce((s, p) => s + p.consumer_count, 0),
    };
  }

  private toResponse(policy: ApiLifecyclePolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      name: policy.name,
      description: policy.description,
      api_id: policy.api_id,
      api_version: policy.api_version,
      stage: policy.stage,
      status: policy.status,
      deprecation_date: policy.deprecation_date,
      sunset_date: policy.sunset_date,
      versions: policy.versions,
      migration_guide: policy.migration_guide,
      notification_config: policy.notification_config,
      compliance_rules: policy.compliance_rules,
      consumer_count: policy.consumer_count,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
