import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SupplierRiskAssessment } from './entities/supplier-risk-assessment.entity';
import {
  SUPPLIER_RISK_LEVEL,
  SUPPLIER_RISK_CATEGORY,
  SupplierRiskCategory,
  SupplierRiskLevel,
} from './entities/supplier-risk-assessment.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class SupplierRiskIntelligenceService {
  private readonly logger = new Logger(SupplierRiskIntelligenceService.name);

  constructor(
    @InjectRepository(SupplierRiskAssessment)
    private readonly assessmentRepo: Repository<SupplierRiskAssessment>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listAssessments(orgId: string, filters: {
    riskLevel?: string;
    supplierId?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.assessmentRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.riskLevel) {
      qb.andWhere('a.overall_risk_level = :riskLevel', {
        riskLevel: filters.riskLevel,
      });
    }
    if (filters.supplierId) {
      qb.andWhere('a.supplier_id = :supplierId', {
        supplierId: filters.supplierId,
      });
    }
    const [assessments, total] = await qb
      .orderBy('a.assessment_date', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      assessments,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createAssessment(actor: any, body: {
    supplier_id: string;
    supplier_name: string;
    risk_factors?: any[];
    mitigations?: any[];
    financial_indicators?: Record<string, unknown>;
    compliance_indicators?: Record<string, unknown>;
    cybersecurity_indicators?: Record<string, unknown>;
    assessment_date?: string | null;
    next_review_date?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['supplier_id', 'supplier_name']);
    const supplierId = requireString(body.supplier_id, 'supplier_id', {
      min: 1,
      max: 200,
    });
    const supplierName = requireString(
      body.supplier_name,
      'supplier_name',
      { min: 1, max: 200 },
    );

    const existing = await this.assessmentRepo.findOne({
      where: { organization_id: orgId, supplier_id: supplierId },
    });
    if (existing) {
      throw new BadRequestException(
        'A risk assessment already exists for this supplier',
      );
    }

    const riskFactors = this.buildDefaultRiskFactors(body.risk_factors);
    const overallScore = this.computeOverallScore(riskFactors);
    const overallLevel = this.determineRiskLevel(overallScore);

    const saved = await this.assessmentRepo.save(
      this.assessmentRepo.create({
        organization_id: orgId,
        supplier_id: supplierId,
        supplier_name: supplierName,
        overall_risk_level: overallLevel,
        overall_risk_score: overallScore,
        risk_factors: riskFactors,
        mitigations: Array.isArray(body.mitigations) ? body.mitigations : [],
        financial_indicators: body.financial_indicators || {},
        compliance_indicators: body.compliance_indicators || {},
        cybersecurity_indicators: body.cybersecurity_indicators || {},
        assessment_date: body.assessment_date || null,
        next_review_date: body.next_review_date || null,
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supplier.risk_assess_create',
      resource_type: 'supplier_risk_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_id: supplierId,
        supplier_name: supplierName,
        overall_risk_score: overallScore,
        overall_risk_level: overallLevel,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'supplier.risk_assessment_created', {
      assessment_id: saved.id,
      supplier_id: supplierId,
      supplier_name: supplierName,
      overall_risk_score: overallScore,
      overall_risk_level: overallLevel,
    });

    return saved;
  }

  async getAssessment(orgId: string, id: string) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Risk assessment not found');
    return assessment;
  }

  async computeRiskScore(
    orgId: string,
    id: string,
    actor: any,
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Risk assessment not found');

    const riskFactors = assessment.risk_factors || [];
    const overallScore = this.computeOverallScore(riskFactors);
    const overallLevel = this.determineRiskLevel(overallScore);

    assessment.overall_risk_level = overallLevel;
    assessment.overall_risk_score = overallScore;
    assessment.risk_factors = riskFactors;
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supplier.risk_score_compute',
      resource_type: 'supplier_risk_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_id: saved.supplier_id,
        overall_risk_score: overallScore,
        overall_risk_level: overallLevel,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'supplier.risk_score_computed', {
      assessment_id: saved.id,
      supplier_id: saved.supplier_id,
      supplier_name: saved.supplier_name,
      overall_risk_score: overallScore,
      overall_risk_level: overallLevel,
    });

    return saved;
  }

  private buildDefaultRiskFactors(customFactors: any[] = []) {
    const defaultCategories: SupplierRiskCategory[] = [
      'financial',
      'operational',
      'compliance',
      'geopolitical',
      'cybersecurity',
      'esg',
      'concentration',
    ];

    const factors = defaultCategories.map((cat) => {
      const custom = customFactors.find((f) => f.category === cat);
      return {
        category: cat,
        score: custom?.score ?? Math.round(Math.random() * 100),
        weight: custom?.weight ?? this.getDefaultWeight(cat),
        description: custom?.description ?? '',
        evidence: custom?.evidence ?? [],
        trend: custom?.trend ?? 'stable',
        last_assessed: custom?.last_assessed ?? new Date().toISOString(),
      };
    });

    return factors;
  }

  private getDefaultWeight(category: SupplierRiskCategory): number {
    const weights: Record<SupplierRiskCategory, number> = {
      financial: 25,
      operational: 20,
      compliance: 15,
      geopolitical: 10,
      cybersecurity: 10,
      esg: 10,
      concentration: 10,
    };
    return weights[category];
  }

  private computeOverallScore(factors: any[]): number {
    if (!factors || factors.length === 0) return 0;
    const totalWeight = factors.reduce((acc, f) => acc + (f.weight || 0), 0);
    if (totalWeight === 0) return 0;
    const weightedSum = factors.reduce(
      (acc, f) => acc + (f.score || 0) * (f.weight || 0),
      0,
    );
    return round2(weightedSum / totalWeight);
  }

  private determineRiskLevel(score: number): SupplierRiskLevel {
    if (score >= 80) return 'critical';
    if (score >= 65) return 'high';
    if (score >= 45) return 'medium';
    if (score >= 25) return 'low';
    return 'minimal';
  }

  async addMitigation(
    orgId: string,
    assessmentId: string,
    actor: any,
    body: {
      action: string;
      owner: string;
      due_date: string;
      status?: 'open' | 'in_progress' | 'completed' | 'overdue';
      effectiveness?: number;
    },
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Risk assessment not found');

    requireFields(body, ['action', 'owner', 'due_date']);

    const mitigations = assessment.mitigations || [];
    const status = body.status
      ? requireEnum(body.status, 'status', ['open', 'in_progress', 'completed', 'overdue'] as const)
      : 'open';
    const newMitigation = {
      id: `mitigation-${Date.now()}`,
      action: requireString(body.action, 'action', { min: 1, max: 500 }),
      owner: requireString(body.owner, 'owner', { min: 1, max: 200 }),
      due_date: body.due_date,
      status,
      effectiveness: requireNumber(body.effectiveness, 'effectiveness') || 0,
      created_at: new Date().toISOString(),
    };
    mitigations.push(newMitigation);
    assessment.mitigations = mitigations;
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supplier.risk_mitigation_add',
      resource_type: 'supplier_risk_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_id: saved.supplier_id,
        mitigation_action: newMitigation.action,
      },
    });

    return newMitigation;
  }

  async getSummary(orgId: string) {
    const assessments = await this.assessmentRepo.find({
      where: { organization_id: orgId },
    });

    const byLevel: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let totalScore = 0;

    for (const a of assessments) {
      byLevel[a.overall_risk_level] = (byLevel[a.overall_risk_level] || 0) + 1;
      totalScore += a.overall_risk_score;
      for (const f of a.risk_factors || []) {
        byCategory[f.category] = (byCategory[f.category] || 0) + 1;
      }
    }

    return {
      total_assessments: assessments.length,
      average_risk_score: assessments.length > 0
        ? round2(totalScore / assessments.length)
        : 0,
      assessments_by_level: byLevel,
      risk_factors_by_category: byCategory,
      critical_count: byLevel['critical'] || 0,
      high_count: byLevel['high'] || 0,
    };
  }

  async getHighRiskSuppliers(orgId: string) {
    const assessments = await this.assessmentRepo.find({
      where: { organization_id: orgId },
    });

    const highRisk = assessments
      .filter(
        (a) =>
          a.overall_risk_level === 'critical' ||
          a.overall_risk_level === 'high',
      )
      .map((a) => ({
        assessment_id: a.id,
        supplier_id: a.supplier_id,
        supplier_name: a.supplier_name,
        risk_level: a.overall_risk_level,
        risk_score: a.overall_risk_score,
        top_risk_factors: (a.risk_factors || [])
          .sort((x: any, y: any) => (y.score || 0) - (x.score || 0))
          .slice(0, 3)
          .map((f: any) => ({
            category: f.category,
            score: f.score,
            trend: f.trend,
          })),
        next_review_date: a.next_review_date,
        last_assessed: a.assessment_date,
      }))
      .sort((x, y) => y.risk_score - x.risk_score);

    return {
      high_risk_suppliers: highRisk,
      total_high_risk: highRisk.length,
      generated_at: new Date().toISOString(),
    };
  }

  async scheduleReview(
    orgId: string,
    assessmentId: string,
    actor: any,
    body: { next_review_date: string },
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Risk assessment not found');

    assessment.next_review_date = body.next_review_date;
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supplier.risk_review_schedule',
      resource_type: 'supplier_risk_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_id: saved.supplier_id,
        next_review_date: saved.next_review_date,
      },
    });

    return saved;
  }

  async archiveAssessment(
    orgId: string,
    assessmentId: string,
    actor: any,
  ) {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Risk assessment not found');

    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supplier.risk_assess_archive',
      resource_type: 'supplier_risk_assessment',
      resource_id: saved.id,
      metadata: { supplier_id: saved.supplier_id },
    });

    return saved;
  }
}
