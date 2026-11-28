import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CarbonProjectEntity, ProjectType, ProjectStandard, ProjectStatus } from '../entities/carbon-project.entity';
import { VerificationEntity, VerificationType, VerificationStatus, VerificationStandard } from '../entities/verification.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface ProjectValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  score: number; // 0-100
}

@Injectable()
export class ProjectVerificationService {
  private readonly logger = new Logger(ProjectVerificationService.name);

  constructor(
    @InjectRepository(CarbonProjectEntity)
    private readonly projectRepo: Repository<CarbonProjectEntity>,
    @InjectRepository(VerificationEntity)
    private readonly verificationRepo: Repository<VerificationEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async validateProject(project: CarbonProjectEntity): Promise<ProjectValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let score = 100;

    // Required fields validation
    if (!project.name || project.name.trim().length < 3) {
      errors.push('Project name must be at least 3 characters');
      score -= 10;
    }

    if (!project.description || project.description.trim().length < 50) {
      warnings.push('Project description should be at least 50 characters');
      score -= 5;
    }

    if (!project.country) {
      errors.push('Country is required');
      score -= 15;
    }

    if (!project.coordinates?.latitude || !project.coordinates?.longitude) {
      warnings.push('Geographic coordinates are recommended');
      score -= 5;
    }

    // Methodology validation
    if (!project.methodology?.id) {
      errors.push('Methodology ID is required');
      score -= 15;
    }

    if (!project.methodology?.version) {
      warnings.push('Methodology version should be specified');
      score -= 3;
    }

    // Baseline validation
    if (!project.baseline?.scenario) {
      errors.push('Baseline scenario is required');
      score -= 10;
    }

    if (!project.baseline?.emissions_tco2e_per_year || project.baseline.emissions_tco2e_per_year <= 0) {
      errors.push('Baseline emissions must be greater than 0');
      score -= 15;
    }

    // Projected credits validation
    if (!project.projected_credits?.annual_tco2e || project.projected_credits.annual_tco2e <= 0) {
      errors.push('Projected annual credits must be greater than 0');
      score -= 15;
    }

    if (!project.projected_credits?.vintage_years || project.projected_credits.vintage_years.length === 0) {
      warnings.push('Vintage years should be specified');
      score -= 5;
    }

    // Dates validation
    if (project.start_date && project.end_date && project.start_date >= project.end_date) {
      errors.push('Start date must be before end date');
      score -= 10;
    }

    if (project.crediting_period_start && project.crediting_period_end && project.crediting_period_start >= project.crediting_period_end) {
      errors.push('Crediting period start must be before end');
      score -= 10;
    }

    // Co-benefits validation
    if (project.co_benefits?.sdg_targets && project.co_benefits.sdg_targets.length === 0) {
      warnings.push('At least one SDG target should be specified');
      score -= 3;
    }

    // Document validation
    if (project.documents && project.documents.length > 0) {
      const hasPDD = project.documents.some(d => d.type === 'pdd');
      if (!hasPDD) {
        warnings.push('Project Design Document (PDD) is recommended');
        score -= 5;
      }
    } else {
      warnings.push('No documents attached');
      score -= 10;
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      score: Math.max(0, score),
    };
  }

