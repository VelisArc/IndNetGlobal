import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ComplianceViolation } from '../entities/compliance-violation.entity';
import { CreateComplianceViolationDto } from '../dto/create-violation.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class ComplianceViolationService {
  private readonly logger = new Logger(ComplianceViolationService.name);

  constructor(
    @InjectRepository(ComplianceViolation)
    private readonly repo: Repository<ComplianceViolation>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateComplianceViolationDto,
  ): Promise<ComplianceViolation> {
    const code = requireString(dto.code, 'code', { min: 1, max: 200 });
    const title = requireString(dto.title, 'title', { min: 1, max: 500 });

    const entity = this.repo.create({
      organization_id: organizationId,
      code,
      title,
      description: dto.description,
      severity: dto.severity || 'major',
      status: dto.status || 'open',
      detected_date: dto.detected_date ? new Date(dto.detected_date) : null,
      report_date: dto.report_date ? new Date(dto.report_date) : new Date(),
      reported_by_name: dto.reported_by_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
      affected_areas: dto.affected_areas || {},
      owner_name: dto.owner_name || '',
    });

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.violation_create',
      resource_type: 'compliance_violation',
      resource_id: saved.id,
      metadata: { code: saved.code, severity: saved.severity, status: saved.status },
    });

    await this.webhooks.dispatchEvent(organizationId, 'compliance.violation_created', {
      violation_id: saved.id,
      code: saved.code,
      severity: saved.severity,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; severity?: string } = {},
  ): Promise<ComplianceViolation[]> {
    const qb = this.repo
      .createQueryBuilder('cv')
      .where('cv.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('cv.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      qb.andWhere('cv.severity = :severity', { severity: filters.severity });
    }

    return qb.orderBy('cv.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<ComplianceViolation> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance violation not found');
    }

    return entity;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateComplianceViolationDto>,
  ): Promise<ComplianceViolation> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance violation not found');
    }

    if (dto.code) entity.code = dto.code;
    if (dto.title) entity.title = dto.title;
    if (dto.description) entity.description = dto.description;
    if (dto.severity) entity.severity = dto.severity;
    if (dto.status) entity.status = dto.status;
    if (dto.detected_date) entity.detected_date = new Date(dto.detected_date);
    if (dto.report_date) entity.report_date = new Date(dto.report_date);
    if (dto.reported_by_name) entity.reported_by_name = dto.reported_by_name;
    if (dto.affected_areas) entity.affected_areas = dto.affected_areas;
    if (dto.owner_name) entity.owner_name = dto.owner_name;
    if (dto.investigation_report !== undefined) entity.investigation_report = dto.investigation_report;
    if (dto.root_cause !== undefined) entity.root_cause = dto.root_cause;
    if (dto.corrective_action !== undefined) entity.corrective_action = dto.corrective_action;
    if (dto.resolution_date) entity.resolution_date = new Date(dto.resolution_date);

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.violation_update',
      resource_type: 'compliance_violation',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance violation not found');
    }

    await this.repo.remove(entity);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'compliance.violation_delete',
      resource_type: 'compliance_violation',
      resource_id: id,
    });
  }
}