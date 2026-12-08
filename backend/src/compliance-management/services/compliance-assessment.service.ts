import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ComplianceAssessment } from '../entities/compliance-assessment.entity';
import { ComplianceRequirement } from '../entities/compliance-requirement.entity';
import { CreateComplianceAssessmentDto } from '../dto/create-assessment.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { ComplianceRequirementService } from './compliance-requirement.service';

@Injectable()
export class ComplianceAssessmentService {
  private readonly logger = new Logger(ComplianceAssessmentService.name);

  constructor(
    @InjectRepository(ComplianceAssessment)
    private readonly repo: Repository<ComplianceAssessment>,
    @InjectRepository(ComplianceRequirement)
    private readonly requirementRepo: Repository<ComplianceRequirement>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly requirementService: ComplianceRequirementService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateComplianceAssessmentDto,
  ): Promise<ComplianceAssessment> {
    // Verify requirement exists
    const requirement = await this.requirementRepo.findOne({
      where: { id: dto.compliance_requirement_id, organization_id: organizationId },
    });

    if (!requirement) {
      throw new BadRequestException('Compliance requirement not found');
    }

    const entity = this.repo.create({
      organization_id: organizationId,
      compliance_requirement_id: dto.compliance_requirement_id,
      requirement_code: requirement.code,
      title: requirement.title,
      status: dto.status || 'not_started',
      risk_level: dto.risk_level || 'low',
      assessment_date: dto.assessment_date ? new Date(dto.assessment_date) : null,
      due_date: dto.due_date ? new Date(dto.due_date) : null,
      assessed_by_name: dto.assessed_by_name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email,
      findings: dto.findings || {},
      evidence_documents: dto.evidence_documents || [],
      conclusion: dto.conclusion || '',
      corrective_actions: dto.corrective_actions || {},
    });

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.assessment_create',
      resource_type: 'compliance_assessment',
      resource_id: saved.id,
      metadata: { requirement_code: saved.requirement_code, status: saved.status },
    });

    await this.webhooks.dispatchEvent(organizationId, 'compliance.assessment_created', {
      assessment_id: saved.id,
      requirement_code: saved.requirement_code,
      status: saved.status,
    });

    return saved;
  }

  async findAll(organizationId: string, status?: string): Promise<ComplianceAssessment[]> {
    const qb = this.repo
      .createQueryBuilder('ca')
      .where('ca.organization_id = :orgId', { orgId: organizationId });

    if (status) {
      qb.andWhere('ca.status = :status', { status });
    }

    return qb.orderBy('ca.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<ComplianceAssessment> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance assessment not found');
    }

    return entity;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateComplianceAssessmentDto>,
  ): Promise<ComplianceAssessment> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance assessment not found');
    }

    if (dto.status) entity.status = dto.status;
    if (dto.risk_level) entity.risk_level = dto.risk_level;
    if (dto.assessment_date) entity.assessment_date = new Date(dto.assessment_date);
    if (dto.due_date) entity.due_date = new Date(dto.due_date);
    if (dto.assessed_by_name) entity.assessed_by_name = dto.assessed_by_name;
    if (dto.findings) entity.findings = dto.findings;
    if (dto.evidence_documents) entity.evidence_documents = dto.evidence_documents;
    if (dto.conclusion !== undefined) entity.conclusion = dto.conclusion;
    if (dto.corrective_actions) entity.corrective_actions = dto.corrective_actions;

    const saved = await this.repo.save(entity);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'compliance.assessment_update',
      resource_type: 'compliance_assessment',
      resource_id: saved.id,
    });

    return saved;
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const entity = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!entity) {
      throw new NotFoundException('Compliance assessment not found');
    }

    await this.repo.remove(entity);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'compliance.assessment_delete',
      resource_type: 'compliance_assessment',
      resource_id: id,
    });
  }
}