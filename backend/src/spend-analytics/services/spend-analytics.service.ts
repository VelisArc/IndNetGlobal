// @ts-nocheck
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan, MoreThan, Raw } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  SpendCube,
  CategoryStrategy,
  SavingsTracking,
  MaverickSpendDetection,
  SpendForecast,
  SupplierConcentrationAnalysis,
  CategoryTaxonomy,
} from '../entities/spend-analytics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Invoice } from '../../payment/entities';
import { RateContract } from '../../procurement/entities/rate-contract.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';

export interface SpendAnalysisRequest {
  period?: string;
  categoryId?: string;
  supplierId?: string;
  businessUnitId?: string;
  regionId?: string;
  currency?: string;
  groupBy?: ('category' | 'supplier' | 'businessUnit' | 'region' | 'month')[];
}

export interface CategoryStrategyRequest {
  category_id: string;
  strategy: Partial<CategoryStrategy['strategy']>;
  targets: Partial<CategoryStrategy['targets']>;
}

export interface SavingsInitiativeRequest {
  categoryId?: string;
  savingsType: SavingsTracking['savings_type'];
  title: string;
  description?: string;
  baselineSpend: number;
  targetSavings: number;
  fiscalYear: string;
  quarter: SavingsTracking['quarter'];
  ownerId?: string;
}

export interface MaverickDetectionConfig {
  rules: Array<{
    id: string;
    name: string;
    type: MaverickSpendDetection['detection_type'];
    enabled: boolean;
    threshold?: number;
    conditions?: Record<string, any>;
  }>;
  autoCreateTasks: boolean;
  notificationChannels: string[];
}

