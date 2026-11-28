import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import {
  ESGAssessment,
  ESGCategory,
  ESGMetricType,
  ESGReportingFramework,
  ESGAssessmentStatus,
  ESGRiskLevel,
  ESGAssessmentCreateRequest,
  ESGMetricInput,
  ESGReportRequest,
  ESGBenchmarkRequest,
} from './entities/esg.entity';
import {
  CarbonEmission,
  EmissionScope,
  EmissionSource,
  EmissionFactorSource,
  CarbonCredit,
  CarbonCreditType,
  CarbonCreditStatus,
  CarbonEmissionCreateRequest,
  CarbonFootprintRequest,
  CarbonFootprintResult,
  CarbonCreditCreateRequest,
  CarbonCreditRetirementRequest,
} from './entities/carbon.entity';
import { Supplier } from '../srm/entities/supplier.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { DocumentService } from '../document/document.service';

@Injectable()
export class ESGService {
  private readonly logger = new Logger(ESGService.name);

  // Emission factors database (simplified)
  private readonly emissionFactors: Record<EmissionSource, { factor: number; unit: string; source: EmissionFactorSource }> = {
    // Scope 1
    [EmissionSource.STATIONARY_COMBUSTION]: { factor: 2.5, unit: 'kg CO2e/liter diesel', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.MOBILE_COMBUSTION]: { factor: 2.68, unit: 'kg CO2e/liter gasoline', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.FUGITIVE_EMISSIONS]: { factor: 1, unit: 'kg CO2e/kg refrigerant', source: EmissionFactorSource.IPCC },
    [EmissionSource.PROCESS_EMISSIONS]: { factor: 1, unit: 'kg CO2e/tonne product', source: EmissionFactorSource.IPCC },

    // Scope 2
    [EmissionSource.PURCHASED_ELECTRICITY]: { factor: 0.5, unit: 'kg CO2e/kWh', source: EmissionFactorSource.IEA },
    [EmissionSource.PURCHASED_HEAT]: { factor: 0.2, unit: 'kg CO2e/kWh', source: EmissionFactorSource.IEA },
    [EmissionSource.PURCHASED_STEAM]: { factor: 0.15, unit: 'kg CO2e/kg steam', source: EmissionFactorSource.IEA },
    [EmissionSource.PURCHASED_COOLING]: { factor: 0.3, unit: 'kg CO2e/kWh', source: EmissionFactorSource.IEA },

    // Scope 3
    [EmissionSource.PURCHASED_GOODS_SERVICES]: { factor: 0.5, unit: 'kg CO2e/$ spent', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.CAPITAL_GOODS]: { factor: 0.4, unit: 'kg CO2e/$ spent', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.FUEL_ENERGY_RELATED]: { factor: 0.1, unit: 'kg CO2e/kWh', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.UPSTREAM_TRANSPORTATION]: { factor: 0.15, unit: 'kg CO2e/tonne-km', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.WASTE_OPERATIONS]: { factor: 0.5, unit: 'kg CO2e/kg waste', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.BUSINESS_TRAVEL]: { factor: 0.25, unit: 'kg CO2e/km', source: EmissionFactorSource.DEFRA },
    [EmissionSource.EMPLOYEE_COMMUTING]: { factor: 0.15, unit: 'kg CO2e/km', source: EmissionFactorSource.DEFRA },
    [EmissionSource.UPSTREAM_LEASED_ASSETS]: { factor: 0.3, unit: 'kg CO2e/$', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.DOWNSTREAM_TRANSPORTATION]: { factor: 0.15, unit: 'kg CO2e/tonne-km', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.PROCESSING_SOLD_PRODUCTS]: { factor: 0.2, unit: 'kg CO2e/kg product', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.USE_SOLD_PRODUCTS]: { factor: 0.1, unit: 'kg CO2e/kWh', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.END_OF_LIFE_TREATMENT]: { factor: 0.5, unit: 'kg CO2e/kg waste', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.DOWNSTREAM_LEASED_ASSETS]: { factor: 0.2, unit: 'kg CO2e/$', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.FRANCHISES]: { factor: 0.3, unit: 'kg CO2e/$ revenue', source: EmissionFactorSource.GHG_PROTOCOL },
    [EmissionSource.INVESTMENTS]: { factor: 0.05, unit: 'kg CO2e/$ invested', source: EmissionFactorSource.GHG_PROTOCOL },
  };

