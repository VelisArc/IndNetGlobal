import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SupplyChainRiskAssessment,
  RiskMitigationAction,
  RiskLevel,
  AssessmentStatus,
  RiskTrend,
} from '../entities';
import {
  CreateAssessmentDto,
  UpdateAssessmentDto,
  ListAssessmentsDto,
  AssessmentResponseDto,
} from '../dto';

@Injectable()
export class SupplyChainRiskModelingService {
  private readonly logger = new Logger(SupplyChainRiskModelingService.name);

  constructor(
    @InjectRepository(SupplyChainRiskAssessment)
    private readonly assessmentRepository: Repository<SupplyChainRiskAssessment>,
    @InjectRepository(RiskMitigationAction)
    private readonly actionRepository: Repository<RiskMitigationAction>,
  ) {}

  async createAssessment(
    dto: CreateAssessmentDto,
    organizationId: string,
    userId: string,
  ): Promise<AssessmentResponseDto> {
    const overallScore = Math.round(
      ((dto.probability_score ?? 0) * (dto.impact_score ?? 0)) / 100,
    );
    const actionItems = dto.action_items ?? [];

    const assessment = this.assessmentRepository.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: userId,
      status: dto.status ?? AssessmentStatus.DRAFT,
      risk_level: dto.risk_level ?? RiskLevel.MEDIUM,
      risk_factors: dto.risk_factors ?? {},
      risk_metrics: dto.risk_metrics ?? {},
      risk_indicators: dto.risk_indicators ?? [],
      mitigation_strategies: dto.mitigation_strategies ?? {},
      action_items: actionItems,
      probability_score: dto.probability_score ?? 0,
      impact_score: dto.impact_score ?? 0,
      overall_risk_score: overallScore,
      risk_trend: dto.risk_trend ?? RiskTrend.STABLE,
      owner_team: dto.owner_team ?? '',
      reviewer_team: dto.reviewer_team ?? '',
      dependencies: dto.dependencies ?? [],
      review_frequency_days: dto.review_frequency_days ?? 30,
    });
    const saved = await this.assessmentRepository.save(assessment);
    return this.toResponse(saved);
  }

  async listAssessments(
    dto: ListAssessmentsDto,
    organizationId: string,
  ): Promise<{ data: AssessmentResponseDto[]; total: number }> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.assessmentRepository
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (dto.search) {
      qb.andWhere('(a.assessment_name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${dto.search}%`,
      });
    }
    if (dto.risk_type) {
      qb.andWhere('a.risk_type = :type', { type: dto.risk_type });
    }
    if (dto.risk_level) {
      qb.andWhere('a.risk_level = :level', { level: dto.risk_level });
    }
    if (dto.status) {
      qb.andWhere('a.status = :status', { status: dto.status });
    }

    qb.orderBy('a.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { data: items.map((i) => this.toResponse(i)), total };
  }

  async getAssessment(
    id: string,
    organizationId: string,
  ): Promise<AssessmentResponseDto> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Risk assessment not found');
    }
    return this.toResponse(assessment);
  }

  async updateAssessment(
    id: string,
    dto: UpdateAssessmentDto,
    organizationId: string,
  ): Promise<AssessmentResponseDto> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Risk assessment not found');
    }
    Object.assign(assessment, dto);
    const saved = await this.assessmentRepository.save(assessment);
    return this.toResponse(saved);
  }

  async deleteAssessment(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Risk assessment not found');
    }
    await this.assessmentRepository.remove(assessment);
  }

  /** Narrow a free-form trend label to the RiskTrend enum used by the entity. */
  private normalizeRiskTrend(trend: RiskTrend | string): RiskTrend {
    return (Object.values(RiskTrend) as string[]).includes(trend)
      ? (trend as RiskTrend)
      : RiskTrend.STABLE;
  }

  async createMitigationAction(
    assessmentId: string,
    organizationId: string,
    actionTitle: string,
    description: string,
    priority: number,
    assignedTo: string,
    dueDate: Date,
    estimatedCost: number,
  ): Promise<any> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id: assessmentId, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Risk assessment not found');
    }

    const action = this.actionRepository.create({
      organization_id: organizationId,
      assessment_id: assessmentId,
      action_title: actionTitle,
      description,
      status: 'pending',
      priority,
      assigned_to: assignedTo,
      due_date: dueDate,
      estimated_cost: estimatedCost,
      metadata: {},
    });
    const saved = await this.actionRepository.save(action);
    return saved;
  }

  async updateRiskLevel(
    id: string,
    organizationId: string,
    riskLevel: RiskLevel,
    riskTrend?: RiskTrend | string,
  ): Promise<AssessmentResponseDto> {
    const assessment = await this.assessmentRepository.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Risk assessment not found');
    }
    assessment.risk_level = riskLevel;
    if (riskTrend) {
      assessment.risk_trend = this.normalizeRiskTrend(riskTrend);
    }
    const saved = await this.assessmentRepository.save(assessment);
    return this.toResponse(saved);
  }

  async getStats(organizationId: string): Promise<any> {
    const assessments = await this.assessmentRepository.find({
      where: { organization_id: organizationId },
    });
    const actions = await this.actionRepository.find({
      where: { organization_id: organizationId },
    });
    return {
      total_assessments: assessments.length,
      by_status: assessments.reduce((acc, a) => {
        acc[a.status] = (acc[a.status] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_risk_type: assessments.reduce((acc, a) => {
        acc[a.risk_type] = (acc[a.risk_type] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      by_risk_level: assessments.reduce((acc, a) => {
        acc[a.risk_level] = (acc[a.risk_level] ?? 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      critical_assessments: assessments.filter(
        (a) => a.risk_level === RiskLevel.CRITICAL,
      ).length,
      high_assessments: assessments.filter(
        (a) => a.risk_level === RiskLevel.HIGH,
      ).length,
      total_actions: actions.length,
      pending_actions: actions.filter((a) => a.status === 'pending').length,
      completed_actions: actions.filter((a) => a.status === 'completed').length,
      avg_risk_score:
        assessments.length > 0
          ? Math.round(
              (assessments.reduce((s, a) => s + Number(a.overall_risk_score || 0), 0) /
                assessments.length) *
                100,
            ) / 100
          : 0,
    };
  }

  private toResponse(
    assessment: SupplyChainRiskAssessment,
  ): AssessmentResponseDto {
    return {
      id: assessment.id,
      organization_id: assessment.organization_id,
      created_by_id: assessment.created_by_id,
      assessment_name: assessment.assessment_name,
      description: assessment.description,
      risk_type: assessment.risk_type,
      risk_level: assessment.risk_level,
      status: assessment.status,
      entity_name: assessment.entity_name,
      entity_type: assessment.entity_type,
      entity_location: assessment.entity_location,
      risk_factors: assessment.risk_factors,
      risk_metrics: assessment.risk_metrics,
      risk_indicators: assessment.risk_indicators,
      mitigation_strategies: assessment.mitigation_strategies,
      action_items: assessment.action_items,
      probability_score: assessment.probability_score,
      impact_score: assessment.impact_score,
      overall_risk_score: assessment.overall_risk_score,
      risk_trend: assessment.risk_trend,
      owner_team: assessment.owner_team,
      reviewer_team: assessment.reviewer_team,
      dependencies: assessment.dependencies,
      assessed_at: assessment.assessed_at,
      next_review_due: assessment.next_review_due,
      review_frequency_days: assessment.review_frequency_days,
      created_at: assessment.created_at,
      updated_at: assessment.updated_at,
    };
  }
}
