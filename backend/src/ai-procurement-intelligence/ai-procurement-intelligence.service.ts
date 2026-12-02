import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThan, Between, TreeRepository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InventoryItem } from '../inventory/entities';

import {
  SpendAnalysis,
  SpendAnalysisStatus,
  SpendAnalysisType,
  SpendCategory,
  SpendTrend,
  SavingsOpportunity,
  SupplierRecommendation,
  CategoryStrategy,
  ProcurementBenchmark,
  ContractAnalysis,
  ContractClause,
  ContractRisk,
  DemandSignal,
  SpendForecast,
  SupplierRiskScore,
  PriceOptimization,
  NegotiationStrategy,
  ProcurementInsight,
  InsightStatus,
  MarketIntelligence,
  CategoryTaxonomy,
  TaxonomyStatus,
} from './entities';

import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { SpendAnalysisEngine } from './engines/spend-analysis.engine';
import { SupplierRecommendationEngine } from './engines/supplier-recommendation.engine';
import { CategoryStrategyEngine } from './engines/category-strategy.engine';
import { SavingsIdentificationEngine } from './engines/savings-identification.engine';
import { ProcurementBenchmarkEngine } from './engines/procurement-benchmark.engine';
import { ContractIntelligenceEngine } from './engines/contract-intelligence.engine';
import { DemandSensingEngine } from './engines/demand-sensing.engine';
import { SpendForecastingEngine } from './engines/spend-forecasting.engine';
import { SupplierRiskScoringEngine } from './engines/supplier-risk-scoring.engine';
import { PriceOptimizationEngine } from './engines/price-optimization.engine';
import { NegotiationAdvisorEngine } from './engines/negotiation-advisor.engine';

@Injectable()
export class AiProcurementIntelligenceService {
  private readonly logger = new Logger(AiProcurementIntelligenceService.name);

  constructor(
    @InjectRepository(SpendAnalysis)
    private readonly spendAnalysisRepo: Repository<SpendAnalysis>,
    @InjectRepository(SpendCategory)
    private readonly spendCategoryRepo: Repository<SpendCategory>,
    @InjectRepository(SpendTrend)
    private readonly spendTrendRepo: Repository<SpendTrend>,
    @InjectRepository(SavingsOpportunity)
    private readonly savingsOpportunityRepo: Repository<SavingsOpportunity>,
    @InjectRepository(SupplierRecommendation)
    private readonly supplierRecommendationRepo: Repository<SupplierRecommendation>,
    @InjectRepository(CategoryStrategy)
    private readonly categoryStrategyRepo: Repository<CategoryStrategy>,
    @InjectRepository(ProcurementBenchmark)
    private readonly benchmarkRepo: Repository<ProcurementBenchmark>,
    @InjectRepository(ContractAnalysis)
    private readonly contractAnalysisRepo: Repository<ContractAnalysis>,
    @InjectRepository(ContractClause)
    private readonly contractClauseRepo: Repository<ContractClause>,
    @InjectRepository(ContractRisk)
    private readonly contractRiskRepo: Repository<ContractRisk>,
    @InjectRepository(DemandSignal)
    private readonly demandSignalRepo: Repository<DemandSignal>,
    @InjectRepository(SpendForecast)
    private readonly spendForecastRepo: Repository<SpendForecast>,
    @InjectRepository(SupplierRiskScore)
    private readonly supplierRiskScoreRepo: Repository<SupplierRiskScore>,
    @InjectRepository(PriceOptimization)
    private readonly priceOptimizationRepo: Repository<PriceOptimization>,
    @InjectRepository(NegotiationStrategy)
    private readonly negotiationStrategyRepo: Repository<NegotiationStrategy>,
    @InjectRepository(ProcurementInsight)
    private readonly insightRepo: Repository<ProcurementInsight>,
    @InjectRepository(MarketIntelligence)
    private readonly marketIntelligenceRepo: Repository<MarketIntelligence>,
    @InjectRepository(CategoryTaxonomy)
    private readonly taxonomyRepo: TreeRepository<CategoryTaxonomy>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
    private readonly spendAnalysisEngine: SpendAnalysisEngine,
    private readonly supplierRecommendationEngine: SupplierRecommendationEngine,
    private readonly categoryStrategyEngine: CategoryStrategyEngine,
    private readonly savingsIdentificationEngine: SavingsIdentificationEngine,
    private readonly procurementBenchmarkEngine: ProcurementBenchmarkEngine,
    private readonly contractIntelligenceEngine: ContractIntelligenceEngine,
    private readonly demandSensingEngine: DemandSensingEngine,
    private readonly spendForecastingEngine: SpendForecastingEngine,
    private readonly supplierRiskScoringEngine: SupplierRiskScoringEngine,
    private readonly priceOptimizationEngine: PriceOptimizationEngine,
    private readonly negotiationAdvisorEngine: NegotiationAdvisorEngine,
  ) {}