  constructor(
    @InjectRepository(ESGAssessment)
    private readonly assessmentRepo: Repository<ESGAssessment>,
    @InjectRepository(CarbonEmission)
    private readonly carbonRepo: Repository<CarbonEmission>,
    @InjectRepository(CarbonCredit)
    private readonly creditRepo: Repository<CarbonCredit>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly documentService: DocumentService,
  ) {}

  // ============================================================
  // ESG Assessments
  // ============================================================

  async createAssessment(request: ESGAssessmentCreateRequest): Promise<ESGAssessment> {
    const organization = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    if (!organization) throw new NotFoundException('Organization not found');
    if (request.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: { id: request.supplier_id, organization_id: request.organization_id } });
      if (!supplier) throw new NotFoundException('Supplier not found in this organization');
    }
    if (!Array.isArray(request.frameworks) || request.frameworks.length === 0) throw new BadRequestException('At least one reporting framework is required');
    if (!Array.isArray(request.metrics) || request.metrics.length === 0) throw new BadRequestException('At least one metric is required');
    const supportedFrameworks = new Set(Object.values(ESGReportingFramework));
    const unsupportedFramework = request.frameworks.find(framework => !supportedFrameworks.has(framework));
    if (unsupportedFramework) throw new BadRequestException(`Unsupported ESG framework: ${unsupportedFramework}`);
    const assessmentDate = new Date(request.assessment_date);
    if (!Number.isFinite(assessmentDate.getTime())) throw new BadRequestException('assessment_date must be a valid date');

    const supportedTypes = new Set(Object.values(ESGMetricType));
    const supportedCategories = new Set(Object.values(ESGCategory));
    const defaultWeight = 1 / request.metrics.length;
    const metrics = request.metrics.map((input: any) => {
      if (!supportedTypes.has(input.type)) throw new BadRequestException(`Unsupported ESG metric: ${input.type}`);
      if (!supportedCategories.has(input.category)) throw new BadRequestException(`Unsupported ESG metric category: ${input.category}`);
      if (typeof input.unit !== 'string' || !input.unit.trim()) throw new BadRequestException(`Unit is required for ${input.type}`);
      if (typeof input.value !== 'string' && !Number.isFinite(Number(input.value))) throw new BadRequestException(`Invalid value for ${input.type}`);
      const weight = input.weight === undefined ? defaultWeight : Number(input.weight);
      if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new BadRequestException(`Invalid weight for ${input.type}`);
      return {
        ...input,
        name: input.name || input.type.replace(/_/g, ' ').replace(/\b\w/g, (letter: string) => letter.toUpperCase()),
        weight,
        score: input.score === undefined ? this.scoreMetric(input) : input.score,
        data_quality: input.data_quality || 'reported',
        source: input.source || 'user_submitted',
        verification_status: input.verification_status || 'not_verified',
        last_updated: new Date(),
      };
    });

    // Calculate scores
    const scores = this.calculateScores(metrics);

    const assessment = this.assessmentRepo.create({
      ...request,
      metrics,
      assessment_date: assessmentDate,
      organization_id: request.organization_id,
      status: ESGAssessmentStatus.IN_PROGRESS,
      scores,
    });

    return this.assessmentRepo.save(assessment);
  }

  private scoreMetric(metric: { target?: number; value: number | string }): number {
    if (!metric.target) return 50;
    if (typeof metric.value === 'number') {
      const ratio = metric.value / metric.target;
      if (ratio >= 1) return 100;
      if (ratio >= 0.9) return 85;
      if (ratio >= 0.8) return 70;
      if (ratio >= 0.7) return 55;
      if (ratio >= 0.5) return 40;
      return 20;
    }
    if (metric.value === 'yes' || metric.value === 'true') return 100;
    if (metric.value === 'no' || metric.value === 'false') return 0;
    return 50;
  }

  private calculateScores(metrics: ESGAssessmentCreateRequest['metrics']): ESGAssessment['scores'] {
    const categoryScores = { environmental: 0, social: 0, governance: 0 };
    const categoryCounts = { environmental: 0, social: 0, governance: 0 };

    for (const metric of metrics) {
      let score = 50; // Default

      // Simple scoring based on target achievement
      if (metric.target && typeof metric.value === 'number') {
        const ratio = metric.value / metric.target;
        if (ratio >= 1) score = 100;
        else if (ratio >= 0.9) score = 85;
        else if (ratio >= 0.8) score = 70;
        else if (ratio >= 0.7) score = 55;
        else if (ratio >= 0.5) score = 40;
        else score = 20;
      } else if (metric.target && typeof metric.value === 'string') {
        // Boolean-like targets
        if (metric.value === 'yes' || metric.value === 'true') score = 100;
        else if (metric.value === 'no' || metric.value === 'false') score = 0;
        else score = 50;
      }

      categoryScores[metric.category] += score;
      categoryCounts[metric.category]++;
    }

    const environmental = categoryCounts.environmental > 0 ? categoryScores.environmental / categoryCounts.environmental : 0;
    const social = categoryCounts.social > 0 ? categoryScores.social / categoryCounts.social : 0;
    const governance = categoryCounts.governance > 0 ? categoryScores.governance / categoryCounts.governance : 0;
    const presentCategoryScores = [
      categoryCounts.environmental > 0 ? environmental : null,
      categoryCounts.social > 0 ? social : null,
      categoryCounts.governance > 0 ? governance : null,
    ].filter((score): score is number => score !== null);
    const overall = presentCategoryScores.length
      ? presentCategoryScores.reduce((sum, score) => sum + score, 0) / presentCategoryScores.length
      : 0;

    return {
      environmental: Math.round(environmental * 100) / 100,
      social: Math.round(social * 100) / 100,
      governance: Math.round(governance * 100) / 100,
      overall: Math.round(overall * 100) / 100,
      methodology: 'Simple target achievement scoring',
    };
  }

  async getAssessment(organizationId: string, assessmentId: string): Promise<ESGAssessment> {
    const assessment = await this.assessmentRepo.findOne({
      where: { id: assessmentId, organization_id: organizationId },
      relations: ['supplier', 'preparer', 'reviewer', 'approver'],
    });
    if (!assessment) throw new NotFoundException('ESG Assessment not found');
    return assessment;
  }

  async listAssessments(
    organizationId: string,
    options: { supplier_id?: string; status?: ESGAssessmentStatus; from?: Date; to?: Date; page?: number; limit?: number } = {},
  ): Promise<{ items: ESGAssessment[]; total: number }> {
    const qb = this.assessmentRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.supplier', 'supplier')
      .leftJoinAndSelect('a.preparer', 'preparer')
      .leftJoinAndSelect('a.reviewer', 'reviewer')
      .where('a.organization_id = :orgId', { orgId: organizationId });

    if (options.supplier_id) qb.andWhere('a.supplier_id = :supplierId', { supplierId: options.supplier_id });
    if (options.status) qb.andWhere('a.status = :status', { status: options.status });
    if (options.from) qb.andWhere('a.assessment_date >= :from', { from: options.from });
    if (options.to) qb.andWhere('a.assessment_date <= :to', { to: options.to });

    qb.orderBy('a.assessment_date', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async submitAssessment(organizationId: string, assessmentId: string, submittedBy: string): Promise<ESGAssessment> {
    const assessment = await this.getAssessment(organizationId, assessmentId);
    if (![ESGAssessmentStatus.IN_PROGRESS, ESGAssessmentStatus.REJECTED].includes(assessment.status)) {
      throw new BadRequestException(`Assessment cannot be submitted while ${assessment.status}`);
    }
    assessment.status = ESGAssessmentStatus.SUBMITTED;
    assessment.prepared_by = submittedBy;
    return this.assessmentRepo.save(assessment);
  }

  async reviewAssessment(
    organizationId: string,
    assessmentId: string,
    reviewedBy: string,
    approved: boolean,
    comments?: string,
  ): Promise<ESGAssessment> {
    const assessment = await this.getAssessment(organizationId, assessmentId);
    if (assessment.status !== ESGAssessmentStatus.SUBMITTED && assessment.status !== ESGAssessmentStatus.UNDER_REVIEW) {
      throw new BadRequestException(`Assessment cannot be reviewed while ${assessment.status}`);
    }
    assessment.status = approved ? ESGAssessmentStatus.APPROVED : ESGAssessmentStatus.REJECTED;
    assessment.reviewed_by = reviewedBy;
    assessment.reviewed_at = new Date();
    assessment.notes = (assessment.notes || '') + `\n[Review] ${approved ? 'Approved' : 'Rejected'}: ${comments || ''}`;
    return this.assessmentRepo.save(assessment);
  }

  async generateReport(request: ESGReportRequest, userId?: string): Promise<{
    id: string;
    framework: ESGReportRequest['framework'];
    period_start: Date;
    period_end: Date;
    format: ESGReportRequest['format'];
    status: 'completed';
    report: any;
    download_url?: string;
  }> {
    const assessments = await this.assessmentRepo.find({
      where: {
        organization_id: request.organization_id,
        supplier_id: request.supplier_id,
        assessment_date: Between(request.period_start, request.period_end),
      },
    });

    if (assessments.length === 0) {
      throw new NotFoundException('No assessments found for the period');
    }

    // Generate report based on framework
    const report = this.buildFrameworkReport(assessments, request.framework);
    const id = randomUUID();
    await this.ds.query(
      `INSERT INTO esg_reports (id, organization_id, supplier_id, framework, period_start, period_end, format, status, report, download_url, created_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed', $8, NULL, $9, NOW())`,
      [id, request.organization_id, request.supplier_id || null, request.framework, request.period_start, request.period_end, request.format || 'json', JSON.stringify(report), userId || null],
    );
    return {
      id,
      framework: request.framework,
      period_start: request.period_start,
      period_end: request.period_end,
      format: request.format || 'json',
      status: 'completed',
      report,
    };
  }

  async listReports(organizationId: string, page = 1, limit = 100): Promise<{ items: any[]; total: number }> {
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const safeLimit = Math.min(200, Math.max(1, Math.floor(Number(limit) || 100)));
    const [items, count] = await Promise.all([
      this.ds.query(
        `SELECT id, framework, period_start, period_end, format, status, download_url, created_at
         FROM esg_reports WHERE organization_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [organizationId, safeLimit, (safePage - 1) * safeLimit],
      ),
      this.ds.query(`SELECT COUNT(*) FROM esg_reports WHERE organization_id = $1`, [organizationId]),
    ]);
    return { items, total: Number(count[0]?.count || 0) };
  }

  private buildFrameworkReport(assessments: ESGAssessment[], framework: ESGReportingFramework): any {
    const latest = assessments[0];

    const baseReport = {
      framework,
      period: {
        start: assessments.reduce((min, a) => a.period_start < min ? a.period_start : min, assessments[0].period_start),
        end: assessments.reduce((max, a) => a.period_end > max ? a.period_end : max, assessments[0].period_end),
      },
      organization: { id: latest.organization_id },
      supplier: latest.supplier_id ? { id: latest.supplier_id } : null,
      scores: latest.scores,
      metrics: latest.metrics,
      risk_assessment: latest.risk_assessment,
      targets: latest.targets,
      initiatives: latest.initiatives,
      certifications: latest.certifications,
      generated_at: new Date(),
    };

    // Framework-specific formatting
    switch (framework) {
      case ESGReportingFramework.GRI:
        return { ...baseReport, standard: 'GRI Standards', disclosures: this.mapToGRI(latest.metrics) };
      case ESGReportingFramework.SASB:
        return { ...baseReport, standard: 'SASB Standards', topics: this.mapToSASB(latest.metrics) };
      case ESGReportingFramework.TCFD:
        return { ...baseReport, standard: 'TCFD Recommendations', pillars: this.mapToTCFD(latest) };
      case ESGReportingFramework.CSRD:
        return { ...baseReport, standard: 'CSRD/ESRS', data_points: this.mapToESRS(latest.metrics) };
      default:
        return baseReport;
    }
  }

  private mapToGRI(metrics: ESGAssessment['metrics']): Record<string, any> {
    // Map to GRI disclosure numbers
    return {};
  }

  private mapToSASB(metrics: ESGAssessment['metrics']): Record<string, any> {
    return {};
  }

  private mapToTCFD(assessment: ESGAssessment): Record<string, any> {
    return {
      governance: assessment.metrics.filter(m => m.category === ESGCategory.GOVERNANCE),
      strategy: assessment.targets,
      risk_management: assessment.risk_assessment,
      metrics_targets: assessment.metrics.filter(m => m.category !== ESGCategory.GOVERNANCE),
    };
  }

  private mapToESRS(metrics: ESGAssessment['metrics']): Record<string, any> {
    return {};
  }

  async benchmark(request: ESGBenchmarkRequest): Promise<{
    metrics: Record<string, {
      organization_value: number | null;
      peer_median: number | null;
      peer_25th: number | null;
      peer_75th: number | null;
      industry_avg: number | null;
      top_quartile: number | null;
      percentile: number | null;
    }>;
    benchmarks: Array<{ metric: ESGMetricType; organization_value: number | null; peer_median: number | null; peer_25th: number | null; peer_75th: number | null; percentile: number | null }>;
    has_peer_data: boolean;
    message: string;
  }> {
    if (!request.metrics.length) throw new BadRequestException('At least one metric is required');
    const organization = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    if (!organization) throw new NotFoundException('Organization not found');

    const assessment = await this.assessmentRepo.findOne({
      where: { organization_id: request.organization_id, status: ESGAssessmentStatus.APPROVED },
      order: { assessment_date: 'DESC' },
    });
    const values = new Map<ESGMetricType, number>();
    for (const metric of assessment?.metrics || []) {
      const value = Number(metric.value);
      if (Number.isFinite(value)) values.set(metric.type, value);
    }

    // Peer statistics require a governed, consented benchmark dataset. Until one is configured,
    // return real organization values and explicit null peer fields instead of fabricated numbers.
    const metrics = Object.fromEntries(request.metrics.map(metric => {
      const organizationValue = values.get(metric) ?? null;
      return [metric, {
        organization_value: organizationValue,
        peer_median: null,
        peer_25th: null,
        peer_75th: null,
        industry_avg: null,
        top_quartile: null,
        percentile: null,
      }];
    }));
    const benchmarks = request.metrics.map(metric => ({
      metric,
      organization_value: metrics[metric].organization_value,
      peer_median: null,
      peer_25th: null,
      peer_75th: null,
      percentile: null,
    }));

    return {
      metrics,
      benchmarks,
      has_peer_data: false,
      message: assessment
        ? 'Organization values come from the latest approved assessment. Peer comparison data is not configured.'
        : 'No approved ESG assessment or peer comparison dataset is available yet.',
    };
  }

  // ============================================================
  // Carbon Accounting
  // ============================================================

  async recordEmission(request: CarbonEmissionCreateRequest): Promise<CarbonEmission> {
    const organization = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    if (!organization) throw new NotFoundException('Organization not found');
    if (request.supplier_id) {
      const supplier = await this.supplierRepo.findOne({ where: { id: request.supplier_id, organization_id: request.organization_id } });
      if (!supplier) throw new NotFoundException('Supplier not found in this organization');
    }
    if (request.shipment_id) {
      const shipment = await this.ds.getRepository(Shipment).findOne({ where: { id: request.shipment_id, organization_id: request.organization_id } });
      if (!shipment) throw new NotFoundException('Shipment not found in this organization');
    }
    if (!Object.values(EmissionScope).includes(request.scope)) throw new BadRequestException('Unsupported emissions scope');
    if (!Object.values(EmissionSource).includes(request.source)) throw new BadRequestException('Unsupported emissions source');
    if (!Object.values(EmissionFactorSource).includes(request.emission_factor_source)) throw new BadRequestException('Unsupported emission factor source');
    const periodStart = new Date(request.period_start);
    const periodEnd = new Date(request.period_end);
    const activityAmount = Number(request.activity_amount);
    const emissionFactor = Number(request.emission_factor);
    if (!Number.isFinite(periodStart.getTime()) || !Number.isFinite(periodEnd.getTime()) || periodEnd < periodStart) {
      throw new BadRequestException('Emission period must contain valid ordered dates');
    }
    if (!Number.isFinite(activityAmount) || activityAmount < 0 || !Number.isFinite(emissionFactor) || emissionFactor < 0) {
      throw new BadRequestException('Activity amount and emission factor must be non-negative numbers');
    }
    const co2e = activityAmount * emissionFactor / 1000; // Convert kg to tonnes

    const emission = this.carbonRepo.create({
      ...request,
      organization_id: request.organization_id,
      period_start: periodStart,
      period_end: periodEnd,
      activity_amount: activityAmount,
      emission_factor: emissionFactor,
      co2e_tonnes: co2e,
    });

    return this.carbonRepo.save(emission);
  }

  async listEmissions(
    organizationId: string,
    options: { limit?: number; offset?: number; scope?: EmissionScope; source?: EmissionSource } = {},
  ): Promise<{ items: CarbonEmission[]; total: number }> {
    const requestedLimit = Number(options.limit ?? 20);
    const requestedOffset = Number(options.offset ?? 0);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(100, Math.max(1, Math.trunc(requestedLimit)))
      : 20;
    const offset = Number.isFinite(requestedOffset)
      ? Math.max(0, Math.trunc(requestedOffset))
      : 0;
    const qb = this.carbonRepo
      .createQueryBuilder('emission')
      .where('emission.organization_id = :organizationId', { organizationId });

    if (options.scope) qb.andWhere('emission.scope = :scope', { scope: options.scope });
    if (options.source) qb.andWhere('emission.source = :source', { source: options.source });

    const [items, total] = await qb
      .orderBy('emission.period_start', 'DESC')
      .addOrderBy('emission.created_at', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { items, total };
  }

  async calculateFootprint(request: CarbonFootprintRequest): Promise<CarbonFootprintResult> {
    const periodStart = new Date(request.period_start);
    const periodEnd = new Date(request.period_end);
    if (!Number.isFinite(periodStart.getTime()) || !Number.isFinite(periodEnd.getTime()) || periodEnd < periodStart) {
      throw new BadRequestException('Footprint period must contain valid ordered dates');
    }
    if (request.scopes?.some((scope) => !Object.values(EmissionScope).includes(scope))) {
      throw new BadRequestException('Footprint contains an unsupported emissions scope');
    }
    const organization = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    if (!organization) throw new NotFoundException('Organization not found');
    const qb = this.carbonRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: request.organization_id })
      .andWhere('c.period_start >= :start', { start: periodStart })
      .andWhere('c.period_end <= :end', { end: periodEnd });

    if (request.include_suppliers) {
      qb.leftJoinAndSelect('c.supplier', 'supplier', 'supplier.organization_id = :orgId', { orgId: request.organization_id });
    }
    if (request.include_shipments) {
      qb.leftJoinAndSelect('c.shipment', 'shipment', 'shipment.organization_id = :orgId', { orgId: request.organization_id });
    }

    if (request.scopes && request.scopes.length > 0) {
      qb.andWhere('c.scope IN (:...scopes)', { scopes: request.scopes });
    }

    const emissions = await qb.getMany();

    const result: CarbonFootprintResult = {
      total_co2e: 0,
      by_scope: { [EmissionScope.SCOPE1]: 0, [EmissionScope.SCOPE2]: 0, [EmissionScope.SCOPE3]: 0 },
      by_source: Object.values(EmissionSource).reduce((sources, source) => {
        sources[source] = 0;
        return sources;
      }, {} as Record<EmissionSource, number>),
      by_facility: {},
      by_supplier: {},
      ...(request.include_shipments ? { by_shipment: {} } : {}),
      uncertainty: 0,
      methodology: 'GHG Protocol Corporate Standard',
    };

    let totalUncertainty = 0;
    let uncertaintyCount = 0;

    for (const e of emissions) {
      result.total_co2e += Number(e.co2e_tonnes);
      result.by_scope[e.scope] = (result.by_scope[e.scope] || 0) + Number(e.co2e_tonnes);
      result.by_source[e.source] = (result.by_source[e.source] || 0) + Number(e.co2e_tonnes);

      if (e.facility_name) {
        result.by_facility[e.facility_name] = (result.by_facility[e.facility_name] || 0) + Number(e.co2e_tonnes);
      }

      if (e.supplier) {
        result.by_supplier[e.supplier.name] = (result.by_supplier[e.supplier.name] || 0) + Number(e.co2e_tonnes);
      }
      if (e.shipment && result.by_shipment) {
        const shipmentKey = e.shipment.tracking_number || e.shipment.id;
        result.by_shipment[shipmentKey] = (result.by_shipment[shipmentKey] || 0) + Number(e.co2e_tonnes);
      }

      if (e.uncertainty_pct) {
        totalUncertainty += Number(e.uncertainty_pct);
        uncertaintyCount++;
      }
    }

    result.uncertainty = uncertaintyCount > 0 ? totalUncertainty / uncertaintyCount : 0;

    return result;
  }

  async getEmissionFactors(): Promise<Record<EmissionSource, { factor: number; unit: string; source: EmissionFactorSource }>> {
    return this.emissionFactors;
  }

  async estimateEmission(
    source: EmissionSource,
    activityAmount: number,
    activityUnit: string,
  ): Promise<{ co2e_tonnes: number; factor_used: number; source: EmissionFactorSource }> {
    const factorData = this.emissionFactors[source];
    if (!factorData) {
      throw new BadRequestException(`No emission factor available for source: ${source}`);
    }
    if (!Number.isFinite(Number(activityAmount)) || Number(activityAmount) < 0) {
      throw new BadRequestException('activityAmount must be a non-negative number');
    }
    const canonicalUnit = (value: string): string => {
      const unit = String(value || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
      if (/\b(l|liter|liters|litre|litres)\b/.test(unit)) return 'liter';
      if (/\b(kwh|kilowatt hours?)\b/.test(unit)) return 'kwh';
      if (/tonne\s*km|tonnes\s*km|ton kilometer/.test(unit)) return 'tonne-km';
      if (/\b(km|kilometer|kilometers|kilometre|kilometres)\b/.test(unit)) return 'km';
      if (unit.includes('refrigerant')) return 'kg-refrigerant';
      if (unit.includes('steam')) return 'kg-steam';
      if (unit.includes('waste')) return 'kg-waste';
      if (/\b(tonne|tonnes|metric ton|metric tons|ton|tons|product)\b/.test(unit)) return 'tonne';
      if (unit.includes('$') || unit.includes('usd') || unit.includes('dollar') || unit.includes('spent') || unit.includes('revenue') || unit.includes('invested')) return 'currency';
      return unit;
    };
    const expectedUnit = factorData.unit.split('/').pop() || '';
    if (!canonicalUnit(activityUnit) || canonicalUnit(activityUnit) !== canonicalUnit(expectedUnit)) {
      throw new BadRequestException(`Activity unit '${activityUnit}' does not match factor unit '${expectedUnit}'`);
    }
    const co2e = Number(activityAmount) * factorData.factor / 1000; // factor data is in kg CO2e per activity unit

    return {
      co2e_tonnes: co2e,
      factor_used: factorData.factor,
      source: factorData.source,
    };
  }

  // ============================================================
  // Carbon Credits
  // ============================================================

  async createCarbonCredit(request: CarbonCreditCreateRequest): Promise<CarbonCredit> {
    const organization = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    if (!organization) throw new NotFoundException('Organization not found');
    if (!Object.values(CarbonCreditType).includes(request.credit_type)) throw new BadRequestException('Unsupported carbon credit registry');
    if (!Number.isFinite(Number(request.quantity_tonnes)) || Number(request.quantity_tonnes) <= 0) {
      throw new BadRequestException('quantity_tonnes must be greater than zero');
    }
    if (request.price_per_tonne !== undefined && (!Number.isFinite(Number(request.price_per_tonne)) || Number(request.price_per_tonne) < 0)) {
      throw new BadRequestException('price_per_tonne must be a non-negative number');
    }
    const credit = this.creditRepo.create({
      ...request,
      organization_id: request.organization_id,
      available_quantity: request.quantity_tonnes,
      status: CarbonCreditStatus.AVAILABLE,
    });

    return this.creditRepo.save(credit);
  }

  async retireCarbonCredit(organizationId: string, request: CarbonCreditRetirementRequest): Promise<CarbonCredit> {
    const quantity = Number(request.quantity_tonnes);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new BadRequestException('quantity_tonnes must be greater than zero');
    if (!request.retirement_reason?.trim()) throw new BadRequestException('retirement_reason is required');
    const result = await this.creditRepo.createQueryBuilder()
      .update(CarbonCredit)
      .set({
        retired_quantity: () => `COALESCE(retired_quantity, 0) + ${quantity}`,
        available_quantity: () => `available_quantity - ${quantity}`,
        retirement_date: new Date(),
        retirement_reason: request.retirement_reason.trim(),
      })
      .where('id = :creditId AND organization_id = :organizationId AND available_quantity >= :quantity', {
        creditId: request.credit_id,
        organizationId,
        quantity,
      })
      .execute();
    if (!result.affected) {
      const credit = await this.creditRepo.findOne({ where: { id: request.credit_id, organization_id: organizationId } });
      if (!credit) throw new NotFoundException('Carbon credit not found');
      throw new BadRequestException('Insufficient available quantity');
    }

    const updated = await this.creditRepo.findOne({ where: { id: request.credit_id, organization_id: organizationId } });
    if (!updated) throw new NotFoundException('Carbon credit not found');
    if (Number(updated.available_quantity) <= 0 && updated.status !== CarbonCreditStatus.RETIRED) {
      updated.status = CarbonCreditStatus.RETIRED;
      return this.creditRepo.save(updated);
    }
    return updated;
  }

  async getCarbonCredits(
    organizationId: string,
    options: { status?: CarbonCreditStatus; page?: number; limit?: number } = {},
  ): Promise<{ items: CarbonCredit[]; total: number }> {
    const qb = this.creditRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId: organizationId });

    if (options.status) qb.andWhere('c.status = :status', { status: options.status });

    qb.orderBy('c.created_at', 'DESC')
      .skip((options.page - 1 || 0) * (options.limit || 20))
      .take(options.limit || 20);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ============================================================
  // Statistics
  // ============================================================

  async getESGStats(organizationId: string): Promise<{
    total_assessments: number;
    by_status: Record<string, number>;
    by_framework: Record<string, number>;
    avg_scores: { environmental: number; social: number; governance: number; overall: number };
    total_carbon_tonnes: number;
    carbon_by_scope: Record<string, number>;
    active_credits: number;
    retired_credits_tonnes: number;
  }> {
    const assessments = await this.assessmentRepo.find({ where: { organization_id: organizationId } });
    const emissions = await this.carbonRepo.find({ where: { organization_id: organizationId } });
    const credits = await this.creditRepo.find({ where: { organization_id: organizationId } });

    const stats = {
      total_assessments: assessments.length,
      by_status: {} as Record<string, number>,
      by_framework: {} as Record<string, number>,
      avg_scores: { environmental: 0, social: 0, governance: 0, overall: 0 },
      total_carbon_tonnes: 0,
      carbon_by_scope: { [EmissionScope.SCOPE1]: 0, [EmissionScope.SCOPE2]: 0, [EmissionScope.SCOPE3]: 0 },
      active_credits: 0,
      retired_credits_tonnes: 0,
    };

    let envSum = 0, socSum = 0, govSum = 0, ovrSum = 0, scoreCount = 0;

    for (const a of assessments) {
      stats.by_status[a.status] = (stats.by_status[a.status] || 0) + 1;
      for (const f of a.frameworks) {
        stats.by_framework[f] = (stats.by_framework[f] || 0) + 1;
      }
      if (a.scores) {
        envSum += a.scores.environmental;
        socSum += a.scores.social;
        govSum += a.scores.governance;
        ovrSum += a.scores.overall;
        scoreCount++;
      }
    }

    for (const e of emissions) {
      stats.total_carbon_tonnes += Number(e.co2e_tonnes);
      stats.carbon_by_scope[e.scope] = (stats.carbon_by_scope[e.scope] || 0) + Number(e.co2e_tonnes);
    }

    for (const c of credits) {
      if (c.status === CarbonCreditStatus.AVAILABLE) stats.active_credits++;
      stats.retired_credits_tonnes += Number(c.retired_quantity);
    }

    stats.avg_scores = scoreCount > 0 ? {
      environmental: Math.round((envSum / scoreCount) * 100) / 100,
      social: Math.round((socSum / scoreCount) * 100) / 100,
      governance: Math.round((govSum / scoreCount) * 100) / 100,
      overall: Math.round((ovrSum / scoreCount) * 100) / 100,
    } : { environmental: 0, social: 0, governance: 0, overall: 0 };

    return stats;
  }
}