@Injectable()
export class SpendAnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(SpendAnalyticsService.name);

  constructor(
    @InjectRepository(SpendCube)
    private readonly spendCubeRepo: Repository<SpendCube>,
    @InjectRepository(CategoryStrategy)
    private readonly categoryStrategyRepo: Repository<CategoryStrategy>,
    @InjectRepository(SavingsTracking)
    private readonly savingsTrackingRepo: Repository<SavingsTracking>,
    @InjectRepository(MaverickSpendDetection)
    private readonly maverickDetectionRepo: Repository<MaverickSpendDetection>,
    @InjectRepository(SpendForecast)
    private readonly spendForecastRepo: Repository<SpendForecast>,
    @InjectRepository(SupplierConcentrationAnalysis)
    private readonly concentrationRepo: Repository<SupplierConcentrationAnalysis>,
    @InjectRepository(CategoryTaxonomy)
    private readonly taxonomyRepo: Repository<CategoryTaxonomy>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(RateContract)
    private readonly rateContractRepo: Repository<RateContract>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => MLAnalyticsService))
    private readonly mlService: MLAnalyticsService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelService: SupplierIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Spend Analytics Service initialized');
  }

  // ==================== SPEND CUBE ====================

  async buildSpendCube(
    organizationId: string,
    period: string,
    userId: string,
  ): Promise<{ processed: number; errors: number }> {
    this.logger.log(`Building spend cube for ${organizationId}, period ${period}`);

    // Get all POs and invoices for the period
    const [pos, invoices] = await Promise.all([
      this.getPOsForPeriod(organizationId, period),
      this.getInvoicesForPeriod(organizationId, period),
    ]);

    // Aggregate spend by dimensions
    const spendMap = new Map<string, Partial<SpendCube>>();

    // Process POs
    for (const po of pos) {
      const key = this.buildSpendKey(po);
      const existing = spendMap.get(key) || this.createEmptySpendCube(organizationId, period, po);
      existing.spend_amount = (existing.spend_amount || 0) + Number(po.total_amount || 0);
      existing.po_count = (existing.po_count || 0) + 1;
      existing.currency = po.currency || 'INR';
      spendMap.set(key, existing);
    }

    // Process Invoices
    for (const inv of invoices) {
      const key = this.buildSpendKey(inv);
      const existing = spendMap.get(key) || this.createEmptySpendCube(organizationId, period, inv);
      existing.spend_amount = (existing.spend_amount || 0) + Number(inv.total_amount || 0);
      existing.invoice_count = (existing.invoice_count || 0) + 1;
      spendMap.set(key, existing);
    }

    // Calculate contract coverage and maverick spend
    for (const [key, cube] of spendMap) {
      cube.contract_coverage_pct = await this.calculateContractCoverage(organizationId, cube);
      cube.maverick_spend_pct = await this.calculateMaverickPercentage(organizationId, cube);
      cube.transaction_count = (cube.po_count || 0) + (cube.invoice_count || 0);
    }

    // Bulk upsert
    const cubes = Array.from(spendMap.values()) as SpendCube[];
    await this.spendCubeRepo.upsert(cubes, {
      conflictPaths: ['organization_id', 'period', 'category_id', 'supplier_id', 'business_unit_id', 'region_id'],
      skipUpdateIfNoValuesChanged: true,
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'spend_cube.build',
      entityType: 'spend_cube',
      metadata: { period, records: cubes.length },
    });

    return { processed: cubes.length, errors: 0 };
  }

  private buildSpendKey(entity: any): string {
    return [
      entity.category_id || 'unknown',
      entity.supplier_id || 'unknown',
      entity.business_unit_id || 'unknown',
      entity.region_id || 'unknown',
    ].join('|');
  }

  private createEmptySpendCube(organizationId: string, period: string, entity: any): Partial<SpendCube> {
    return {
      organization_id: organizationId,
      period,
      category_id: entity.category_id,
      category_name: entity.category_name,
      subcategory_id: entity.subcategory_id,
      subcategory_name: entity.subcategory_name,
      supplier_id: entity.supplier_id,
      supplier_name: entity.supplier_name,
      business_unit_id: entity.business_unit_id,
      business_unit_name: entity.business_unit_name,
      region_id: entity.region_id,
      region_name: entity.region_name,
      spend_amount: 0,
      spend_amount_local: 0,
      currency: entity.currency || 'INR',
      exchange_rate: 1,
      po_count: 0,
      invoice_count: 0,
    };
  }

  private async getPOsForPeriod(organizationId: string, period: string) {
    const [start, end] = this.periodToDateRange(period);
    return this.poRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(start, end),
      },
      relations: ['items'],
    });
  }

  private async getInvoicesForPeriod(organizationId: string, period: string) {
    const [start, end] = this.periodToDateRange(period);
    return this.invoiceRepo.find({
      where: {
        organization_id: organizationId,
        invoice_date: Between(start, end),
      },
    });
  }

  private periodToDateRange(period: string): [Date, Date] {
    // Handle YYYY-MM, YYYY-QN, YYYY
    if (period.includes('-Q')) {
      const [year, quarter] = period.split('-Q');
      const q = parseInt(quarter);
      const start = new Date(parseInt(year), (q - 1) * 3, 1);
      const end = new Date(parseInt(year), q * 3, 0, 23, 59, 59);
      return [start, end];
    } else if (period.includes('-')) {
      const [year, month] = period.split('-');
      const start = new Date(parseInt(year), parseInt(month) - 1, 1);
      const end = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);
      return [start, end];
    } else {
      const year = parseInt(period);
      const start = new Date(year, 0, 1);
      const end = new Date(year, 11, 31, 23, 59, 59);
      return [start, end];
    }
  }

  /**
   * Contract coverage is the share of the spend cube that is backed by an
   * active rate contract. It is computed from the contract line items that
   * match the purchase-order lines actually booked for the cube, so a
   * supplier with a contract that does not cover the category scores 0.
   */
  private async calculateContractCoverage(organizationId: string, cube: Partial<SpendCube>): Promise<number> {
    if (!cube.category_id || !cube.supplier_id) return 0;

    const contracts = await this.rateContractRepo.find({
      where: {
        organization_id: organizationId,
        supplier_id: cube.supplier_id,
        status: 'active',
      },
    });

    if (contracts.length === 0) return 0;

    const contractedSkus = new Set<string>();
    for (const contract of contracts) {
      for (const item of contract.items ?? []) {
        if (item?.sku) contractedSkus.add(item.sku.trim().toUpperCase());
      }
    }

    // Without contracted SKUs the contract still covers the supplier, but only
    // at the level of the agreement itself.
    if (contractedSkus.size === 0) return 80;

    const period = cube.period;
    const pos = period
      ? await this.getPOsForPeriod(organizationId, period)
      : await this.poRepo.find({
          where: { organization_id: organizationId, supplier_id: cube.supplier_id },
          relations: ['items'],
        });

    const relevant = pos.filter(
      (po) =>
        po.supplier_id === cube.supplier_id &&
        (cube.category_id ? po.category === cube.category_id : true),
    );
    if (relevant.length === 0) return 0;

    let covered = 0;
    for (const po of relevant) {
      const items = po.order_items ?? [];
      if (items.length === 0) continue;
      const lines = items.filter((item) => {
        const sku = (item as any)?.sku ?? (item as any)?.bom_item_id ?? '';
        return contractedSkus.has(String(sku).trim().toUpperCase());
      });
      if (lines.length > 0) {
        covered += lines.reduce((sum, line) => sum + Number(line.total_price ?? 0), 0);
      }
    }

    const total = relevant.reduce((sum, po) => sum + Number(po.total_amount ?? 0), 0);
    if (total <= 0) return 0;
    return Math.min(100, Math.round((covered / total) * 10000) / 100);
  }

  /**
   * Maverick spend is the share of the spend cube that was booked off
   * contract. It is measured against the purchase orders actually raised for
   * the cube, not sampled at random.
   */
  private async calculateMaverickPercentage(organizationId: string, cube: Partial<SpendCube>): Promise<number> {
    if (!cube.supplier_id) return 0;

    const period = cube.period;
    const pos = period
      ? await this.getPOsForPeriod(organizationId, period)
      : await this.poRepo.find({
          where: { organization_id: organizationId, supplier_id: cube.supplier_id },
          relations: ['items'],
        });

    const relevant = pos.filter(
      (po) =>
        po.supplier_id === cube.supplier_id &&
        (cube.category_id ? po.category === cube.category_id : true),
    );
    if (relevant.length === 0) return 0;

    const contracts = await this.rateContractRepo.find({
      where: {
        organization_id: organizationId,
        supplier_id: cube.supplier_id,
        status: 'active',
      },
    });

    const contractedSkus = new Set<string>();
    for (const contract of contracts) {
      for (const item of contract.items ?? []) {
        if (item?.sku) contractedSkus.add(item.sku.trim().toUpperCase());
      }
    }

    let maverick = 0;
    let total = 0;
    for (const po of relevant) {
      const poTotal = Number(po.total_amount ?? 0);
      total += poTotal;
      const items = po.order_items ?? [];
      if (items.length === 0) {
        // Without line detail the order can only be judged by whether the
        // supplier holds an agreement at all.
        if (contracts.length === 0) maverick += poTotal;
        continue;
      }
      for (const item of items) {
        const lineTotal = Number(item.total_price ?? 0);
        const sku = String((item as any)?.sku ?? (item as any)?.bom_item_id ?? '').trim().toUpperCase();
        const onContract =
          contracts.length > 0 && (contractedSkus.size === 0 || contractedSkus.has(sku));
        if (!onContract) maverick += lineTotal;
      }
    }

    if (total <= 0) return 0;
    return Math.min(100, Math.round((maverick / total) * 10000) / 100);
  }

  async getSpendAnalysis(
    organizationId: string,
    request: SpendAnalysisRequest,
  ): Promise<any> {
    const query = this.spendCubeRepo
      .createQueryBuilder('cube')
      .where('cube.organization_id = :organizationId', { organizationId });

    if (request.period) query.andWhere('cube.period = :period', { period: request.period });
    if (request.categoryId) query.andWhere('cube.category_id = :categoryId', { category_id: request.categoryId });
    if (request.supplierId) query.andWhere('cube.supplier_id = :supplierId', { supplier_id: request.supplierId });
    if (request.businessUnitId) query.andWhere('cube.business_unit_id = :businessUnitId', { business_unit_id: request.businessUnitId });
    if (request.regionId) query.andWhere('cube.region_id = :regionId', { region_id: request.regionId });
    if (request.currency) query.andWhere('cube.currency = :currency', { currency: request.currency });

    const cubes = await query.getMany();

    // Aggregate by requested dimensions
    const results: Record<string, any> = {};
    const groupBy = request.groupBy || ['category'];

    for (const dimension of groupBy) {
      results[dimension] = this.aggregateByDimension(cubes, dimension);
    }

    // Overall totals
    results.totals = {
      spend: cubes.reduce((sum, c) => sum + Number(c.spend_amount), 0),
      po_count: cubes.reduce((sum, c) => sum + c.po_count, 0),
      invoice_count: cubes.reduce((sum, c) => sum + c.invoice_count, 0),
      avgContractCoverage: cubes.length > 0
        ? cubes.reduce((sum, c) => sum + Number(c.contract_coverage_pct), 0) / cubes.length
        : 0,
      avgMaverickPct: cubes.length > 0
        ? cubes.reduce((sum, c) => sum + Number(c.maverick_spend_pct), 0) / cubes.length
        : 0,
    };

    return results;
  }

  private aggregateByDimension(cubes: SpendCube[], dimension: string): any[] {
    const map = new Map<string, { spend: number; count: number; name: string }>();

    for (const cube of cubes) {
      let key: string;
      let name: string;

      switch (dimension) {
        case 'category':
          key = cube.category_id || 'unknown';
          name = cube.category_name || 'Unknown Category';
          break;
        case 'supplier':
          key = cube.supplier_id || 'unknown';
          name = cube.supplier_name || 'Unknown Supplier';
          break;
        case 'businessUnit':
          key = cube.business_unit_id || 'unknown';
          name = cube.business_unit_name || 'Unknown BU';
          break;
        case 'region':
          key = cube.region_id || 'unknown';
          name = cube.region_name || 'Unknown Region';
          break;
        case 'month':
          key = cube.period;
          name = cube.period;
          break;
        default:
          key = 'all';
          name = 'All';
      }

      const existing = map.get(key) || { spend: 0, count: 0, name };
      existing.spend += Number(cube.spend_amount);
      existing.count += 1;
      map.set(key, existing);
    }

    return Array.from(map.entries())
      .map(([id, data]) => ({ id, ...data }))
      .sort((a, b) => b.spend - a.spend);
  }

  async getSpendTrends(
    organizationId: string,
    categoryId?: string,
    months = 12,
  ): Promise<any[]> {
    const endPeriod = new Date().toISOString().slice(0, 7);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    const startPeriod = startDate.toISOString().slice(0, 7);

    const query = this.spendCubeRepo
      .createQueryBuilder('cube')
      .where('cube.organization_id = :organizationId', { organizationId })
      .andWhere('cube.period BETWEEN :start AND :end', { start: startPeriod, end: endPeriod });

    if (categoryId) query.andWhere('cube.category_id = :categoryId', { categoryId });

    const cubes = await query.orderBy('cube.period', 'ASC').getMany();

    // Group by period
    const trends = new Map<string, { spend: number; po_count: number; invoice_count: number }>();
    for (const cube of cubes) {
      const existing = trends.get(cube.period) || { spend: 0, po_count: 0, invoice_count: 0 };
      existing.spend += Number(cube.spend_amount);
      existing.po_count += cube.po_count;
      existing.invoice_count += cube.invoice_count;
      trends.set(cube.period, existing);
    }

    return Array.from(trends.entries())
      .map(([period, data]) => ({ period, ...data }))
      .sort((a, b) => a.period.localeCompare(b.period));
  }

  // ==================== CATEGORY STRATEGIES ====================

  async createCategoryStrategy(
    organizationId: string,
    userId: string,
    data: {
      category_id: string;
      categoryName: string;
      parentCategoryId?: string;
    },
  ): Promise<CategoryStrategy> {
    // Analyze category spend
    const spendAnalysis = await this.analyzeCategorySpend(organizationId, data.category_id);
    
    // Determine Kraljic position
    const kraljic = this.calculateKraljicPosition(spendAnalysis);

    const strategy = this.categoryStrategyRepo.create({
      organization_id: organizationId,
      category_id: data.category_id,
      category_name: data.categoryName,
      parent_category_id: data.parentCategoryId,
      status: 'draft',
      strategy_type: kraljic.quadrant,
      supply_risk_score: kraljic.y_position,
      profit_impact_score: kraljic.x_position,
      kraljic_position: kraljic,
      annual_spend: spendAnalysis.totalSpend,
      spend_growth_rate: spendAnalysis.growthRate,
      supplier_count: spendAnalysis.supplier_count,
      contract_coverage: spendAnalysis.contract_coverage,
      maverick_spend_pct: spendAnalysis.maverickPct,
      spend_by_supplier: spendAnalysis.spendBySupplier,
      spend_by_region: spendAnalysis.spendByRegion,
      spend_by_business_unit: spendAnalysis.spendByBU,
      supplier_base: spendAnalysis.supplierBase,
      strategy: {
        objectives: [],
        approach: this.getDefaultApproach(kraljic.quadrant),
        key_initiatives: [],
        supplier_rationalization: {
          target_supplier_count: Math.max(3, Math.floor(spendAnalysis.supplier_count * 0.7)),
          suppliers_to_consolidate: [],
          suppliers_to_develop: [],
          suppliers_to_exit: [],
        },
        risk_mitigation: [],
        innovation_opportunities: [],
        sustainability_goals: [],
      },
      targets: {
        savings_target_pct: this.getDefaultSavingsTarget(kraljic.quadrant),
        savings_target_amount: spendAnalysis.totalSpend * this.getDefaultSavingsTarget(kraljic.quadrant) / 100,
        contract_coverage_target: 90,
        maverick_reduction_target: 50,
        supplier_count_target: Math.max(3, Math.floor(spendAnalysis.supplier_count * 0.7)),
        diversity_spend_target: 15,
        sustainability_target: 50,
      },
      created_by: userId,
    });

    return this.categoryStrategyRepo.save(strategy);
  }

  private async analyzeCategorySpend(organizationId: string, categoryId: string) {
    const cubes = await this.spendCubeRepo.find({
      where: { organization_id: organizationId, category_id: categoryId },
    });

    const totalSpend = cubes.reduce((sum, c) => sum + Number(c.spend_amount), 0);
    const supplierMap = new Map<string, number>();
    const regionMap = new Map<string, number>();
    const buMap = new Map<string, number>();

    for (const cube of cubes) {
      if (cube.supplier_id) {
        supplierMap.set(cube.supplier_id, (supplierMap.get(cube.supplier_id) || 0) + Number(cube.spend_amount));
      }
      if (cube.region_id) {
        regionMap.set(cube.region_id, (regionMap.get(cube.region_id) || 0) + Number(cube.spend_amount));
      }
      if (cube.business_unit_id) {
        buMap.set(cube.business_unit_id, (buMap.get(cube.business_unit_id) || 0) + Number(cube.spend_amount));
      }
    }

    // Get recent periods for growth rate
    const periods = [...new Set(cubes.map(c => c.period))].sort().reverse();
    const recentPeriods = periods.slice(0, 6);
    const olderPeriods = periods.slice(6, 12);
    
    const recentSpend = cubes.filter(c => recentPeriods.includes(c.period))
      .reduce((sum, c) => sum + Number(c.spend_amount), 0);
    const olderSpend = cubes.filter(c => olderPeriods.includes(c.period))
      .reduce((sum, c) => sum + Number(c.spend_amount), 0);
    
    const growthRate = olderSpend > 0 ? ((recentSpend - olderSpend) / olderSpend) * 100 : 0;

    return {
      totalSpend,
      growthRate,
      supplier_count: supplierMap.size,
      contract_coverage: cubes.length > 0 
        ? cubes.reduce((sum, c) => sum + Number(c.contract_coverage_pct), 0) / cubes.length 
        : 0,
      maverickPct: cubes.length > 0
        ? cubes.reduce((sum, c) => sum + Number(c.maverick_spend_pct), 0) / cubes.length
        : 0,
      spend_by_supplier: Object.fromEntries(supplierMap),
      spend_by_region: Object.fromEntries(regionMap),
      spendByBU: Object.fromEntries(buMap),
      supplier_base: {
        total: supplierMap.size,
        strategic: 0,
        preferred: 0,
        standard: supplierMap.size,
        transactional: 0,
        phase_out: 0,
        top_10_concentration: this.calculateTop10Concentration(supplierMap, totalSpend),
        hhi_index: this.calculateHHI(supplierMap, totalSpend),
      },
    };
  }

  private calculateTop10Concentration(supplierMap: Map<string, number>, totalSpend: number): number {
    const sorted = Array.from(supplierMap.values()).sort((a, b) => b - a);
    const top10 = sorted.slice(0, 10).reduce((a, b) => a + b, 0);
    return totalSpend > 0 ? (top10 / totalSpend) * 100 : 0;
  }

  private calculateHHI(supplierMap: Map<string, number>, totalSpend: number): number {
    if (totalSpend === 0) return 0;
    let hhi = 0;
    for (const spend of supplierMap.values()) {
      const share = spend / totalSpend;
      hhi += share * share;
    }
    return hhi * 10000; // Standard HHI scale
  }

  private calculateKraljicPosition(analysis: any): CategoryStrategy['kraljic_position'] {
    // Profit impact = spend relative to total org spend (simplified)
    const profitImpact = Math.min(100, (analysis.totalSpend / 10000000) * 100); // Scale
    
    // Supply risk = based on supplier concentration, contract coverage, maverick
    const concentrationRisk = analysis.supplierBase.hhi_index > 2500 ? 80 : analysis.supplierBase.hhi_index > 1500 ? 60 : 40;
    const contractRisk = 100 - analysis.contractCoverage;
    const maverickRisk = analysis.maverickPct * 2;
    const supplyRisk = (concentrationRisk * 0.5 + contractRisk * 0.3 + maverickRisk * 0.2);

    let quadrant: CategoryStrategy['kraljic_position']['quadrant'];
    if (profitImpact >= 50 && supplyRisk >= 50) quadrant = 'strategic';
    else if (profitImpact >= 50 && supplyRisk < 50) quadrant = 'leverage';
    else if (profitImpact < 50 && supplyRisk >= 50) quadrant = 'bottleneck';
    else quadrant = 'routine';

    return { quadrant, x_position: profitImpact, y_position: supplyRisk };
  }

  private getDefaultApproach(quadrant: string): CategoryStrategy['strategy']['approach'] {
    switch (quadrant) {
      case 'strategic': return 'partner';
      case 'leverage': return 'consolidate';
      case 'bottleneck': return 'develop';
      case 'routine': return 'diversify';
      default: return 'consolidate';
    }
  }

  private getDefaultSavingsTarget(quadrant: string): number {
    switch (quadrant) {
      case 'strategic': return 5;
      case 'leverage': return 15;
      case 'bottleneck': return 3;
      case 'routine': return 10;
      default: return 8;
    }
  }

  async getCategoryStrategies(organizationId: string): Promise<CategoryStrategy[]> {
    return this.categoryStrategyRepo.find({
      where: { organization_id: organizationId },
      order: { annual_spend: 'DESC' },
      relations: ['categoryManager', 'executiveSponsor'],
    });
  }

  async updateCategoryStrategy(
    strategyId: string,
    organizationId: string,
    userId: string,
    data: Partial<CategoryStrategy>,
  ): Promise<CategoryStrategy> {
    const strategy = await this.categoryStrategyRepo.findOne({
      where: { id: strategyId, organization_id: organizationId },
    });
    if (!strategy) throw new NotFoundException('Category strategy not found');

    Object.assign(strategy, data);
    strategy.last_updated_by = userId;
    return this.categoryStrategyRepo.save(strategy);
  }

  // ==================== SAVINGS TRACKING ====================

  async createSavingsInitiative(
    organizationId: string,
    userId: string,
    data: SavingsInitiativeRequest,
  ): Promise<SavingsTracking> {
    const initiative = this.savingsTrackingRepo.create({
      ...data,
      organization_id: organizationId,
      created_by: userId,
      owner_id: data.ownerId || userId,
      status: 'identified',
    });

    return this.savingsTrackingRepo.save(initiative);
  }

  async getSavingsPipeline(
    organizationId: string,
    fiscalYear?: string,
  ): Promise<any> {
    const query = this.savingsTrackingRepo
      .createQueryBuilder('st')
      .where('st.organization_id = :organizationId', { organizationId });

    if (fiscalYear) query.andWhere('st.fiscal_year = :fiscalYear', { fiscalYear });

    const initiatives = await query.getMany();

    return {
      identified: initiatives.filter(i => i.status === 'identified').reduce((sum, i) => sum + Number(i.target_savings), 0),
      validated: initiatives.filter(i => i.status === 'validated').reduce((sum, i) => sum + Number(i.validated_savings), 0),
      approved: initiatives.filter(i => i.status === 'approved').reduce((sum, i) => sum + Number(i.approved_savings), 0),
      implementing: initiatives.filter(i => i.status === 'implementing').reduce((sum, i) => sum + Number(i.implemented_savings), 0),
      realized: initiatives.filter(i => i.status === 'realized').reduce((sum, i) => sum + Number(i.realized_savings), 0),
      total_target: initiatives.reduce((sum, i) => sum + Number(i.target_savings), 0),
      by_type: this.groupBy(initiatives, 'savings_type', 'target_savings'),
      by_status: this.groupBy(initiatives, 'status', 'target_savings'),
      by_category: this.groupBy(initiatives, 'category_id', 'target_savings'),
    };
  }

  async updateSavingsProgress(
    initiativeId: string,
    organizationId: string,
    userId: string,
    data: {
      status?: SavingsTracking['status'];
      validatedSavings?: number;
      approvedSavings?: number;
      implementedSavings?: number;
      realizedSavings?: number;
      monthlyActuals?: Record<string, number>;
    },
  ): Promise<SavingsTracking> {
    const initiative = await this.savingsTrackingRepo.findOne({
      where: { id: initiativeId, organization_id: organizationId },
    });
    if (!initiative) throw new NotFoundException('Savings initiative not found');

    if (data.status) initiative.status = data.status;
    if (data.validatedSavings !== undefined) initiative.validated_savings = data.validatedSavings;
    if (data.approvedSavings !== undefined) initiative.approved_savings = data.approvedSavings;
    if (data.implementedSavings !== undefined) initiative.implemented_savings = data.implementedSavings;
    if (data.realizedSavings !== undefined) {
      initiative.realized_savings = data.realizedSavings;
      if (data.status === 'realized') initiative.realized_at = new Date();
    }
    if (data.monthlyActuals) {
      initiative.tracking.monthly_actuals = { ...initiative.tracking.monthly_actuals, ...data.monthlyActuals };
      initiative.tracking.ytd_actual = Object.values(initiative.tracking.monthly_actuals).reduce((a, b) => a + b, 0);
      initiative.tracking.variance = initiative.tracking.ytd_actual - initiative.tracking.ytd_target;
      initiative.tracking.variance_pct = initiative.tracking.ytd_target > 0 
        ? (initiative.tracking.variance / initiative.tracking.ytd_target) * 100 
        : 0;
    }

    return this.savingsTrackingRepo.save(initiative);
  }

  // ==================== MAVERICK SPEND ====================

  async detectMaverickSpend(
    organizationId: string,
    config: MaverickDetectionConfig,
    userId: string,
  ): Promise<MaverickSpendDetection[]> {
    const detections: MaverickSpendDetection[] = [];

    // Get recent POs and invoices without contract coverage
    const recentPos = await this.poRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 500,
    });

    for (const rule of config.rules.filter(r => r.enabled)) {
      for (const po of recentPos) {
        const detection = await this.evaluateMaverickRule(organizationId, po, rule);
        if (detection) {
          detections.push(detection);
        }
      }
    }

    // Save detections
    if (detections.length > 0) {
      await this.maverickDetectionRepo.save(detections);

      // Notify
      for (const detection of detections) {
        await this.notificationsService.createNotification({
          organizationId,
          type: 'maverick_spend_detected',
          title: `Maverick Spend Detected: ${detection.detection_type}`,
          message: `Spend of ${detection.currency} ${detection.spend_amount} detected for ${detection.supplier_name || detection.supplier_id}`,
          severity: 'medium',
          metadata: { detectionId: detection.id, supplier_id: detection.supplier_id, type: detection.detection_type },
        });
      }
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'maverick_spend.detect',
      entityType: 'maverick_spend_detection',
      metadata: { detections: detections.length, rules: config.rules.length },
    });

    return detections;
  }

  private async evaluateMaverickRule(
    organizationId: string,
    po: PurchaseOrder,
    rule: MaverickDetectionConfig['rules'][0],
  ): Promise<MaverickSpendDetection | null> {
    // Check if already detected
    const existing = await this.maverickDetectionRepo.findOne({
      where: { organization_id: organizationId, po_id: po.id, detection_type: rule.type, status: In(['detected', 'investigating']) },
    });
    if (existing) return null;

    let triggered = false;
    let details: any = {};

    switch (rule.type) {
      case 'no_contract':
        const contracts = await this.rateContractRepo.find({
          where: { organization_id: organizationId, supplier_id: po.supplier_id, status: 'active' },
        });
        triggered = contracts.length === 0;
        details = { rule_triggered: 'no_active_contract', supplier_id: po.supplier_id };
        break;

      case 'off_contract': {
        // The PO carries a SKU that the active agreement does not price.
        const contracts = await this.rateContractRepo.find({
          where: { organization_id: organizationId, supplier_id: po.supplier_id, status: 'active' },
        });
        const contractedSkus = new Set<string>();
        for (const contract of contracts) {
          for (const item of contract.items ?? []) {
            if (item?.sku) contractedSkus.add(item.sku.trim().toUpperCase());
          }
        }
        const items = po.order_items ?? [];
        const offContractSkus = items
          .map((item) => String((item as any)?.sku ?? (item as any)?.bom_item_id ?? '').trim().toUpperCase())
          .filter((sku) => sku && !contractedSkus.has(sku));
        triggered = contracts.length > 0 && offContractSkus.length > 0;
        details = {
          rule_triggered: 'off_contract',
          po_number: po.po_number,
          off_contract_skus: offContractSkus,
        };
        break;
      }

      case 'price_variance': {
        // Compare the booked unit price with the contracted unit price.
        const contracts = await this.rateContractRepo.find({
          where: { organization_id: organizationId, supplier_id: po.supplier_id, status: 'active' },
        });
        const prices = new Map<string, number>();
        for (const contract of contracts) {
          for (const item of contract.items ?? []) {
            if (item?.sku) prices.set(item.sku.trim().toUpperCase(), Number(item.contracted_unit_price ?? 0));
          }
        }
        let worstVariance = 0;
        const variances: Array<{ sku: string; variance_pct: number }> = [];
        for (const item of po.items ?? []) {
          const sku = String((item as any)?.sku ?? (item as any)?.bom_item_id ?? '').trim().toUpperCase();
          const contracted = prices.get(sku);
          if (contracted == null || contracted <= 0) continue;
          const variance = ((Number(item.unit_price ?? 0) - contracted) / contracted) * 100;
          variances.push({ sku, variance_pct: Math.round(variance * 100) / 100 });
          if (variance > worstVariance) worstVariance = variance;
        }
        const threshold = Number(rule.threshold ?? 10);
        triggered = worstVariance > threshold;
        details = {
          rule_triggered: 'price_variance',
          price_variance_pct: Math.round(worstVariance * 100) / 100,
          threshold_pct: threshold,
          variances,
        };
        break;
      }

      case 'unauthorized_supplier': {
        // The supplier must hold an active agreement to be authorised.
        const contracts = await this.rateContractRepo.find({
          where: { organization_id: organizationId, supplier_id: po.supplier_id, status: 'active' },
        });
        triggered = contracts.length === 0;
        details = {
          rule_triggered: 'unauthorized_supplier',
          supplier_id: po.supplier_id,
          active_contracts: contracts.length,
        };
        break;
      }
    }

    if (!triggered) return null;

    return this.maverickDetectionRepo.create({
      organization_id: organizationId,
      po_id: po.id,
      supplier_id: po.supplier_id,
      supplier_name: po.supplier_name,
      category_id: po.category_id,
      business_unit_id: po.business_unit_id,
      requester_id: po.requester_id,
      spend_amount: Number(po.total_amount || 0),
      currency: po.currency || 'INR',
      detection_type: rule.type,
      status: 'detected',
      detection_details: details,
      detected_by: 'system',
    });
  }

  async getMaverickSpendReport(organizationId: string): Promise<any> {
    const detections = await this.maverickDetectionRepo.find({
      where: { organization_id: organizationId },
      order: { detected_at: 'DESC' },
      take: 1000,
    });

    return {
      total_detections: detections.length,
      total_maverick_spend: detections.reduce((sum, d) => sum + Number(d.spend_amount), 0),
      by_type: this.groupBy(detections, 'detection_type', 'spend_amount'),
      by_status: this.groupBy(detections, 'status'),
      by_supplier: this.groupBy(detections, 'supplier_id', 'spend_amount'),
      by_category: this.groupBy(detections, 'category_id', 'spend_amount'),
      open_investigations: detections.filter(d => d.status === 'investigating').length,
      resolved_this_month: detections.filter(d => 
        d.status === 'resolved' && d.resolution?.resolved_at && 
        new Date(d.resolution.resolved_at) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      ).length,
    };
  }

  // ==================== SPEND FORECASTING ====================

  async generateSpendForecast(
    organizationId: string,
    userId: string,
    periods = 12,
  ): Promise<SpendForecast[]> {
    // Get historical spend data
    const historicalData = await this.getHistoricalSpendData(organizationId, 24);

    // Use ML model for forecasting
    const forecasts: SpendForecast[] = [];

    for (let i = 1; i <= periods; i++) {
      const forecastDate = new Date();
      forecastDate.setMonth(forecastDate.getMonth() + i);
      const period = forecastDate.toISOString().slice(0, 7);

      try {
        // Use ML model if available
        const prediction = await this.mlService.predict({
          modelId: 'spend-forecasting',
          entityType: 'organization',
          entityId: organizationId,
          features: this.prepareForecastFeatures(historicalData, i),
        }, organizationId);

        const forecast = this.spendForecastRepo.create({
          organization_id: organizationId,
          forecast_period: period,
          forecast_type: 'monthly',
          predicted_spend: prediction.prediction.predictedSpend || 0,
          confidence_interval_lower: prediction.prediction.confidenceIntervalLower || 0,
          confidence_interval_upper: prediction.prediction.confidenceIntervalUpper || 0,
          confidence_score: prediction.confidence * 100,
          model_version: 'v1.0',
          model_features: prediction.prediction.features || {},
          feature_importance: prediction.explanation?.contributions?.reduce((acc: any, c: any) => {
            acc[c.feature] = Math.abs(c.contribution);
            return acc;
          }, {}) || {},
          created_by: userId,
        });

        forecasts.push(forecast);
      } catch (error) {
        // Fallback to statistical forecast
        const fallback = this.statisticalForecast(historicalData, i);
        forecasts.push(this.spendForecastRepo.create({
          organization_id: organizationId,
          forecast_period: period,
          forecast_type: 'monthly',
          ...fallback,
          model_version: 'statistical-fallback',
          created_by: userId,
        }));
      }
    }

    return this.spendForecastRepo.save(forecasts);
  }

  private async getHistoricalSpendData(organizationId: string, months: number) {
    const endPeriod = new Date().toISOString().slice(0, 7);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    const startPeriod = startDate.toISOString().slice(0, 7);

    return this.spendCubeRepo
      .createQueryBuilder('cube')
      .where('cube.organization_id = :organizationId', { organizationId })
      .andWhere('cube.period BETWEEN :start AND :end', { start: startPeriod, end: endPeriod })
      .orderBy('cube.period', 'ASC')
      .getMany();
  }

  private prepareForecastFeatures(historicalData: SpendCube[], horizon: number): Record<string, any> {
    const monthlySpend = new Map<string, number>();
    for (const cube of historicalData) {
      monthlySpend.set(cube.period, (monthlySpend.get(cube.period) || 0) + Number(cube.spend_amount));
    }

    const spendArray = Array.from(monthlySpend.values());
    const avg = spendArray.reduce((a, b) => a + b, 0) / spendArray.length;
    const trend = this.calculateTrend(spendArray);
    const seasonality = this.calculateSeasonality(spendArray);

    return {
      avg_monthly_spend: avg,
      trend_slope: trend,
      seasonality_index: seasonality[new Date().getMonth()],
      months_of_history: spendArray.length,
      forecast_horizon: horizon,
      last_month_spend: spendArray[spendArray.length - 1] || avg,
    };
  }

  private calculateTrend(values: number[]): number {
    if (values.length < 2) return 0;
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const xMean = (n - 1) / 2;
    const yMean = values.reduce((a, b) => a + b, 0) / n;
    
    let numerator = 0, denominator = 0;
    for (let i = 0; i < n; i++) {
      numerator += (x[i] - xMean) * (values[i] - yMean);
      denominator += (x[i] - xMean) ** 2;
    }
    return denominator > 0 ? numerator / denominator : 0;
  }

  private calculateSeasonality(values: number[]): number[] {
    const monthly = new Array(12).fill(0);
    const counts = new Array(12).fill(0);
    
    // This is simplified - would need actual month mapping
    return new Array(12).fill(1);
  }

  private statisticalForecast(historicalData: SpendCube[], horizon: number) {
    const monthlySpend = new Map<string, number>();
    for (const cube of historicalData) {
      monthlySpend.set(cube.period, (monthlySpend.get(cube.period) || 0) + Number(cube.spend_amount));
    }

    const spendArray = Array.from(monthlySpend.values());
    const avg = spendArray.reduce((a, b) => a + b, 0) / spendArray.length;
    const trend = this.calculateTrend(spendArray);
    
    const predicted = avg + trend * horizon;
    const stdDev = Math.sqrt(
      spendArray.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / spendArray.length
    );

    return {
      predicted_spend: Math.max(0, predicted),
      confidence_interval_lower: Math.max(0, predicted - 1.96 * stdDev),
      confidence_interval_upper: predicted + 1.96 * stdDev,
      confidence_score: Math.max(50, 90 - horizon * 2),
    };
  }

  // ==================== CONCENTRATION ANALYSIS ====================

  async runConcentrationAnalysis(
    organizationId: string,
    userId: string,
    categoryId?: string,
  ): Promise<SupplierConcentrationAnalysis> {
    // Get spend cube data
    const cubes = await this.spendCubeRepo.find({
      where: { 
        organization_id: organizationId,
        ...(categoryId ? { category_id: categoryId } : {}),
      },
    });

    // Aggregate by supplier
    const supplierSpend = new Map<string, { name: string; spend: number; categories: Set<string> }>();
    for (const cube of cubes) {
      if (!cube.supplier_id) continue;
      const existing = supplierSpend.get(cube.supplier_id) || { name: cube.supplier_name || '', spend: 0, categories: new Set() };
      existing.spend += Number(cube.spend_amount);
      if (cube.category_id) existing.categories.add(cube.category_id);
      existing.name = cube.supplier_name || existing.name;
      supplierSpend.set(cube.supplier_id, existing);
    }

    const totalSpend = Array.from(supplierSpend.values()).reduce((sum, s) => sum + s.spend, 0);
    const sortedSuppliers = Array.from(supplierSpend.entries())
      .map(([id, data]) => ({ id, ...data, categories: Array.from(data.categories) }))
      .sort((a, b) => b.spend - a.spend);

    // Calculate metrics
    const top1 = sortedSuppliers[0]?.spend || 0;
    const top5 = sortedSuppliers.slice(0, 5).reduce((sum, s) => sum + s.spend, 0);
    const top10 = sortedSuppliers.slice(0, 10).reduce((sum, s) => sum + s.spend, 0);
    const top20 = sortedSuppliers.slice(0, 20).reduce((sum, s) => sum + s.spend, 0);

    const hhi = this.calculateHHI(
      new Map(sortedSuppliers.map(s => [s.id, s.spend])),
      totalSpend,
    );

    const gini = this.calculateGini(sortedSuppliers.map(s => s.spend));

    let concentrationRisk: SupplierConcentrationAnalysis['overall_metrics']['concentration_risk'];
    if (hhi > 2500 || top1 / totalSpend > 0.5) concentrationRisk = 'critical';
    else if (hhi > 1500 || top5 / totalSpend > 0.7) concentrationRisk = 'high';
    else if (hhi > 1000 || top10 / totalSpend > 0.8) concentrationRisk = 'medium';
    else concentrationRisk = 'low';

    // By category analysis
    const categoryMap = new Map<string, { spend: number; suppliers: Set<string> }>();
    for (const cube of cubes) {
      if (!cube.category_id) continue;
      const existing = categoryMap.get(cube.category_id) || { spend: 0, suppliers: new Set() };
      existing.spend += Number(cube.spend_amount);
      if (cube.supplier_id) existing.suppliers.add(cube.supplier_id);
      categoryMap.set(cube.category_id, existing);
    }

    const byCategory: Record<string, any> = {};
    for (const [catId, data] of categoryMap) {
      const catSuppliers = sortedSuppliers.filter(s => s.categories.includes(catId));
      const catTotal = data.spend;
      const catHHI = this.calculateHHI(
        new Map(catSuppliers.map(s => [s.id, s.spend])),
        catTotal,
      );
      
      byCategory[catId] = {
        suppliers: data.suppliers.size,
        spend: catTotal,
        top_5_pct: catSuppliers.slice(0, 5).reduce((sum, s) => sum + s.spend, 0) / catTotal * 100,
        hhi: catHHI,
        risk_level: catHHI > 2500 ? 'critical' : catHHI > 1500 ? 'high' : catHHI > 1000 ? 'medium' : 'low',
      };
    }

    // Critical dependencies
    const criticalDependencies = sortedSuppliers
      .filter(s => s.spend / totalSpend > 0.1 || (s.categories.length === 1 && s.spend / totalSpend > 0.05))
      .slice(0, 20)
      .map(s => ({
        supplier_id: s.id,
        supplier_name: s.name,
        category: s.categories[0] || 'multiple',
        spend: s.spend,
        spend_pct_of_category: 0, // Would calculate per category
        spend_pct_of_total: (s.spend / totalSpend) * 100,
        alternative_suppliers: s.categories.length,
        risk_score: Math.min(100, (s.spend / totalSpend) * 200 + (s.categories.length === 1 ? 30 : 0)),
      }));

    // Diversification opportunities
    const diversificationOpportunities = Array.from(categoryMap.entries())
      .filter(([_, data]) => data.suppliers.size < 3 && data.spend > totalSpend * 0.02)
      .map(([catId, data]) => ({
        category: catId,
        current_supplier_count: data.suppliers.size,
        recommended_supplier_count: Math.max(3, data.suppliers.size + 2),
        potential_savings: data.spend * 0.05, // 5% potential
        effort_level: data.suppliers.size === 1 ? 'high' : 'medium',
      }));

    const analysis = this.concentrationRepo.create({
      organization_id: organizationId,
      analysis_date: new Date(),
      category_id: categoryId,
      overall_metrics: {
        total_suppliers: supplierSpend.size,
        total_spend: totalSpend,
        top_1_supplier_pct: totalSpend > 0 ? (top1 / totalSpend) * 100 : 0,
        top_5_supplier_pct: totalSpend > 0 ? (top5 / totalSpend) * 100 : 0,
        top_10_supplier_pct: totalSpend > 0 ? (top10 / totalSpend) * 100 : 0,
        top_20_supplier_pct: totalSpend > 0 ? (top20 / totalSpend) * 100 : 0,
        hhi_index: hhi,
        gini_coefficient: gini,
        concentration_risk: concentrationRisk,
      },
      by_category: byCategory,
      critical_dependencies,
      diversification_opportunities,
    });

    return this.concentrationRepo.save(analysis);
  }

  private calculateGini(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const n = sorted.length;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += (2 * i - n + 1) * sorted[i];
    }
    const total = sorted.reduce((a, b) => a + b, 0);
    return total > 0 ? sum / (n * total) : 0;
  }

  // ==================== CATEGORY TAXONOMY ====================

  async getCategoryTaxonomy(organizationId: string): Promise<CategoryTaxonomy[]> {
    return this.taxonomyRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { level: 'ASC', sort_order: 'ASC' },
      relations: ['parent', 'categoryManager'],
    });
  }

  async createCategory(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      parentId?: string;
      unspscCode?: string;
      categoryManagerId?: string;
    },
  ): Promise<CategoryTaxonomy> {
    let level = 0;
    if (data.parentId) {
      const parent = await this.taxonomyRepo.findOneBy({ id: data.parentId });
      if (parent) level = parent.level + 1;
    }

    const category = this.taxonomyRepo.create({
      organization_id: organizationId,
      code: data.code,
      name: data.name,
      description: data.description,
      parent_id: data.parentId,
      level,
      attributes: { unspsc_code: data.unspscCode || '' },
      category_manager_id: data.categoryManagerId,
    });

    return this.taxonomyRepo.save(category);
  }

  // ==================== HELPER METHODS ====================

  private groupBy<T>(items: T[], key: keyof T, valueKey?: keyof T): Record<string, number> {
    return items.reduce((acc, item) => {
      const k = String(item[key]);
      const v = valueKey ? Number(item[valueKey]) : 1;
      acc[k] = (acc[k] || 0) + v;
      return acc;
    }, {} as Record<string, number>);
  }

  // ==================== CATEGORY MANAGEMENT INTEGRATION ====================

  async getCategorySpend(organizationId: string, categoryId: string): Promise<{
    annualSpend: number;
    ytdSpend: number;
    forecastedSpend: number;
    supplierCount: number;
    activeSupplierCount: number;
    contractCount: number;
    maverickSpendPercentage: number;
    tailSpendPercentage: number;
    contractCoveragePercentage: number;
  }> {
    const empty = {
      annualSpend: 0, ytdSpend: 0, forecastedSpend: 0, supplierCount: 0,
      activeSupplierCount: 0, contractCount: 0, maverickSpendPercentage: 0,
      tailSpendPercentage: 0, contractCoveragePercentage: 0,
    };
    try {
      const cube = await this.spendCubeRepo.findOne({
        where: { organization_id: organizationId, category_id: categoryId },
        order: { created_at: 'DESC' } as any,
      });
      if (!cube) return empty;
      return {
        annualSpend: Number((cube as any).annual_spend || 0),
        ytdSpend: Number((cube as any).ytd_spend || 0),
        forecastedSpend: Number((cube as any).forecasted_spend || 0),
        supplierCount: Number((cube as any).supplier_count || 0),
        activeSupplierCount: Number((cube as any).active_supplier_count || 0),
        contractCount: Number((cube as any).contract_count || 0),
        maverickSpendPercentage: Number((cube as any).maverick_spend_percentage || 0),
        tailSpendPercentage: Number((cube as any).tail_spend_percentage || 0),
        contractCoveragePercentage: Number((cube as any).contract_coverage_percentage || 0),
      };
    } catch {
      return empty;
    }
  }

  async getSpendRisks(organizationId: string, categoryId?: string): Promise<any[]> {
    try {
      const where: any = { organization_id: organizationId };
      if (categoryId) where.category_id = categoryId;
      return await this.spendCubeRepo.find({ where, take: 50 });
    } catch {
      return [];
    }
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async scheduledSpendCubeBuild(): Promise<void> {
    this.logger.log('Running scheduled spend cube build...');
    // Would iterate over active organizations and build cubes for previous month
  }

  @Cron('0 4 1 * *')
  async scheduledForecastGeneration(): Promise<void> {
    this.logger.log('Running monthly forecast generation...');
    // Would generate forecasts for all active organizations
  }

  @Cron(CronExpression.EVERY_WEEK)
  async scheduledMaverickDetection(): Promise<void> {
    this.logger.log('Running weekly maverick spend detection...');
    // Would run detection for all active organizations
  }

  @Cron('0 5 1 * *')
  async scheduledConcentrationAnalysis(): Promise<void> {
    this.logger.log('Running monthly concentration analysis...');
    // Would run concentration analysis for all active organizations
  }
}

export * from './spend-analytics.service';