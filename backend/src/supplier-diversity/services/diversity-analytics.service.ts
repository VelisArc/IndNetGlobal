import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { DiversityMetricEntity, MetricType, MetricPeriod, MetricCategory } from '../entities/diversity-metric.entity';
import { SpendAnalysisEntity, SpendPeriod, SpendCategory } from '../entities/spend-analysis.entity';
import { SupplierDiversityProfileEntity, DiversityCategory } from '../entities/supplier-diversity-profile.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface SpendBreakdown {
  category: string;
  totalSpend: number;
  diverseSpend: number;
  diversePercentage: number;
  supplierCount: number;
  diverseSupplierCount: number;
}

export interface TrendData {
  period: string;
  value: number;
  target?: number;
}

@Injectable()
export class DiversityAnalyticsService {
  private readonly logger = new Logger(DiversityAnalyticsService.name);

  constructor(
    @InjectRepository(DiversityMetricEntity)
    private readonly metricRepo: Repository<DiversityMetricEntity>,
    @InjectRepository(SpendAnalysisEntity)
    private readonly spendRepo: Repository<SpendAnalysisEntity>,
    @InjectRepository(SupplierDiversityProfileEntity)
    private readonly profileRepo: Repository<SupplierDiversityProfileEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async calculateSpendMetrics(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<{
    totalSpend: number;
    diverseSpend: number;
    diversePercentage: number;
    byCategory: SpendBreakdown[];
    byTier: Record<number, SpendBreakdown>;
    tier1DiversePercentage: number;
    tier2DiversePercentage: number;
  }> {
    const spendData = await this.spendRepo.find({
      where: {
        organization_id: organizationId,
        period_start: Between(periodStart, periodEnd),
      },
    });

    let totalSpend = 0;
    let diverseSpend = 0;
    const byCategoryMap = new Map<string, SpendBreakdown>();
    const byTierMap = new Map<number, SpendBreakdown>();

    for (const spend of spendData) {
      totalSpend += Number(spend.spend_amount);
      const isDiverse = !!spend.diversity_category;

      if (isDiverse) {
        diverseSpend += Number(spend.spend_amount);
      }

      // By diversity category
      const catKey = spend.diversity_category || 'non_diverse';
      let catBreakdown = byCategoryMap.get(catKey);
      if (!catBreakdown) {
        catBreakdown = {
          category: catKey,
          totalSpend: 0,
          diverseSpend: 0,
          diversePercentage: 0,
          supplierCount: 0,
          diverseSupplierCount: 0,
        };
        byCategoryMap.set(catKey, catBreakdown);
      }
      catBreakdown.totalSpend += Number(spend.spend_amount);
      if (isDiverse) catBreakdown.diverseSpend += Number(spend.spend_amount);
      catBreakdown.supplierCount++;
      if (isDiverse) catBreakdown.diverseSupplierCount++;

      // By tier
      const tier = spend.tier || 1;
      let tierBreakdown = byTierMap.get(tier);
      if (!tierBreakdown) {
        tierBreakdown = {
          category: `Tier ${tier}`,
          totalSpend: 0,
          diverseSpend: 0,
          diversePercentage: 0,
          supplierCount: 0,
          diverseSupplierCount: 0,
        };
        byTierMap.set(tier, tierBreakdown);
      }
      tierBreakdown.totalSpend += Number(spend.spend_amount);
      if (isDiverse) tierBreakdown.diverseSpend += Number(spend.spend_amount);
      tierBreakdown.supplierCount++;
      if (isDiverse) tierBreakdown.diverseSupplierCount++;
    }

    // Calculate percentages
    for (const breakdown of byCategoryMap.values()) {
      breakdown.diversePercentage = breakdown.totalSpend > 0
        ? (breakdown.diverseSpend / breakdown.totalSpend) * 100
        : 0;
    }

    for (const breakdown of byTierMap.values()) {
      breakdown.diversePercentage = breakdown.totalSpend > 0
        ? (breakdown.diverseSpend / breakdown.totalSpend) * 100
        : 0;
    }

    const tier1 = byTierMap.get(1);
    const tier2 = byTierMap.get(2);

    return {
      totalSpend,
      diverseSpend,
      diversePercentage: totalSpend > 0 ? (diverseSpend / totalSpend) * 100 : 0,
      byCategory: Array.from(byCategoryMap.values()),
      byTier: Object.fromEntries(byTierMap),
      tier1DiversePercentage: tier1?.diversePercentage || 0,
      tier2DiversePercentage: tier2?.diversePercentage || 0,
    };
  }

  async getDiversityTrends(
    organizationId: string,
    metricType: MetricType,
    periods: number = 12
  ): Promise<TrendData[]> {
    // Get trends from metrics table
    const metrics = await this.metricRepo
      .createQueryBuilder('m')
      .where('m.organization_id = :orgId', { orgId: organizationId })
      .andWhere('m.metric_type = :type', { type: metricType })
      .andWhere('m.period = :period', { period: MetricPeriod.MONTHLY })
      .orderBy('m.period_start', 'DESC')
      .take(periods)
      .getMany();

    return metrics
      .reverse()
      .map(m => ({
        period: m.period_start.toISOString().split('T')[0],
        value: Number(m.value),
        target: m.targets?.target_value,
      }));
  }

  async getCategoryBreakdown(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<Array<{
    category: DiversityCategory;
    spend: number;
    percentage: number;
    supplierCount: number;
    avgContractValue: number;
  }>> {
    const spendData = await this.spendRepo.find({
      where: {
        organization_id: organizationId,
        period_start: Between(periodStart, periodEnd),
        diversity_category: In(Object.values(DiversityCategory)),
      },
    });

    const categoryMap = new Map<DiversityCategory, {
      spend: number;
      suppliers: Set<string>;
      contracts: number;
    }>();

    for (const spend of spendData) {
      const cat = spend.diversity_category as DiversityCategory;
      if (!cat) continue;

      let entry = categoryMap.get(cat);
      if (!entry) {
        entry = { spend: 0, suppliers: new Set(), contracts: 0 };
        categoryMap.set(cat, entry);
      }
      entry.spend += Number(spend.spend_amount);
      entry.suppliers.add(spend.supplier_organization_id || spend.supplier_name || '');
      entry.contracts += spend.contract_count;
    }

    const totalSpend = spendData.reduce((sum, s) => sum + Number(s.spend_amount), 0);

    return Array.from(categoryMap.entries()).map(([category, data]) => ({
      category,
      spend: data.spend,
      percentage: totalSpend > 0 ? (data.spend / totalSpend) * 100 : 0,
      supplierCount: data.suppliers.size,
      avgContractValue: data.contracts > 0 ? data.spend / data.contracts : 0,
    }));
  }

  async getSupplierConcentration(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date,
    topN = 20
  ): Promise<Array<{
    supplierId: string;
    supplierName: string;
    diversityCategory?: DiversityCategory;
    spend: number;
    percentage: number;
    cumulativePercentage: number;
    isDiverse: boolean;
  }>> {
    const spendData = await this.spendRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId: organizationId })
      .andWhere('s.period_start >= :start', { start: periodStart })
      .andWhere('s.period_end <= :end', { end: periodEnd })
      .select([
        's.supplier_organization_id',
        's.supplier_name',
        's.diversity_category',
        'SUM(s.spend_amount) as total_spend',
        'COUNT(*) as tx_count',
      ])
      .groupBy('s.supplier_organization_id, s.supplier_name, s.diversity_category')
      .orderBy('total_spend', 'DESC')
      .take(topN)
      .getRawMany();

    const totalSpend = spendData.reduce((sum, s) => sum + Number(s.total_spend), 0);
    let cumulative = 0;

    return spendData.map((s, index) => {
      const spend = Number(s.total_spend);
      const percentage = totalSpend > 0 ? (spend / totalSpend) * 100 : 0;
      cumulative += percentage;

      return {
        supplierId: s.s_supplier_organization_id,
        supplierName: s.s_supplier_name,
        diversityCategory: s.s_diversity_category as DiversityCategory,
        spend,
        percentage,
        cumulativePercentage: cumulative,
        isDiverse: !!s.s_diversity_category,
      };
    });
  }

  async calculateEconomicImpact(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<{
    directSpend: number;
    indirectSpend: number;
    inducedSpend: number;
    totalEconomicImpact: number;
    jobsSupported: number;
    taxRevenue: number;
    gdpContribution: number;
    multiplier: number;
  }> {
    const metrics = await this.calculateSpendMetrics(organizationId, periodStart, periodEnd);

    // Economic multipliers (simplified - would use regional IO models in reality)
    const typeIMultiplier = 1.0; // Direct
    const typeIIMultiplier = 1.8; // Direct + Indirect
    const typeIIIMultiplier = 2.5; // Direct + Indirect + Induced

    const directSpend = metrics.diverseSpend;
    const indirectSpend = directSpend * 0.8; // Approximate
    const inducedSpend = directSpend * 0.7; // Approximate

    const totalEconomicImpact = directSpend * typeIIIMultiplier;
    const jobsSupported = Math.round(totalEconomicImpact / 100000); // $100k per job
    const taxRevenue = totalEconomicImpact * 0.15; // 15% tax rate
    const gdpContribution = totalEconomicImpact * 0.6; // 60% value add

    return {
      directSpend,
      indirectSpend,
      inducedSpend,
      totalEconomicImpact,
      jobsSupported,
      taxRevenue,
      gdpContribution,
      multiplier: typeIIIMultiplier,
    };
  }

  async getGoalTracking(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<Array<{
    category: DiversityCategory;
    goalPercentage: number;
    actualPercentage: number;
    goalAmount: number;
    actualAmount: number;
    variance: number;
    onTrack: boolean;
  }>> {
    const metrics = await this.metricRepo.find({
      where: {
        organization_id: organizationId,
        metric_type: MetricType.PERCENTAGE,
        period_start: Between(periodStart, periodEnd),
        category: MetricCategory.BY_CATEGORY,
      },
    });

    return metrics.map(m => ({
      category: m.diversity_category as DiversityCategory,
      goalPercentage: m.targets?.target_value || 0,
      actualPercentage: Number(m.value),
      goalAmount: m.targets?.target_value || 0,
      actualAmount: Number(m.value),
      variance: Number(m.value) - (m.targets?.target_value || 0),
      onTrack: Number(m.value) >= (m.targets?.target_value || 0),
    }));
  }

  async benchmarkAgainstPeers(
    organizationId: string,
    industryNaics: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<{
    organizationMetrics: SpendBreakdown;
    industryAverage: SpendBreakdown;
    topQuartile: SpendBreakdown;
    percentile: number;
    gaps: Array<{ category: string; gap: number; priority: 'high' | 'medium' | 'low' }>;
  }> {
    // In reality, this would query industry benchmark data
    // For now, return simulated benchmarks
    const orgMetrics = await this.calculateSpendMetrics(organizationId, periodStart, periodEnd);

    const industryAverage: SpendBreakdown = {
      category: 'Industry Average',
      totalSpend: orgMetrics.totalSpend,
      diverseSpend: orgMetrics.totalSpend * 0.12,
      diversePercentage: 12,
      supplierCount: 0,
      diverseSupplierCount: 0,
    };

    const topQuartile: SpendBreakdown = {
      category: 'Top Quartile',
      totalSpend: orgMetrics.totalSpend,
      diverseSpend: orgMetrics.totalSpend * 0.25,
      diversePercentage: 25,
      supplierCount: 0,
      diverseSupplierCount: 0,
    };

    const percentile = orgMetrics.diversePercentage >= 25 ? 75 :
                       orgMetrics.diversePercentage >= 15 ? 50 :
                       orgMetrics.diversePercentage >= 12 ? 25 : 10;

    const gaps = orgMetrics.byCategory
      .filter(b => b.diversePercentage < 10 && b.totalSpend > orgMetrics.totalSpend * 0.05)
      .map(b => ({
        category: b.category,
        gap: 10 - b.diversePercentage,
        priority: (b.totalSpend > orgMetrics.totalSpend * 0.1 ? 'high' : 'medium') as 'high' | 'medium',
      }));

    return {
      organizationMetrics: { ...orgMetrics, byCategory: orgMetrics.byCategory } as any,
      industryAverage,
      topQuartile,
      percentile,
      gaps,
    };
  }
}
