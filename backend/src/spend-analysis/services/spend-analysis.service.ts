import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, DeepPartial, In, Between, Like, ILike } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';

import {
  SpendDataSourceEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendTransactionEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendAnalysisEntity,
  SpendAnalysisStatus,
  CubeDimension,
} from '../entities/spend-analysis.entity';
import {
  SavingsOpportunityEntity,
  SavingsOpportunityType,
  SavingsStatus,
} from '../entities/spend-analysis.entity';
import {
  SavingsTrackingEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendCubeEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendBenchmarkEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendReportEntity,
} from '../entities/spend-analysis.entity';
import {
  SpendCategoryEntity,
} from '../entities/spend-analysis.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { CacheService } from '../../cache/cache.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface SpendQuery {
  startDate: Date;
  endDate: Date;
  filters?: {
    categories?: string[];
    suppliers?: string[];
    bus?: string[];
    regions?: string[];
    plants?: string[];
    costCenters?: string[];
    minSpend?: number;
    maxSpend?: number;
    currencies?: string[];
  };
  dimensions?: string[];
  measures?: string[];
  granularity?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
}

interface CubeQueryResult {
  dimensions: string[];
  measures: string[];
  data: any[];
  metadata: {
    rowCount: number;
    executionTimeMs: number;
    fromCache: boolean;
  };
}

@Injectable()
export class SpendAnalysisService {
  private readonly logger = new Logger(SpendAnalysisService.name);

  constructor(
    @InjectRepository(SpendDataSourceEntity)
    private readonly dataSourceRepository: Repository<SpendDataSourceEntity>,
    @InjectRepository(SpendTransactionEntity)
    private readonly transactionRepository: Repository<SpendTransactionEntity>,
    @InjectRepository(SpendAnalysisEntity)
    private readonly analysisRepository: Repository<SpendAnalysisEntity>,
    @InjectRepository(SavingsOpportunityEntity)
    private readonly opportunityRepository: Repository<SavingsOpportunityEntity>,
    @InjectRepository(SavingsTrackingEntity)
    private readonly trackingRepository: Repository<SavingsTrackingEntity>,
    @InjectRepository(SpendCubeEntity)
    private readonly cubeRepository: Repository<SpendCubeEntity>,
    @InjectRepository(SpendBenchmarkEntity)
    private readonly benchmarkRepository: Repository<SpendBenchmarkEntity>,
    @InjectRepository(SpendReportEntity)
    private readonly reportRepository: Repository<SpendReportEntity>,
    @InjectRepository(SpendCategoryEntity)
    private readonly categoryRepository: Repository<SpendCategoryEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
    @Inject(forwardRef(() => AiMlService))
    private readonly aiMlService: AiMlService,
  ) {}

  // ==================== DATA SOURCE METHODS ====================

