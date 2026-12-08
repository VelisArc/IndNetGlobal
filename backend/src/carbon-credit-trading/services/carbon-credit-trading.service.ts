import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CarbonProject,
  CarbonCredit,
  CarbonProjectStatus,
  CarbonStandard,
} from '../entities';
import {
  CreateProjectDto,
  UpdateProjectDto,
  ListProjectsDto,
  ProjectResponseDto,
} from '../dto';

@Injectable()
export class CarbonCreditTradingService {
  private readonly logger = new Logger(CarbonCreditTradingService.name);

  constructor(
    @InjectRepository(CarbonProject)
    private readonly projectRepository: Repository<CarbonProject>,
    @InjectRepository(CarbonCredit)
    private readonly creditRepository: Repository<CarbonCredit>,
  ) {}

  async createProject(
    dto: CreateProjectDto,
    organizationId: string,
    userId: string,
  ): Promise<ProjectResponseDto> {
    const project = this.projectRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? CarbonProjectStatus.DRAFT,
      total_credits_issued: 0,
      total_credits_retired: 0,
      total_credits_available: 0,
      methodology: dto.methodology ?? {},
      baseline_scenario: dto.baseline_scenario ?? {},
      verification_reports: dto.verification_reports ?? [],
      monitoring_reports: dto.monitoring_reports ?? [],
      stakeholders: dto.stakeholders ?? {},
      risk_assessment: dto.risk_assessment ?? {},
      price_per_credit_usd: dto.price_per_credit_usd ?? 0,
    });
    const saved = await this.projectRepository.save(project);
    return this.toResponse(saved);
  }

  async listProjects(
    dto: ListProjectsDto,
    organizationId: string,
  ): Promise<{ data: ProjectResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.projectRepository
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(p.name ILIKE :search OR p.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.project_type) {
      qb.andWhere('p.project_type = :type', { type: dto.project_type });
    }
    if (dto.status) {
      qb.andWhere('p.status = :status', { status: dto.status });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getProject(
    id: string,
    organizationId: string,
  ): Promise<ProjectResponseDto> {
    const project = await this.projectRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!project) {
      throw new NotFoundException('Carbon project not found');
    }
    return this.toResponse(project);
  }

  async updateProject(
    id: string,
    dto: UpdateProjectDto,
    organizationId: string,
  ): Promise<ProjectResponseDto> {
    const project = await this.projectRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!project) {
      throw new NotFoundException('Carbon project not found');
    }
    Object.assign(project, dto);
    const saved = await this.projectRepository.save(project);
    return this.toResponse(saved);
  }

  async deleteProject(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!project) {
      throw new NotFoundException('Carbon project not found');
    }
    await this.projectRepository.remove(project);
  }

  async issueCredits(
    projectId: string,
    organizationId: string,
    quantity: number,
    vintageYear: number,
    serialNumberPrefix?: string,
  ): Promise<any> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organization_id: organizationId },
    });
    if (!project) {
      throw new NotFoundException('Carbon project not found');
    }
    if (project.status !== CarbonProjectStatus.VERIFIED) {
      throw new BadRequestException(
        'Only verified projects can issue credits',
      );
    }

    const serialNumber = `${serialNumberPrefix || project.id}-${vintageYear}-${Date.now()}`;
    const credit = this.creditRepository.create({
      organization_id: organizationId,
      project_id: projectId,
      credit_serial_number: serialNumber,
      quantity,
      vintage_year: vintageYear,
      status: 'available',
      metadata: {},
    });
    const saved = await this.creditRepository.save(credit);

    await this.projectRepository.increment(
      { id: projectId },
      'total_credits_issued',
      quantity,
    );
    await this.projectRepository.increment(
      { id: projectId },
      'total_credits_available',
      quantity,
    );

    return { creditId: saved.id, serial_number: saved.credit_serial_number, quantity, vintage_year: vintageYear };
  }

  async retireCredits(
    projectId: string,
    organizationId: string,
    quantity: number,
    retiredBy: string,
    reason: string,
  ): Promise<any> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId, organization_id: organizationId },
    });
    if (!project) {
      throw new NotFoundException('Carbon project not found');
    }

    const availableCredits = await this.creditRepository.find({
      where: { project_id: projectId, status: 'available' },
      order: { created_at: 'ASC' },
    });

    let remaining = quantity;
    for (const credit of availableCredits) {
      if (remaining <= 0) break;
      const toRetire = Math.min(credit.quantity, remaining);
      credit.quantity -= toRetire;
      if (credit.quantity <= 0) {
        credit.status = 'retired';
        credit.retirement_date = new Date();
        credit.retired_by = retiredBy;
        credit.retirement_reason = reason;
      }
      remaining -= toRetire;
      await this.creditRepository.save(credit);
    }

    if (remaining > 0) {
      throw new BadRequestException('Insufficient available credits');
    }

    await this.projectRepository.increment(
      { id: projectId },
      'total_credits_retired',
      quantity,
    );
    await this.projectRepository.decrement(
      { id: projectId },
      'total_credits_available',
      quantity,
    );

    return {
      project_id: projectId,
      retired_quantity: quantity,
      retired_by: retiredBy,
      reason,
      retired_at: new Date(),
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const projects = await this.projectRepository.find({
      where: { organization_id: organizationId },
    });
    const credits = await this.creditRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_projects: projects.length,
      by_status: projects.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_type: projects.reduce((acc, p) => {
        acc[p.project_type] = (acc[p.project_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_credits_issued: projects.reduce(
        (s, p) => s + Number(p.total_credits_issued || 0),
        0,
      ),
      total_credits_retired: projects.reduce(
        (s, p) => s + Number(p.total_credits_retired || 0),
        0,
      ),
      total_credits_available: projects.reduce(
        (s, p) => s + Number(p.total_credits_available || 0),
        0,
      ),
      total_estimated_reduction: projects.reduce(
        (s, p) => s + Number(p.estimated_annual_reduction || 0),
        0,
      ),
      total_credits: credits.length,
      available_credits: credits.filter((c) => c.status === 'available').length,
    };
  }

  private toResponse(project: CarbonProject): ProjectResponseDto {
    return {
      id: project.id,
      organization_id: project.organization_id,
      created_by_id: project.created_by_id,
      name: project.name,
      description: project.description,
      project_type: project.project_type,
      status: project.status,
      carbon_standard: project.carbon_standard,
      project_location: project.project_location,
      country: project.country,
      start_date: project.start_date,
      end_date: project.end_date,
      estimated_annual_reduction: project.estimated_annual_reduction,
      total_credits_issued: project.total_credits_issued,
      total_credits_retired: project.total_credits_retired,
      total_credits_available: project.total_credits_available,
      methodology: project.methodology,
      baseline_scenario: project.baseline_scenario,
      verification_reports: project.verification_reports,
      monitoring_reports: project.monitoring_reports,
      registry_id: project.registry_id,
      stakeholders: project.stakeholders,
      risk_assessment: project.risk_assessment,
      price_per_credit_usd: project.price_per_credit_usd,
      created_at: project.created_at,
      updated_at: project.updated_at,
    };
  }
}
