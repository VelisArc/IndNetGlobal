import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';
import {
  Supplier,
  SupplierTier,
  SupplierStatus,
  SupplierCategory,
  SupplierCreateRequest,
  SupplierUpdateRequest,
  SupplierSearchRequest,
} from './entities/supplier.entity';
import {
  SupplierScorecard,
  ScorecardType,
  ScorecardStatus,
  MetricCategory,
  ScorecardCreateRequest,
} from './entities/scorecard.entity';
import {
  SupplierContract,
  ContractType,
  ContractStatus,
  ContractCurrency,
  ContractCreateRequest,
  ContractRenewalRequest,
} from './entities/contract.entity';
import {
  SupplierRisk,
  RiskCategory,
  RiskSeverity,
  RiskStatus,
  RiskLikelihood,
  RiskImpact,
  RiskCreateRequest,
} from './entities/risk.entity';
import {
  SupplierQualification,
  QualificationType,
  QualificationStatus,
  QualificationResult,
  QualificationCreateRequest,
  QualificationAssessmentRequest,
} from './entities/qualification.entity';
import {
  SupplierOnboarding,
  OnboardingStage,
  OnboardingTaskStatus,
  OnboardingTaskType,
  OnboardingCreateRequest,
  OnboardingTaskUpdateRequest,
  OnboardingStageTransitionRequest,
} from './entities/onboarding.entity';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { DocumentService } from '../document/document.service';
import { NotificationService } from '../notifications/services/notification.service';

@Injectable()
export class SrmService {
  private readonly logger = new Logger(SrmService.name);

  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(SupplierScorecard)
    private readonly scorecardRepo: Repository<SupplierScorecard>,
    @InjectRepository(SupplierContract)
    private readonly contractRepo: Repository<SupplierContract>,
    @InjectRepository(SupplierRisk)
    private readonly riskRepo: Repository<SupplierRisk>,
    @InjectRepository(SupplierQualification)
    private readonly qualificationRepo: Repository<SupplierQualification>,
    @InjectRepository(SupplierOnboarding)
    private readonly onboardingRepo: Repository<SupplierOnboarding>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
    private readonly documentService: DocumentService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Supplier Management
  // ============================================================

  async createSupplier(request: SupplierCreateRequest): Promise<Supplier> {
    // Validate supplier org if provided
    if (request.supplier_org_id) {
      const org = await this.orgRepo.findOne({ where: { id: request.supplier_org_id } });
      if (!org) throw new BadRequestException('Supplier organization not found');
    }

    // Generate code if not provided
    const code = request.code || await this.generateSupplierCode(request.organization_id);

    const supplier = this.supplierRepo.create({
      ...request,
      code,
      tier: request.tier || SupplierTier.NEW,
      status: request.status || SupplierStatus.ACTIVE,
      currency: request.currency || 'USD',
      billing_currency: request.billing_currency || 'USD',
      compliance: request.compliance || {},
      diversity: request.diversity || {},
      tags: request.tags || [],
    });

    const saved = await this.supplierRepo.save(supplier);

    // Create default onboarding if new supplier
    if (request.tier === SupplierTier.NEW || !request.tier) {
      await this.createOnboarding({
        organization_id: request.organization_id,
        supplier_id: saved.id,
        target_go_live_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });
    }

    return saved;
  }

  private async generateSupplierCode(organizationId: string): Promise<string> {
    const count = await this.supplierRepo.count({ where: { organization_id: organizationId } });
    return `SUP-${String(count + 1).padStart(6, '0')}`;
  }

  async getSupplier(organizationId: string, supplierId: string): Promise<Supplier> {
    const supplier = await this.supplierRepo.findOne({
      where: { id: supplierId, organization_id: organizationId },
      relations: ['scorecards', 'contracts', 'risks', 'qualifications', 'onboarding'],
    });
    if (!supplier) throw new NotFoundException('Supplier not found');
    return supplier;
  }

