import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  PriceWaterfallAnalysis,
  WaterfallAnalysisStatus,
} from '../entities/price-waterfall-analysis.entity';
import { PriceWaterfallStep, WaterfallStepType } from '../entities/price-waterfall-step.entity';
import { MarginLeakageFinding, LeakageType, LeakageSeverity } from '../entities/margin-leakage-finding.entity';
import { PriceOverrideAudit, PriceOverrideStatus } from '../entities/price-override-audit.entity';
import {
  CreateWaterfallAnalysisDto,
  UpdateWaterfallAnalysisDto,
  ListWaterfallAnalysesDto,
  AddWaterfallStepDto,
  BulkAddStepsDto,
  UpdateFindingStatusDto,
  ListLeakageFindingsDto,
  CreatePriceOverrideDto,
  ReviewPriceOverrideDto,
  ListPriceOverridesDto,
} from '../dto';
import { LeakageFindingStatus } from '../entities/margin-leakage-finding.entity';

@Injectable()
export class PriceWaterfallService {
  private readonly logger = new Logger(PriceWaterfallService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PriceWaterfallAnalysis)
    private readonly analysisRepository: Repository<PriceWaterfallAnalysis>,
    @InjectRepository(PriceWaterfallStep)
    private readonly stepRepository: Repository<PriceWaterfallStep>,
    @InjectRepository(MarginLeakageFinding)
    private readonly findingRepository: Repository<MarginLeakageFinding>,
    @InjectRepository(PriceOverrideAudit)
    private readonly overrideRepository: Repository<PriceOverrideAudit>,
  ) {}

  async createAnalysis(organizationId: string, dto: CreateWaterfallAnalysisDto, userId: string): Promise<PriceWaterfallAnalysis> {
    const count = await this.analysisRepository.count({ where: { organizationId } });
    const analysisNumber = `PW-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(3, '0')}`;

    const analysis = this.analysisRepository.create({
      ...dto,
      organizationId,
      ownerId: userId,
      analysisNumber,
      status: WaterfallAnalysisStatus.DRAFT,
      totalDeductions: 0,
      pocketPrice: dto.listPrice,
      pocketMarginPct: 0,
      targetMarginPct: dto.targetMarginPct ?? 0,
      totalLeakageAmount: 0,
    });

    return await this.analysisRepository.save(analysis);
  }

  async listAnalyses(organizationId: string, filters: ListWaterfallAnalysesDto): Promise<{ data: PriceWaterfallAnalysis[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.analysisRepository.createQueryBuilder('a').where('a.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('a.status = :status', { status: filters.status });
    if (filters.customerId) query.andWhere('a.customerId = :customerId', { customerId: filters.customerId });
    if (filters.productId) query.andWhere('a.productId = :productId', { productId: filters.productId });
    if (filters.search) {
      query.andWhere('(a.name ILIKE :search OR a.analysisNumber ILIKE :search OR a.customerName ILIKE :search OR a.productName ILIKE :search)', { search: `%${filters.search}%` });
    }

    const [data, total] = await query.orderBy('a.createdAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async findAnalysisById(organizationId: string, id: string): Promise<PriceWaterfallAnalysis> {
    const analysis = await this.analysisRepository.findOne({
      where: { id, organizationId },
      relations: ['steps', 'findings'],
    });
    if (!analysis) throw new NotFoundException(`Price waterfall analysis not found: ${id}`);
    return analysis;
  }

  async updateAnalysis(organizationId: string, id: string, dto: UpdateWaterfallAnalysisDto): Promise<PriceWaterfallAnalysis> {
    const analysis = await this.findAnalysisById(organizationId, id);
    Object.assign(analysis, dto);
    return await this.analysisRepository.save(analysis);
  }

  async deleteAnalysis(organizationId: string, id: string): Promise<void> {
    const analysis = await this.findAnalysisById(organizationId, id);
    await this.analysisRepository.remove(analysis);
  }

  async addStep(organizationId: string, analysisId: string, dto: AddWaterfallStepDto): Promise<PriceWaterfallStep> {
    const analysis = await this.findAnalysisById(organizationId, analysisId);
    if (analysis.status !== WaterfallAnalysisStatus.DRAFT && analysis.status !== WaterfallAnalysisStatus.IN_PROGRESS) {
      throw new BadRequestException('Cannot add steps to a completed analysis');
    }

    const lastStep = await this.stepRepository.findOne({
      where: { analysisId, organizationId },
      order: { sequence: 'DESC' },
    });
    const sequence = (lastStep?.sequence ?? 0) + 1;

    const step = this.stepRepository.create({
      ...dto,
      organizationId,
      analysisId,
      sequence,
    });
    const savedStep = await this.stepRepository.save(step);

    await this.recomputeWaterfall(organizationId, analysisId, analysis.listPrice);

    return savedStep;
  }

  async addStepsBulk(organizationId: string, analysisId: string, dto: BulkAddStepsDto): Promise<PriceWaterfallStep[]> {
    const analysis = await this.findAnalysisById(organizationId, analysisId);
    const lastStep = await this.stepRepository.findOne({
      where: { analysisId, organizationId },
      order: { sequence: 'DESC' },
    });
    let sequence = lastStep?.sequence ?? 0;

    const saved: PriceWaterfallStep[] = [];
    const now = new Date();
    for (const stepDto of dto.steps) {
      sequence += 1;
      const step = this.stepRepository.create({
        ...stepDto,
        organizationId,
        analysisId,
        sequence,
      });
      saved.push(await this.stepRepository.save(step));
    }

    await this.recomputeWaterfall(organizationId, analysisId, analysis.listPrice);
    return saved;
  }

  private async recomputeWaterfall(organizationId: string, analysisId: string, listPrice: number): Promise<void> {
    const steps = await this.stepRepository.find({ where: { analysisId, organizationId }, order: { sequence: 'ASC' } });

    let cumulative = listPrice;
    for (const step of steps) {
      cumulative -= step.amount;
      step.cumulativeAmount = cumulative;
      step.percentOfList = listPrice > 0 ? (step.amount / listPrice) * 100 : 0;
      await this.stepRepository.save(step);
    }

    const pocketPrice = cumulative;
    const totalDeductions = steps.reduce((s, step) => s + step.amount, 0);
    const pocketMarginPct = listPrice > 0 ? ((listPrice - pocketPrice) / listPrice) * 100 : 0;

    await this.analysisRepository.update({ id: analysisId, organizationId }, {
      totalDeductions,
      pocketPrice,
      pocketMarginPct,
      status: WaterfallAnalysisStatus.IN_PROGRESS,
    });
  }

  async completeAnalysis(organizationId: string, id: string): Promise<PriceWaterfallAnalysis> {
    const analysis = await this.findAnalysisById(organizationId, id);
    analysis.status = WaterfallAnalysisStatus.COMPLETE;
    return await this.analysisRepository.save(analysis);
  }

  async listLeakageFindings(organizationId: string, filters: ListLeakageFindingsDto): Promise<{ data: MarginLeakageFinding[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.findingRepository.createQueryBuilder('f').where('f.organizationId = :organizationId', { organizationId });

    if (filters.leakageType) query.andWhere('f.leakageType = :type', { type: filters.leakageType });
    if (filters.severity) query.andWhere('f.severity = :severity', { severity: filters.severity });
    if (filters.status) query.andWhere('f.status = :status', { status: filters.status });
    if (filters.search) {
      query.andWhere('(f.description ILIKE :search OR f.rootCause ILIKE :search OR f.customerName ILIKE :search OR f.productName ILIKE :search)', { search: `%${filters.search}%` });
    }

    const [data, total] = await query.orderBy('f.severity', 'ASC').addOrderBy('f.amountAtRisk', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async updateFindingStatus(organizationId: string, id: string, dto: UpdateFindingStatusDto): Promise<MarginLeakageFinding> {
    const finding = await this.findingRepository.findOne({ where: { id, organizationId } });
    if (!finding) throw new NotFoundException(`Margin leakage finding not found: ${id}`);

    Object.assign(finding, dto);
    if (dto.recoveredAmount) {
      finding.recoveredAmount = dto.recoveredAmount;
    }
    if (dto.status === 'recovered' || dto.status === 'written_off') {
      const date = new Date();
      finding.resolvedAt = date;
    }

    return await this.findingRepository.save(finding);
  }

  async createPriceOverride(organizationId: string, dto: CreatePriceOverrideDto, userId: string): Promise<PriceOverrideAudit> {
    const count = await this.overrideRepository.count({ where: { organizationId } });
    const overrideNumber = `PO-${Date.now().toString(36).toUpperCase()}-${String(count + 1).padStart(3, '0')}`;

    const marginImpact = Math.max(0, dto.listPrice - dto.overridePrice);
    const marginImpactPct = dto.listPrice > 0 ? (marginImpact / dto.listPrice) * 100 : 0;
    const totalMarginImpact = marginImpact * (dto.quantity ?? 1);

    const override = this.overrideRepository.create({
      ...dto,
      organizationId,
      overrideNumber,
      requestedById: userId,
      status: PriceOverrideStatus.PENDING,
      discountPct: dto.listPrice > 0 ? ((dto.listPrice - dto.overridePrice) / dto.listPrice) * 100 : 0,
      marginImpactPct,
      totalMarginImpact,
    });

    return await this.overrideRepository.save(override);
  }

  async listPriceOverrides(organizationId: string, filters: ListPriceOverridesDto): Promise<{ data: PriceOverrideAudit[]; total: number }> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const skip = (page - 1) * limit;

    const query = this.overrideRepository.createQueryBuilder('o').where('o.organizationId = :organizationId', { organizationId });

    if (filters.status) query.andWhere('o.status = :status', { status: filters.status });
    if (filters.customerId) query.andWhere('o.customerId = :customerId', { customerId: filters.customerId });
    if (filters.productId) query.andWhere('o.productId = :productId', { productId: filters.productId });
    if (filters.requestedById) query.andWhere('o.requestedById = :requestedById', { requestedById: filters.requestedById });

    const [data, total] = await query.orderBy('o.requestedAt', 'DESC').skip(skip).take(limit).getManyAndCount();
    return { data, total };
  }

  async reviewPriceOverride(organizationId: string, id: string, dto: ReviewPriceOverrideDto, reviewerId: string): Promise<PriceOverrideAudit> {
    const override = await this.overrideRepository.findOne({ where: { id, organizationId } });
    if (!override) throw new NotFoundException(`Price override not found: ${id}`);
    if (override.status !== PriceOverrideStatus.PENDING) throw new BadRequestException('Only pending overrides can be reviewed');

    override.status = dto.decision;
    override.approvedById = reviewerId;
    override.approvalNotes = dto.approvalNotes ?? null;
    override.approvedAt = new Date();

    return await this.overrideRepository.save(override);
  }

  async autoDetectLeakage(organizationId: string): Promise<{ created: number; totalAmount: number }> {
    const analyses = await this.analysisRepository.find({ where: { organizationId } });
    let created = 0;
    let totalAmount = 0;

    for (const analysis of analyses) {
      const steps = await this.stepRepository.find({ where: { analysisId: analysis.id, organizationId } });

      // Detect cumulative discount creep
      const onInvoiceSteps = steps.filter((s) => s.stepType === WaterfallStepType.ON_INVOICE_DISCOUNT);
      const totalOnInvoiceDiscount = onInvoiceSteps.reduce((s, step) => s + step.amount, 0);
      if (totalOnInvoiceDiscount > analysis.listPrice * 0.3) {
        const existing = await this.findingRepository.findOne({
          where: { organizationId, analysisId: analysis.id, leakageType: LeakageType.PRICE_OVERRIDE_CREEP, status: LeakageFindingStatus.OPEN },
        });
        if (!existing) {
          const finding = this.findingRepository.create({
            organizationId,
            analysisId: analysis.id,
            leakageType: LeakageType.PRICE_OVERRIDE_CREEP,
            description: `On-invoice discounts exceed 30% of list price in analysis ${analysis.analysisNumber}`,
            amountAtRisk: totalOnInvoiceDiscount,
            severity: LeakageSeverity.HIGH,
            customerName: analysis.customerName,
            productName: analysis.productName,
            evidence: { analysisId: analysis.id, totalOnInvoiceDiscount, listPrice: analysis.listPrice },
          });
          await this.findingRepository.save(finding);
          created += 1;
          totalAmount += totalOnInvoiceDiscount;
        }
      }

      // Detect excessive off-invoice deductions
      const offInvoiceSteps = steps.filter((s) => s.stepType === WaterfallStepType.OFF_INVOICE_DEDUCTION);
      const totalOffInvoice = offInvoiceSteps.reduce((s, step) => s + step.amount, 0);
      if (totalOffInvoice > analysis.listPrice * 0.15) {
        const existing = await this.findingRepository.findOne({
          where: { organizationId, analysisId: analysis.id, leakageType: LeakageType.OFF_INVOICE_CREEP, status: LeakageFindingStatus.OPEN },
        });
        if (!existing) {
          const finding = this.findingRepository.create({
            organizationId,
            analysisId: analysis.id,
            leakageType: LeakageType.OFF_INVOICE_CREEP,
            description: `Off-invoice deductions exceed 15% of list price in analysis ${analysis.analysisNumber}`,
            amountAtRisk: totalOffInvoice,
            severity: LeakageSeverity.MEDIUM,
            customerName: analysis.customerName,
            productName: analysis.productName,
            evidence: { analysisId: analysis.id, totalOffInvoice, listPrice: analysis.listPrice },
          });
          await this.findingRepository.save(finding);
          created += 1;
          totalAmount += totalOffInvoice;
        }
      }
    }

    return { created, totalAmount };
  }

  async getStats(organizationId: string): Promise<{
    totalAnalyses: number;
    completedAnalyses: number;
    totalLeakageAmount: number;
    totalRecoveredAmount: number;
    openFindings: number;
    criticalFindings: number;
    pendingOverrides: number;
    averagePocketMarginPct: number;
  }> {
    const [analyses, analysesTotal] = await this.analysisRepository.findAndCount({ where: { organizationId } });
    const [findings, findingsTotal] = await this.findingRepository.findAndCount({ where: { organizationId } });
    const openFindings = await this.findingRepository.count({ where: { organizationId, status: LeakageFindingStatus.OPEN } });
    const criticalFindings = await this.findingRepository.count({ where: { organizationId, severity: LeakageSeverity.CRITICAL } });
    const [overrides, overridesTotal] = await this.overrideRepository.findAndCount({ where: { organizationId } });
    const pendingOverrides = await this.overrideRepository.count({ where: { organizationId, status: PriceOverrideStatus.PENDING } });

    const totalLeakageAmount = analyses.reduce((s, a) => s + (a.totalLeakageAmount ?? 0), 0);
    const totalRecoveredAmount = findings.reduce((s, f) => s + (f.recoveredAmount ?? 0), 0);
    const averagePocketMarginPct = analyses.length > 0 ? analyses.reduce((s, a) => s + (a.pocketMarginPct ?? 0), 0) / analyses.length : 0;

    return {
      totalAnalyses: analysesTotal,
      completedAnalyses: analyses.filter((a) => a.status === WaterfallAnalysisStatus.COMPLETE).length,
      totalLeakageAmount,
      totalRecoveredAmount,
      openFindings,
      criticalFindings,
      pendingOverrides,
      averagePocketMarginPct: Math.round(averagePocketMarginPct * 100) / 100,
    };
  }
}