  // ==================== SPEND ANALYSIS ====================

  async runSpendAnalysis(
    organizationId: string,
    userId: string,
    data: {
      analysisType: SpendAnalysisType;
      periodStart: Date;
      periodEnd: Date;
      configuration?: Record<string, any>;
    },
  ): Promise<SpendAnalysis> {
    const analysis = this.spendAnalysisRepo.create({
      organization_id: organizationId,
      analysis_type: data.analysisType,
      status: SpendAnalysisStatus.IN_PROGRESS,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      configuration: data.configuration || {},
      executed_by: userId,
      created_by: userId,
      started_at: new Date(),
    });

    const saved = await this.spendAnalysisRepo.save(analysis);

    // Run analysis asynchronously
    this.executeSpendAnalysis(saved.id).catch((err) => {
      this.logger.error(`Spend analysis ${saved.id} failed: ${err.message}`);
    });

    return saved;
  }

  private async executeSpendAnalysis(analysisId: string): Promise<void> {
    const analysis = await this.spendAnalysisRepo.findOne({ where: { id: analysisId } });
    if (!analysis) return;

    try {
      const result = await this.spendAnalysisEngine.analyze(analysis);
      
      analysis.status = SpendAnalysisStatus.COMPLETED;
      analysis.total_spend = result.totalSpend;
      analysis.analyzed_spend = result.analyzedSpend;
      analysis.category_count = result.categoryCount;
      analysis.supplier_count = result.supplierCount;
      analysis.transaction_count = result.transactionCount;
      analysis.savings_identified = result.savingsIdentified;
      analysis.maverick_spend_amount = result.maverickSpendAmount;
      analysis.maverick_spend_percentage = result.maverickSpendPercentage;
      analysis.tail_spend_amount = result.tailSpendAmount;
      analysis.tail_spend_percentage = result.tailSpendPercentage;
      analysis.consolidation_opportunities = result.consolidationOpportunities;
      analysis.contract_coverage_percentage = result.contractCoveragePercentage;
      analysis.preferred_supplier_usage = result.preferredSupplierUsage;
      analysis.data_quality_score = result.dataQualityScore;
      analysis.classification_accuracy = result.classificationAccuracy;
      analysis.results = result.results;
      analysis.insights = result.insights;
      analysis.recommendations = result.recommendations;
      analysis.completed_at = new Date();
      analysis.processing_duration_ms = Date.now() - analysis.started_at.getTime();

      await this.spendAnalysisRepo.save(analysis);

      // Create category details
      for (const cat of result.categories) {
        await this.spendCategoryRepo.save(
          this.spendCategoryRepo.create({
            ...cat,
            organization_id: analysis.organization_id,
            analysis_id: analysis.id,
          }),
        );
      }

      // Create trends
      for (const trend of result.trends) {
        await this.spendTrendRepo.save(
          this.spendTrendRepo.create({
            ...trend,
            organization_id: analysis.organization_id,
            analysis_id: analysis.id,
          }),
        );
      }

      // Create savings opportunities
      for (const opp of result.savingsOpportunities) {
        await this.savingsOpportunityRepo.save(
          this.savingsOpportunityRepo.create({
            ...opp,
            organization_id: analysis.organization_id,
            analysis_id: analysis.id,
            created_by: analysis.executed_by,
          }),
        );
      }

      await this.auditService.log({
        organization_id: analysis.organization_id,
        actor_user_id: analysis.executed_by,
        action: 'spend_analysis.completed',
        resource_type: 'spend_analysis',
        resource_id: analysis.id,
        metadata: { savingsIdentified: analysis.savings_identified },
      });

      this.eventEmitter.emit('spend_analysis.completed', { analysis });
    } catch (error) {
      analysis.status = SpendAnalysisStatus.FAILED;
      analysis.error_message = error.message;
      analysis.completed_at = new Date();
      await this.spendAnalysisRepo.save(analysis);
      throw error;
    }
  }

