import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ComplianceRequirement } from '../entities/compliance-requirement.entity';
import { CreateComplianceRequirementDto } from '../dto/create-requirement.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class ComplianceRequirementService {
  constructor(
    @InjectRepository(ComplianceRequirement)
    private readonly repo: Repository<ComplianceRequirement>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateComplianceRequirementDto,
  ): Promise<ComplianceRequirement> {
    const code = requireString(dto.code, 'code', { min: 1, max: 200 });
    const title = requireString(dto.title, 'title', { min: 1, max: 500 });

    const entity = this.repo.create({
      organization_id: organizationId,
      code,
      title,
      description: dto.description,
      regulation_type: dto.regulation_type,
      regulation_reference: dto.regulation_reference,
      compliance_criteria: dto.compliance_criteria || {},
      affected_processes: dto.affected_processes || [],
      evidence_requirements: dto.evidence_requirements || {},
      effective_date: dto.effective_date ? new Date(dto.effective_date) : null,
      review_due_date: dto.review_due_date ? new Date(dto.review_due_date) : null,
      owner_name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
    });

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.requirement_create',
      resource_type: 'compliance_requirement',
      resource_id: saved.id,
      metadata: { code: saved.code, title: saved.title },
    });

    await this.webhooks.dispatchEvent(organizationId, 'compliance.requirement_created', {
      requirement_id: saved.id,
      code: saved.code,
      title: saved.title,
    });

    return saved;
  }

  async findAll(organizationId: string, status?: string): Promise<ComplianceRequirement[]> {
    const qb = this.repo
      .createQueryBuilder('cr')
      .where('cr.organization_id = :orgId', { orgId: organizationId });

    if (status) {
      qb.andWhere('cr.status = :status', { status });
    }

    return qb.orderBy('cr.code', 'ASC').getMany();
  }

  async findOne(organizationId: string, id: string): Promise<ComplianceRequirement> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance requirement not found');
    }

    return entity;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateComplianceRequirementDto>,
  ): Promise<ComplianceRequirement> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance requirement not found');
    }

    if (dto.code) entity.code = dto.code;
    if (dto.title) entity.title = dto.title;
    if (dto.description) entity.description = dto.description;
    if (dto.regulation_type) entity.regulation_type = dto.regulation_type;
    if (dto.regulation_reference !== undefined) entity.regulation_reference = dto.regulation_reference;
    if (dto.compliance_criteria) entity.compliance_criteria = dto.compliance_criteria;
    if (dto.affected_processes) entity.affected_processes = dto.affected_processes;
    if (dto.evidence_requirements) entity.evidence_requirements = dto.evidence_requirements;
    if (dto.effective_date) entity.effective_date = new Date(dto.effective_date);
    if (dto.review_due_date) entity.review_due_date = new Date(dto.review_due_date);

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.requirement_update',
      resource_type: 'compliance_requirement',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance requirement not found');
    }

    await this.repo.remove(entity);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'compliance.requirement_delete',
      resource_type: 'compliance_requirement',
      resource_id: id,
    });
  }
}