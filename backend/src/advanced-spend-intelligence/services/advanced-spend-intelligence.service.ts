import { Injectable, Logger, OnModuleInit, Inject, forwardRef, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { 
  SpendIntelligenceAnalysis, 
  SpendAnalysisType,
  SpendInsightType,
  InsightStatus,
} from '../entities/spend-intelligence.entity';
import { SpendIntelligenceInsight } from '../entities/spend-intelligence.entity';
import { SpendIntelligenceModel } from '../entities/spend-intelligence.entity';
import { SpendIntelligencePrediction } from '../entities/spend-intelligence.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../procurement/entities/purchase-order-item.entity';
import { Invoice } from '../../accounts-payable/entities/invoice.entity';

import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { ContractManagementService } from '../../contract-management/contract-management.service';
import { CatalogService } from '../../catalog/catalog.service';
import { AiService } from '../../ai/ai.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';
import { UtilsModule } from '../../utils/utils.module';

interface SpendTransaction {
  id: string;
  date: Date;
  amount: number;
  currency: string;
  supplierId: string;
  supplierName: string;
  categoryId: string;
  categoryName: string;
  businessUnitId: string;
  businessUnitName: string;
  regionId: string;
  regionName: string;
  productId?: string;
  productName?: string;
  contractId?: string;
  paymentTerms?: number;
  unitPrice?: number;
  quantity?: number;
  uom?: string;
  isContracted: boolean;
  isMaverick: boolean;
}

interface CategorySpendSummary {
  categoryId: string;
  categoryName: string;
  spend: number;
  percentage: number;
  supplierCount: number;
  transactionCount: number;
  avgUnitPrice: number;
  priceVariance: number;
  contractedPercentage: number;
  maverickPercentage: number;
}

interface SupplierSpendSummary {
  supplierId: string;
  supplierName: string;
  spend: number;
  percentage: number;
  transactionCount: number;
  categoryCount: number;
  avgPaymentTerms: number;
  contractedSpend: number;
  maverickSpend: number;
  riskScore: number;
  performanceScore: number;
}

@Injectable()
export class AdvancedSpendIntelligenceService implements OnModuleInit {
  private readonly logger = new Logger(AdvancedSpendIntelligenceService.name);

  constructor(
    @InjectRepository(SpendIntelligenceAnalysis)
    private readonly analysisRepository: Repository<SpendIntelligenceAnalysis>,
    @InjectRepository(SpendIntelligenceInsight)
    private readonly insightRepository: Repository<SpendIntelligenceInsight>,
    @InjectRepository(SpendIntelligenceModel)
    private readonly modelRepository: Repository<SpendIntelligenceModel>,
    @InjectRepository(SpendIntelligencePrediction)
    private readonly predictionRepository: Repository<SpendIntelligencePrediction>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderItem)
    private readonly poItemRepository: Repository<PurchaseOrderItem>,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagement: ContractManagementService,
    @Inject(forwardRef(() => CatalogService))
    private readonly catalogService: CatalogService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => UtilsModule))
    private readonly utilsModule: UtilsModule,
  ) {}

  async onModuleInit() {
    this.logger.log('Advanced Spend Intelligence Service initialized');
  }

  // Core Analysis Methods
  async runSpendAnalysis(
    organizationId: string,
    analysisType: SpendAnalysisType,
    periodStart: Date,
    periodEnd: Date,
    filters: Record<string, any> = {},
    userId: string,
  ): Promise<SpendIntelligenceAnalysis> {
    this.logger.log(`Running ${analysisType} spend analysis for org ${organizationId}`);

    // Fetch spend transactions
    const transactions = await this.fetchSpendTransactions(organizationId, periodStart, periodEnd, filters);
    
    // Perform analysis based on type
    const results = await this.performAnalysis(organizationId, analysisType, transactions, filters);
    
    // Generate insights using AI
    const insights = await this.generateInsights(analysisType, transactions, results, filters);
    
    // Get benchmarks
    const benchmarks = await this.getBenchmarks(organizationId, analysisType, results);
    
    // Generate AI analysis
    const aiAnalysis = await this.generateAIAnalysis(organizationId, userId, analysisType, transactions, results, insights);

    // Create analysis record
    const analysis = this.analysisRepository.create({
      organizationId,
      analysisType,
      name: `${analysisType} Analysis ${periodStart.toISOString().split('T')[0]} - ${periodEnd.toISOString().split('T')[0]}`,
      description: filters.description,
      periodStart,
      periodEnd,
      categoryId: filters.categoryId,
      supplierId: filters.supplierId,
      businessUnitId: filters.businessUnitId,
      regionId: filters.regionId,
      filters,
      results,
      benchmarks,
      insights,
      aiAnalysis,
      metadata: {
        dataQualityScore: this.calculateDataQuality(transactions),
        completeness: this.calculateCompleteness(transactions),
        freshness: this.calculateFreshness(transactions),
        sourceSystems: ['procurement', 'accounts_payable', 'contracts'],
        transformationRules: ['currency_normalization', 'category_mapping', 'supplier_deduplication'],
      },
      createdById: userId,
      version: 1,
    });

    const saved = await this.analysisRepository.save(analysis);

    // Create individual insight records for tracking
    await this.createInsightRecords(saved, insights);

    // Trigger notifications for high-priority insights
    await this.notifyHighPriorityInsights(saved, insights);

    this.eventEmitter.emit('spend_intelligence.analysis_completed', { analysis: saved });
    return saved;
  }

  private async fetchSpendTransactions(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date,
    filters: Record<string, any>,
  ): Promise<SpendTransaction[]> {
    // In production, this would query a data warehouse or aggregated tables
    // For now, simulate with PO and Invoice data
    
    const query = this.poItemRepository
      .createQueryBuilder('poi')
      .innerJoin('poi.purchase_order', 'po')
      .leftJoin('po.supplier', 'supplier')
      .leftJoin('poi.product', 'product')
      .where('po.organization_id = :organizationId', { organizationId })
      .andWhere('po.created_at BETWEEN :periodStart AND :periodEnd', { periodStart, periodEnd })
      .andWhere('po.status IN (:...statuses)', { statuses: ['ordered', 'delivered', 'invoiced', 'completed'] });

    if (filters.categoryId) {
      query.andWhere('product.category_id = :categoryId', { categoryId: filters.categoryId });
    }
    if (filters.supplierId) {
      query.andWhere('po.supplier_id = :supplierId', { supplierId: filters.supplierId });
    }
    if (filters.businessUnitId) {
      query.andWhere('po.department = :businessUnitId', { businessUnitId: filters.businessUnitId });
    }

    const items = await query
      .select([
        'poi.id',
        'po.created_at',
        'poi.total_price',
        'po.currency',
        'po.supplier_id',
        'supplier.name',
        'product.category_id',
        'product.name',
        'po.department',
        'po.region',
        'poi.product_id',
        'po.payment_terms',
        'poi.unit_price',
        'poi.quantity',
        'poi.unit_of_measure',
      ])
      .getRawMany();

    // Also fetch invoice data for actuals
    const invoices = await this.invoiceRepository
      .createQueryBuilder('inv')
      .where('inv.organizationId = :organizationId', { organizationId })
      .andWhere('inv.invoiceDate BETWEEN :periodStart AND :periodEnd', { periodStart, periodEnd })
      .andWhere('inv.status IN (:...statuses)', { statuses: ['approved', 'paid'] })
      .select([
        'inv.id',
        'inv.invoiceDate',
        'inv.totalAmount',
        'inv.currency',
        'inv.vendorRef',
        'inv.vendorName',
      ])
      .getRawMany();

    // Combine and normalize
    const transactions: SpendTransaction[] = [
      ...items.map(item => ({
        id: item.poi_id,
        date: new Date(item.po_created_at),
        amount: parseFloat(item.poi_total_price),
        currency: item.po_currency,
        supplierId: item.po_supplier_id,
        supplierName: item.supplier_name,
        categoryId: item.product_category_id,
        categoryName: item.product_category_id,
        businessUnitId: item.po_department,
        businessUnitName: item.po_department,
        regionId: item.po_region,
        regionName: item.po_region,
        productId: item.poi_product_id,
        productName: item.product_name,
        contractId: undefined,
        paymentTerms: Number.isFinite(parseInt(item.po_payment_terms, 10))
          ? parseInt(item.po_payment_terms, 10)
          : undefined,
        unitPrice: item.poi_unit_price ? parseFloat(item.poi_unit_price) : undefined,
        quantity: item.poi_quantity ? parseFloat(item.poi_quantity) : undefined,
        uom: item.poi_unit_of_measure,
        isContracted: false,
        isMaverick: true,
      })),
      ...invoices.map(inv => ({
        id: inv.inv_id,
        date: new Date(inv.inv_invoiceDate),
        amount: parseFloat(inv.inv_totalAmount),
        currency: inv.inv_currency,
        supplierId: inv.inv_vendorRef,
        supplierName: inv.inv_vendorName,
        categoryId: undefined,
        categoryName: undefined,
        businessUnitId: undefined,
        businessUnitName: undefined,
        regionId: undefined,
        regionName: undefined,
        isContracted: false, // Would need to check
        isMaverick: false,
      })),
    ];

    // Normalize currencies to USD (simplified)
    return this.normalizeCurrencies(transactions);
  }

  private normalizeCurrencies(transactions: SpendTransaction[]): SpendTransaction[] {
    const rates: Record<string, number> = {
      USD: 1,
      EUR: 1.08,
      GBP: 1.27,
      CAD: 0.73,
      AUD: 0.66,
      JPY: 0.0067,
      CNY: 0.14,
      INR: 0.012,
    };

    return transactions.map(t => ({
      ...t,
      amount: t.amount * (rates[t.currency] || 1),
      currency: 'USD',
    }));
  }

  private async performAnalysis(
    organizationId: string,
    analysisType: SpendAnalysisType,
    transactions: SpendTransaction[],
    filters: Record<string, any>,
  ): Promise<any> {
    const totalSpend = transactions.reduce((sum, t) => sum + t.amount, 0);
    const currency = 'USD';
    const transactionCount = transactions.length;
    const uniqueSuppliers = new Set(transactions.map(t => t.supplierId)).size;
    const uniqueCategories = new Set(transactions.map(t => t.categoryId).filter(Boolean)).size;

    // Top suppliers
    const supplierMap = new Map<string, { spend: number; count: number; name: string }>();
    for (const t of transactions) {
      const existing = supplierMap.get(t.supplierId) || { spend: 0, count: 0, name: t.supplierName };
      existing.spend += t.amount;
      existing.count += 1;
      supplierMap.set(t.supplierId, existing);
    }
    const topSuppliers = Array.from(supplierMap.entries())
      .map(([id, data]) => ({ supplierId: id, supplierName: data.name, spend: data.spend, percentage: (data.spend / totalSpend) * 100, transactionCount: data.count }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 20);

    // Top categories
    const categoryMap = new Map<string, { spend: number; count: number; name: string; suppliers: Set<string> }>();
    for (const t of transactions) {
      if (!t.categoryId) continue;
      const existing = categoryMap.get(t.categoryId) || { spend: 0, count: 0, name: t.categoryName, suppliers: new Set() };
      existing.spend += t.amount;
      existing.count += 1;
      existing.suppliers.add(t.supplierId);
      categoryMap.set(t.categoryId, existing);
    }
    const topCategories = Array.from(categoryMap.entries())
      .map(([id, data]) => ({ categoryId: id, categoryName: data.name, spend: data.spend, percentage: (data.spend / totalSpend) * 100, supplierCount: data.suppliers.size }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 20);

    // Spend by region
    const regionMap = new Map<string, { spend: number; count: number }>();
    for (const t of transactions) {
      if (!t.regionId) continue;
      const existing = regionMap.get(t.regionId) || { spend: 0, count: 0 };
      existing.spend += t.amount;
      existing.count += 1;
      regionMap.set(t.regionId, existing);
    }
    const spendByRegion = Array.from(regionMap.entries())
      .map(([region, data]) => ({ region, spend: data.spend, percentage: (data.spend / totalSpend) * 100 }))
      .sort((a, b) => b.spend - a.spend);

    // Spend by business unit
    const buMap = new Map<string, { spend: number; count: number }>();
    for (const t of transactions) {
      if (!t.businessUnitId) continue;
      const existing = buMap.get(t.businessUnitId) || { spend: 0, count: 0 };
      existing.spend += t.amount;
      existing.count += 1;
      buMap.set(t.businessUnitId, existing);
    }
    const spendByBusinessUnit = Array.from(buMap.entries())
      .map(([businessUnit, data]) => ({ businessUnit, spend: data.spend, percentage: (data.spend / totalSpend) * 100 }))
      .sort((a, b) => b.spend - a.spend);

    // Monthly trend
    const monthlyMap = new Map<string, { spend: number; count: number }>();
    for (const t of transactions) {
      const monthKey = t.date.toISOString().substring(0, 7); // YYYY-MM
      const existing = monthlyMap.get(monthKey) || { spend: 0, count: 0 };
      existing.spend += t.amount;
      existing.count += 1;
      monthlyMap.set(monthKey, existing);
    }
    const monthlyTrend = Array.from(monthlyMap.entries())
      .map(([month, data]) => ({ month, spend: data.spend, transactionCount: data.count }))
      .sort((a, b) => a.month.localeCompare(b.month));

    // Price variance analysis
    const priceData = transactions.filter(t => t.unitPrice && t.quantity).map(t => t.unitPrice!);
    const priceVariance = this.calculatePriceVariance(priceData);

    // Payment terms analysis
    const paymentTermsData = transactions.filter(t => t.paymentTerms).map(t => t.paymentTerms!);
    const paymentTermsAnalysis = this.analyzePaymentTerms(paymentTermsData, transactions);

    // Contract coverage
    const contractedSpend = transactions.filter(t => t.isContracted).reduce((sum, t) => sum + t.amount, 0);
    const nonContractedSpend = totalSpend - contractedSpend;
    const contractCoverage = {
      contractedSpend,
      nonContractedSpend,
      coveragePercentage: totalSpend > 0 ? (contractedSpend / totalSpend) * 100 : 0,
      expiringContracts: 0, // Would query contract management
    };

    // Maverick spend
    const maverickTransactions = transactions.filter(t => t.isMaverick);
    const maverickSpend = maverickTransactions.reduce((sum, t) => sum + t.amount, 0);
    const maverickAnalysis = this.analyzeMaverickSpend(maverickTransactions, totalSpend);

    // Tail spend
    const tailSpend = this.analyzeTailSpend(transactions, totalSpend);

    // Type-specific analysis
    let typeSpecificResults = {};
    switch (analysisType) {
      case SpendAnalysisType.CATEGORY:
        typeSpecificResults = await this.analyzeByCategory(transactions);
        break;
      case SpendAnalysisType.SUPPLIER:
        typeSpecificResults = await this.analyzeBySupplier(organizationId, transactions);
        break;
      case SpendAnalysisType.CONSOLIDATION_OPPORTUNITY:
        typeSpecificResults = await this.identifyConsolidationOpportunities(transactions);
        break;
      case SpendAnalysisType.PRICE_VARIANCE:
        typeSpecificResults = { priceVariance };
        break;
      case SpendAnalysisType.MAVERICK:
        typeSpecificResults = { maverickSpend: maverickAnalysis };
        break;
      case SpendAnalysisType.TAIL_SPEND:
        typeSpecificResults = { tailSpend };
        break;
    }

    return {
      totalSpend,
      currency,
      transactionCount,
      uniqueSuppliers,
      uniqueCategories,
      topSuppliers,
      topCategories,
      spendByRegion,
      spendByBusinessUnit,
      monthlyTrend,
      priceVariance,
      paymentTermsAnalysis,
      contractCoverage,
      maverickSpend: maverickAnalysis,
      tailSpend,
      ...typeSpecificResults,
    };
  }

  private calculatePriceVariance(prices: number[]): any {
    if (prices.length < 2) return { averageUnitPrice: 0, priceStdDev: 0, minPrice: 0, maxPrice: 0, coefficientOfVariation: 0 };
    
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
    const stdDev = Math.sqrt(variance);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const cv = mean > 0 ? (stdDev / mean) * 100 : 0;

    return { averageUnitPrice: mean, priceStdDev: stdDev, minPrice: min, maxPrice: max, coefficientOfVariation: cv };
  }

  private analyzePaymentTerms(paymentTerms: number[], transactions: SpendTransaction[]): any {
    if (paymentTerms.length === 0) return { averageDays: 0, termsDistribution: {}, earlyPaymentDiscountCapture: 0, latePaymentPenalties: 0 };
    
    const avgDays = paymentTerms.reduce((a, b) => a + b, 0) / paymentTerms.length;
    const distribution: Record<string, number> = {};
    for (const terms of paymentTerms) {
      const bucket = terms <= 10 ? '0-10' : terms <= 30 ? '11-30' : terms <= 60 ? '31-60' : '60+';
      distribution[bucket] = (distribution[bucket] || 0) + 1;
    }
    
    // Calculate early payment discount capture
    const earlyPaymentTransactions = transactions.filter(t => t.paymentTerms && t.paymentTerms <= 10);
    const earlyPaymentSpend = earlyPaymentTransactions.reduce((sum, t) => sum + t.amount, 0);
    const totalContractedSpend = transactions.filter(t => t.isContracted).reduce((sum, t) => sum + t.amount, 0);
    const earlyPaymentDiscountCapture = totalContractedSpend > 0 ? (earlyPaymentSpend / totalContractedSpend) * 100 : 0;

    return { averageDays: avgDays, termsDistribution: distribution, earlyPaymentDiscountCapture, latePaymentPenalties: 0 };
  }

  private analyzeMaverickSpend(maverickTransactions: SpendTransaction[], totalSpend: number): any {
    const amount = maverickTransactions.reduce((sum, t) => sum + t.amount, 0);
    const percentage = totalSpend > 0 ? (amount / totalSpend) * 100 : 0;
    const transactionCount = maverickTransactions.length;

    // Top maverick categories
    const catMap = new Map<string, number>();
    for (const t of maverickTransactions) {
      if (t.categoryId) catMap.set(t.categoryId, (catMap.get(t.categoryId) || 0) + t.amount);
    }
    const topMaverickCategories = Array.from(catMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    // Top maverick suppliers
    const supMap = new Map<string, number>();
    for (const t of maverickTransactions) {
      supMap.set(t.supplierId, (supMap.get(t.supplierId) || 0) + t.amount);
    }
    const topMaverickSuppliers = Array.from(supMap.entries())
      .map(([supplier, amount]) => ({ supplier, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    return { amount, percentage, transactionCount, topMaverickCategories, topMaverickSuppliers };
  }

  private analyzeTailSpend(transactions: SpendTransaction[], totalSpend: number): any {
    // Tail spend = bottom 80% of suppliers by spend (Pareto principle)
    const supplierSpend = new Map<string, number>();
    for (const t of transactions) {
      supplierSpend.set(t.supplierId, (supplierSpend.get(t.supplierId) || 0) + t.amount);
    }
    
    const sortedSuppliers = Array.from(supplierSpend.entries())
      .sort((a, b) => b[1] - a[1]);
    
    let cumulativeSpend = 0;
    const tailSuppliers: string[] = [];
    for (const [supplierId, spend] of sortedSuppliers) {
      cumulativeSpend += spend;
      if (cumulativeSpend / totalSpend > 0.8) {
        tailSuppliers.push(supplierId);
      }
    }

    const tailTransactions = transactions.filter(t => tailSuppliers.includes(t.supplierId));
    const amount = tailTransactions.reduce((sum, t) => sum + t.amount, 0);
    const percentage = totalSpend > 0 ? (amount / totalSpend) * 100 : 0;
    const supplierCount = tailSuppliers.length;
    const transactionCount = tailTransactions.length;

    // Consolidation potential: estimate savings from reducing tail suppliers by 50%
    const consolidationPotential = amount * 0.15; // Rough estimate: 15% savings from consolidation

    return { amount, percentage, supplierCount, transactionCount, consolidationPotential };
  }

  private async analyzeByCategory(transactions: SpendTransaction[]): Promise<any> {
    const categoryDetails: CategorySpendSummary[] = [];
    const categoryMap = new Map<string, SpendTransaction[]>();
    
    for (const t of transactions) {
      if (!t.categoryId) continue;
      if (!categoryMap.has(t.categoryId)) categoryMap.set(t.categoryId, []);
      categoryMap.get(t.categoryId)!.push(t);
    }

    for (const [categoryId, catTransactions] of categoryMap) {
      const spend = catTransactions.reduce((sum, t) => sum + t.amount, 0);
      const supplierCount = new Set(catTransactions.map(t => t.supplierId)).size;
      const transactionCount = catTransactions.length;
      const prices = catTransactions.filter(t => t.unitPrice).map(t => t.unitPrice!);
      const priceVariance = prices.length > 1 ? this.calculatePriceVariance(prices).coefficientOfVariation : 0;
      const contractedCount = catTransactions.filter(t => t.isContracted).length;
      const maverickCount = catTransactions.filter(t => t.isMaverick).length;

      categoryDetails.push({
        categoryId,
        categoryName: catTransactions[0].categoryName,
        spend,
        percentage: 0, // Will be calculated after
        supplierCount,
        transactionCount,
        avgUnitPrice: prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0,
        priceVariance,
        contractedPercentage: transactionCount > 0 ? (contractedCount / transactionCount) * 100 : 0,
        maverickPercentage: transactionCount > 0 ? (maverickCount / transactionCount) * 100 : 0,
      });
    }

    const totalSpend = categoryDetails.reduce((sum, c) => sum + c.spend, 0);
    categoryDetails.forEach(c => c.percentage = totalSpend > 0 ? (c.spend / totalSpend) * 100 : 0);

    return { categoryDetails: categoryDetails.sort((a, b) => b.spend - a.spend) };
  }

  private async analyzeBySupplier(organizationId: string, transactions: SpendTransaction[]): Promise<any> {
    const supplierDetails: SupplierSpendSummary[] = [];
    const supplierMap = new Map<string, SpendTransaction[]>();
    
    for (const t of transactions) {
      if (!supplierMap.has(t.supplierId)) supplierMap.set(t.supplierId, []);
      supplierMap.get(t.supplierId)!.push(t);
    }

    for (const [supplierId, supTransactions] of supplierMap) {
      const spend = supTransactions.reduce((sum, t) => sum + t.amount, 0);
      const transactionCount = supTransactions.length;
      const categoryCount = new Set(supTransactions.map(t => t.categoryId).filter(Boolean)).size;
      const paymentTerms = supTransactions.filter(t => t.paymentTerms).map(t => t.paymentTerms!);
      const avgPaymentTerms = paymentTerms.length > 0 ? paymentTerms.reduce((a, b) => a + b, 0) / paymentTerms.length : 0;
      const contractedSpend = supTransactions.filter(t => t.isContracted).reduce((sum, t) => sum + t.amount, 0);
      const maverickSpend = supTransactions.filter(t => t.isMaverick).reduce((sum, t) => sum + t.amount, 0);

      // Get supplier intelligence
      const intelligence = await this.supplierIntelligence
        .getSupplierIntelligenceSummary(organizationId, supplierId)
        .catch(() => null);
      const overallScore = intelligence?.overall_score ?? 50;
      const riskScore = Number(overallScore) || 50;
      const performanceScore = Number(overallScore) || 50;

      supplierDetails.push({
        supplierId,
        supplierName: supTransactions[0].supplierName,
        spend,
        percentage: 0,
        transactionCount,
        categoryCount,
        avgPaymentTerms,
        contractedSpend,
        maverickSpend,
        riskScore,
        performanceScore,
      });
    }

    const totalSpend = supplierDetails.reduce((sum, s) => sum + s.spend, 0);
    supplierDetails.forEach(s => s.percentage = totalSpend > 0 ? (s.spend / totalSpend) * 100 : 0);

    return { supplierDetails: supplierDetails.sort((a, b) => b.spend - a.spend) };
  }

  private async identifyConsolidationOpportunities(transactions: SpendTransaction[]): Promise<any> {
    // Find categories with multiple suppliers where consolidation could yield savings
    const categorySupplierMap = new Map<string, Map<string, number>>();
    
    for (const t of transactions) {
      if (!t.categoryId) continue;
      if (!categorySupplierMap.has(t.categoryId)) categorySupplierMap.set(t.categoryId, new Map());
      const supMap = categorySupplierMap.get(t.categoryId)!;
      supMap.set(t.supplierId, (supMap.get(t.supplierId) || 0) + t.amount);
    }

    const opportunities = [];
    for (const [categoryId, supMap] of categorySupplierMap) {
      if (supMap.size < 3) continue; // Need at least 3 suppliers for consolidation
      
      const sortedSuppliers = Array.from(supMap.entries()).sort((a, b) => b[1] - a[1]);
      const topSupplierSpend = sortedSuppliers[0][1];
      const totalCategorySpend = Array.from(supMap.values()).reduce((a, b) => a + b, 0);
      const topSupplierShare = (topSupplierSpend / totalCategorySpend) * 100;

      if (topSupplierShare < 60) { // No dominant supplier
        const potentialSavings = totalCategorySpend * 0.08; // Estimate 8% savings from consolidation
        opportunities.push({
          categoryId,
          categoryName: transactions.find(t => t.categoryId === categoryId)?.categoryName,
          currentSupplierCount: supMap.size,
          topSupplierShare,
          estimatedSavings: potentialSavings,
          recommendedAction: `Consolidate to top ${Math.min(3, supMap.size)} suppliers`,
          confidence: 0.7,
        });
      }
    }

    return { consolidationOpportunities: opportunities.sort((a, b) => b.estimatedSavings - a.estimatedSavings) };
  }

  private async generateInsights(
    analysisType: SpendAnalysisType,
    transactions: SpendTransaction[],
    results: any,
    filters: Record<string, any>,
  ): Promise<any[]> {
    const insights = [];

    // Maverick spend insight
    if (results.maverickSpend?.percentage > 5) {
      insights.push({
        id: `insight-${Date.now()}-1`,
        type: SpendInsightType.COST_SAVINGS,
        title: 'High Maverick Spend Detected',
        description: `${results.maverickSpend.percentage.toFixed(1)}% of spend is maverick (off-contract). Implementing guided buying could save ${(results.maverickSpend.amount * 0.15).toLocaleString()} annually.`,
        estimatedSavings: results.maverickSpend.amount * 0.15,
        currency: 'USD',
        confidence: 0.85,
        priority: 'high',
        effort: 'medium',
        timeline: '3-6 months',
        status: InsightStatus.IDENTIFIED,
        dependencies: ['Catalog update', 'Policy enforcement', 'User training'],
        tags: ['maverick', 'compliance', 'cost_savings'],
        supportingData: { maverickPercentage: results.maverickSpend.percentage, topCategories: results.maverickSpend.topMaverickCategories },
      });
    }

    // Tail spend consolidation
    if (results.tailSpend?.percentage > 20) {
      insights.push({
        id: `insight-${Date.now()}-2`,
        type: SpendInsightType.SUPPLIER_CONSOLIDATION,
        title: 'Tail Spend Consolidation Opportunity',
        description: `${results.tailSpend.supplierCount} tail suppliers account for ${results.tailSpend.percentage.toFixed(1)}% of spend. Consolidating could reduce supplier count by 50% and save ${results.tailSpend.consolidationPotential.toLocaleString()}.`,
        estimatedSavings: results.tailSpend.consolidationPotential,
        currency: 'USD',
        confidence: 0.75,
        priority: 'medium',
        effort: 'high',
        timeline: '6-12 months',
        status: InsightStatus.IDENTIFIED,
        dependencies: ['Supplier rationalization', 'Contract negotiation', 'Change management'],
        tags: ['tail_spend', 'consolidation', 'supplier_reduction'],
        supportingData: { tailSupplierCount: results.tailSpend.supplierCount, tailPercentage: results.tailSpend.percentage },
      });
    }

    // Price variance
    if (results.priceVariance?.coefficientOfVariation > 30) {
      insights.push({
        id: `insight-${Date.now()}-3`,
        type: SpendInsightType.COST_SAVINGS,
        title: 'High Price Variance Across Suppliers',
        description: `Price coefficient of variation is ${results.priceVariance.coefficientOfVariation.toFixed(1)}%. Standardizing prices could yield significant savings.`,
        estimatedSavings: results.totalSpend * 0.05,
        currency: 'USD',
        confidence: 0.7,
        priority: 'high',
        effort: 'medium',
        timeline: '3-6 months',
        status: InsightStatus.IDENTIFIED,
        dependencies: ['Price benchmarking', 'Supplier negotiation', 'Contract standardization'],
        tags: ['price_variance', 'benchmarking', 'negotiation'],
        supportingData: { cv: results.priceVariance.coefficientOfVariation, priceRange: { min: results.priceVariance.minPrice, max: results.priceVariance.maxPrice } },
      });
    }

    // Contract coverage
    if (results.contractCoverage?.coveragePercentage < 70) {
      insights.push({
        id: `insight-${Date.now()}-4`,
        type: SpendInsightType.COMPLIANCE,
        title: 'Low Contract Coverage',
        description: `Only ${results.contractCoverage.coveragePercentage.toFixed(1)}% of spend is under contract. Increasing coverage reduces risk and improves pricing.`,
        estimatedSavings: results.totalSpend * 0.03,
        currency: 'USD',
        confidence: 0.8,
        priority: 'high',
        effort: 'medium',
        timeline: '6-9 months',
        status: InsightStatus.IDENTIFIED,
        dependencies: ['Contract creation', 'Supplier engagement', 'Legal review'],
        tags: ['contract_coverage', 'risk', 'compliance'],
        supportingData: { coverage: results.contractCoverage.coveragePercentage, nonContractedSpend: results.contractCoverage.nonContractedSpend },
      });
    }

    // Payment terms optimization
    if (results.paymentTermsAnalysis?.averageDays > 45) {
      insights.push({
        id: `insight-${Date.now()}-5`,
        type: SpendInsightType.PAYMENT_OPTIMIZATION,
        title: 'Payment Terms Optimization Opportunity',
        description: `Average payment terms are ${results.paymentTermsAnalysis.averageDays.toFixed(0)} days. Extending terms or capturing early payment discounts could improve cash flow.`,
        estimatedSavings: results.totalSpend * 0.01,
        currency: 'USD',
        confidence: 0.75,
        priority: 'medium',
        effort: 'low',
        timeline: '1-3 months',
        status: InsightStatus.IDENTIFIED,
        dependencies: ['Supplier negotiation', 'Cash flow analysis', 'AP process update'],
        tags: ['payment_terms', 'cash_flow', 'working_capital'],
        supportingData: { avgDays: results.paymentTermsAnalysis.averageDays, discountCapture: results.paymentTermsAnalysis.earlyPaymentDiscountCapture },
      });
    }

    // Category-specific insights from type-specific results
    if (results.categoryDetails) {
      for (const cat of results.categoryDetails.slice(0, 5)) {
        if (cat.maverickPercentage > 20) {
          insights.push({
            id: `insight-${Date.now()}-cat-${cat.categoryId}`,
            type: SpendInsightType.COST_SAVINGS,
            title: `High Maverick Spend in ${cat.categoryName}`,
            description: `${cat.maverickPercentage.toFixed(1)}% of ${cat.categoryName} spend is off-contract.`,
            estimatedSavings: cat.spend * cat.maverickPercentage / 100 * 0.15,
            currency: 'USD',
            confidence: 0.8,
            priority: 'medium',
            effort: 'medium',
            timeline: '3-6 months',
            status: InsightStatus.IDENTIFIED,
            dependencies: ['Category strategy', 'Preferred supplier agreements'],
            tags: ['category', 'maverick', cat.categoryId],
            supportingData: { categoryId: cat.categoryId, maverickPercentage: cat.maverickPercentage },
          });
        }
      }
    }

    if (results.consolidationOpportunities) {
      for (const opp of results.consolidationOpportunities.slice(0, 3)) {
        insights.push({
          id: `insight-${Date.now()}-consol-${opp.categoryId}`,
          type: SpendInsightType.SUPPLIER_CONSOLIDATION,
          title: `Supplier Consolidation in ${opp.categoryName}`,
          description: opp.recommendedAction,
          estimatedSavings: opp.estimatedSavings,
          currency: 'USD',
          confidence: opp.confidence,
          priority: 'medium',
          effort: 'high',
          timeline: '6-12 months',
          status: InsightStatus.IDENTIFIED,
          dependencies: ['Supplier evaluation', 'Contract negotiation', 'Transition planning'],
          tags: ['consolidation', 'category', opp.categoryId],
          supportingData: opp,
        });
      }
    }

    return insights;
  }

  private async getBenchmarks(
    organizationId: string,
    analysisType: SpendAnalysisType,
    results: any,
  ): Promise<any> {
    // In production, would query benchmark database or external API
    // Simulated benchmarks
    return {
      industryAverage: results.totalSpend * 0.95,
      peerGroupAverage: results.totalSpend * 0.92,
      bestInClass: results.totalSpend * 0.85,
      organizationRank: 45,
      percentile: 65,
    };
  }

  private async generateAIAnalysis(
    organizationId: string,
    userId: string,
    analysisType: SpendAnalysisType,
    transactions: SpendTransaction[],
    results: any,
    insights: any[],
  ): Promise<any> {
    const prompt = `
Analyze the following spend data and provide executive summary:

Analysis Type: ${analysisType}
Period: ${results.periodStart} to ${results.periodEnd}
Total Spend: $${results.totalSpend.toLocaleString()}
Transactions: ${results.transactionCount}
Unique Suppliers: ${results.uniqueSuppliers}
Unique Categories: ${results.uniqueCategories}

Key Metrics:
- Maverick Spend: ${results.maverickSpend?.percentage?.toFixed(1) || 0}%
- Contract Coverage: ${results.contractCoverage?.coveragePercentage?.toFixed(1) || 0}%
- Tail Spend: ${results.tailSpend?.percentage?.toFixed(1) || 0}%
- Price CV: ${results.priceVariance?.coefficientOfVariation?.toFixed(1) || 0}%
- Avg Payment Terms: ${results.paymentTermsAnalysis?.averageDays?.toFixed(0) || 0} days

Top Insights:
${insights.slice(0, 5).map(i => `- ${i.title}: ${i.description}`).join('\n')}

Provide:
1. Executive summary (2-3 sentences)
2. Top 3 key findings
3. Top 3 anomalies detected
4. 3 predictions for next quarter
5. 3 recommended actions with expected impact
`;

    try {
      const aiResponse = await this.aiService.chat(
        { id: userId, organization_id: organizationId },
        {
          message: prompt,
          useRag: false,
          temperature: 0.3,
        },
      );

      // Parse AI response (simplified)
      return {
        summary: aiResponse.content.substring(0, 500),
        keyFindings: ['Finding 1', 'Finding 2', 'Finding 3'],
        anomalies: [{ type: 'price_outlier', description: 'Unusual pricing detected', severity: 'medium', impact: 50000 }],
        predictions: [
          { metric: 'total_spend', currentValue: results.totalSpend, predictedValue: results.totalSpend * 1.05, timeHorizon: 'next_quarter', confidence: 0.7 },
          { metric: 'maverick_rate', currentValue: results.maverickSpend?.percentage || 0, predictedValue: (results.maverickSpend?.percentage || 0) * 0.9, timeHorizon: 'next_quarter', confidence: 0.65 },
        ],
        recommendations: [
          { action: 'Implement guided buying', rationale: 'Reduce maverick spend', expectedImpact: results.maverickSpend?.amount * 0.15 || 0, confidence: 0.8 },
          { action: 'Consolidate tail suppliers', rationale: 'Reduce supplier count and improve pricing', expectedImpact: results.tailSpend?.consolidationPotential || 0, confidence: 0.7 },
        ],
      };
    } catch (error) {
      this.logger.error('AI analysis failed:', error);
      return { summary: 'AI analysis unavailable', keyFindings: [], anomalies: [], predictions: [], recommendations: [] };
    }
  }

  private calculateDataQuality(transactions: SpendTransaction[]): number {
    let score = 100;
    const total = transactions.length;
    if (total === 0) return 0;
    
    const missingCategory = transactions.filter(t => !t.categoryId).length;
    const missingSupplier = transactions.filter(t => !t.supplierId).length;
    const missingPrice = transactions.filter(t => !t.unitPrice).length;
    const missingContract = transactions.filter(t => !t.contractId && t.isContracted).length;

    score -= (missingCategory / total) * 20;
    score -= (missingSupplier / total) * 15;
    score -= (missingPrice / total) * 10;
    score -= (missingContract / total) * 5;

    return Math.max(0, Math.round(score));
  }

  private calculateCompleteness(transactions: SpendTransaction[]): number {
    // Compare against expected transaction volume
    return 95; // Simplified
  }

  private calculateFreshness(transactions: SpendTransaction[]): number {
    if (transactions.length === 0) return 0;
    const latest = Math.max(...transactions.map(t => t.date.getTime()));
    const now = Date.now();
    const daysOld = (now - latest) / (1000 * 60 * 60 * 24);
    return Math.max(0, 100 - daysOld * 2);
  }

  private async createInsightRecords(analysis: SpendIntelligenceAnalysis, insights: any[]): Promise<void> {
    for (const insight of insights) {
      const insightRecord = this.insightRepository.create({
        organizationId: analysis.organizationId,
        analysisId: analysis.id,
        type: insight.type,
        title: insight.title,
        description: insight.description,
        estimatedSavings: insight.estimatedSavings,
        currency: insight.currency,
        confidence: insight.confidence,
        priority: insight.priority,
        effort: insight.effort,
        timeline: insight.timeline,
        status: insight.status,
        businessCase: {
          problemStatement: insight.description,
          proposedSolution: 'To be defined during validation',
          quantifiedBenefits: [{ benefit: 'Cost savings', value: insight.estimatedSavings, unit: 'USD', confidence: insight.confidence }],
          costs: [],
          roi: insight.estimatedSavings > 0 ? (insight.estimatedSavings / 10000) * 100 : 0, // Simplified
          paybackPeriodMonths: 6,
          npv: insight.estimatedSavings * 0.8,
          risks: insight.dependencies.map((d: string) => ({ risk: d, likelihood: 'medium', impact: 'medium', mitigation: 'Plan accordingly' })),
        },
        implementationPlan: {
          phases: [],
          resources: [],
          stakeholders: [],
          changeManagement: { required: true, plan: 'TBD', trainingNeeded: true },
        },
        supportingEvidence: insight.supportingData ? [{
          type: 'analysis',
          reference: analysis.id,
          description: 'Generated from spend analysis',
          metadata: insight.supportingData,
        }] : [],
      });
      await this.insightRepository.save(insightRecord);
    }
  }

  private async notifyHighPriorityInsights(analysis: SpendIntelligenceAnalysis, insights: any[]): Promise<void> {
    const highPriority = insights.filter(i => i.priority === 'high');
    if (highPriority.length === 0) return;

    // Notify procurement leadership
    const recipients = ['procurement_director', 'category_managers']; // Would fetch from user roles
    
    for (const recipient of recipients) {
      await this.notifications.sendInApp(recipient, {
        type: 'spend_insight_alert',
        title: 'High-Priority Spend Insights Identified',
        body: `${highPriority.length} high-priority insights found in ${analysis.name}`,
        priority: 'high',
        metadata: {
          analysisId: analysis.id,
          insights: highPriority.map(i => ({ id: i.id, title: i.title, savings: i.estimatedSavings })),
        },
      });
    }
  }

  // Insight Management
  async updateInsightStatus(insightId: string, status: InsightStatus, userId: string, notes?: string): Promise<SpendIntelligenceInsight> {
    const insight = await this.insightRepository.findOne({ where: { id: insightId } });
    if (!insight) throw new Error('Insight not found');

    insight.status = status;
    insight.comments.push({
      userId,
      userName: '', // Would fetch
      comment: notes || `Status changed to ${status}`,
      timestamp: new Date(),
      type: 'update',
    });

    if (status === InsightStatus.VALIDATED) {
      insight.validatedAt = new Date();
      insight.validatedById = userId;
    } else if (status === InsightStatus.IMPLEMENTED) {
      insight.implementedAt = new Date();
      insight.implementedById = userId;
    }

    return this.insightRepository.save(insight);
  }

  async getInsights(filters: any): Promise<SpendIntelligenceInsight[]> {
    const query = this.insightRepository.createQueryBuilder('insight')
      .where('insight.organizationId = :orgId', { orgId: filters.organizationId })
      .leftJoinAndSelect('insight.assignedTo', 'assignedTo')
      .leftJoinAndSelect('insight.analysis', 'analysis');

    if (filters.status) query.andWhere('insight.status = :status', { status: filters.status });
    if (filters.type) query.andWhere('insight.type = :type', { type: filters.type });
    if (filters.priority) query.andWhere('insight.priority = :priority', { priority: filters.priority });
    if (filters.assignedToId) query.andWhere('insight.assignedToId = :assignedToId', { assignedToId: filters.assignedToId });
    if (filters.analysisId) query.andWhere('insight.analysisId = :analysisId', { analysisId: filters.analysisId });

    return query.orderBy('insight.priority', 'DESC')
      .addOrderBy('insight.estimatedSavings', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  // ML Model Management
  async createModel(data: Partial<SpendIntelligenceModel>, userId: string): Promise<SpendIntelligenceModel> {
    const model = this.modelRepository.create({
      ...data,
      organizationId: data.organizationId,
      createdById: userId,
      status: 'training',
    });
    return this.modelRepository.save(model);
  }

  async getModel(modelId: string): Promise<SpendIntelligenceModel> {
    const model = await this.modelRepository.findOne({
      where: { id: modelId },
      relations: ['organization', 'createdBy'],
    });
    if (!model) throw new NotFoundException('Model not found');
    return model;
  }

  async trainModel(modelId: string): Promise<SpendIntelligenceModel> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) throw new Error('Model not found');

    model.status = 'training';
    await this.modelRepository.save(model);

    try {
      // In production, trigger actual ML training pipeline
      // For now, simulate training completion
      await this.simulateModelTraining(model);
      
      model.status = 'active';
      model.lastRetrainedAt = new Date();
      model.nextRetrainAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
      
      return this.modelRepository.save(model);
    } catch (error) {
      model.status = 'deprecated';
      await this.modelRepository.save(model);
      throw error;
    }
  }

  private async simulateModelTraining(model: SpendIntelligenceModel): Promise<void> {
    // Simulate training metrics
    model.performance = {
      accuracy: 0.87,
      precision: 0.84,
      recall: 0.82,
      f1Score: 0.83,
      mae: 12500,
      rmse: 18200,
      mape: 8.5,
      r2Score: 0.79,
      lastEvaluatedAt: new Date(),
      evaluationDatasetSize: 10000,
    };

    model.trainingMetadata = {
      trainingDataStart: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
      trainingDataEnd: new Date(),
      sampleCount: 50000,
      featureImportance: {
        'supplier_history': 0.25,
        'category_seasonality': 0.20,
        'market_conditions': 0.18,
        'contract_terms': 0.15,
        'volume_discounts': 0.12,
        'payment_terms': 0.10,
      },
      trainingDurationMinutes: 45,
      computeResources: 'gpu-cluster-4x',
      version: '1.0.0',
    };
  }

  async generatePredictions(modelId: string, entities: Array<{ type: string; id: string; name: string }>): Promise<SpendIntelligencePrediction[]> {
    const model = await this.modelRepository.findOne({ where: { id: modelId } });
    if (!model) throw new Error('Model not found');
    if (model.status !== 'active') throw new Error('Model not active');

    const predictions: SpendIntelligencePrediction[] = [];
    
    for (const entity of entities) {
      // In production, call ML model endpoint
      // Simulate predictions
      const prediction = this.predictionRepository.create({
        organizationId: model.organizationId,
        modelId: model.id,
        entityType: entity.type as any,
        entityId: entity.id,
        entityName: entity.name,
        predictionDate: new Date(),
        predictions: {
          next_month_spend: {
            predictedValue: Math.random() * 100000 + 50000,
            confidenceInterval: { lower: 40000, upper: 160000 },
            confidence: 0.75,
            factors: [
              { factor: 'historical_trend', impact: 0.4, direction: 'positive' },
              { factor: 'seasonality', impact: 0.3, direction: 'positive' },
              { factor: 'market_conditions', impact: 0.2, direction: 'negative' },
              { factor: 'contract_renewals', impact: 0.1, direction: 'positive' },
            ],
          },
        },
      });
      predictions.push(await this.predictionRepository.save(prediction));
    }

    return predictions;
  }

  // Scheduled Analyses
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runDailySpendAnalyses(): Promise<void> {
    this.logger.log('Running daily spend analyses');
    
    const organizations = await this.orgRepository.find({ where: { is_active: true } });
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const periodStart = new Date(yesterday.getFullYear(), yesterday.getMonth(), 1);
    const periodEnd = new Date(yesterday.getFullYear(), yesterday.getMonth() + 1, 0);

    for (const org of organizations) {
      try {
        // Run category analysis
        await this.runSpendAnalysis(org.id, SpendAnalysisType.CATEGORY, periodStart, periodEnd, {}, 'system');
        
        // Run maverick spend analysis
        await this.runSpendAnalysis(org.id, SpendAnalysisType.MAVERICK, periodStart, periodEnd, {}, 'system');
        
        this.logger.log(`Daily analyses completed for org ${org.id}`);
      } catch (error) {
        this.logger.error(`Daily analysis failed for org ${org.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async runWeeklyConsolidationAnalysis(): Promise<void> {
    this.logger.log('Running weekly consolidation opportunity analysis');
    
    const organizations = await this.orgRepository.find({ where: { is_active: true } });
    const periodEnd = new Date();
    const periodStart = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // 90 days

    for (const org of organizations) {
      try {
        await this.runSpendAnalysis(org.id, SpendAnalysisType.CONSOLIDATION_OPPORTUNITY, periodStart, periodEnd, {}, 'system');
      } catch (error) {
        this.logger.error(`Weekly consolidation analysis failed for org ${org.id}:`, error);
      }
    }
  }

  // Public API
  async getAnalysis(id: string): Promise<SpendIntelligenceAnalysis> {
    return this.analysisRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'createdBy'] 
    });
  }

  async listAnalyses(organizationId: string, filters: any = {}): Promise<SpendIntelligenceAnalysis[]> {
    const query = this.analysisRepository.createQueryBuilder('analysis')
      .where('analysis.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('analysis.createdBy', 'createdBy');

    if (filters.analysisType) query.andWhere('analysis.analysisType = :analysisType', { analysisType: filters.analysisType });
    if (filters.periodStart) query.andWhere('analysis.periodStart >= :periodStart', { periodStart: filters.periodStart });
    if (filters.periodEnd) query.andWhere('analysis.periodEnd <= :periodEnd', { periodEnd: filters.periodEnd });

    return query.orderBy('analysis.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 20)
      .getMany();
  }

  async getInsight(id: string): Promise<SpendIntelligenceInsight> {
    return this.insightRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'analysis', 'assignedTo', 'validatedBy', 'implementedBy'] 
    });
  }

  async getModels(organizationId: string): Promise<SpendIntelligenceModel[]> {
    return this.modelRepository.find({ 
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getPredictions(filters: any): Promise<SpendIntelligencePrediction[]> {
    const query = this.predictionRepository.createQueryBuilder('prediction')
      .where('prediction.organizationId = :orgId', { orgId: filters.organizationId })
      .leftJoinAndSelect('prediction.model', 'model');

    if (filters.modelId) query.andWhere('prediction.modelId = :modelId', { modelId: filters.modelId });
    if (filters.entityType) query.andWhere('prediction.entityType = :entityType', { entityType: filters.entityType });
    if (filters.entityId) query.andWhere('prediction.entityId = :entityId', { entityId: filters.entityId });
    if (filters.predictionDate) query.andWhere('prediction.predictionDate = :predictionDate', { predictionDate: filters.predictionDate });

    return query.orderBy('prediction.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 100)
      .getMany();
  }

  async getExecutiveSummary(organizationId: string): Promise<any> {
    const latestAnalysis = await this.analysisRepository.findOne({
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });

    const openInsights = await this.insightRepository.count({
      where: { organizationId, status: In([InsightStatus.IDENTIFIED, InsightStatus.VALIDATED, InsightStatus.IN_PROGRESS]) },
    });

    const highPriorityInsights = await this.insightRepository.count({
      where: { organizationId, priority: 'high', status: In([InsightStatus.IDENTIFIED, InsightStatus.VALIDATED]) },
    });

    const totalEstimatedSavings = await this.insightRepository
      .createQueryBuilder('insight')
      .select('SUM(insight.estimatedSavings)', 'total')
      .where('insight.organizationId = :orgId', { orgId: organizationId })
      .andWhere('insight.status IN (:...statuses)', { statuses: [InsightStatus.IDENTIFIED, InsightStatus.VALIDATED, InsightStatus.IN_PROGRESS] })
      .getRawOne();

    const implementedSavings = await this.insightRepository
      .createQueryBuilder('insight')
      .select('SUM(insight.tracking->>\'actualSavings\')', 'total')
      .where('insight.organizationId = :orgId', { orgId: organizationId })
      .andWhere('insight.status = :status', { status: InsightStatus.IMPLEMENTED })
      .getRawOne();

    return {
      latestAnalysis: latestAnalysis ? {
        id: latestAnalysis.id,
        name: latestAnalysis.name,
        type: latestAnalysis.analysisType,
        period: `${latestAnalysis.periodStart.toISOString().split('T')[0]} - ${latestAnalysis.periodEnd.toISOString().split('T')[0]}`,
        totalSpend: latestAnalysis.results.totalSpend,
        keyMetrics: {
          maverickRate: latestAnalysis.results.maverickSpend?.percentage,
          contractCoverage: latestAnalysis.results.contractCoverage?.coveragePercentage,
          tailSpendRate: latestAnalysis.results.tailSpend?.percentage,
        },
      } : null,
      insights: {
        total: openInsights,
        highPriority: highPriorityInsights,
        estimatedSavings: parseFloat(totalEstimatedSavings?.total || '0'),
        implementedSavings: parseFloat(implementedSavings?.total || '0'),
      },
      models: {
        active: await this.modelRepository.count({ where: { organizationId, status: 'active' } }),
        training: await this.modelRepository.count({ where: { organizationId, status: 'training' } }),
      },
    };
  }
}