  async getSpendAnalyses(
    organizationId: string,
    options: {
      status?: SpendAnalysisStatus;
      type?: SpendAnalysisType;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SpendAnalysis[]; total: number; page: number; limit: number }> {
    const { status, type, page = 1, limit = 20 } = options;
    const qb = this.spendAnalysisRepo
      .createQueryBuilder('sa')
      .where('sa.organization_id = :orgId', { org_id: organizationId });

    if (status) qb.andWhere('sa.status = :status', { status });
    if (type) qb.andWhere('sa.analysis_type = :type', { type });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('sa.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, total, page, limit };
  }

  async getSpendAnalysisById(organizationId: string, analysisId: string): Promise<SpendAnalysis> {
    const analysis = await this.spendAnalysisRepo.findOne({
      where: { id: analysisId, organization_id: organizationId },
      relations: ['categories', 'trends', 'savings_opportunities'],
    });

    if (!analysis) {
      throw new NotFoundException('Spend analysis not found');
    }

    return analysis;
  }

  // ==================== SUPPLIER RECOMMENDATIONS ====================

  async generateSupplierRecommendations(
    organizationId: string,
    userId: string,
    data: {
      categoryId?: string;
      type?: string;
      count?: number;
    },
  ): Promise<SupplierRecommendation[]> {
    return this.supplierRecommendationEngine.generate(organizationId, userId, data);
  }

  async getSupplierRecommendations(
    organizationId: string,
    filters: {
      status?: string;
      type?: string;
      categoryId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SupplierRecommendation[]; total: number }> {
    const { status, type, categoryId, page = 1, limit = 20 } = filters;
    const qb = this.supplierRecommendationRepo
      .createQueryBuilder('sr')
      .leftJoinAndSelect('sr.recommended_supplier', 'supplier')
      .where('sr.organization_id = :orgId', { org_id: organizationId });

    if (status) qb.andWhere('sr.status = :status', { status });
    if (type) qb.andWhere('sr.type = :type', { type });
    if (categoryId) qb.andWhere('sr.category_id = :categoryId', { categoryId });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('sr.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, total };
  }

  async updateSupplierRecommendationStatus(
    organizationId: string,
    recommendationId: string,
    userId: string,
    status: string,
    notes?: string,
  ): Promise<SupplierRecommendation> {
    const rec = await this.supplierRecommendationRepo.findOne({
      where: { id: recommendationId, organization_id: organizationId },
    });

    if (!rec) throw new NotFoundException('Recommendation not found');

    rec.status = status as any;
    if (notes) rec.decision_rationale = notes;
    if (status === 'reviewing') {
      rec.reviewed_by = userId;
      rec.reviewed_at = new Date();
    }

    return this.supplierRecommendationRepo.save(rec);
  }

  // ==================== CATEGORY STRATEGIES ====================

  async createCategoryStrategy(
    organizationId: string,
    userId: string,
    data: Partial<CategoryStrategy>,
  ): Promise<CategoryStrategy> {
    return this.categoryStrategyEngine.create(organizationId, userId, data);
  }

  async getCategoryStrategies(
    organizationId: string,
    filters: { status?: string; categoryId?: string } = {},
  ): Promise<CategoryStrategy[]> {
    const qb = this.categoryStrategyRepo
      .createQueryBuilder('cs')
      .where('cs.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('cs.status = :status', { status: filters.status });
    if (filters.categoryId) qb.andWhere('cs.category_id = :categoryId', { category_id: filters.categoryId });

    return qb.orderBy('cs.created_at', 'DESC').getMany();
  }

  // ==================== SAVINGS OPPORTUNITIES ====================

  async identifySavingsOpportunities(
    organizationId: string,
    userId: string,
    analysisId?: string,
  ): Promise<SavingsOpportunity[]> {
    return this.savingsIdentificationEngine.identify(organizationId, userId, analysisId);
  }

  async getSavingsOpportunities(
    organizationId: string,
    filters: { status?: string; type?: string; categoryId?: string } = {},
  ): Promise<SavingsOpportunity[]> {
    const qb = this.savingsOpportunityRepo
      .createQueryBuilder('so')
      .where('so.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('so.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('so.type = :type', { type: filters.type });
    if (filters.categoryId) qb.andWhere('so.category_id = :categoryId', { category_id: filters.categoryId });

    return qb.orderBy('so.estimated_annual_savings', 'DESC').getMany();
  }

  async getTotalSavingsPipeline(organizationId: string): Promise<{
    identified: number;
    validated: number;
    approved: number;
    inProgress: number;
    implemented: number;
    realized: number;
  }> {
    const opps = await this.savingsOpportunityRepo.find({ where: { organization_id: organizationId } });

    return {
      identified: opps.filter(o => o.status === 'identified').reduce((sum, o) => sum + Number(o.estimated_annual_savings), 0),
      validated: opps.filter(o => o.status === 'validating').reduce((sum, o) => sum + Number(o.estimated_annual_savings), 0),
      approved: opps.filter(o => o.status === 'approved').reduce((sum, o) => sum + Number(o.estimated_annual_savings), 0),
      inProgress: opps.filter(o => o.status === 'in_progress').reduce((sum, o) => sum + Number(o.estimated_annual_savings), 0),
      implemented: opps.filter(o => o.status === 'implemented').reduce((sum, o) => sum + Number(o.estimated_annual_savings), 0),
      realized: opps.reduce((sum, o) => sum + Number(o.actual_savings_realized), 0),
    };
  }

  // ==================== PROCUREMENT BENCHMARKS ====================

  async runBenchmarks(organizationId: string, userId: string): Promise<ProcurementBenchmark[]> {
    return this.procurementBenchmarkEngine.run(organizationId, userId);
  }

  async getBenchmarks(
    organizationId: string,
    filters: { type?: string; metric?: string } = {},
  ): Promise<ProcurementBenchmark[]> {
    const qb = this.benchmarkRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { org_id: organizationId });

    if (filters.type) qb.andWhere('b.benchmark_type = :type', { type: filters.type });
    if (filters.metric) qb.andWhere('b.metric = :metric', { metric: filters.metric });

    return qb.orderBy('b.gap_percentage', 'DESC').getMany();
  }

  // ==================== CONTRACT INTELLIGENCE ====================

  async analyzeContract(
    organizationId: string,
    userId: string,
    data: {
      contractReference: string;
      contractName: string;
      contractType: string;
      supplierId?: string;
      documentContent: string;
    },
  ): Promise<ContractAnalysis> {
    return this.contractIntelligenceEngine.analyze(organizationId, userId, data);
  }

  async getContractAnalyses(
    organizationId: string,
    filters: { status?: string; supplierId?: string } = {},
  ): Promise<ContractAnalysis[]> {
    const qb = this.contractAnalysisRepo
      .createQueryBuilder('ca')
      .leftJoinAndSelect('ca.clauses', 'clauses')
      .leftJoinAndSelect('ca.risks', 'risks')
      .where('ca.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('ca.status = :status', { status: filters.status });
    if (filters.supplierId) qb.andWhere('ca.supplier_id = :supplierId', { supplier_id: filters.supplierId });

    return qb.orderBy('ca.created_at', 'DESC').getMany();
  }

  // ==================== DEMAND SENSING ====================

  async detectDemandSignals(organizationId: string): Promise<DemandSignal[]> {
    return this.demandSensingEngine.detect(organizationId);
  }

  async getDemandSignals(
    organizationId: string,
    filters: { type?: string; productId?: string; categoryId?: string } = {},
  ): Promise<DemandSignal[]> {
    const qb = this.demandSignalRepo
      .createQueryBuilder('ds')
      .where('ds.organization_id = :orgId', { org_id: organizationId });

    if (filters.type) qb.andWhere('ds.signal_type = :type', { type: filters.type });
    if (filters.productId) qb.andWhere('ds.product_id = :productId', { product_id: filters.productId });
    if (filters.categoryId) qb.andWhere('ds.category_id = :categoryId', { category_id: filters.categoryId });

    return qb.orderBy('ds.signal_date', 'DESC').limit(100).getMany();
  }

  // ==================== SPEND FORECASTING ====================

  async generateSpendForecast(
    organizationId: string,
    userId: string,
    data: {
      categoryId?: string;
      productId?: string;
      horizon: string;
      model?: string;
    },
  ): Promise<SpendForecast> {
    return this.spendForecastingEngine.generate(organizationId, userId, data);
  }

  async getSpendForecasts(
    organizationId: string,
    filters: { status?: string; categoryId?: string } = {},
  ): Promise<SpendForecast[]> {
    const qb = this.spendForecastRepo
      .createQueryBuilder('sf')
      .where('sf.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('sf.status = :status', { status: filters.status });
    if (filters.categoryId) qb.andWhere('sf.category_id = :categoryId', { category_id: filters.categoryId });

    return qb.orderBy('sf.created_at', 'DESC').getMany();
  }

  // ==================== SUPPLIER RISK SCORING ====================

  async calculateSupplierRiskScores(organizationId: string): Promise<SupplierRiskScore[]> {
    return this.supplierRiskScoringEngine.calculate(organizationId);
  }

  async getSupplierRiskScores(
    organizationId: string,
    filters: { riskLevel?: string; supplierId?: string } = {},
  ): Promise<SupplierRiskScore[]> {
    const qb = this.supplierRiskScoreRepo
      .createQueryBuilder('srs')
      .leftJoinAndSelect('srs.supplier', 'supplier')
      .where('srs.organization_id = :orgId', { org_id: organizationId });

    if (filters.riskLevel) qb.andWhere('srs.overall_risk_level = :riskLevel', { riskLevel: filters.riskLevel });
    if (filters.supplierId) qb.andWhere('srs.supplier_id = :supplierId', { supplier_id: filters.supplierId });

    return qb.orderBy('srs.overall_score', 'DESC').getMany();
  }

  // ==================== PRICE OPTIMIZATION ====================

  async optimizePrices(
    organizationId: string,
    userId: string,
    data: { categoryId?: string; productId?: string; supplierId?: string },
  ): Promise<PriceOptimization[]> {
    return this.priceOptimizationEngine.optimize(organizationId, userId, data);
  }

  async getPriceOptimizations(
    organizationId: string,
    filters: { status?: string; type?: string } = {},
  ): Promise<PriceOptimization[]> {
    const qb = this.priceOptimizationRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('po.status = :status', { status: filters.status });
    if (filters.type) qb.andWhere('po.type = :type', { type: filters.type });

    return qb.orderBy('po.estimated_annual_savings', 'DESC').getMany();
  }

  // ==================== NEGOTIATION ADVISOR ====================

  async createNegotiationStrategy(
    organizationId: string,
    userId: string,
    data: Partial<NegotiationStrategy>,
  ): Promise<NegotiationStrategy> {
    return this.negotiationAdvisorEngine.createStrategy(organizationId, userId, data);
  }

  async getNegotiationStrategies(
    organizationId: string,
    filters: { status?: string; supplierId?: string } = {},
  ): Promise<NegotiationStrategy[]> {
    const qb = this.negotiationStrategyRepo
      .createQueryBuilder('ns')
      .where('ns.organization_id = :orgId', { org_id: organizationId });

    if (filters.status) qb.andWhere('ns.status = :status', { status: filters.status });
    if (filters.supplierId) qb.andWhere('ns.supplier_id = :supplierId', { supplier_id: filters.supplierId });

    return qb.orderBy('ns.created_at', 'DESC').getMany();
  }

  // ==================== INSIGHTS ====================

  async generateInsights(organizationId: string): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // Run all insight generators
    const spendInsights = await this.generateSpendInsights(organizationId);
    const supplierInsights = await this.generateSupplierInsights(organizationId);
    const riskInsights = await this.generateRiskInsights(organizationId);
    const opportunityInsights = await this.generateOpportunityInsights(organizationId);

    insights.push(...spendInsights, ...supplierInsights, ...riskInsights, ...opportunityInsights);

    // Save insights
    for (const insight of insights) {
      await this.insightRepo.save(
        this.insightRepo.create({
          ...insight,
          organization_id: organizationId,
        }),
      );
    }

    return insights;
  }

  private async generateSpendInsights(organizationId: string): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // Maverick spend insight
    const maverickAnalysis = await this.spendAnalysisRepo
      .createQueryBuilder('sa')
      .where('sa.organization_id = :orgId', { org_id: organizationId })
      .andWhere('sa.status = :status', { status: SpendAnalysisStatus.COMPLETED })
      .orderBy('sa.created_at', 'DESC')
      .getOne();

    if (maverickAnalysis && maverickAnalysis.maverick_spend_percentage > 10) {
      insights.push({
        type: 'spend_analysis',
        title: 'High Maverick Spend Detected',
        description: `Maverick spend is ${maverickAnalysis.maverick_spend_percentage.toFixed(1)}% of total spend, exceeding the 10% threshold.`,
        severity: 'high',
        status: 'new',
        confidence_score: 90,
        impact_score: 85,
        urgency_score: 80,
        estimated_financial_impact: Number(maverickAnalysis.maverick_spend_amount),
        recommended_actions: [
          { action: 'Implement guided buying', priority: 'high' },
          { action: 'Review approval workflows', priority: 'high' },
          { action: 'Communicate preferred suppliers', priority: 'medium' },
        ],
      } as ProcurementInsight);
    }

    // Tail spend insight
    if (maverickAnalysis && maverickAnalysis.tail_spend_percentage > 20) {
      insights.push({
        type: 'spend_analysis',
        title: 'Significant Tail Spend Opportunity',
        description: `Tail spend represents ${maverickAnalysis.tail_spend_percentage.toFixed(1)}% of transactions but only a small portion of value. Consolidation opportunity identified.`,
        severity: 'medium',
        status: 'new',
        confidence_score: 80,
        impact_score: 70,
        urgency_score: 60,
        estimated_financial_impact: Number(maverickAnalysis.tail_spend_amount) * 0.15,
        recommended_actions: [
          { action: 'Consolidate tail spend suppliers', priority: 'high' },
          { action: 'Implement catalog buying for tail items', priority: 'medium' },
        ],
      } as ProcurementInsight);
    }

    return insights;
  }

  private async generateSupplierInsights(organizationId: string): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // Single source dependencies
    const singleSourceCategories = await this.spendCategoryRepo
      .createQueryBuilder('sc')
      .where('sc.organization_id = :orgId', { org_id: organizationId })
      .andWhere('sc.supplier_count = 1')
      .andWhere('sc.spend_amount > 100000')
      .getMany();

    for (const cat of singleSourceCategories) {
      insights.push({
        type: 'supplier_performance',
        title: `Single Source Risk: ${cat.category_name}`,
        description: `Category "${cat.category_name}" has only 1 supplier with $${cat.spend_amount.toLocaleString()} annual spend. High supply chain risk.`,
        severity: 'high',
        status: 'new',
        category_id: cat.id,
        confidence_score: 95,
        impact_score: 90,
        urgency_score: 85,
        estimated_financial_impact: Number(cat.spend_amount) * 0.3,
        recommended_actions: [
          { action: 'Qualify alternative suppliers', priority: 'critical' },
          { action: 'Negotiate supply assurance clauses', priority: 'high' },
        ],
      } as ProcurementInsight);
    }

    return insights;
  }

  private async generateRiskInsights(organizationId: string): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // High risk suppliers
    const highRiskSuppliers = await this.supplierRiskScoreRepo
      .createQueryBuilder('srs')
      .where('srs.organization_id = :orgId', { org_id: organizationId })
      .andWhere('srs.overall_risk_level IN (:...levels)', { levels: ['high', 'critical'] })
      .leftJoinAndSelect('srs.supplier', 'supplier')
      .getMany();

    for (const risk of highRiskSuppliers) {
      insights.push({
        type: 'risk_alert',
        title: `Critical Supplier Risk: ${risk.supplier?.company_name || risk.supplier_id}`,
        description: `Supplier has ${risk.overall_risk_level} risk score (${risk.overall_score}/100). Key factors: ${risk.key_risk_factors?.join(', ')}.`,
        severity: risk.overall_risk_level === 'critical' ? 'critical' : 'high',
        status: 'new',
        supplier_id: risk.supplier_id,
        confidence_score: risk.confidence_level,
        impact_score: 85,
        urgency_score: 90,
        recommended_actions: risk.mitigation_recommendations,
      } as ProcurementInsight);
    }

    return insights;
  }

  private async generateOpportunityInsights(organizationId: string): Promise<ProcurementInsight[]> {
    const insights: ProcurementInsight[] = [];

    // Top savings opportunities
    const topOpportunities = await this.savingsOpportunityRepo
      .createQueryBuilder('so')
      .where('so.organization_id = :orgId', { org_id: organizationId })
      .andWhere('so.status IN (:...statuses)', { statuses: ['identified', 'validating', 'approved'] })
      .orderBy('so.estimated_annual_savings', 'DESC')
      .limit(5)
      .getMany();

    for (const opp of topOpportunities) {
      insights.push({
        type: 'opportunity',
        title: `Savings Opportunity: ${opp.title}`,
        description: opp.description,
        severity: 'medium',
        status: 'new',
        category_id: opp.category_id,
        confidence_score: opp.confidence_score,
        impact_score: Math.min(100, Number(opp.estimated_annual_savings) / 10000),
        urgency_score: 70,
        estimated_financial_impact: Number(opp.estimated_annual_savings),
        recommended_actions: opp.implementation_steps,
      } as ProcurementInsight);
    }

    return insights;
  }

  async getInsights(
    organizationId: string,
    filters: { type?: string; severity?: string; status?: string } = {},
  ): Promise<ProcurementInsight[]> {
    const qb = this.insightRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { org_id: organizationId });

    if (filters.type) qb.andWhere('i.type = :type', { type: filters.type });
    if (filters.severity) qb.andWhere('i.severity = :severity', { severity: filters.severity });
    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });

    return qb.orderBy('i.created_at', 'DESC').limit(50).getMany();
  }

