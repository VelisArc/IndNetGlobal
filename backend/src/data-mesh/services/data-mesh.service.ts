import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DataDomain,
  DataDomainContract,
  DataDomainStatus,
} from '../entities';
import {
  CreateDomainDto,
  UpdateDomainDto,
  ListDomainsDto,
  DomainResponseDto,
} from '../dto';

@Injectable()
export class DataMeshService {
  private readonly logger = new Logger(DataMeshService.name);

  constructor(
    @InjectRepository(DataDomain)
    private readonly domainRepository: Repository<DataDomain>,
    @InjectRepository(DataDomainContract)
    private readonly contractRepository: Repository<DataDomainContract>,
  ) {}

  async createDomain(
    dto: CreateDomainDto,
    organizationId: string,
    userId: string,
  ): Promise<DomainResponseDto> {
    const domain = this.domainRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? DataDomainStatus.ACTIVE,
      data_products: dto.data_products ?? [],
      data_contracts: dto.data_contracts ?? {},
      schema_registry: dto.schema_registry ?? {},
      governance_policies: dto.governance_policies ?? {},
      tags: dto.tags ?? [],
      owners: dto.owners ?? [],
      consumers: dto.consumers ?? [],
      dataset_count: 0,
      pipeline_count: 0,
      quality_score: dto.quality_score ?? 0,
    });
    const saved = await this.domainRepository.save(domain);
    return this.toResponse(saved);
  }

  async listDomains(
    dto: ListDomainsDto,
    organizationId: string,
  ): Promise<{ data: DomainResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.domainRepository
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(d.name ILIKE :search OR d.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.domain_type) {
      qb.andWhere('d.domain_type = :type', { type: dto.domain_type });
    }
    if (dto.status) {
      qb.andWhere('d.status = :status', { status: dto.status });
    }

    qb.orderBy('d.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getDomain(
    id: string,
    organizationId: string,
  ): Promise<DomainResponseDto> {
    const domain = await this.domainRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!domain) {
      throw new NotFoundException('Data domain not found');
    }
    return this.toResponse(domain);
  }

  async updateDomain(
    id: string,
    dto: UpdateDomainDto,
    organizationId: string,
  ): Promise<DomainResponseDto> {
    const domain = await this.domainRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!domain) {
      throw new NotFoundException('Data domain not found');
    }
    Object.assign(domain, dto);
    const saved = await this.domainRepository.save(domain);
    return this.toResponse(saved);
  }

  async deleteDomain(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const domain = await this.domainRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!domain) {
      throw new NotFoundException('Data domain not found');
    }
    await this.domainRepository.remove(domain);
  }

  async createContract(
    domainId: string,
    organizationId: string,
    name: string,
    version: string,
    schema: any,
    sla: any,
    consumers: string[],
    qualityRules: any,
    effectiveFrom?: Date,
    effectiveTo?: Date,
  ): Promise<any> {
    const domain = await this.domainRepository.findOne({
      where: { id: domainId, organization_id: organizationId },
    });
    if (!domain) {
      throw new NotFoundException('Data domain not found');
    }

    const contract = this.contractRepository.create({
      organization_id: organizationId,
      domain_id: domainId,
      name,
      version,
      schema,
      sla,
      consumers,
      quality_rules: qualityRules,
      is_active: true,
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
    });
    const saved = await this.contractRepository.save(contract);
    return saved;
  }

  async getStats(organizationId: string): Promise<any> {
    const domains = await this.domainRepository.find({
      where: { organization_id: organizationId },
    });
    const contracts = await this.contractRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_domains: domains.length,
      active_domains: domains.filter(
        (d) => d.status === DataDomainStatus.ACTIVE,
      ).length,
      by_type: domains.reduce((acc, d) => {
        acc[d.domain_type] = (acc[d.domain_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: domains.reduce((acc, d) => {
        acc[d.status] = (acc[d.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_datasets: domains.reduce((s, d) => s + d.dataset_count, 0),
      total_pipelines: domains.reduce((s, d) => s + d.pipeline_count, 0),
      total_data_products: domains.reduce(
        (s, d) => s + d.data_products.length,
        0,
      ),
      total_contracts: contracts.length,
      active_contracts: contracts.filter((c) => c.is_active).length,
      avg_quality_score:
        domains.length > 0
          ? Math.round(
              (domains.reduce((s, d) => s + Number(d.quality_score || 0), 0) /
                domains.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(domain: DataDomain): DomainResponseDto {
    return {
      id: domain.id,
      organization_id: domain.organization_id,
      created_by_id: domain.created_by_id,
      name: domain.name,
      description: domain.description,
      domain_type: domain.domain_type,
      status: domain.status,
      data_products: domain.data_products,
      data_contracts: domain.data_contracts,
      schema_registry: domain.schema_registry,
      governance_policies: domain.governance_policies,
      tags: domain.tags,
      owners: domain.owners,
      consumers: domain.consumers,
      dataset_count: domain.dataset_count,
      pipeline_count: domain.pipeline_count,
      quality_score: domain.quality_score,
      catalog_url: domain.catalog_url,
      documentation_url: domain.documentation_url,
      created_at: domain.created_at,
      updated_at: domain.updated_at,
    };
  }
}