  async updateSupplier(organizationId: string, supplierId: string, data: SupplierUpdateRequest): Promise<Supplier> {
    const supplier = await this.getSupplier(organizationId, supplierId);

    const allowedFields = [
      'name', 'description', 'category', 'tier', 'status',
      'primary_contact_name', 'primary_contact_email', 'primary_contact_phone', 'primary_contact_title',
      'address', 'city', 'state', 'country', 'postal_code',
      'tax_id', 'registration_number', 'duns_number', 'founded_year',
      'employee_count', 'annual_revenue', 'currency', 'capabilities',
      'certifications', 'compliance', 'diversity', 'esg_data',
      'payment_terms', 'credit_limit', 'billing_currency', 'bank_details',
      'relationship_manager_id', 'contract_manager_id', 'notes', 'tags',
    ];

    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        (supplier as any)[key] = data[key];
      }
    }

    // Keep the tier derived from the persisted spend totals.
    supplier.tier = this.calculateTier(supplier.ytd_spend, supplier.lifetime_spend);

    return this.supplierRepo.save(supplier);
  }

  private calculateTier(ytdSpend: number, lifetimeSpend: number): SupplierTier {
    if (lifetimeSpend > 10000000 || ytdSpend > 5000000) return SupplierTier.STRATEGIC;
    if (lifetimeSpend > 5000000 || ytdSpend > 2000000) return SupplierTier.PREFERRED;
    if (lifetimeSpend > 1000000 || ytdSpend > 500000) return SupplierTier.APPROVED;
    if (lifetimeSpend > 100000 || ytdSpend > 50000) return SupplierTier.CONDITIONAL;
    return SupplierTier.NEW;
  }

  async deleteSupplier(organizationId: string, supplierId: string): Promise<void> {
    const supplier = await this.getSupplier(organizationId, supplierId);

    // Check for active contracts
    const activeContracts = await this.contractRepo.count({
      where: { supplier_id: supplierId, status: ContractStatus.ACTIVE },
    });
    if (activeContracts > 0) {
      throw new BadRequestException('Cannot delete supplier with active contracts');
    }

    await this.supplierRepo.remove(supplier);
  }

  async searchSuppliers(request: SupplierSearchRequest): Promise<{ items: Supplier[]; total: number }> {
    const qb = this.supplierRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: request.organization_id });

    if (request.query) {
      qb.andWhere(
        '(s.name ILIKE :query OR s.code ILIKE :query OR s.description ILIKE :query)',
        { query: `%${request.query}%` },
      );
    }
    if (request.tier) qb.andWhere('s.tier = :tier', { tier: request.tier });
    if (request.status) qb.andWhere('s.status = :status', { status: request.status });
    if (request.category) qb.andWhere('s.category = :category', { category: request.category });
    if (request.country) qb.andWhere('s.country = :country', { country: request.country });
    if (request.tags && request.tags.length > 0) qb.andWhere('s.tags && :tags', { tags: request.tags });
    if (request.min_spend) qb.andWhere('s.ytd_spend >= :minSpend', { minSpend: request.min_spend });
    if (request.max_spend) qb.andWhere('s.ytd_spend <= :maxSpend', { maxSpend: request.max_spend });
    if (request.has_active_contracts) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM srm_contracts c WHERE c.supplier_id = s.id AND c.status = :activeStatus)',
        { activeStatus: ContractStatus.ACTIVE },
      );
    }

    const sortBy = request.sort_by || 'name';
    const sortOrder = request.sort_order || 'ASC';
    qb.orderBy(`s.${sortBy}`, sortOrder);

    const page = request.page || 1;
    const limit = request.limit || 20;
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getSupplierStats(organizationId: string): Promise<{
    total: number;
    by_tier: Record<SupplierTier, number>;
    by_status: Record<SupplierStatus, number>;
    by_category: Record<SupplierCategory, number>;
    by_country: Record<string, number>;
    total_ytd_spend: number;
    total_lifetime_spend: number;
    avg_score: number;
    active_contracts: number;
    expiring_contracts: number;
  }> {
    const suppliers = await this.supplierRepo.find({ where: { organization_id: organizationId } });

    const stats = {
      total: suppliers.length,
      by_tier: {} as Record<SupplierTier, number>,
      by_status: {} as Record<SupplierStatus, number>,
      by_category: {} as Record<SupplierCategory, number>,
      by_country: {} as Record<string, number>,
      total_ytd_spend: 0,
      total_lifetime_spend: 0,
      avg_score: 0,
      active_contracts: 0,
      expiring_contracts: 0,
    };

    // Initialize enums
    Object.values(SupplierTier).forEach(t => stats.by_tier[t] = 0);
    Object.values(SupplierStatus).forEach(s => stats.by_status[s] = 0);
    Object.values(SupplierCategory).forEach(c => stats.by_category[c] = 0);

    let scoreSum = 0;
    let scoreCount = 0;

    for (const s of suppliers) {
      stats.by_tier[s.tier]++;
      stats.by_status[s.status]++;
      stats.by_category[s.category]++;
      stats.by_country[s.country] = (stats.by_country[s.country] || 0) + 1;
      stats.total_ytd_spend += Number(s.ytd_spend);
      stats.total_lifetime_spend += Number(s.lifetime_spend);

      // Get latest scorecard score
      const latestScorecard = await this.scorecardRepo.findOne({
        where: { supplier_id: s.id, status: ScorecardStatus.PUBLISHED },
        order: { period_end: 'DESC' },
      });
      if (latestScorecard) {
        scoreSum += Number(latestScorecard.overall_score);
        scoreCount++;
      }
    }

    stats.avg_score = scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 100) / 100 : 0;

    // Contract stats
    stats.active_contracts = await this.contractRepo.count({
      where: { organization_id: organizationId, status: ContractStatus.ACTIVE },
    });

    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    stats.expiring_contracts = await this.contractRepo.count({
      where: {
        organization_id: organizationId,
        status: ContractStatus.ACTIVE,
        expiration_date: Between(new Date(), thirtyDaysFromNow),
      },
    });

    return stats;
  }

  // ============================================================
  // Scorecards
  // ============================================================

  async createScorecard(request: ScorecardCreateRequest): Promise<SupplierScorecard> {
    const supplier = await this.getSupplier(request.organization_id, request.supplier_id);

    // Validate weights sum to 100
    const totalWeight = request.metrics.reduce((sum, m) => sum + m.weight, 0);
    if (Math.abs(totalWeight - 100) > 0.01) {
      throw new BadRequestException('Metric weights must sum to 100');
    }

    // Calculate scores for each metric
    const metricsWithScores = request.metrics.map(m => ({
      ...m,
      id: m.id || randomUUID(),
      score: this.calculateMetricScore(m.target, m.actual),
      trend: this.determineTrend(m.target, m.actual),
      last_updated: new Date(),
    }));

    const overallScore = metricsWithScores.reduce((sum, m) => sum + m.score * m.weight / 100, 0);

    // Category scores
    const categoryScores: Record<MetricCategory, { score: number; weight: number; metrics_count: number }> = {} as any;
    for (const category of Object.values(MetricCategory)) {
      const catMetrics = metricsWithScores.filter(m => m.category === category);
      if (catMetrics.length > 0) {
        const catWeight = catMetrics.reduce((sum, m) => sum + m.weight, 0);
        const catScore = catMetrics.reduce((sum, m) => sum + m.score * m.weight / catWeight, 0);
        categoryScores[category] = { score: catScore, weight: catWeight, metrics_count: catMetrics.length };
      }
    }

    const scorecard = this.scorecardRepo.create({
      organization_id: request.organization_id,
      supplier_id: request.supplier_id,
      type: request.type || ScorecardType.QUARTERLY,
      period_start: request.period_start,
      period_end: request.period_end,
      metrics: metricsWithScores,
      overall_score: Math.round(overallScore * 100) / 100,
      weighted_score: Math.round(overallScore * 100) / 100,
      category_scores: categoryScores,
      status: request.status || ScorecardStatus.DRAFT,
      version: 1,
    });

    return this.scorecardRepo.save(scorecard);
  }

  private calculateMetricScore(target: number, actual: number): number {
    if (target === 0) return actual >= 0 ? 100 : 0;
    const ratio = actual / target;
    if (ratio >= 1) return 100;
    if (ratio >= 0.9) return 90;
    if (ratio >= 0.8) return 75;
    if (ratio >= 0.7) return 60;
    if (ratio >= 0.5) return 40;
    return Math.max(0, Math.round(ratio * 100));
  }

  private determineTrend(target: number, actual: number): 'improving' | 'stable' | 'declining' {
    const ratio = target === 0 ? 1 : actual / target;
    if (ratio > 1.05) return 'improving';
    if (ratio < 0.95) return 'declining';
    return 'stable';
  }

  async getScorecards(organizationId: string, supplierId?: string, options: { status?: ScorecardStatus; page?: number; limit?: number } = {}): Promise<{ items: SupplierScorecard[]; total: number }> {
    const qb = this.scorecardRepo
      .createQueryBuilder('sc')
      .where('sc.organization_id = :orgId', { orgId: organizationId });

    if (supplierId) qb.andWhere('sc.supplier_id = :supplierId', { supplierId });
    if (options.status) qb.andWhere('sc.status = :status', { status: options.status });

    qb.orderBy('sc.period_end', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async publishScorecard(organizationId: string, scorecardId: string, approvedBy: string): Promise<SupplierScorecard> {
    const scorecard = await this.scorecardRepo.findOne({ where: { id: scorecardId, organization_id: organizationId } });
    if (!scorecard) throw new NotFoundException('Scorecard not found');

    scorecard.status = ScorecardStatus.PUBLISHED;
    scorecard.approved_by = approvedBy;
    scorecard.approved_at = new Date();
    scorecard.published_at = new Date();

    // Update supplier's last review date
    await this.supplierRepo.update(scorecard.supplier_id, { next_review_date: this.calculateNextReviewDate(scorecard.type) });

    return this.scorecardRepo.save(scorecard);
  }

  private calculateNextReviewDate(type: ScorecardType): Date {
    const date = new Date();
    switch (type) {
      case ScorecardType.QUARTERLY: date.setMonth(date.getMonth() + 3); break;
      case ScorecardType.ANNUAL: date.setFullYear(date.getFullYear() + 1); break;
      default: date.setMonth(date.getMonth() + 3);
    }
    return date;
  }

  // ============================================================
  // Contracts
  // ============================================================

  async createContract(request: ContractCreateRequest): Promise<SupplierContract> {
    const supplier = await this.getSupplier(request.organization_id, request.supplier_id);

    const contract = this.contractRepo.create({
      ...request,
      organization_id: request.organization_id,
      status: ContractStatus.DRAFT,
      committed_spend: 0,
      actual_spend: 0,
      renewal_count: 0,
    });

    return this.contractRepo.save(contract);
  }

  async getContracts(organizationId: string, supplierId?: string, options: { status?: ContractStatus; page?: number; limit?: number } = {}): Promise<{ items: SupplierContract[]; total: number }> {
    const qb = this.contractRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (supplierId) qb.andWhere('c.supplier_id = :supplierId', { supplierId });
    if (options.status) qb.andWhere('c.status = :status', { status: options.status });

    qb.orderBy('c.effective_date', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async renewContract(organizationId: string, request: ContractRenewalRequest): Promise<SupplierContract> {
    const contract = await this.contractRepo.findOne({ where: { id: request.contract_id, organization_id: organizationId } });
    if (!contract) throw new NotFoundException('Contract not found');

    if (contract.status !== ContractStatus.ACTIVE && contract.status !== ContractStatus.EXPIRED) {
      throw new BadRequestException('Can only renew active or expired contracts');
    }

    // Create new version
    const newContract = this.contractRepo.create({
      ...contract,
      id: undefined,
      contract_number: `${contract.contract_number}-R${contract.renewal_count + 1}`,
      effective_date: new Date(),
      expiration_date: request.new_expiration_date,
      contract_value: request.new_contract_value || contract.contract_value,
      terms: request.updated_terms || contract.terms,
      sla: request.updated_sla || contract.sla,
      status: ContractStatus.DRAFT,
      renewal_count: contract.renewal_count + 1,
      last_renewal_date: new Date(),
      committed_spend: 0,
      actual_spend: 0,
      approved_by: null,
      approved_at: null,
      signed_by_buyer: null,
      signed_by_supplier: null,
      signed_at: null,
      version: contract.version + 1,
    });

    // Mark old contract as renewed
    contract.status = ContractStatus.RENEWED;
    await this.contractRepo.save(contract);

    return this.contractRepo.save(newContract);
  }

  async getExpiringContracts(organizationId: string, days: number = 30): Promise<SupplierContract[]> {
    const futureDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.contractRepo.find({
      where: {
        organization_id: organizationId,
        status: ContractStatus.ACTIVE,
        expiration_date: Between(new Date(), futureDate),
      },
      order: { expiration_date: 'ASC' },
    });
  }

  // ============================================================
  // Risk Management
  // ============================================================

  async createRisk(request: RiskCreateRequest): Promise<SupplierRisk> {
    const supplier = await this.getSupplier(request.organization_id, request.supplier_id);

    const riskScore = this.calculateRiskScore(request.likelihood, request.impact);
    const severity = this.determineSeverity(riskScore);

    const risk = this.riskRepo.create({
      ...request,
      organization_id: request.organization_id,
      severity,
      risk_score: riskScore,
      status: RiskStatus.IDENTIFIED,
      identified_at: new Date(),
      review_frequency_days: request.review_frequency_days || 30,
      next_review_date: new Date(Date.now() + (request.review_frequency_days || 30) * 24 * 60 * 60 * 1000),
    });

    return this.riskRepo.save(risk);
  }

  private calculateRiskScore(likelihood: RiskLikelihood, impact: RiskImpact): number {
    const likelihoodMap = { [RiskLikelihood.RARE]: 1, [RiskLikelihood.UNLIKELY]: 2, [RiskLikelihood.POSSIBLE]: 3, [RiskLikelihood.LIKELY]: 4, [RiskLikelihood.ALMOST_CERTAIN]: 5 };
    const impactMap = { [RiskImpact.INSIGNIFICANT]: 1, [RiskImpact.MINOR]: 2, [RiskImpact.MODERATE]: 3, [RiskImpact.MAJOR]: 4, [RiskImpact.CATASTROPHIC]: 5 };
    return likelihoodMap[likelihood] * impactMap[impact] * 4; // Scale to 0-100
  }

  private determineSeverity(score: number): RiskSeverity {
    if (score >= 80) return RiskSeverity.CRITICAL;
    if (score >= 60) return RiskSeverity.HIGH;
    if (score >= 30) return RiskSeverity.MEDIUM;
    return RiskSeverity.LOW;
  }

  async getRisks(organizationId: string, supplierId?: string, options: { status?: RiskStatus; category?: RiskCategory; severity?: RiskSeverity; page?: number; limit?: number } = {}): Promise<{ items: SupplierRisk[]; total: number }> {
    const qb = this.riskRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organizationId });

    if (supplierId) qb.andWhere('r.supplier_id = :supplierId', { supplierId });
    if (options.status) qb.andWhere('r.status = :status', { status: options.status });
    if (options.category) qb.andWhere('r.category = :category', { category: options.category });
    if (options.severity) qb.andWhere('r.severity = :severity', { severity: options.severity });

    qb.orderBy('r.risk_score', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateRiskStatus(organizationId: string, riskId: string, status: RiskStatus, userId: string): Promise<SupplierRisk> {
    const risk = await this.riskRepo.findOne({ where: { id: riskId, organization_id: organizationId } });
    if (!risk) throw new NotFoundException('Risk not found');

    risk.status = status;
    if (status === RiskStatus.ASSESSING) risk.assessed_at = new Date();
    if (status === RiskStatus.CLOSED) risk.last_reviewed_at = new Date();

    return this.riskRepo.save(risk);
  }

  async addMitigationAction(organizationId: string, riskId: string, action: SupplierRisk['mitigation_plan'][0]): Promise<SupplierRisk> {
    const risk = await this.riskRepo.findOne({ where: { id: riskId, organization_id: organizationId } });
    if (!risk) throw new NotFoundException('Risk not found');

    const newAction = {
      ...action,
      id: action.id || `action_${Date.now()}`,
      status: 'planned' as const,
      progress: 0,
    };

    risk.mitigation_plan = [...(risk.mitigation_plan || []), newAction];
    risk.status = RiskStatus.MITIGATING;

    return this.riskRepo.save(risk);
  }

  // ============================================================
  // Qualifications
  // ============================================================

  async createQualification(request: QualificationCreateRequest): Promise<SupplierQualification> {
    const supplier = await this.getSupplier(request.organization_id, request.supplier_id);

    // Validate criteria weights
    const totalWeight = request.criteria.reduce((sum, c) => sum + c.weight, 0);
    if (Math.abs(totalWeight - 100) > 0.01) {
      throw new BadRequestException('Criteria weights must sum to 100');
    }

    const qualification = this.qualificationRepo.create({
      organization_id: request.organization_id,
      supplier_id: request.supplier_id,
      type: request.type,
      name: request.name,
      description: request.description,
      criteria: request.criteria,
      initiated_by: request.initiated_by,
      assessor_id: request.assessor_id,
      expires_at: request.expires_at,
      status: QualificationStatus.NOT_STARTED,
      version: 1,
    });

    return this.qualificationRepo.save(qualification);
  }

  async assessQualification(request: QualificationAssessmentRequest): Promise<SupplierQualification> {
    const qualification = await this.qualificationRepo.findOne({ where: { id: request.qualification_id } });
    if (!qualification) throw new NotFoundException('Qualification not found');

    qualification.status = QualificationStatus.IN_PROGRESS;
    qualification.started_at = qualification.started_at || new Date();
    qualification.assessments = request.assessments;

    // Calculate overall score
    let weightedScore = 0;
    let totalWeight = 0;
    let passed = 0, conditional = 0, failed = 0, na = 0;

    for (const assessment of request.assessments) {
      const criteria = qualification.criteria.find(c => c.id === assessment.criteria_id);
      if (!criteria) continue;

      weightedScore += assessment.score * criteria.weight;
      totalWeight += criteria.weight;

      switch (assessment.result) {
        case QualificationResult.PASS: passed++; break;
        case QualificationResult.PASS_WITH_CONDITIONS: conditional++; break;
        case QualificationResult.FAIL: failed++; break;
        case QualificationResult.NOT_APPLICABLE: na++; break;
      }
    }

    qualification.overall_score = totalWeight > 0 ? weightedScore / totalWeight : 0;
    qualification.completed_at = new Date();

    // Determine result
    if (failed > 0) {
      qualification.result = QualificationResult.FAIL;
      qualification.status = QualificationStatus.REJECTED;
    } else if (conditional > 0) {
      qualification.result = QualificationResult.PASS_WITH_CONDITIONS;
      qualification.status = QualificationStatus.CONDITIONAL;
    } else if (passed > 0 || na > 0) {
      qualification.result = QualificationResult.PASS;
      qualification.status = QualificationStatus.APPROVED;
    }

    return this.qualificationRepo.save(qualification);
  }

  async getQualifications(organizationId: string, supplierId?: string, options: { status?: QualificationStatus; type?: QualificationType; page?: number; limit?: number } = {}): Promise<{ items: SupplierQualification[]; total: number }> {
    const qb = this.qualificationRepo
      .createQueryBuilder('q')
      .where('q.organization_id = :orgId', { orgId: organizationId });

    if (supplierId) qb.andWhere('q.supplier_id = :supplierId', { supplierId });
    if (options.status) qb.andWhere('q.status = :status', { status: options.status });
    if (options.type) qb.andWhere('q.type = :type', { type: options.type });

    qb.orderBy('q.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ============================================================
  // Onboarding
  // ============================================================

  async createOnboarding(request: OnboardingCreateRequest): Promise<SupplierOnboarding> {
    const supplier = await this.getSupplier(request.organization_id, request.supplier_id);

    // Default tasks based on stage
    const tasks = this.getDefaultOnboardingTasks();

    const onboarding = this.onboardingRepo.create({
      organization_id: request.organization_id,
      supplier_id: request.supplier_id,
      onboarding_manager_id: request.onboarding_manager_id,
      supplier_contact_id: request.supplier_contact_id,
      target_go_live_date: request.target_go_live_date,
      stage: OnboardingStage.INITIATED,
      tasks,
      milestones: this.getDefaultMilestones(request.target_go_live_date),
      progress: 0,
    });

    return this.onboardingRepo.save(onboarding);
  }

  private getDefaultOnboardingTasks(): SupplierOnboarding['tasks'] {
    return [
      // Stage: Document Collection
      { id: 'task_1', stage: OnboardingStage.DOCUMENT_COLLECTION, type: OnboardingTaskType.DOCUMENT_UPLOAD, name: 'Collect Company Documents', description: 'Business registration, tax certificates, insurance', assignee: 'supplier', assignee_type: 'supplier', status: OnboardingTaskStatus.PENDING, priority: 'high', due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), dependencies: [], deliverables: [{ name: 'Business License', type: 'document', required: true }, { name: 'Tax Certificate', type: 'document', required: true }, { name: 'Insurance Certificate', type: 'document', required: true }] },
      { id: 'task_2', stage: OnboardingStage.DOCUMENT_COLLECTION, type: OnboardingTaskType.DOCUMENT_UPLOAD, name: 'Collect Compliance Documents', description: 'ISO certifications, quality manuals, policies', assignee: 'supplier', assignee_type: 'supplier', status: OnboardingTaskStatus.PENDING, priority: 'medium', due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), dependencies: [], deliverables: [{ name: 'ISO 9001 Certificate', type: 'document', required: false }, { name: 'Quality Manual', type: 'document', required: false }] },

      // Stage: Verification
      { id: 'task_3', stage: OnboardingStage.VERIFICATION, type: OnboardingTaskType.APPROVAL, name: 'Verify Documents', description: 'Review and approve submitted documents', assignee: '', assignee_type: 'internal', status: OnboardingTaskStatus.PENDING, priority: 'high', due_date: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000), dependencies: ['task_1', 'task_2'], deliverables: [{ name: 'Document Approval', type: 'approval', required: true }] },

      // Stage: Qualification
      { id: 'task_4', stage: OnboardingStage.QUALIFICATION, type: OnboardingTaskType.FORM_COMPLETION, name: 'Complete Qualification Assessment', description: 'Fill out supplier qualification questionnaire', assignee: 'supplier', assignee_type: 'supplier', status: OnboardingTaskStatus.PENDING, priority: 'high', due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), dependencies: ['task_3'], deliverables: [{ name: 'Qualification Form', type: 'document', required: true }] },

      // Stage: Contract Negotiation
      { id: 'task_5', stage: OnboardingStage.CONTRACT_NEGOTIATION, type: OnboardingTaskType.APPROVAL, name: 'Negotiate and Sign Contract', description: 'Finalize terms and execute agreement', assignee: '', assignee_type: 'internal', status: OnboardingTaskStatus.PENDING, priority: 'critical', due_date: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000), dependencies: ['task_4'], deliverables: [{ name: 'Signed Contract', type: 'document', required: true }] },

      // Stage: System Setup
      { id: 'task_6', stage: OnboardingStage.SYSTEM_SETUP, type: OnboardingTaskType.SYSTEM_CONFIGURATION, name: 'Configure System Access', description: 'Set up supplier portal, EDI, API access', assignee: '', assignee_type: 'internal', status: OnboardingTaskStatus.PENDING, priority: 'high', due_date: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000), dependencies: ['task_5'], deliverables: [{ name: 'System Access Confirmation', type: 'confirmation', required: true }] },

      // Stage: Training
      { id: 'task_7', stage: OnboardingStage.TRAINING, type: OnboardingTaskType.TRAINING_SESSION, name: 'Conduct Training Session', description: 'Train supplier on processes, tools, requirements', assignee: '', assignee_type: 'internal', status: OnboardingTaskStatus.PENDING, priority: 'medium', due_date: new Date(Date.now() + 55 * 24 * 60 * 60 * 1000), dependencies: ['task_6'], deliverables: [{ name: 'Training Completion Certificate', type: 'document', required: true }] },

      // Stage: Go Live
      { id: 'task_8', stage: OnboardingStage.GO_LIVE, type: OnboardingTaskType.TEST_TRANSACTION, name: 'Execute Test Transaction', description: 'Process test order through full cycle', assignee: 'supplier', assignee_type: 'supplier', status: OnboardingTaskStatus.PENDING, priority: 'critical', due_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), dependencies: ['task_7'], deliverables: [{ name: 'Test Order Confirmation', type: 'confirmation', required: true }] },
    ];
  }

  private getDefaultMilestones(targetDate?: Date): SupplierOnboarding['milestones'] {
    const base = targetDate || new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    return [
      { name: 'Documents Submitted', description: 'All required documents received from supplier', target_date: new Date(base.getTime() - 30 * 24 * 60 * 60 * 1000), status: 'pending' as const, criteria: ['Business license', 'Tax certificate', 'Insurance'] },
      { name: 'Documents Verified', description: 'All documents reviewed and approved', target_date: new Date(base.getTime() - 20 * 24 * 60 * 60 * 1000), status: 'pending' as const, criteria: ['Internal approval'] },
      { name: 'Qualification Complete', description: 'Supplier qualification assessment passed', target_date: new Date(base.getTime() - 10 * 24 * 60 * 60 * 1000), status: 'pending' as const, criteria: ['Assessment score >= 80'] },
      { name: 'Contract Executed', description: 'Contract signed by both parties', target_date: new Date(base.getTime() - 5 * 24 * 60 * 60 * 1000), status: 'pending' as const, criteria: ['Signed contract'] },
      { name: 'System Ready', description: 'Supplier configured in all systems', target_date: new Date(base.getTime() - 3 * 24 * 60 * 60 * 1000), status: 'pending' as const, criteria: ['Portal access', 'EDI/API configured'] },
      { name: 'Go Live', description: 'First production transaction processed', target_date: base, status: 'pending' as const, criteria: ['Test order successful'] },
    ];
  }

  async getOnboarding(organizationId: string, supplierId: string): Promise<SupplierOnboarding> {
    const onboarding = await this.onboardingRepo.findOne({
      where: { supplier_id: supplierId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
    if (!onboarding) throw new NotFoundException('Onboarding not found');
    return onboarding;
  }

  async getOnboardings(
    organizationId: string,
    options: { stage?: OnboardingStage; limit?: number; offset?: number } = {},
  ): Promise<{ items: Array<SupplierOnboarding & { supplier_name: string; started_at: Date }>; total: number }> {
    const limit = Math.min(100, Math.max(1, Math.trunc(options.limit ?? 20)));
    const offset = Math.max(0, Math.trunc(options.offset ?? 0));
    const qb = this.onboardingRepo
      .createQueryBuilder('onboarding')
      .leftJoinAndSelect('onboarding.supplier', 'supplier')
      .where('onboarding.organization_id = :organizationId', { organizationId });
    if (options.stage) qb.andWhere('onboarding.stage = :stage', { stage: options.stage });

    const [records, total] = await qb
      .orderBy('onboarding.created_at', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return {
      items: records.map(record => Object.assign(record, {
        supplier_name: record.supplier?.name ?? '',
        started_at: record.created_at,
        target_completion: record.target_go_live_date,
        completed_at: record.actual_go_live_date,
      })),
      total,
    };
  }

  async updateTask(
    organizationId: string,
    request: OnboardingTaskUpdateRequest,
  ): Promise<SupplierOnboarding> {
    const onboarding = await this.onboardingRepo.findOne({
      where: { id: request.onboarding_id, organization_id: organizationId },
    });
    if (!onboarding) throw new NotFoundException('Onboarding not found');

    const task = onboarding.tasks.find(t => t.id === request.task_id);
    if (!task) throw new NotFoundException('Task not found');

    task.status = request.status;
    if (request.status === OnboardingTaskStatus.IN_PROGRESS && !task.started_at) {
      task.started_at = new Date();
    }
    if (request.status === OnboardingTaskStatus.COMPLETED) {
      task.completed_at = new Date();
    }
    if (request.deliverables) {
      task.deliverables = request.deliverables;
    }
    if (request.notes) {
      task.notes = request.notes;
    }

    // Update progress
    onboarding.progress = this.calculateProgress(onboarding.tasks);

    // Check for stage transition
    const newStage = this.determineStage(onboarding.tasks);
    if (newStage !== onboarding.stage) {
      onboarding.stage = newStage;
    }

    return this.onboardingRepo.save(onboarding);
  }

  private calculateProgress(tasks: SupplierOnboarding['tasks']): number {
    if (tasks.length === 0) return 0;
    const completed = tasks.filter(t => t.status === OnboardingTaskStatus.COMPLETED).length;
    return Math.round((completed / tasks.length) * 100);
  }

  private determineStage(tasks: SupplierOnboarding['tasks']): OnboardingStage {
    const stages = Object.values(OnboardingStage).filter(s => s !== OnboardingStage.COMPLETED && s !== OnboardingStage.ON_HOLD && s !== OnboardingStage.CANCELLED);

    for (const stage of stages) {
      const stageTasks = tasks.filter(t => t.stage === stage);
      if (stageTasks.length === 0) continue;
      const allComplete = stageTasks.every(t => t.status === OnboardingTaskStatus.COMPLETED);
      if (!allComplete) return stage;
    }
    return OnboardingStage.COMPLETED;
  }

  async transitionStage(
    organizationId: string,
    request: OnboardingStageTransitionRequest,
  ): Promise<SupplierOnboarding> {
    const onboarding = await this.onboardingRepo.findOne({
      where: { id: request.onboarding_id, organization_id: organizationId },
    });
    if (!onboarding) throw new NotFoundException('Onboarding not found');

    onboarding.stage = request.new_stage;
    if (request.notes) {
      onboarding.notes = (onboarding.notes || '') + `\n[${new Date().toISOString()}] Stage transition to ${request.new_stage}: ${request.notes}`;
    }

    return this.onboardingRepo.save(onboarding);
  }
}