  async acknowledgeInsight(organizationId: string, insightId: string, userId: string): Promise<ProcurementInsight> {
    const insight = await this.insightRepo.findOne({ where: { id: insightId, organization_id: organizationId } });
    if (!insight) throw new NotFoundException('Insight not found');

    insight.status = InsightStatus.ACKNOWLEDGED;
    insight.acknowledged_by = userId;
    insight.acknowledged_at = new Date();
    return this.insightRepo.save(insight);
  }

  async actionInsight(organizationId: string, insightId: string, userId: string, actionTaken: string): Promise<ProcurementInsight> {
    const insight = await this.insightRepo.findOne({ where: { id: insightId, organization_id: organizationId } });
    if (!insight) throw new NotFoundException('Insight not found');

    insight.status = InsightStatus.ACTIONED;
    insight.actioned_by = userId;
    insight.actioned_at = new Date();
    insight.action_taken = actionTaken;
    return this.insightRepo.save(insight);
  }

  // ==================== MARKET INTELLIGENCE ====================

  async addMarketIntelligence(
    organizationId: string,
    userId: string,
    data: Partial<MarketIntelligence>,
  ): Promise<MarketIntelligence> {
    const intel = this.marketIntelligenceRepo.create({
      ...data,
      organization_id: organizationId,
      created_by: userId,
    });
    return this.marketIntelligenceRepo.save(intel);
  }