  async submitForValidation(projectId: string, userId: string): Promise<CarbonProjectEntity> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) throw new Error(`Project ${projectId} not found`);

    const validation = await this.validateProject(project);
    if (!validation.isValid) {
      throw new Error(`Project validation failed: ${validation.errors.join(', ')}`);
    }

    project.status = ProjectStatus.VALIDATION;
    await this.projectRepo.save(project);

    // Create validation verification record
    const verification = this.verificationRepo.create({
      project_id: projectId,
      type: VerificationType.VALIDATION,
      verification_body: '', // To be assigned
      standard: project.standard as any,
      status: VerificationStatus.SCHEDULED,
      period_start: project.crediting_period_start,
      period_end: project.crediting_period_end,
      scheduled_at: new Date(),
      scope: {
        ghg_assertion: 'full',
        monitoring_plan: 'full',
        data_management: 'full',
        internal_audit: true,
        site_visit_required: true,
      },
    });

    await this.verificationRepo.save(verification);

    this.eventEmitter.emit('carbon.project.submitted_for_validation', {
      projectId,
      projectName: project.name,
      standard: project.standard,
    });

    return project;
  }

  async assignVerificationBody(projectId: string, verificationBody: string, accreditation?: string): Promise<VerificationEntity> {
    const verification = await this.verificationRepo.findOne({
      where: { project_id: projectId, type: VerificationType.VALIDATION },
      order: { created_at: 'DESC' },
    });

    if (!verification) throw new Error(`Validation record not found for project ${projectId}`);

    verification.verification_body = verificationBody;
    verification.verification_body_accreditation = accreditation;
    verification.status = VerificationStatus.IN_PROGRESS;
    verification.started_at = new Date();

    return this.verificationRepo.save(verification);
  }

  async submitVerificationReport(
    verificationId: string,
    data: {
      findings: VerificationEntity['findings'];
      verifiedEmissions: VerificationEntity['verified_emissions'];
      documents: VerificationEntity['documents'];
    }
  ): Promise<VerificationEntity> {
    const verification = await this.verificationRepo.findOne({ where: { id: verificationId } });
    if (!verification) throw new Error(`Verification ${verificationId} not found`);

    verification.findings = data.findings;
    verification.verified_emissions = data.verifiedEmissions;
    verification.documents = data.documents;
    verification.status = VerificationStatus.SUBMITTED;
    verification.completed_at = new Date();

    return this.verificationRepo.save(verification);
  }

  async reviewVerification(
    verificationId: string,
    reviewerId: string,
    decision: 'approve' | 'reject' | 'request_clarification',
    notes?: string
  ): Promise<VerificationEntity> {
    const verification = await this.verificationRepo.findOne({ where: { id: verificationId } });
    if (!verification) throw new Error(`Verification ${verificationId} not found`);

    if (decision === 'approve') {
      verification.status = VerificationStatus.APPROVED;

      // If this is validation, update project status
      if (verification.type === VerificationType.VALIDATION) {
        const project = await this.projectRepo.findOne({ where: { id: verification.project_id } });
        if (project) {
          project.status = ProjectStatus.REGISTERED;
          await this.projectRepo.save(project);
        }
      }
    } else if (decision === 'reject') {
      verification.status = VerificationStatus.REJECTED;
    } else {
      verification.status = VerificationStatus.UNDER_REVIEW;
    }

    verification.notes = notes;
    await this.verificationRepo.save(verification);

    this.eventEmitter.emit('carbon.verification.reviewed', {
      verificationId,
      decision,
      reviewerId,
    });

    return verification;
  }

  async schedulePeriodicVerification(projectId: string, data: {
    periodStart: Date;
    periodEnd: Date;
    verificationBody: string;
    scheduledAt: Date;
  }): Promise<VerificationEntity> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) throw new Error(`Project ${projectId} not found`);

    const verification = this.verificationRepo.create({
      project_id: projectId,
      type: VerificationType.VERIFICATION,
      verification_body: data.verificationBody,
      standard: project.standard as any,
      status: VerificationStatus.SCHEDULED,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      scheduled_at: data.scheduledAt,
      scope: {
        ghg_assertion: 'periodic',
        monitoring_plan: 'periodic',
        data_management: 'periodic',
        internal_audit: true,
        site_visit_required: true,
      },
    });

    return this.verificationRepo.save(verification);
  }

  async getProjectVerifications(projectId: string): Promise<VerificationEntity[]> {
    return this.verificationRepo.find({
      where: { project_id: projectId },
      order: { created_at: 'DESC' },
    });
  }

  async getUpcomingVerifications(days = 30): Promise<VerificationEntity[]> {
    const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.verificationRepo.find({
      where: {
        status: VerificationStatus.SCHEDULED,
        scheduled_at: { $lte: until } as any,
      },
      relations: ['project'],
      order: { scheduled_at: 'ASC' },
    });
  }

  async getVerificationStats(organizationId: string): Promise<{
    total: number;
    byType: Record<VerificationType, number>;
    byStatus: Record<VerificationStatus, number>;
    byStandard: Record<VerificationStandard, number>;
    pendingReview: number;
    overdue: number;
  }> {
    const verifications = await this.verificationRepo
      .createQueryBuilder('v')
      .innerJoin('v.project', 'p')
      .where('p.organization_id = :orgId', { orgId: organizationId })
      .getMany();

    const byType: Record<VerificationType, number> = {} as any;
    const byStatus: Record<VerificationStatus, number> = {} as any;
    const byStandard: Record<VerificationStandard, number> = {} as any;

    let pendingReview = 0;
    let overdue = 0;
    const now = new Date();

    for (const v of verifications) {
      byType[v.type] = (byType[v.type] || 0) + 1;
      byStatus[v.status] = (byStatus[v.status] || 0) + 1;
      byStandard[v.standard] = (byStandard[v.standard] || 0) + 1;

      if (v.status === VerificationStatus.UNDER_REVIEW || v.status === VerificationStatus.SUBMITTED) {
        pendingReview++;
      }

      if (v.scheduled_at && v.scheduled_at < now && v.status === VerificationStatus.SCHEDULED) {
        overdue++;
      }
    }

    return {
      total: verifications.length,
      byType,
      byStatus,
      byStandard,
      pendingReview,
      overdue,
    };
  }
}