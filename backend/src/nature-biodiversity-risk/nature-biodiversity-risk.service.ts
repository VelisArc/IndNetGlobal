import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { AuditService } from '../audit/audit.service';

import {
  NbrAssessment,
  LeapStep,
  AssessmentStatus,
  BiomeType,
  NbrBiodiversityMetric,
  NbrRiskRegister,
  Dependency,
  Impact,
  RiskMetric,
} from './entities';
import {
  CreateNbrAssessmentDto,
  UpdateNbrAssessmentDto,
  AddBiodiversityMetricDto,
  RiskRegisterDto,
  NbrAssessmentQueryDto,
  NbrSummaryDto,
} from './dto/nbr.dto';

export interface NbrAssessmentListResult {
  items: NbrAssessment[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class NatureBiodiversityRiskService {
  private readonly logger = new Logger(NatureBiodiversityRiskService.name);

  constructor(
    @InjectRepository(NbrAssessment)
    private readonly assessmentRepo: Repository<NbrAssessment>,
    @InjectRepository(NbrBiodiversityMetric)
    private readonly metricRepo: Repository<NbrBiodiversityMetric>,
    @InjectRepository(NbrRiskRegister)
    private readonly riskRepo: Repository<NbrRiskRegister>,
    private readonly auditService: AuditService,
  ) {}

  async createAssessment(organizationId: string, actorId: string, data: CreateNbrAssessmentDto) {
    const existing = await this.assessmentRepo.findOne({
      where: {
        organization_id: organizationId,
        assessment_reference: data.assessment_reference,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `Assessment reference ${data.assessment_reference} already exists`,
      );
    }

    const riskScore = this.computeNatureRiskScore(data.dependencies ?? [], data.impacts ?? []);
    const biodiversityScore = this.computeBiodiversityImpactScore(
      data.impacts ?? [],
      data.ecosystem_assets ?? [],
    );

    const assessment = this.assessmentRepo.create({
      organization_id: organizationId,
      assessment_reference: data.assessment_reference,
      leap_step: data.leap_step,
      status: AssessmentStatus.DRAFT,
      site_name: data.site_name,
      biome: data.biome,
      country_code: data.country_code,
      latitude: data.latitude,
      longitude: data.longitude,
      area_hectares: data.area_hectares,
      assessment_date: new Date(data.assessment_date),
      ecosystem_assets: data.ecosystem_assets ?? [],
      dependencies: data.dependencies ?? [],
      impacts: data.impacts ?? [],
      risk_metrics: data.risk_metrics ?? [],
      nature_risk_score: riskScore,
      biodiversity_impact_score: biodiversityScore,
      key_findings: data.key_findings,
      recommended_actions: data.recommended_actions ?? [],
    });

    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'nbr_assessment_created',
      resource_type: 'nbr_assessment',
      resource_id: saved.id,
      metadata: {
        assessment_reference: data.assessment_reference,
        leap_step: data.leap_step,
        biome: data.biome,
        nature_risk_score: riskScore,
      },
    });

    return saved;
  }

  async getAssessment(organizationId: string, assessmentId: string) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: organizationId },
      relations: ['metrics'],
    });
    if (!assessment) {
      throw new NotFoundException('Nature & biodiversity assessment not found');
    }
    return assessment;
  }

  async listAssessments(
    organizationId: string,
    query: NbrAssessmentQueryDto,
  ): Promise<NbrAssessmentListResult> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const skip = (page - 1) * limit;

    const where: any = { organization_id: organizationId };
    if (query.status) where.status = query.status;
    if (query.leap_step) where.leap_step = query.leap_step;
    if (query.biome) where.biome = query.biome;
    if (query.country_code) where.country_code = query.country_code;

    const [items, total] = await this.assessmentRepo.findAndCount({
      where,
      order: { assessment_date: 'DESC', created_at: 'DESC' },
      skip,
      take: limit,
    });

    return { items, total, page, limit };
  }

  async updateAssessment(
    organizationId: string,
    assessmentId: string,
    actorId: string,
    data: UpdateNbrAssessmentDto,
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }

    if (data.dependencies || data.impacts) {
      const dependencies = data.dependencies ?? assessment.dependencies;
      const impacts = data.impacts ?? assessment.impacts;
      assessment.nature_risk_score = this.computeNatureRiskScore(dependencies, impacts);
      assessment.biodiversity_impact_score = this.computeBiodiversityImpactScore(
        impacts,
        data.ecosystem_assets ?? assessment.ecosystem_assets,
      );
    }

    Object.assign(assessment, {
      ...data,
      assessment_date: data.assessment_date ? new Date(data.assessment_date) : assessment.assessment_date,
      updated_at: new Date(),
    });

    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'nbr_assessment_updated',
      resource_type: 'nbr_assessment',
      resource_id: saved.id,
      metadata: { fields: Object.keys(data) },
    });

    return saved;
  }

  async completeAssessment(organizationId: string, assessmentId: string, actorId: string) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }
    if (assessment.status !== AssessmentStatus.DRAFT && assessment.status !== AssessmentStatus.IN_PROGRESS) {
      throw new BadRequestException('Only draft or in-progress assessments can be completed');
    }
    assessment.status = AssessmentStatus.COMPLETED;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'nbr_assessment_completed',
      resource_type: 'nbr_assessment',
      resource_id: saved.id,
      metadata: { assessment_reference: saved.assessment_reference },
    });

    return saved;
  }

  async addBiodiversityMetric(
    organizationId: string,
    assessmentId: string,
    actorId: string,
    data: AddBiodiversityMetricDto,
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: organizationId },
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found');
    }

    const metric = this.metricRepo.create({
      organization_id: organizationId,
      assessment_id: assessmentId,
      metric_name: data.metric_name,
      value: data.value,
      unit: data.unit,
      metric_date: new Date(data.metric_date),
      source: data.source,
      metadata: data.metadata ?? {},
    });

    const saved = await this.metricRepo.save(metric);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'nbr_biodiversity_metric_added',
      resource_type: 'nbr_assessment',
      resource_id: assessmentId,
      metadata: { metric_name: data.metric_name, value: data.value, unit: data.unit },
    });

    return saved;
  }

  async listMetrics(organizationId: string, assessmentId: string) {
    return this.metricRepo.find({
      where: { assessment_id: assessmentId, organization_id: organizationId },
      order: { metric_date: 'DESC' },
    });
  }

  async createRiskRegisterEntry(
    organizationId: string,
    actorId: string,
    data: RiskRegisterDto,
  ) {
    const entry = this.riskRepo.create({
      organization_id: organizationId,
      risk_title: data.risk_title,
      description: data.description,
      biome: data.biome,
      risk_driver: data.risk_driver,
      risk_level: data.risk_level,
      status: 'open',
      affected_assets: data.affected_assets ?? [],
      mitigation_actions: data.mitigation_actions ?? [],
      inherent_score: data.inherent_score ?? 0,
      residual_score: data.residual_score ?? 0,
      review_date: data.review_date ? new Date(data.review_date) : null,
    });

    const saved = await this.riskRepo.save(entry);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'nbr_risk_register_created',
      resource_type: 'nbr_risk_register',
      resource_id: saved.id,
      metadata: { risk_title: data.risk_title, risk_level: data.risk_level },
    });

    return saved;
  }

  async listRiskRegister(
    organizationId: string,
    riskLevel?: string,
    status?: string,
  ) {
    const where: any = { organization_id: organizationId };
    if (riskLevel) where.risk_level = riskLevel;
    if (status) where.status = status;
    return this.riskRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async getSummary(organizationId: string): Promise<NbrSummaryDto> {
    const assessments = await this.assessmentRepo.find({
      where: { organization_id: organizationId },
    });

    const by_status: Record<string, number> = {};
    const by_leap_step: Record<string, number> = {};
    const by_biome: Record<string, number> = {};
    let riskSum = 0;
    let bioSum = 0;
    let highCriticalRisks = 0;

    for (const a of assessments) {
      by_status[a.status] = (by_status[a.status] || 0) + 1;
      by_leap_step[a.leap_step] = (by_leap_step[a.leap_step] || 0) + 1;
      by_biome[a.biome] = (by_biome[a.biome] || 0) + 1;
      riskSum += Number(a.nature_risk_score);
      bioSum += Number(a.biodiversity_impact_score);
      if (a.nature_risk_score >= 70 || a.biodiversity_impact_score >= 70) {
        highCriticalRisks++;
      }
    }

    const count = assessments.length;
    const risks = await this.riskRepo.find({
      where: { organization_id: organizationId },
    });
    for (const r of risks) {
      if (r.risk_level === 'high' || r.risk_level === 'critical') {
        highCriticalRisks++;
      }
    }

    return {
      total_assessments: count,
      by_status,
      by_leap_step,
      by_biome,
      average_nature_risk_score: count > 0 ? Math.round((riskSum / count) * 100) / 100 : 0,
      average_biodiversity_impact_score: count > 0 ? Math.round((bioSum / count) * 100) / 100 : 0,
      high_critical_risks: highCriticalRisks,
    };
  }

  private computeNatureRiskScore(dependencies: Dependency[], impacts: Impact[]): number {
    let score = 0;
    const weights: Record<'low' | 'medium' | 'high' | 'critical', number> = {
      low: 20,
      medium: 40,
      high: 70,
      critical: 100,
    };
    for (const d of dependencies) {
      score += weights[d.risk_level] * 0.5;
    }
    for (const i of impacts) {
      score += weights[i.severity] * 0.5;
    }
    const maxPossible = (dependencies.length + impacts.length) * 100;
    return maxPossible > 0 ? Math.round(Math.min((score / maxPossible) * 100, 100)) : 0;
  }

  private computeBiodiversityImpactScore(impacts: Impact[], assets: EcosystemAssetLike[]): number {
    let score = 0;
    const weights: Record<'low' | 'medium' | 'high' | 'critical', number> = {
      low: 20,
      medium: 40,
      high: 70,
      critical: 100,
    };
    for (const i of impacts) {
      const scopeMult = { local: 0.25, landscape: 0.5, regional: 0.75, global: 1 }[i.scope] ?? 0.5;
      score += weights[i.severity] * scopeMult;
    }
    for (const a of assets) {
      if (a.condition_trend === 'declining') score += 20;
    }
    return Math.round(Math.min(score, 100));
  }
}

interface EcosystemAssetLike {
  condition_trend: string;
}