  async getMarketIntelligence(
    organizationId: string,
    filters: { type?: string; categoryId?: string } = {},
  ): Promise<MarketIntelligence[]> {
    const qb = this.marketIntelligenceRepo
      .createQueryBuilder('mi')
      .where('mi.organization_id = :orgId', { orgId: organizationId });

    if (filters.type) qb.andWhere('mi.type = :type', { type: filters.type });
    if (filters.categoryId) qb.andWhere('mi.category_id = :categoryId', { categoryId: filters.categoryId });

    return qb.orderBy('mi.published_date', 'DESC').getMany();
  }

  // ==================== CATEGORY TAXONOMY ====================

  async importTaxonomy(
    organizationId: string,
    userId: string,
    standard: string,
    data: any[],
  ): Promise<CategoryTaxonomy[]> {
    const taxonomies: CategoryTaxonomy[] = [];

    for (const item of data) {
      const taxonomy = this.taxonomyRepo.create({
        organization_id: organizationId,
        standard: standard as any,
        code: item.code,
        name: item.name,
        description: item.description,
        level: item.level || 1,
        parent_id: item.parentCode ? (await this.taxonomyRepo.findOne({ where: { code: item.parentCode, organization_id: organizationId } }))?.id : null,
        synonyms: item.synonyms || [],
        keywords: item.keywords || [],
        attributes: item.attributes || {},
        status: TaxonomyStatus.ACTIVE,
      });
      taxonomies.push(taxonomy);
    }

    return this.taxonomyRepo.save(taxonomies);
  }