  async createDataSource(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      type: string;
      description?: string;
      connection: any;
      mapping: any;
      transformationRules?: any[];
      schedule?: any;
    },
  ): Promise<SpendDataSourceEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const dataSource = this.dataSourceRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      isActive: true,
    });

    const savedDataSource = await this.dataSourceRepository.save(dataSource);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'SPEND_DATA_SOURCE_CREATED',
      resourceType: 'spend_data_source',
      resourceId: savedDataSource.id,
      metadata: { name: savedDataSource.name, type: savedDataSource.type },
    });

    this.eventEmitter.emit('spend.data_source.created', { dataSource: savedDataSource, userId });

    return savedDataSource;
  }

  async syncDataSource(organizationId: string, userId: string, dataSourceId: string): Promise<void> {
    const dataSource = await this.dataSourceRepository.findOne({
      where: { id: dataSourceId, organizationId },
    });

    if (!dataSource) {
      throw new NotFoundException('Data source not found');
    }

    dataSource.lastSyncStatus = 'processing';
    await this.dataSourceRepository.save(dataSource);

    try {
      // In production, connect to source system and extract data
      const records = await this.extractDataFromSource(dataSource);
      const transformed = await this.transformData(dataSource, records);
      const enriched = await this.enrichData(organizationId, transformed);
      await this.loadTransactions(organizationId, dataSourceId, enriched);

      dataSource.lastSyncRecords = records.length;
      dataSource.lastSyncAt = new Date();
      dataSource.lastSyncStatus = 'success';
      dataSource.lastSyncError = null;
      await this.dataSourceRepository.save(dataSource);

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'SPEND_DATA_SOURCE_SYNCED',
        resourceType: 'spend_data_source',
        resourceId: dataSourceId,
        metadata: { records: records.length },
      });

      this.eventEmitter.emit('spend.data_source.synced', { dataSource, records: records.length });

    } catch (error) {
      dataSource.lastSyncStatus = 'failed';
      dataSource.lastSyncError = error.message;
      await this.dataSourceRepository.save(dataSource);

      throw error;
    }
  }

  private async extractDataFromSource(dataSource: SpendDataSourceEntity): Promise<any[]> {
    // In production, connect to ERP, P2P, etc. and extract data
    // This is a placeholder
    return [];
  }

  private async transformData(dataSource: SpendDataSourceEntity, records: any[]): Promise<any[]> {
    // Apply mapping and transformation rules
    return records.map(record => {
      const transformed: any = {};
      for (const [targetField, sourceField] of Object.entries(dataSource.mapping)) {
        transformed[targetField] = record[sourceField as string];
      }
      return transformed;
    });
  }

  private async enrichData(organizationId: string, records: any[]): Promise<any[]> {
    // Enrich with supplier hierarchy, category hierarchy, benchmarks, etc.
    return records;
  }

  private async loadTransactions(organizationId: string, dataSourceId: string, records: any[]): Promise<void> {
    if (records.length === 0) return;

    const batchSize = 1000;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const entities: DeepPartial<SpendTransactionEntity>[] = batch.map(r => ({
        ...r,
        organizationId,
        dataSourceId,
      }));
      await this.transactionRepository.save(entities);
    }
  }

  // ==================== ANALYSIS METHODS ====================

  async createAnalysis(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      periodStart: Date;
      periodEnd: Date;
      filters?: any;
      configuration: any;
    },
  ): Promise<SpendAnalysisEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.analysisRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Analysis with key '${data.key}' already exists`);
    }

    const analysis = this.analysisRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: SpendAnalysisStatus.DRAFT,
    });

    return this.analysisRepository.save(analysis);
  }

  async runAnalysis(
    organizationId: string,
    userId: string,
    analysisId: string,
  ): Promise<SpendAnalysisEntity> {
    const analysis = await this.analysisRepository.findOne({
      where: { id: analysisId, organizationId },
    });

    if (!analysis) {
      throw new NotFoundException('Analysis not found');
    }

    analysis.status = SpendAnalysisStatus.PROCESSING;
    analysis.updatedBy = await this.userRepository.findOneByOrFail({ id: userId });
    await this.analysisRepository.save(analysis);

    try {
      const results = await this.executeAnalysis(analysis);
      const opportunities = await this.identifySavingsOpportunities(analysis, results);

      analysis.status = SpendAnalysisStatus.COMPLETED;
      analysis.results = results;
      analysis.completedAt = new Date();
      analysis.updatedBy = await this.userRepository.findOneByOrFail({ id: userId });
      const savedAnalysis = await this.analysisRepository.save(analysis);

      // Save opportunities
      for (const opp of opportunities) {
        opp.analysisId = analysisId;
        await this.opportunityRepository.save(opp);
      }

      await this.auditService.log({
        organization_id: organizationId,
        userId,
        action: 'SPEND_ANALYSIS_COMPLETED',
        resourceType: 'spend_analysis',
        resourceId: analysisId,
        metadata: { totalSpend: results.total_spend, opportunities: opportunities.length },
      });

      this.eventEmitter.emit('spend.analysis.completed', { analysis: savedAnalysis, opportunities });

      return savedAnalysis;

    } catch (error) {
      analysis.status = SpendAnalysisStatus.FAILED;
      await this.analysisRepository.save(analysis);
      throw error;
    }
  }

  private async executeAnalysis(analysis: SpendAnalysisEntity): Promise<any> {
    const query = this.buildTransactionQuery(analysis);

    // Get total spend
    const totalSpendResult = await query
      .select('SUM(spend_amount)', 'total')
      .getRawOne();
    const totalSpend = parseFloat(totalSpendResult?.total || '0');

    // Get transaction count
    const countResult = await query
      .select('COUNT(*)', 'count')
      .getRawOne();
    const transactionCount = parseInt(countResult?.count || '0', 10);

    // Get unique suppliers
    const supplierResult = await query
      .select('COUNT(DISTINCT supplier_id)', 'count')
      .getRawOne();
    const uniqueSuppliers = parseInt(supplierResult?.count || '0', 10);

    // Top categories
    const topCategories = await query
      .select('category', 'category')
      .addSelect('SUM(spend_amount)', 'spend')
      .groupBy('category')
      .orderBy('spend', 'DESC')
      .limit(10)
      .getRawMany();

    // Top suppliers
    const topSuppliers = await query
      .select('supplier_id', 'supplier_id')
      .addSelect('supplier_name', 'supplier_name')
      .addSelect('SUM(spend_amount)', 'spend')
      .groupBy('supplier_id, supplier_name')
      .orderBy('spend', 'DESC')
      .limit(20)
      .getRawMany();

    // Spend by dimension
    const spendByDimension: Record<string, any> = {};
    for (const dimension of analysis.configuration.cubeDimensions) {
      if (dimension === CubeDimension.TIME) continue;
      const fieldByDimension: Record<CubeDimension, string> = {
        [CubeDimension.TIME]: 'transaction_date',
        [CubeDimension.SUPPLIER]: 'supplier_id',
        [CubeDimension.CATEGORY]: 'category',
        [CubeDimension.SUBCATEGORY]: 'subcategory',
        [CubeDimension.BU]: 'bu',
        [CubeDimension.REGION]: 'region',
        [CubeDimension.PLANT]: 'plant',
        [CubeDimension.COST_CENTER]: 'cost_center',
        [CubeDimension.PROJECT]: 'project',
        [CubeDimension.CONTRACT]: 'contract_id',
        [CubeDimension.PAYMENT_TERMS]: 'payment_terms',
        [CubeDimension.CURRENCE]: 'currency',
      };
      const field = fieldByDimension[dimension];
      const dimResults = await query
        .select(field, 'dimension')
        .addSelect('SUM(spend_amount)', 'spend')
        .addSelect('COUNT(*)', 'count')
        .groupBy(field)
        .orderBy('spend', 'DESC')
        .limit(50)
        .getRawMany();
      spendByDimension[dimension] = dimResults;
    }

    // Trends
    const trends = await query
      .select('DATE_TRUNC(\'month\', transaction_date)', 'period')
      .addSelect('SUM(spend_amount)', 'spend')
      .groupBy('period')
      .orderBy('period', 'ASC')
      .getRawMany();

    // Calculate HHI for supplier concentration
    const supplierShares = topSuppliers.map(s => (parseFloat(s.spend) / totalSpend) ** 2);
    const hhi = supplierShares.reduce((sum, s) => sum + s, 0) * 10000;

    // Maverick spend %
    const maverickResult = await query
      .select('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN enriched_data->>\'is_maverick\' = \'true\' THEN 1 ELSE 0 END)', 'maverick')
      .getRawOne();
    const maverickPct = maverickResult ? (parseInt(maverickResult.maverick) / parseInt(maverickResult.total)) * 100 : 0;

    // Tail spend % (bottom 80% of suppliers by spend)
    const tailSpendPct = this.calculateTailSpend(topSuppliers, totalSpend);

    // Contract coverage
    const contractCoverageResult = await query
      .select('COUNT(*)', 'total')
      .addSelect('SUM(CASE WHEN contract_id IS NOT NULL THEN 1 ELSE 0 END)', 'contracted')
      .getRawOne();
    const contractCoveragePct = contractCoverageResult ? (parseInt(contractCoverageResult.contracted) / parseInt(contractCoverageResult.total)) * 100 : 0;

    return {
      total_spend: totalSpend,
      transaction_count: transactionCount,
      unique_suppliers: uniqueSuppliers,
      top_categories: topCategories.map(c => ({
        category: c.category,
        spend: parseFloat(c.spend),
        percentage: (parseFloat(c.spend) / totalSpend) * 100,
      })),
      top_suppliers: topSuppliers.map(s => ({
        supplier_id: s.supplier_id,
        supplier_name: s.supplier_name,
        spend: parseFloat(s.spend),
        percentage: (parseFloat(s.spend) / totalSpend) * 100,
      })),
      spend_by_dimension: spendByDimension,
      trends: trends.map(t => ({
        period: t.period,
        spend: parseFloat(t.spend),
        change_pct: 0, // Would calculate period-over-period
      })),
      savings_opportunities: 0, // Will be updated after opportunity identification
      contract_coverage_pct: contractCoveragePct,
      maverick_spend_pct: maverickPct,
      tail_spend_pct: tailSpendPct,
      supplier_concentration_hhi: hhi,
    };
  }

  private calculateTailSpend(topSuppliers: any[], totalSpend: number): number {
    const sorted = [...topSuppliers].sort((a, b) => parseFloat(a.spend) - parseFloat(b.spend));
    let cumulative = 0;
    let tailSpend = 0;
    for (const s of sorted) {
      cumulative += parseFloat(s.spend);
      if (cumulative / totalSpend <= 0.8) {
        tailSpend += parseFloat(s.spend);
      } else {
        break;
      }
    }
    return (tailSpend / totalSpend) * 100;
  }

  private async identifySavingsOpportunities(
    analysis: SpendAnalysisEntity,
    results: any,
  ): Promise<SavingsOpportunityEntity[]> {
    const opportunities: SavingsOpportunityEntity[] = [];

    // Volume consolidation
    if (results.top_suppliers.length > 10) {
      const top5Spend = results.top_suppliers.slice(0, 5).reduce((sum, s) => sum + s.spend, 0);
      if (top5Spend / results.total_spend < 0.5) {
        opportunities.push(this.createOpportunity(analysis, {
          type: SavingsOpportunityType.VOLUME_CONSOLIDATION,
          name: 'Volume Consolidation Opportunity',
          description: 'Consolidate spend across fewer suppliers to leverage volume discounts',
          estimatedSavings: results.total_spend * 0.03,
          scope: { categories: results.top_categories.slice(0, 5).map(c => c.category) },
        }));
      }
    }

    // Supplier consolidation
    if (results.unique_suppliers > 100) {
      opportunities.push(this.createOpportunity(analysis, {
        type: SavingsOpportunityType.SUPPLIER_CONSOLIDATION,
        name: 'Supplier Base Consolidation',
        description: 'Reduce supplier count to improve leverage and reduce management overhead',
        estimatedSavings: results.total_spend * 0.02,
        scope: {},
      }));
    }

    // Maverick spend
    if (results.maverick_spend_pct > 10) {
      opportunities.push(this.createOpportunity(analysis, {
        type: SavingsOpportunityType.MAVERICK_SPEND,
        name: 'Maverick Spend Reduction',
        description: `${results.maverick_spend_pct.toFixed(1)}% of spend is off-contract`,
        estimatedSavings: results.total_spend * (results.maverick_spend_pct / 100) * 0.15,
        scope: {},
      }));
    }

    // Tail spend
    if (results.tail_spend_pct > 20) {
      opportunities.push(this.createOpportunity(analysis, {
        type: SavingsOpportunityType.TAIL_SPEND,
        name: 'Tail Spend Optimization',
        description: `${results.tail_spend_pct.toFixed(1)}% of spend is in tail (bottom 80% of suppliers)`,
        estimatedSavings: results.total_spend * (results.tail_spend_pct / 100) * 0.1,
        scope: {},
      }));
    }

    // Contract coverage
    if (results.contract_coverage_pct < 80) {
      opportunities.push(this.createOpportunity(analysis, {
        type: SavingsOpportunityType.CONTRACT_RENEGOTIATION,
        name: 'Contract Coverage Improvement',
        description: `Only ${results.contract_coverage_pct.toFixed(1)}% of spend is under contract`,
        estimatedSavings: results.total_spend * 0.01,
        scope: {},
      }));
    }

    return opportunities;
  }

  private createOpportunity(
    analysis: SpendAnalysisEntity,
    data: {
      type: SavingsOpportunityType;
      name: string;
      description: string;
      estimatedSavings: number;
      scope: any;
    },
  ): SavingsOpportunityEntity {
    const opportunity = this.opportunityRepository.create({
      organizationId: analysis.organizationId,
      analysisId: analysis.id,
      key: `OPP-${analysis.key}-${data.type}-${Date.now()}`,
      name: data.name,
      description: data.description,
      type: data.type,
      status: SavingsStatus.IDENTIFIED,
      estimatedAnnualSavings: data.estimatedSavings,
      estimatedSavingsPercentage: analysis.results.totalSpend > 0
        ? (data.estimatedSavings / analysis.results.totalSpend) * 100
        : 0,
      scope: data.scope,
      assumptions: {},
      supportingData: {
        baselineSpend: analysis.results.totalSpend,
        affectedSuppliers: 0,
        affectedTransactions: 0,
        volumeLeverage: 0,
        priceBenchmark: 0,
      },
    });

    return opportunity;
  }

  // ==================== CUBE METHODS ====================

  async createCube(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      dimensions: any[];
      measures: any[];
      preAggregations?: any[];
      partitions?: any;
    },
  ): Promise<SpendCubeEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const cube = this.cubeRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      isActive: true,
    });

    return this.cubeRepository.save(cube);
  }

  async queryCube(
    organizationId: string,
    cubeId: string,
    query: {
      dimensions: string[];
      measures: string[];
      filters?: Record<string, any>;
      limit?: number;
      offset?: number;
    },
  ): Promise<CubeQueryResult> {
    const cube = await this.cubeRepository.findOne({
      where: { id: cubeId, organizationId, isActive: true },
    });

    if (!cube) {
      throw new NotFoundException('Cube not found');
    }

    const startTime = Date.now();

    // Check cache
    const cacheKey = `cube:${cubeId}:${JSON.stringify(query)}`;
    const cached = await this.cacheService.get<CubeQueryResult>(cacheKey);
    if (cached) {
      return { ...cached, metadata: { ...cached.metadata, fromCache: true } };
    }

    // Build and execute query
    const qb = this.transactionRepository
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId });

    // Apply time filter (default to last 12 months)
    qb.andWhere('t.transaction_date >= :startDate', { startDate: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) });

    // Apply dimension filters
    if (query.filters) {
      for (const [field, value] of Object.entries(query.filters)) {
        if (Array.isArray(value)) {
          qb.andWhere(`t.${field} IN (:...${field})`, { [field]: value });
        } else {
          qb.andWhere(`t.${field} = :${field}`, { [field]: value });
        }
      }
    }

    // Select dimensions
    const selectFields = query.dimensions.map(d => `t.${d.toLowerCase()}`).join(', ');
    const measureFields = query.measures.map(m => {
      switch (m) {
        case 'spend_amount': return 'SUM(t.spend_amount) as spend_amount';
        case 'transaction_count': return 'COUNT(*) as transaction_count';
        case 'unique_suppliers': return 'COUNT(DISTINCT t.supplier_id) as unique_suppliers';
        case 'avg_transaction_value': return 'AVG(t.spend_amount) as avg_transaction_value';
        default: return `SUM(t.${m.toLowerCase()}) as ${m.toLowerCase()}`;
      }
    }).join(', ');

    qb.select(selectFields)
      .addSelect(measureFields)
      .groupBy(query.dimensions.map(d => `t.${d.toLowerCase()}`).join(', '));

    if (query.limit) {
      qb.limit(query.limit);
    }
    if (query.offset) {
      qb.offset(query.offset);
    }

    const data = await qb.getRawMany();

    const result: CubeQueryResult = {
      dimensions: query.dimensions,
      measures: query.measures,
      data,
      metadata: {
        rowCount: data.length,
        executionTimeMs: Date.now() - startTime,
        fromCache: false,
      },
    };

    // Cache for 5 minutes
    await this.cacheService.set(cacheKey, result, 300);

    return result;
  }

  async refreshCube(organizationId: string, cubeId: string): Promise<void> {
    const cube = await this.cubeRepository.findOne({
      where: { id: cubeId, organizationId },
    });

    if (!cube) {
      throw new NotFoundException('Cube not found');
    }

    // In production, rebuild pre-aggregations
    cube.lastRefreshedAt = new Date();
    cube.rowCount = 0; // Would be calculated
    cube.sizeBytes = 0; // Would be calculated
    await this.cubeRepository.save(cube);

    // Invalidate cache
    await this.cacheService.deletePattern(`cube:${cubeId}:*`);
  }

  // ==================== BENCHMARK METHODS ====================

  async createBenchmark(
    organizationId: string,
    userId: string,
    data: {
      category: string;
      subcategory?: string;
      region?: string;
      industry?: string;
      companySize?: string;
      p10: number;
      p25: number;
      p50: number;
      p75: number;
      p90: number;
      mean: number;
      stdDev: number;
      sampleSize: number;
      asOfDate: Date;
      source: any;
    },
  ): Promise<SpendBenchmarkEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const benchmark = this.benchmarkRepository.create({
      ...data,
      organization,
    });

    return this.benchmarkRepository.save(benchmark);
  }

  async getBenchmarks(organizationId: string, query: {
    category?: string;
    region?: string;
    industry?: string;
  }): Promise<SpendBenchmarkEntity[]> {
    const qb = this.benchmarkRepository
      .createQueryBuilder('benchmark')
      .where('benchmark.organization_id = :organizationId', { organizationId });

    if (query.category) {
      qb.andWhere('benchmark.category = :category', { category: query.category });
    }
    if (query.region) {
      qb.andWhere('benchmark.region = :region', { region: query.region });
    }
    if (query.industry) {
      qb.andWhere('benchmark.industry = :industry', { industry: query.industry });
    }

    qb.orderBy('benchmark.category', 'ASC').addOrderBy('benchmark.as_of_date', 'DESC');

    return qb.getMany();
  }

  async compareToBenchmark(
    organizationId: string,
    category: string,
    actualSpend: number,
    metric: 'spend_per_supplier' | 'spend_per_transaction' | 'supplier_count',
  ): Promise<{ percentile: number; benchmark: SpendBenchmarkEntity | null }> {
    const benchmarks = await this.benchmarkRepository.find({
      where: { organizationId, category },
      order: { asOfDate: 'DESC' },
      take: 1,
    });

    if (benchmarks.length === 0) {
      return { percentile: 50, benchmark: null };
    }

    const benchmark = benchmarks[0];
    // Calculate percentile based on actual value vs benchmark distribution
    // Simplified calculation
    let percentile = 50;
    if (actualSpend <= benchmark.p10) percentile = 10;
    else if (actualSpend <= benchmark.p25) percentile = 25;
    else if (actualSpend <= benchmark.p50) percentile = 50;
    else if (actualSpend <= benchmark.p75) percentile = 75;
    else if (actualSpend <= benchmark.p90) percentile = 90;
    else percentile = 95;

    return { percentile, benchmark };
  }

  // ==================== REPORT METHODS ====================

  async createReport(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      template: any;
      schedule?: any;
    },
  ): Promise<SpendReportEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.reportRepository.findOne({
      where: { organizationId, key: data.key },
    });
    if (existing) {
      throw new BadRequestException(`Report with key '${data.key}' already exists`);
    }

    const report = this.reportRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: 'draft',
    });

    return this.reportRepository.save(report);
  }

  async generateReport(organizationId: string, reportId: string): Promise<SpendReportEntity> {
    const report = await this.reportRepository.findOne({
      where: { id: reportId, organizationId },
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    report.status = 'generating';
    await this.reportRepository.save(report);

    try {
      // Generate report based on template
      const filePath = await this.executeReportGeneration(report);

      report.status = 'completed';
      report.lastRun = {
        status: 'success',
        generatedAt: new Date().toISOString(),
        filePath,
        durationSeconds: 0,
      };
      await this.reportRepository.save(report);

      return report;
    } catch (error) {
      report.status = 'failed';
      report.lastRun = {
        status: 'failed',
        generatedAt: new Date().toISOString(),
        error: error.message,
        durationSeconds: 0,
      };
      await this.reportRepository.save(report);
      throw error;
    }
  }

  private async executeReportGeneration(report: SpendReportEntity): Promise<string> {
    // In production, use a reporting engine (JasperReports, PDFKit, ExcelJS, etc.)
    return `/reports/${report.id}_${Date.now()}.pdf`;
  }

  // ==================== CATEGORY METHODS ====================

  async createCategory(
    organizationId: string,
    userId: string,
    data: {
      code: string;
      name: string;
      description?: string;
      parentId?: string;
      unspcCode?: string;
      naicsCode?: string;
      unspscCode?: string;
      attributes?: any;
    },
  ): Promise<SpendCategoryEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.userRepository.findOneByOrFail({ id: userId });

    const existing = await this.categoryRepository.findOne({
      where: { organizationId, code: data.code },
    });
    if (existing) {
      throw new BadRequestException(`Category with code '${data.code}' already exists`);
    }

    let level = 1;
    if (data.parentId) {
      const parent = await this.categoryRepository.findOneByOrFail({ id: data.parentId });
      level = parent.level + 1;
    }

    const category = this.categoryRepository.create({
      ...data,
      organization,
      level,
      createdBy: user,
      updatedBy: user,
    });

    return this.categoryRepository.save(category);
  }

  async getCategoryTree(organizationId: string): Promise<SpendCategoryEntity[]> {
    const categories = await this.categoryRepository.find({
      where: { organizationId, isActive: true },
      order: { level: 'ASC', sortOrder: 'ASC', name: 'ASC' },
    });

    // Build tree
    const map = new Map<string, SpendCategoryEntity>();
    const roots: SpendCategoryEntity[] = [];

    for (const cat of categories) {
      map.set(cat.id, { ...cat, children: [] });
    }

    for (const cat of categories) {
      const node = map.get(cat.id)!;
      if (cat.parentId) {
        const parent = map.get(cat.parentId);
        if (parent) {
          (parent.children as SpendCategoryEntity[]).push(node);
        }
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  // ==================== SAVINGS TRACKING ====================

  async trackSavings(
    organizationId: string,
    userId: string,
    opportunityId: string,
    data: {
      date: Date;
      baselineSpend: number;
      actualSpend: number;
      varianceAnalysis?: any;
      notes?: string;
    },
  ): Promise<SavingsTrackingEntity> {
    const opportunity = await this.opportunityRepository.findOne({
      where: { id: opportunityId, organizationId },
    });

    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }

    const savingsAchieved = data.baselineSpend - data.actualSpend;
    const savingsPercentage = data.baselineSpend > 0 ? (savingsAchieved / data.baselineSpend) * 100 : 0;

    const tracking = this.trackingRepository.create({
      opportunityId,
      date: data.date,
      baselineSpend: data.baselineSpend,
      actualSpend: data.actualSpend,
      savingsAchieved,
      savingsPercentage,
      varianceAnalysis: data.varianceAnalysis,
      notes: data.notes,
      reportedById: userId,
    });

    const savedTracking = await this.trackingRepository.save(tracking);

    // Update opportunity realized savings
    const totalRealized = await this.trackingRepository
      .createQueryBuilder('t')
      .where('t.opportunity_id = :opportunityId', { opportunityId })
      .select('SUM(t.savings_achieved)', 'total')
      .getRawOne();

    opportunity.realizedSavings = parseFloat(totalRealized?.total || '0');
    if (opportunity.realizedSavings >= opportunity.estimatedAnnualSavings * 0.9) {
      opportunity.status = SavingsStatus.REALIZED;
      opportunity.realizedAt = new Date();
    } else if (opportunity.realizedSavings > 0) {
      opportunity.status = SavingsStatus.IMPLEMENTED;
    }
    await this.opportunityRepository.save(opportunity);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'SAVINGS_TRACKED',
      resourceType: 'savings_opportunity',
      resourceId: opportunityId,
      metadata: { savingsAchieved, savingsPercentage },
    });

    this.eventEmitter.emit('savings.tracked', { opportunity, tracking: savedTracking });

    return savedTracking;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async syncActiveDataSources(): Promise<void> {
    const dataSources = await this.dataSourceRepository.find({
      where: { isActive: true, schedule: { enabled: true } },
    });

    for (const ds of dataSources) {
      if (ds.schedule?.enabled) {
        try {
          await this.syncDataSource(ds.organizationId, '', ds.id);
        } catch (error) {
          this.logger.error(`Scheduled sync failed for data source ${ds.id}: ${error.message}`);
        }
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async identifyNewOpportunities(): Promise<void> {
    // Run analyses for all organizations to identify new savings opportunities
    this.logger.log('Weekly savings opportunity identification started');
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async refreshActiveCubes(): Promise<void> {
    const cubes = await this.cubeRepository.find({
      where: { isActive: true },
    });

    for (const cube of cubes) {
      try {
        await this.refreshCube(cube.organizationId, cube.id);
      } catch (error) {
        this.logger.error(`Cube refresh failed for ${cube.id}: ${error.message}`);
      }
    }
  }

  private buildTransactionQuery(analysis: SpendAnalysisEntity) {
    let qb = this.transactionRepository
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId: analysis.organizationId })
      .andWhere('t.transaction_date BETWEEN :start AND :end', {
        start: analysis.periodStart,
        end: analysis.periodEnd,
      });

    if (analysis.filters?.categories?.length) {
      qb.andWhere('t.category IN (:...categories)', { categories: analysis.filters.categories });
    }
    if (analysis.filters?.suppliers?.length) {
      qb.andWhere('t.supplier_id IN (:...suppliers)', { suppliers: analysis.filters.suppliers });
    }
    if (analysis.filters?.bus?.length) {
      qb.andWhere('t.bu IN (:...bus)', { bus: analysis.filters.bus });
    }
    if (analysis.filters?.regions?.length) {
      qb.andWhere('t.region IN (:...regions)', { regions: analysis.filters.regions });
    }
    if (analysis.filters?.plants?.length) {
      qb.andWhere('t.plant IN (:...plants)', { plants: analysis.filters.plants });
    }
    if (analysis.filters?.costCenters?.length) {
      qb.andWhere('t.cost_center IN (:...costCenters)', { costCenters: analysis.filters.costCenters });
    }
    if (analysis.filters?.minSpend) {
      qb.andWhere('t.spend_amount >= :minSpend', { minSpend: analysis.filters.minSpend });
    }
    if (analysis.filters?.maxSpend) {
      qb.andWhere('t.spend_amount <= :maxSpend', { maxSpend: analysis.filters.maxSpend });
    }
    if (analysis.filters?.currencies?.length) {
      qb.andWhere('t.currency IN (:...currencies)', { currencies: analysis.filters.currencies });
    }

    return qb;
  }
}
