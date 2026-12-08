import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CompliancePolicy,
  ComplianceControlAssessment,
  CompliancePolicyStatus,
  ComplianceControlStatus,
} from '../entities';
import {
  CreatePolicyDto,
  UpdatePolicyDto,
  ListPoliciesDto,
  PolicyResponseDto,
} from '../dto';

@Injectable()
export class ComplianceAutomationEngineService {
  private readonly logger = new Logger(ComplianceAutomationEngineService.name);

  constructor(
    @InjectRepository(CompliancePolicy)
    private readonly policyRepository: Repository<CompliancePolicy>,
    @InjectRepository(ComplianceControlAssessment)
    private readonly assessmentRepository: Repository<ComplianceControlAssessment>,
  ) {}

  async createPolicy(
    dto: CreatePolicyDto,
    organizationId: string,
    userId: string,
  ): Promise<PolicyResponseDto> {
    const controls = dto.controls ?? [];
    const compliant = controls.filter(
      (c: any) => c.status === ComplianceControlStatus.COMPLIANT,
    ).length;
    const nonCompliant = controls.filter(
      (c: any) => c.status === ComplianceControlStatus.NON_COMPLIANT,
    ).length;
    const partial = controls.filter(
      (c: any) => c.status === ComplianceControlStatus.PARTIAL,
    ).length;

    const policy = this.policyRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? CompliancePolicyStatus.DRAFT,
      controls,
      evidence_requirements: dto.evidence_requirements ?? {},
      remediation_steps: dto.remediation_steps ?? {},
      automation_config: dto.automation_config ?? {},
      owner_team: dto.owner_team ?? '',
      reviewer_team: dto.reviewer_team ?? '',
      control_count: controls.length,
      compliant_count: compliant,
      non_compliant_count: nonCompliant,
      partial_count: partial,
      compliance_score: controls.length
        ? Math.round((compliant / controls.length) * 10000) / 100
        : 0,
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
    if (dto.framework) {
      qb.andWhere('p.framework = :framework', { framework: dto.framework });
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
      throw new NotFoundException('Compliance policy not found');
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
      throw new NotFoundException('Compliance policy not found');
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
      throw new NotFoundException('Compliance policy not found');
    }
    await this.policyRepository.remove(policy);
  }

  async assessControl(
    policyId: string,
    organizationId: string,
    controlId: string,
    controlName: string,
    status: ComplianceControlStatus,
    evidence?: string,
    evidenceFiles?: any[],
    finding?: string,
    remediation?: string,
    automatedChecks?: any,
    assessedById?: string,
    nextAssessmentDue?: Date,
  ): Promise<any> {
    const policy = await this.policyRepository.findOne({
      where: { id: policyId, organization_id: organizationId },
    });
    if (!policy) {
      throw new NotFoundException('Compliance policy not found');
    }

    const assessment = this.assessmentRepository.create({
      organization_id: organizationId,
      policy_id: policyId,
      control_id: controlId,
      control_name: controlName,
      control_status: status,
      evidence,
      evidence_files: evidenceFiles ?? [],
      finding,
      remediation,
      automated_checks: automatedChecks ?? {},
      assessed_by_id: assessedById,
      assessed_at: new Date(),
      next_assessment_due: nextAssessmentDue,
    });
    const saved = await this.assessmentRepository.save(assessment);

    return {
      assessmentId: saved.id,
      control_id: controlId,
      control_status: status,
      assessed_at: saved.assessed_at,
    };
  }

  async getStats(organizationId: string): Promise<any> {
    const policies = await this.policyRepository.find({
      where: { organization_id: organizationId },
    });
    const assessments = await this.assessmentRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_policies: policies.length,
      active_policies: policies.filter(
        (p) => p.status === CompliancePolicyStatus.ACTIVE,
      ).length,
      by_framework: policies.reduce((acc, p) => {
        acc[p.framework] = (acc[p.framework] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_status: policies.reduce((acc, p) => {
        acc[p.status] = (acc[p.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      total_controls: policies.reduce((s, p) => s + p.control_count, 0),
      total_compliant: policies.reduce((s, p) => s + p.compliant_count, 0),
      total_non_compliant: policies.reduce(
        (s, p) => s + p.non_compliant_count,
        0,
      ),
      total_partial: policies.reduce((s, p) => s + p.partial_count, 0),
      avg_compliance_score:
        policies.length > 0
          ? Math.round(
              (policies.reduce((s, p) => s + Number(p.compliance_score || 0), 0) /
                policies.length) *
                100,
            ) / 100
          : 0,
      total_assessments: assessments.length,
      assessments_by_status: assessments.reduce((acc, a) => {
        acc[a.control_status] = (acc[a.control_status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  private toResponse(policy: CompliancePolicy): PolicyResponseDto {
    return {
      id: policy.id,
      organization_id: policy.organization_id,
      created_by_id: policy.created_by_id,
      name: policy.name,
      description: policy.description,
      framework: policy.framework,
      status: policy.status,
      controls: policy.controls,
      evidence_requirements: policy.evidence_requirements,
      remediation_steps: policy.remediation_steps,
      automation_config: policy.automation_config,
      owner_team: policy.owner_team,
      reviewer_team: policy.reviewer_team,
      control_count: policy.control_count,
      compliant_count: policy.compliant_count,
      non_compliant_count: policy.non_compliant_count,
      partial_count: policy.partial_count,
      compliance_score: policy.compliance_score,
      last_assessed_at: policy.last_assessed_at,
      created_at: policy.created_at,
      updated_at: policy.updated_at,
    };
  }
}
