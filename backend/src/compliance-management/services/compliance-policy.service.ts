import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompliancePolicy } from '../entities/compliance-policy.entity';
import { CreateCompliancePolicyDto } from '../dto/create-policy.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class CompliancePolicyService {
  private readonly logger = new Logger(CompliancePolicyService.name);

  constructor(
    @InjectRepository(CompliancePolicy)
    private readonly repo: Repository<CompliancePolicy>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateCompliancePolicyDto,
  ): Promise<CompliancePolicy> {
    const code = requireString(dto.code, 'code', { min: 1, max: 200 });
    const title = requireString(dto.title, 'title', { min: 1, max: 500 });

    const entity = this.repo.create({
      organization_id: organizationId,
      code,
      title,
      content: dto.content,
      category: dto.category,
      status: dto.status || 'draft',
      effective_date: dto.effective_date ? new Date(dto.effective_date) : null,
      review_due_date: dto.review_due_date ? new Date(dto.review_due_date) : null,
      next_review_date: dto.review_due_date ? new Date(dto.review_due_date) : null,
      version: dto.version || '1.0',
      owner_name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
      approval_workflow: dto.approval_workflow || {},
    });

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.policy_create',
      resource_type: 'compliance_policy',
      resource_id: saved.id,
      metadata: { code: saved.code, title: saved.title, version: saved.version },
    });

    await this.webhooks.dispatchEvent(organizationId, 'compliance.policy_created', {
      policy_id: saved.id,
      code: saved.code,
      title: saved.title,
    });

    return saved;
  }

  async findAll(organizationId: string, category?: string): Promise<CompliancePolicy[]> {
    const qb = this.repo
      .createQueryBuilder('cp')
      .where('cp.organization_id = :orgId', { orgId: organizationId });

    if (category) {
      qb.andWhere('cp.category = :category', { category });
    }

    return qb.orderBy('cp.code', 'ASC').addOrderBy('cp.version', 'DESC').getMany();
  }

  async findOne(organizationId: string, id: string): Promise<CompliancePolicy> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance policy not found');
    }

    return entity;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateCompliancePolicyDto>,
  ): Promise<CompliancePolicy> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance policy not found');
    }

    if (dto.code) entity.code = dto.code;
    if (dto.title) entity.title = dto.title;
    if (dto.content) entity.content = dto.content;
    if (dto.category) entity.category = dto.category;
    if (dto.status) entity.status = dto.status;
    if (dto.effective_date) entity.effective_date = new Date(dto.effective_date);
    if (dto.review_due_date) {
      entity.review_due_date = new Date(dto.review_due_date);
      entity.next_review_date = new Date(dto.review_due_date);
    }
    if (dto.version) entity.version = dto.version;
    if (dto.approval_workflow) entity.approval_workflow = dto.approval_workflow;

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.policy_update',
      resource_type: 'compliance_policy',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance policy not found');
    }

    await this.repo.remove(entity);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'compliance.policy_delete',
      resource_type: 'compliance_policy',
      resource_id: id,
    });
  }
}