  async getTaxonomy(
    organizationId: string,
    standard?: string,
  ): Promise<CategoryTaxonomy[]> {
    const qb = this.taxonomyRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId: organizationId });

    if (standard) qb.andWhere('t.standard = :standard', { standard });

    return qb.orderBy('t.path', 'ASC').getMany();
  }

  async getTaxonomyTree(organizationId: string): Promise<CategoryTaxonomy[]> {
    const trees = await this.taxonomyRepo.findTrees();
    return trees.filter((node) => node.organization_id === organizationId);
  }

  // ==================== DASHBOARD ====================

  async getDashboardStats(organizationId: string): Promise<any> {
    const [
      analyses,
      savingsPipeline,
      highRiskSuppliers,
      recentInsights,
      activeStrategies,
      priceOptimizations,
    ] = await Promise.all([
      this.spendAnalysisRepo.count({ where: { organization_id: organizationId } }),
      this.getTotalSavingsPipeline(organizationId),
      this.supplierRiskScoreRepo.count({
        where: { organization_id: organizationId, overall_risk_level: In(['high', 'critical']) },
      }),
      this.insightRepo.count({ where: { organization_id: organizationId, status: In(['new', 'acknowledged']) } }),
      this.categoryStrategyRepo.count({ where: { organization_id: organizationId, status: In(['approved', 'in_execution']) } }),
      this.priceOptimizationRepo.count({ where: { organization_id: organizationId, status: In(['recommended', 'negotiating']) } }),
    ]);

    return {
      analyses,
      savingsPipeline,
      highRiskSuppliers,
      recentInsights,
      activeStrategies,
      priceOptimizations,
    };
  }

  // ==================== CRON JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailySpendAnalysis(): Promise<void> {
    this.logger.log('Running daily spend analysis for all organizations');
    const orgs = await this.orgRepo.find({ where: { type: 'company' } });
    
    for (const org of orgs) {
      try {
        await this.runSpendAnalysis(org.id, 'system', {
          analysisType: SpendAnalysisType.INCREMENTAL,
          periodStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
          periodEnd: new Date(),
        });
      } catch (error) {
        this.logger.error(`Daily spend analysis failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async weeklyRiskScoring(): Promise<void> {
    this.logger.log('Running weekly supplier risk scoring');
    const orgs = await this.orgRepo.find({ where: { type: 'company' } });
    
    for (const org of orgs) {
      try {
        await this.calculateSupplierRiskScores(org.id);
      } catch (error) {
        this.logger.error(`Weekly risk scoring failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async dailyDemandSensing(): Promise<void> {
    this.logger.log('Running daily demand sensing');
    const orgs = await this.orgRepo.find({ where: { type: 'company' } });
    
    for (const org of orgs) {
      try {
        await this.detectDemandSignals(org.id);
      } catch (error) {
        this.logger.error(`Daily demand sensing failed for org ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_1ST_DAY_OF_MONTH_AT_MIDNIGHT)
  async monthlyInsightsGeneration(): Promise<void> {
    this.logger.log('Running monthly insights generation');
    const orgs = await this.orgRepo.find({ where: { type: 'company' } });
    
    for (const org of orgs) {
      try {
        await this.generateInsights(org.id);
      } catch (error) {
        this.logger.error(`Monthly insights generation failed for org ${org.id}: ${error.message}`);
      }
    }
  }
}