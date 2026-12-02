import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../shipment/entities/shipment.entity';

import {
  EmissionRecord,
  EmissionScope,
  EmissionCategory,
  EmissionFactor,
  SustainabilityTarget,
  SustainabilityTargetType,
  SustainabilityReport,
  SustainabilityReportingFramework,
  SupplierSustainabilityAssessment,
  ProductSustainability,
  CertificationStatus,
  SustainabilityInitiative,
  SustainabilityAnalytics,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { AiIntelligenceService } from '../ai-intelligence/ai-intelligence.service';

@Injectable()
export class SustainabilityService {
  private readonly logger = new Logger(SustainabilityService.name);

  constructor(
    @InjectRepository(EmissionRecord)
    private readonly emissionRecordRepo: Repository<EmissionRecord>,
    @InjectRepository(EmissionFactor)
    private readonly emissionFactorRepo: Repository<EmissionFactor>,
    @InjectRepository(SustainabilityTarget)
    private readonly targetRepo: Repository<SustainabilityTarget>,
    @InjectRepository(SustainabilityReport)
    private readonly reportRepo: Repository<SustainabilityReport>,
    @InjectRepository(SupplierSustainabilityAssessment)
    private readonly supplierAssessmentRepo: Repository<SupplierSustainabilityAssessment>,
    @InjectRepository(ProductSustainability)
    private readonly productSustainabilityRepo: Repository<ProductSustainability>,
    @InjectRepository(SustainabilityInitiative)
    private readonly initiativeRepo: Repository<SustainabilityInitiative>,
    @InjectRepository(SustainabilityAnalytics)
    private readonly analyticsRepo: Repository<SustainabilityAnalytics>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationService,
    private readonly aiService: AiIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== EMISSION RECORDS ====================

  async recordEmissions(
    organizationId: string,
    userId: string,
    data: {
      scope: EmissionScope;
      category: EmissionCategory;
      sourceName: string;
      sourceType?: string;
      sourceId?: string;
      periodStart: Date;
      periodEnd: Date;
      activityValue: number;
      activityUnit: string;
      emissionFactorId?: string;
      customEmissionFactor?: number;
      customEmissionFactorUnit?: string;
      calculationMethodology?: Record<string, any>;
      dataQuality?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EmissionRecord> {
    await this.validateOrgAccess(userId, organizationId);

    let emissionFactor = data.customEmissionFactor;
    let emissionFactorUnit = data.customEmissionFactorUnit;

    if (data.emissionFactorId) {
      const ef = await this.emissionFactorRepo.findOne({ where: { id: data.emissionFactorId } });
      if (!ef) throw new NotFoundException('Emission factor not found');
      emissionFactor = Number(ef.value);
      emissionFactorUnit = ef.unit;
    }

    if (!emissionFactor) {
      throw new BadRequestException('Emission factor must be provided');
    }

    const emissionsCo2e = data.activityValue * emissionFactor;

    const record = this.emissionRecordRepo.create({
      organization_id: organizationId,
      scope: data.scope,
      category: data.category,
      source_name: data.sourceName,
      source_type: data.sourceType,
      source_id: data.sourceId,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      activity_value: data.activityValue,
      activity_unit: data.activityUnit,
      emission_factor: emissionFactor,
      emission_factor_unit: emissionFactorUnit!,
      emissions_co2e: emissionsCo2e,
      calculation_methodology: data.calculationMethodology,
      data_quality: data.dataQuality,
      metadata: data.metadata,
      calculated_by: userId,
    });

    const saved = await this.emissionRecordRepo.save(record);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'emission_record_created',
      resource_type: 'emission_record',
      resource_id: saved.id,
      metadata: { scope: data.scope, category: data.category, emissions_co2e: emissionsCo2e },
    });

    // Check targets
    this.checkTargetsProgress(organizationId, data.scope).catch(() => {});

    return saved;
  }

  async getEmissionRecords(
    organizationId: string,
    filters?: {
      scope?: EmissionScope;
      category?: EmissionCategory;
      periodStart?: Date;
      periodEnd?: Date;
      sourceId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: EmissionRecord[]; total: number }> {
    const qb = this.emissionRecordRepo
      .createQueryBuilder('er')
      .leftJoinAndSelect('er.calculator', 'c')
      .leftJoinAndSelect('er.verifier', 'v')
      .where('er.organization_id = :orgId', { org_id: organizationId });

    if (filters?.scope) qb.andWhere('er.scope = :scope', { scope: filters.scope });
    if (filters?.category) qb.andWhere('er.category = :category', { category: filters.category });
    if (filters?.periodStart) qb.andWhere('er.period_start >= :periodStart', { periodStart: filters.periodStart });
    if (filters?.periodEnd) qb.andWhere('er.period_end <= :periodEnd', { periodEnd: filters.periodEnd });
    if (filters?.sourceId) qb.andWhere('er.source_id = :sourceId', { sourceId: filters.sourceId });

    const total = await qb.getCount();
    qb.orderBy('er.period_start', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);
    if (filters?.offset) qb.offset(filters.offset);

    const data = await qb.getMany();
    return { data, total };
  }

  async getEmissionsSummary(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<{
    total: number;
    byScope: Record<EmissionScope, number>;
    byCategory: Record<string, number>;
    byMonth: Array<{ month: string; total: number; byScope: Record<EmissionScope, number> }>;
    trends: { currentPeriod: number; previousPeriod: number; changePercentage: number };
  }> {
    const records = await this.emissionRecordRepo.find({
      where: {
        organization_id: organizationId,
        period_start: MoreThanOrEqual(periodStart),
        period_end: LessThanOrEqual(periodEnd),
      },
    });

    const total = records.reduce((sum, r) => sum + Number(r.emissions_co2e), 0);

    const byScope: Record<EmissionScope, number> = {
      [EmissionScope.SCOPE_1]: 0,
      [EmissionScope.SCOPE_2]: 0,
      [EmissionScope.SCOPE_3]: 0,
    };

    const byCategory: Record<string, number> = {};

    for (const r of records) {
      byScope[r.scope] += Number(r.emissions_co2e);
      byCategory[r.category] = (byCategory[r.category] || 0) + Number(r.emissions_co2e);
    }

    // Monthly breakdown
    const byMonthMap = new Map<string, { total: number; byScope: Record<EmissionScope, number> }>();
    for (const r of records) {
      const monthKey = r.period_start.toISOString().slice(0, 7);
      if (!byMonthMap.has(monthKey)) {
        byMonthMap.set(monthKey, { total: 0, byScope: { [EmissionScope.SCOPE_1]: 0, [EmissionScope.SCOPE_2]: 0, [EmissionScope.SCOPE_3]: 0 } });
      }
      const entry = byMonthMap.get(monthKey)!;
      entry.total += Number(r.emissions_co2e);
      entry.byScope[r.scope] += Number(r.emissions_co2e);
    }

    const byMonth = Array.from(byMonthMap.entries())
      .map(([month, data]) => ({ month, ...data }))
      .sort((a, b) => a.month.localeCompare(b.month));

    // Compare with previous period
    const periodDuration = periodEnd.getTime() - periodStart.getTime();
    const previousPeriodStart = new Date(periodStart.getTime() - periodDuration);
    const previousPeriodEnd = new Date(periodStart.getTime() - 1);

    const previousRecords = await this.emissionRecordRepo.find({
      where: {
        organization_id: organizationId,
        period_start: MoreThanOrEqual(previousPeriodStart),
        period_end: LessThanOrEqual(previousPeriodEnd),
      },
    });

    const previousTotal = previousRecords.reduce((sum, r) => sum + Number(r.emissions_co2e), 0);
    const changePercentage = previousTotal > 0 ? ((total - previousTotal) / previousTotal) * 100 : 0;

    return { total, byScope, byCategory, byMonth, trends: { currentPeriod: total, previousPeriod: previousTotal, changePercentage } };
  }

  // ==================== EMISSION FACTORS ====================

  async createEmissionFactor(
    organizationId: string,
    userId: string,
    data: {
      category: EmissionCategory;
      name: string;
      subcategory?: string;
      region: string;
      country?: string;
      value: number;
      unit: string;
      source: string;
      sourceYear?: string;
      uncertainty?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<EmissionFactor> {
    await this.validateOrgAccess(userId, organizationId);

    const factor = this.emissionFactorRepo.create({
      organization_id: organizationId,
      ...data,
      is_active: true,
    });

    const saved = await this.emissionFactorRepo.save(factor);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'emission_factor_created',
      resource_type: 'emission_factor',
      resource_id: saved.id,
      metadata: { category: data.category, name: data.name },
    });

    return saved;
  }

  async getEmissionFactors(
    organizationId: string,
    filters?: { category?: EmissionCategory; region?: string; isActive?: boolean },
  ): Promise<EmissionFactor[]> {
    const qb = this.emissionFactorRepo.createQueryBuilder('ef');

    // Get both organization-specific and global factors
    qb.where('(ef.organization_id = :orgId OR ef.organization_id IS NULL)', { org_id: organizationId });

    if (filters?.category) qb.andWhere('ef.category = :category', { category: filters.category });
    if (filters?.region) qb.andWhere('ef.region = :region', { region: filters.region });
    if (filters?.isActive !== undefined) qb.andWhere('ef.is_active = :isActive', { is_active: filters.isActive });

    return qb.orderBy('ef.category').addOrderBy('ef.region').getMany();
  }

  // ==================== SUSTAINABILITY TARGETS ====================

  async createTarget(
    organizationId: string,
    userId: string,
    data: {
      type: SustainabilityTargetType;
      name: string;
      description?: string;
      targetValue: number;
      targetUnit: string;
      baselineValue?: number;
      baselineYear: Date;
      targetYear: Date;
      milestones?: Array<{ year: number; targetValue: number }>;
      scopeBoundary?: Record<string, any>;
      methodology?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<SustainabilityTarget> {
    await this.validateOrgAccess(userId, organizationId);

    const target = this.targetRepo.create({
      organization_id: organizationId,
      ...data,
      status: 'active',
    });

    const saved = await this.targetRepo.save(target);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sustainability_target_created',
      resource_type: 'sustainability_target',
      resource_id: saved.id,
      metadata: { type: data.type, target_year: data.targetYear },
    });

    return saved;
  }

  async getTargets(
    organizationId: string,
    filters?: { status?: string; type?: SustainabilityTargetType },
  ): Promise<SustainabilityTarget[]> {
    const qb = this.targetRepo.createQueryBuilder('t').where('t.organization_id = :orgId', { org_id: organizationId });
    if (filters?.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters?.type) qb.andWhere('t.type = :type', { type: filters.type });
    return qb.orderBy('t.target_year').getMany();
  }

  private async checkTargetsProgress(organizationId: string, scope: EmissionScope): Promise<void> {
    const targets = await this.targetRepo.find({
      where: { organization_id: organizationId, status: 'active' },
    });

    for (const target of targets) {
      // Check if target scope matches
      if (target.scope_boundary?.scopes?.includes(scope)) {
        // Calculate progress - simplified
        const progress = await this.calculateTargetProgress(organizationId, target);
        
        if (progress >= 100) {
          target.status = 'achieved';
          await this.targetRepo.save(target);
          
          this.notificationsService.broadcast(organizationId, {
            type: 'sustainability_target_achieved',
            title: 'Sustainability Target Achieved',
            body: `Target "${target.name}" has been achieved!`,
            metadata: {
              resource_type: 'sustainability_target',
              resource_id: target.id,
            },
          }).catch(() => {});
        }
      }
    }
  }

  private async calculateTargetProgress(organizationId: string, target: SustainabilityTarget): Promise<number> {
    // Simplified progress calculation
    // In production, would use actual emissions data vs target
    return Math.random() * 100;
  }

  // ==================== SUSTAINABILITY REPORTS ====================

  async createReport(
    organizationId: string,
    userId: string,
    data: {
      framework: SustainabilityReportingFramework;
      reportingPeriod: string;
      periodStart: Date;
      periodEnd: Date;
      content: Record<string, any>;
      disclosures?: Record<string, any>;
      metrics?: Record<string, any>;
      filePath?: string;
    },
  ): Promise<SustainabilityReport> {
    await this.validateOrgAccess(userId, organizationId);

    const report = this.reportRepo.create({
      organization_id: organizationId,
      ...data,
      status: 'draft',
      prepared_by: userId,
    });

    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sustainability_report_created',
      resource_type: 'sustainability_report',
      resource_id: saved.id,
      metadata: { framework: data.framework, period: data.reportingPeriod },
    });

    return saved;
  }

  async publishReport(organizationId: string, reportId: string, userId: string): Promise<SustainabilityReport> {
    const report = await this.reportRepo.findOne({ where: { id: reportId, organization_id: organizationId } });
    if (!report) throw new NotFoundException('Report not found');

    report.status = 'published';
    report.published_at = new Date();
    report.approved_by = userId;

    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sustainability_report_published',
      resource_type: 'sustainability_report',
      resource_id: reportId,
    });

    return saved;
  }

  async getReports(
    organizationId: string,
    filters?: { framework?: SustainabilityReportingFramework; status?: string; periodStart?: Date; periodEnd?: Date },
  ): Promise<SustainabilityReport[]> {
    const qb = this.reportRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.preparer', 'p')
      .leftJoinAndSelect('r.approver', 'a')
      .where('r.organization_id = :orgId', { org_id: organizationId });

    if (filters?.framework) qb.andWhere('r.framework = :framework', { framework: filters.framework });
    if (filters?.status) qb.andWhere('r.status = :status', { status: filters.status });
    if (filters?.periodStart) qb.andWhere('r.period_start >= :periodStart', { periodStart: filters.periodStart });
    if (filters?.periodEnd) qb.andWhere('r.period_end <= :periodEnd', { periodEnd: filters.periodEnd });

    return qb.orderBy('r.period_start', 'DESC').getMany();
  }

  // ==================== SUPPLIER SUSTAINABILITY ASSESSMENTS ====================

  async createSupplierAssessment(
    organizationId: string,
    userId: string,
    data: {
      supplier_id: string;
      assessmentDate: Date;
      assessmentType: SupplierSustainabilityAssessment['assessment_type'];
      overallScore?: number;
      environmentalScore?: Record<string, any>;
      socialScore?: Record<string, any>;
      governanceScore?: Record<string, any>;
      findings?: Array<any>;
      actionPlan?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<SupplierSustainabilityAssessment> {
    await this.validateOrgAccess(userId, organizationId);

    const supplier = await this.supplierRepo.findOne({ where: { id: data.supplier_id, org_id: organizationId } });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const assessment = this.supplierAssessmentRepo.create({
      organization_id: organizationId,
      supplier_id: data.supplier_id,
      assessment_date: data.assessmentDate,
      assessment_type: data.assessmentType,
      overall_score: data.overallScore,
      environmental_score: data.environmentalScore,
      social_score: data.socialScore,
      governance_score: data.governanceScore,
      findings: data.findings,
      action_plan: data.actionPlan,
      metadata: data.metadata,
      assessed_by: userId,
      status: 'pending',
    });

    const saved = await this.supplierAssessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'supplier_sustainability_assessment_created',
      resource_type: 'supplier_sustainability_assessment',
      resource_id: saved.id,
      metadata: { supplier_id: data.supplier_id },
    });

    return saved;
  }

  async getSupplierAssessments(
    organizationId: string,
    filters?: { supplierId?: string; status?: string; fromDate?: Date; toDate?: Date },
  ): Promise<SupplierSustainabilityAssessment[]> {
    const qb = this.supplierAssessmentRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.supplier', 's')
      .leftJoinAndSelect('a.assessor', 'as')
      .leftJoinAndSelect('a.reviewer', 'r')
      .where('a.organization_id = :orgId', { org_id: organizationId });

    if (filters?.supplierId) qb.andWhere('a.supplier_id = :supplierId', { supplier_id: filters.supplierId });
    if (filters?.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters?.fromDate) qb.andWhere('a.assessment_date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.assessment_date <= :toDate', { toDate: filters.toDate });

    return qb.orderBy('a.assessment_date', 'DESC').getMany();
  }

  // ==================== PRODUCT SUSTAINABILITY ====================

  async createProductSustainability(
    organizationId: string,
    userId: string,
    data: {
      productId: string;
      carbonFootprint?: number;
      carbonFootprintUnit?: string;
      lifecycleAssessment?: Record<string, any>;
      materialComposition?: Record<string, any>;
      recyclability?: Record<string, any>;
      circularityIndicators?: Record<string, any>;
      certifications?: Array<any>;
      environmentalClaims?: Record<string, any>;
      socialClaims?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ProductSustainability> {
    await this.validateOrgAccess(userId, organizationId);

    const product = await this.productRepo.findOne({ where: { id: data.productId, organization_id: organizationId } });
    if (!product) throw new NotFoundException('Product not found');

    const sustainability = this.productSustainabilityRepo.create({
      organization_id: organizationId,
      product_id: data.productId,
      ...data,
    });

    const saved = await this.productSustainabilityRepo.save(sustainability);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'product_sustainability_created',
      resource_type: 'product_sustainability',
      resource_id: saved.id,
      metadata: { product_id: data.productId },
    });

    return saved;
  }

  async getProductSustainability(
    organizationId: string,
    filters?: { productId?: string; certification?: string },
  ): Promise<ProductSustainability[]> {
    const qb = this.productSustainabilityRepo
      .createQueryBuilder('ps')
      .leftJoinAndSelect('ps.product', 'p')
      .where('ps.organization_id = :orgId', { org_id: organizationId });

    if (filters?.productId) qb.andWhere('ps.product_id = :productId', { productId: filters.productId });

    return qb.orderBy('ps.created_at', 'DESC').getMany();
  }

  // ==================== SUSTAINABILITY INITIATIVES ====================

  async createInitiative(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      category: SustainabilityInitiative['category'];
      estimatedInvestment?: number;
      estimatedEmissionReduction?: number;
      kpis?: Record<string, any>;
      startDate?: Date;
      targetDate?: Date;
      ownerId?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<SustainabilityInitiative> {
    await this.validateOrgAccess(userId, organizationId);

    const initiative = this.initiativeRepo.create({
      organization_id: organizationId,
      ...data,
      status: 'planned',
    });

    const saved = await this.initiativeRepo.save(initiative);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sustainability_initiative_created',
      resource_type: 'sustainability_initiative',
      resource_id: saved.id,
      metadata: { category: data.category },
    });

    return saved;
  }

  async updateInitiativeProgress(
    organizationId: string,
    initiativeId: string,
    userId: string,
    data: {
      status?: SustainabilityInitiative['status'];
      actualInvestment?: number;
      actualEmissionReduction?: number;
      kpis?: Record<string, any>;
      completionDate?: Date;
    },
  ): Promise<SustainabilityInitiative> {
    const initiative = await this.initiativeRepo.findOne({ where: { id: initiativeId, organization_id: organizationId } });
    if (!initiative) throw new NotFoundException('Initiative not found');

    Object.assign(initiative, data);
    if (data.status === 'completed') initiative.completion_date = data.completionDate || new Date();

    const saved = await this.initiativeRepo.save(initiative);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'sustainability_initiative_updated',
      resource_type: 'sustainability_initiative',
      resource_id: initiativeId,
      metadata: data,
    });

    return saved;
  }

  async getInitiatives(
    organizationId: string,
    filters?: { status?: string; category?: string; ownerId?: string },
  ): Promise<SustainabilityInitiative[]> {
    const qb = this.initiativeRepo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.owner', 'o')
      .where('i.organization_id = :orgId', { org_id: organizationId });

    if (filters?.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters?.category) qb.andWhere('i.category = :category', { category: filters.category });
    if (filters?.ownerId) qb.andWhere('i.owner_id = :ownerId', { ownerId: filters.ownerId });

    return qb.orderBy('i.created_at', 'DESC').getMany();
  }

  // ==================== ANALYTICS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async aggregateDailyAnalytics(): Promise<void> {
    const organizations = await this.orgRepo.find({ where: { status: 'active' } });

    for (const org of organizations) {
      try {
        await this.aggregateOrganizationAnalytics(org.id);
      } catch (error) {
        this.logger.error(`Analytics aggregation failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  private async aggregateOrganizationAnalytics(organizationId: string): Promise<void> {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    yesterday.setHours(0, 0, 0, 0);
    const today = new Date(yesterday);
    today.setDate(today.getDate() + 1);

    // Aggregate emissions by scope
    const emissions = await this.emissionRecordRepo
      .createQueryBuilder('er')
      .select('er.scope', 'scope')
      .addSelect('SUM(er.emissions_co2e)', 'total')
      .where('er.organization_id = :orgId', { org_id: organizationId })
      .andWhere('er.period_start >= :yesterday', { yesterday })
      .andWhere('er.period_start < :today', { today })
      .groupBy('er.scope')
      .getRawMany();

    for (const e of emissions) {
      await this.analyticsRepo.upsert(
        { organization_id: organizationId, date: yesterday, metric_type: `emissions_${e.scope}`, value: Number(e.total), unit: 'tCO2e' },
        ['organization_id', 'date', 'metric_type'],
      );
    }

    // Total emissions
    const totalEmissions = emissions.reduce((sum, e) => sum + Number(e.total), 0);
    await this.analyticsRepo.upsert(
      { organization_id: organizationId, date: yesterday, metric_type: 'emissions_total', value: totalEmissions, unit: 'tCO2e' },
      ['organization_id', 'date', 'metric_type'],
    );

    // Active targets progress
    const targets = await this.targetRepo.find({ where: { organization_id: organizationId, status: 'active' } });
    for (const target of targets) {
      const progress = await this.calculateTargetProgress(organizationId, target);
      await this.analyticsRepo.upsert(
        { organization_id: organizationId, date: yesterday, metric_type: `target_progress_${target.id}`, value: progress, unit: 'percentage' },
        ['organization_id', 'date', 'metric_type'],
      );
    }
  }

  async getAnalytics(
    organizationId: string,
    filters?: { metricType?: string; fromDate?: Date; toDate?: Date; limit?: number },
  ): Promise<SustainabilityAnalytics[]> {
    const qb = this.analyticsRepo.createQueryBuilder('a').where('a.organization_id = :orgId', { org_id: organizationId });

    if (filters?.metricType) qb.andWhere('a.metric_type = :metricType', { metricType: filters.metricType });
    if (filters?.fromDate) qb.andWhere('a.date >= :fromDate', { fromDate: filters.fromDate });
    if (filters?.toDate) qb.andWhere('a.date <= :toDate', { toDate: filters.toDate });

    qb.orderBy('a.date', 'DESC');
    if (filters?.limit) qb.limit(filters.limit);

    return qb.getMany();
  }

  // ==================== UTILITIES ====================

  private async validateOrgAccess(userId: string, organization_id: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || user.organization_id !== organization_id) {
      throw new ForbiddenException('Access denied to organization');
    }
  }
}

// Need to import MoreThanOrEqual and LessThanOrEqual
import { MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
