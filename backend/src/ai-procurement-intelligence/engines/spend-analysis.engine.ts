import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import * as crypto from 'crypto';

import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { TaxInvoice as Invoice } from '../../compliance/entities/tax-invoice.entity';
import { InventoryItem } from '../../inventory/entities';

import {
  SpendAnalysis,
  SpendCategory,
  SpendTrend,
  SavingsOpportunity,
  SpendAnalysisStatus,
  SpendCategoryLevel,
  SpendTrendPeriod,
  SpendTrendDirection,
  SavingsOpportunityType,
  SavingsOpportunityStatus,
  SavingsOpportunityComplexity,
} from '../entities';

interface AnalysisResult {
  totalSpend: number;
  analyzedSpend: number;
  categoryCount: number;
  supplierCount: number;
  transactionCount: number;
  savingsIdentified: number;
  maverickSpendAmount: number;
  maverickSpendPercentage: number;
  tailSpendAmount: number;
  tailSpendPercentage: number;
  consolidationOpportunities: number;
  contractCoveragePercentage: number;
  preferredSupplierUsage: number;
  dataQualityScore: number;
  classificationAccuracy: number;
  results: Record<string, any>;
  insights: any[];
  recommendations: any[];
  categories: Partial<SpendCategory>[];
  trends: Partial<SpendTrend>[];
  savingsOpportunities: Partial<SavingsOpportunity>[];
}

@Injectable()
export class SpendAnalysisEngine {
  private readonly logger = new Logger(SpendAnalysisEngine.name);

  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
  ) {}

  async analyze(analysis: SpendAnalysis): Promise<AnalysisResult> {
    const { organization_id, period_start, period_end, analysis_type } = analysis;

    // Fetch all relevant transactions
    const transactions = await this.fetchTransactions(organization_id, period_start, period_end);
    
    // Classify transactions
    const classifiedTransactions = await this.classifyTransactions(transactions);
    
    // Calculate category-level metrics
    const categories = await this.calculateCategoryMetrics(classifiedTransactions, organization_id);
    
    // Calculate trends
    const trends = await this.calculateTrends(classifiedTransactions, organization_id, period_start, period_end);
    
    // Identify savings opportunities
    const savingsOpportunities = await this.identifySavingsOpportunities(
      classifiedTransactions,
      categories,
      organization_id,
    );
    
    // Calculate overall metrics
    const totalSpend = transactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const analyzedSpend = classifiedTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const categoryCount = categories.length;
    const supplierCount = new Set(transactions.map(t => t.supplier_id).filter(Boolean)).size;
    const transactionCount = transactions.length;
    
    const maverickSpend = classifiedTransactions.filter(t => t.is_maverick);
    const maverickSpendAmount = maverickSpend.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const maverickSpendPercentage = totalSpend > 0 ? (maverickSpendAmount / totalSpend) * 100 : 0;
    
    const tailSpend = this.calculateTailSpend(classifiedTransactions);
    const tailSpendAmount = tailSpend.amount;
    const tailSpendPercentage = totalSpend > 0 ? (tailSpendAmount / totalSpend) * 100 : 0;
    
    const consolidationOpportunities = this.countConsolidationOpportunities(categories);
    const contractCoveragePercentage = this.calculateContractCoverage(classifiedTransactions);
    const preferredSupplierUsage = this.calculatePreferredSupplierUsage(classifiedTransactions);
    const dataQualityScore = this.calculateDataQuality(classifiedTransactions);
    const classificationAccuracy = this.calculateClassificationAccuracy(classifiedTransactions);
    
    const savingsIdentified = savingsOpportunities.reduce((sum, o) => sum + Number(o.estimated_annual_savings || 0), 0);
    
    return {
      totalSpend,
      analyzedSpend,
      categoryCount,
      supplierCount,
      transactionCount,
      savingsIdentified,
      maverickSpendAmount,
      maverickSpendPercentage,
      tailSpendAmount,
      tailSpendPercentage,
      consolidationOpportunities,
      contractCoveragePercentage,
      preferredSupplierUsage,
      dataQualityScore,
      classificationAccuracy,
      results: { transactionCount: classifiedTransactions.length },
      insights: this.generateInsights(categories, maverickSpendPercentage, tailSpendPercentage),
      recommendations: this.generateRecommendations(categories, savingsOpportunities),
      categories,
      trends,
      savingsOpportunities,
    };
  }

  private async fetchTransactions(
    organizationId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<any[]> {
    const transactions: any[] = [];

    // Fetch purchase orders
    const pos = await this.poRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(periodStart, periodEnd),
      },
      relations: ['order_items', 'supplier'],
    });

    for (const po of pos) {
      for (const item of po.order_items || []) {
        const contractId = (po as any).contract_id || po.parent_po_id || null;
        transactions.push({
          id: `po_${po.id}_${item.id}`,
          type: 'purchase_order',
          po_id: po.id,
          po_number: po.po_number,
          supplier_id: po.supplier_id,
          supplier_name: po.supplier?.name || po.supplier_name,
          product_id: item.product_id,
          product_name: item.component_name,
          category_id: (item as any).category_id || po.category,
          quantity: item.quantity,
          unit_price: item.unit_price,
          amount: item.total_price,
          currency: po.currency,
          date: po.created_at,
          contract_id: contractId,
          is_contract_purchase: !!contractId,
        });
      }
    }

    // Fetch invoices
    const invoices = await this.invoiceRepo.find({
      where: {
        organization_id: organizationId,
        invoice_date: Between(
          periodStart.toISOString().slice(0, 10),
          periodEnd.toISOString().slice(0, 10),
        ),
      },
    });

    for (const inv of invoices) {
      transactions.push({
        id: `inv_${inv.id}`,
        type: 'invoice',
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        supplier_id: inv.source_po_id || null,
        supplier_name: inv.counterparty_name,
        amount: inv.grand_total,
        currency: inv.currency,
        date: inv.invoice_date,
        is_contract_purchase: false,
      });
    }

    return transactions;
  }

  private async classifyTransactions(transactions: any[]): Promise<any[]> {
    // Get all unique categories and suppliers for enrichment
    const categoryIds = [...new Set(transactions.map(t => t.category_id).filter(Boolean))];
    const supplierIds = [...new Set(transactions.map(t => t.supplier_id).filter(Boolean))];

    const [categories, suppliers] = await Promise.all([
      this.productRepo
        .createQueryBuilder('p')
        .select(['p.id', 'p.category_id', 'p.name'])
        .where('p.category_id IN (:...ids)', { ids: categoryIds })
        .getMany(),
      this.supplierRepo.findByIds(supplierIds),
    ]);

    const categoryMap = new Map(categories.map(c => [c.id, c.category_id]));
    const supplierMap = new Map(suppliers.map(s => [s.id, s]));

    return transactions.map(t => ({
      ...t,
      category_id: t.category_id || categoryMap.get(t.product_id),
      supplier: supplierMap.get(t.supplier_id),
      is_maverick: !t.is_contract_purchase && t.type === 'purchase_order',
      is_preferred_supplier: supplierMap.get(t.supplier_id)?.is_preferred || false,
    }));
  }

  private async calculateCategoryMetrics(
    transactions: any[],
    organization_id: string,
  ): Promise<Partial<SpendCategory>[]> {
    const categoryMap = new Map<string, any>();

    for (const t of transactions) {
      const catId = t.category_id || 'uncategorized';
      if (!categoryMap.has(catId)) {
        categoryMap.set(catId, {
          category_id: catId,
          category_name: catId === 'uncategorized' ? 'Uncategorized' : catId,
          level: SpendCategoryLevel.LEVEL_1,
          spend_amount: 0,
          transaction_count: 0,
          supplier_ids: new Set(),
          amounts: [],
          maverick_amount: 0,
          tail_amount: 0,
        });
      }

      const cat = categoryMap.get(catId);
      cat.spend_amount += Number(t.amount || 0);
      cat.transaction_count++;
      cat.supplier_ids.add(t.supplier_id);
      cat.amounts.push(Number(t.amount || 0));
      
      if (t.is_maverick) cat.maverick_amount += Number(t.amount || 0);
    }

    // Calculate derived metrics
    const categories: Partial<SpendCategory>[] = [];
    const totalSpend = Array.from(categoryMap.values()).reduce((sum, c) => sum + c.spend_amount, 0);

    for (const [catId, cat] of categoryMap) {
      const uniqueSuppliers = cat.supplier_ids.size;
      const sortedAmounts = cat.amounts.sort((a: number, b: number) => a - b);
      
      // Calculate tail spend (bottom 20% of transactions by count, or Pareto 80/20)
      const tailThreshold = Math.floor(sortedAmounts.length * 0.8);
      const tailAmount = sortedAmounts.slice(0, tailThreshold).reduce((a: number, b: number) => a + b, 0);

      // Price variance
      const mean = cat.amounts.reduce((a: number, b: number) => a + b, 0) / cat.amounts.length;
      const variance = cat.amounts.reduce((sum: number, val: number) => sum + Math.pow(val - mean, 2), 0) / cat.amounts.length;
      const priceVariance = mean > 0 ? Math.sqrt(variance) / mean : 0;

      // Supplier concentration (HHI)
      const supplierSpends = new Map<string, number>();
      for (const t of transactions.filter(t => t.category_id === catId)) {
        const sid = t.supplier_id;
        supplierSpends.set(sid, (supplierSpends.get(sid) || 0) + Number(t.amount || 0));
      }
      const hhi = Array.from(supplierSpends.values()).reduce(
        (sum, spend) => sum + Math.pow(spend / cat.spend_amount, 2),
        0,
      );

      const topSupplierShare = Math.max(...supplierSpends.values()) / cat.spend_amount * 100;
      const top3SupplierShare = Array.from(supplierSpends.values())
        .sort((a, b) => b - a)
        .slice(0, 3)
        .reduce((a, b) => a + b, 0) / cat.spend_amount * 100;

      categories.push({
        category_code: catId,
        category_name: cat.category_name,
        level: cat.level,
        spend_amount: cat.spend_amount,
        spend_percentage: totalSpend > 0 ? (cat.spend_amount / totalSpend) * 100 : 0,
        transaction_count: cat.transaction_count,
        supplier_count: uniqueSuppliers,
        unique_suppliers: uniqueSuppliers,
        avg_transaction_value: cat.spend_amount / cat.transaction_count,
        maverick_spend_amount: cat.maverick_amount,
        maverick_spend_percentage: cat.spend_amount > 0 ? (cat.maverick_amount / cat.spend_amount) * 100 : 0,
        tail_spend_amount: tailAmount,
        tail_spend_percentage: cat.spend_amount > 0 ? (tailAmount / cat.spend_amount) * 100 : 0,
        price_variance: priceVariance,
        supplier_concentration_hhi: hhi,
        top_supplier_share: topSupplierShare,
        top_3_supplier_share: top3SupplierShare,
        savings_potential: this.estimateSavingsPotential(cat, hhi, cat.maverick_amount / cat.spend_amount),
      });
    }

    return categories.sort((a, b) => b.spend_amount - a.spend_amount);
  }

  private estimateSavingsPotential(cat: any, hhi: number, maverickRatio: number): number {
    let potential = 0;
    // Volume leverage savings
    if (cat.supplier_count > 3) potential += cat.spend_amount * 0.05;
    // Maverick spend control
    potential += cat.maverick_amount * 0.3;
    // Consolidation savings
    if (hhi < 0.15) potential += cat.spend_amount * 0.08;
    return potential;
  }

  private async calculateTrends(
    transactions: any[],
    organization_id: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<Partial<SpendTrend>[]> {
    const trends: Partial<SpendTrend>[] = [];
    const monthsDiff = (periodEnd.getFullYear() - periodStart.getFullYear()) * 12 + 
                       (periodEnd.getMonth() - periodStart.getMonth());

    const periodType = monthsDiff <= 3 ? SpendTrendPeriod.MONTHLY : 
                       monthsDiff <= 12 ? SpendTrendPeriod.QUARTERLY : SpendTrendPeriod.YEARLY;

    // Group by period
    const periodMap = new Map<string, any[]>();
    for (const t of transactions) {
      const date = new Date(t.date);
      let periodKey: string;
      
      if (periodType === SpendTrendPeriod.MONTHLY) {
        periodKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      } else if (periodType === SpendTrendPeriod.QUARTERLY) {
        const quarter = Math.floor(date.getMonth() / 3) + 1;
        periodKey = `${date.getFullYear()}-Q${quarter}`;
      } else {
        periodKey = `${date.getFullYear()}`;
      }

      if (!periodMap.has(periodKey)) periodMap.set(periodKey, []);
      periodMap.get(periodKey)!.push(t);
    }

    const sortedPeriods = Array.from(periodMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));

    for (let i = 0; i < sortedPeriods.length; i++) {
      const [periodKey, periodTransactions] = sortedPeriods[i];
      const spendAmount = periodTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const transactionCount = periodTransactions.length;
      const supplierCount = new Set(periodTransactions.map(t => t.supplier_id).filter(Boolean)).size;
      const avgTransactionValue = spendAmount / transactionCount;

      let popChange = 0;
      let yoyChange = 0;
      let trendDirection = SpendTrendDirection.STABLE;
      let trendStrength = 0;

      if (i > 0) {
        const prevSpend = sortedPeriods[i - 1][1].reduce((sum, t) => sum + Number(t.amount || 0), 0);
        if (prevSpend > 0) popChange = ((spendAmount - prevSpend) / prevSpend) * 100;
      }

      if (i >= 12) {
        const yearAgoSpend = sortedPeriods[i - 12][1].reduce((sum, t) => sum + Number(t.amount || 0), 0);
        if (yearAgoSpend > 0) yoyChange = ((spendAmount - yearAgoSpend) / yearAgoSpend) * 100;
      }

      if (popChange > 5) trendDirection = SpendTrendDirection.INCREASING;
      else if (popChange < -5) trendDirection = SpendTrendDirection.DECREASING;
      else if (Math.abs(popChange) > 15) trendDirection = SpendTrendDirection.VOLATILE;

      trendStrength = Math.min(1, Math.abs(popChange) / 100);

      const [year, periodPart] = periodKey.split('-');
      const periodStartDate = new Date(parseInt(year), 0, 1);
      const periodEndDate = new Date(periodStartDate);
      if (periodPart.startsWith('Q')) {
        const quarter = parseInt(periodPart[1]);
        periodStartDate.setMonth((quarter - 1) * 3);
        periodEndDate.setMonth(quarter * 3);
      } else if (periodPart.match(/^\d{2}$/)) {
        periodStartDate.setMonth(parseInt(periodPart) - 1);
        periodEndDate.setMonth(parseInt(periodPart));
      } else {
        periodEndDate.setFullYear(periodStartDate.getFullYear() + 1);
      }
      periodEndDate.setDate(periodEndDate.getDate() - 1);

      trends.push({
        period: periodType,
        period_start: periodStartDate,
        period_end: periodEndDate,
        spend_amount: spendAmount,
        transaction_count: transactionCount,
        supplier_count: supplierCount,
        avg_transaction_value: avgTransactionValue,
        period_over_period_change: popChange,
        year_over_year_change: yoyChange,
        trend_direction: trendDirection,
        trend_strength: trendStrength,
        seasonality_index: 1,
      });
    }

    return trends;
  }

  private async identifySavingsOpportunities(
    transactions: any[],
    categories: Partial<SpendCategory>[],
    organization_id: string,
  ): Promise<Partial<SavingsOpportunity>[]> {
    const opportunities: Partial<SavingsOpportunity>[] = [];

    for (const cat of categories) {
      const catId = cat.id || cat.category_code;
      const spendAmt = Number(cat.spend_amount || 0);
      // Supplier consolidation
      if (cat.unique_suppliers && cat.unique_suppliers > 5 && spendAmt > 100000) {
        opportunities.push({
          category_id: catId,
          title: `Consolidate suppliers in ${cat.category_name}`,
          description: `Category has ${cat.unique_suppliers} suppliers. Consolidating to top 3 could yield 5-15% savings.`,
          type: SavingsOpportunityType.SUPPLIER_CONSOLIDATION,
          status: SavingsOpportunityStatus.IDENTIFIED,
          complexity: SavingsOpportunityComplexity.MEDIUM,
          estimated_annual_savings: spendAmt * 0.08,
          affected_spend: spendAmt,
          affected_suppliers: cat.unique_suppliers,
          affected_categories: 1,
          confidence_score: 75,
          timeline_weeks: 12,
          implementation_steps: [
            'Analyze supplier performance and capabilities',
            'Identify top 3 strategic suppliers',
            'Negotiate volume discounts',
            'Transition spend to consolidated suppliers',
          ],
        });
      }

      // Maverick spend control
      if (cat.maverick_spend_percentage && cat.maverick_spend_percentage > 15) {
        opportunities.push({
          category_id: catId,
          title: `Control maverick spend in ${cat.category_name}`,
          description: `${cat.maverick_spend_percentage.toFixed(1)}% of spend is off-contract. Implement guided buying.`,
          type: SavingsOpportunityType.MAVERICK_SPEND_CONTROL,
          status: SavingsOpportunityStatus.IDENTIFIED,
          complexity: SavingsOpportunityComplexity.LOW,
          estimated_annual_savings: (cat.maverick_spend_amount || 0) * 0.25,
          affected_spend: cat.maverick_spend_amount || 0,
          confidence_score: 85,
          timeline_weeks: 8,
          implementation_steps: [
            'Identify maverick spend transactions',
            'Map to preferred suppliers/contracts',
            'Implement catalog/guided buying',
            'Enforce approval workflows',
          ],
        });
      }

      // Volume leverage
      if (spendAmt > 500000 && (cat.supplier_count || 0) > 1) {
        opportunities.push({
          category_id: catId,
          title: `Volume leverage in ${cat.category_name}`,
          description: `High spend category with multiple suppliers. Leverage total volume for better pricing.`,
          type: SavingsOpportunityType.VOLUME_LEVERAGE,
          status: SavingsOpportunityStatus.IDENTIFIED,
          complexity: SavingsOpportunityComplexity.MEDIUM,
          estimated_annual_savings: spendAmt * 0.06,
          affected_spend: spendAmt,
          confidence_score: 70,
          timeline_weeks: 16,
        });
      }

      // Contract renegotiation
      if (cat.contract_coverage_percentage && cat.contract_coverage_percentage < 70) {
        opportunities.push({
          category_id: catId,
          title: `Improve contract coverage in ${cat.category_name}`,
          description: `Only ${cat.contract_coverage_percentage.toFixed(1)}% of spend is under contract.`,
          type: SavingsOpportunityType.CONTRACT_RENEGOTIATION,
          status: SavingsOpportunityStatus.IDENTIFIED,
          complexity: SavingsOpportunityComplexity.HIGH,
          estimated_annual_savings: spendAmt * 0.1,
          affected_spend: spendAmt,
          confidence_score: 65,
          timeline_weeks: 20,
        });
      }

      // Tail spend consolidation
      if (cat.tail_spend_percentage && cat.tail_spend_percentage > 20) {
        opportunities.push({
          category_id: catId,
          title: `Consolidate tail spend in ${cat.category_name}`,
          description: `${cat.tail_spend_percentage.toFixed(1)}% of transactions are low-value tail spend.`,
          type: SavingsOpportunityType.TAIL_SPEND_CONSOLIDATION,
          status: SavingsOpportunityStatus.IDENTIFIED,
          complexity: SavingsOpportunityComplexity.LOW,
          estimated_annual_savings: (cat.tail_spend_amount || 0) * 0.15,
          affected_spend: cat.tail_spend_amount || 0,
          confidence_score: 80,
          timeline_weeks: 6,
        });
      }
    }

    return opportunities.sort((a, b) => Number(b.estimated_annual_savings || 0) - Number(a.estimated_annual_savings || 0));
  }

  private calculateTailSpend(transactions: any[]): { amount: number; percentage: number } {
    const sorted = transactions
      .filter(t => t.amount)
      .sort((a, b) => Number(a.amount) - Number(b.amount));
    
    const totalCount = sorted.length;
    const tailCount = Math.floor(totalCount * 0.8); // Bottom 80% of transactions (Pareto)
    const tailTransactions = sorted.slice(0, tailCount);
    const tailAmount = tailTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalAmount = transactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    
    return {
      amount: tailAmount,
      percentage: totalAmount > 0 ? (tailAmount / totalAmount) * 100 : 0,
    };
  }

  private countConsolidationOpportunities(categories: Partial<SpendCategory>[]): number {
    return categories.filter(c => 
      c.unique_suppliers && c.unique_suppliers > 5 && c.spend_amount > 100000
    ).length;
  }

  private calculateContractCoverage(transactions: any[]): number {
    const contractTransactions = transactions.filter(t => t.is_contract_purchase);
    const totalAmount = transactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const contractAmount = contractTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    return totalAmount > 0 ? (contractAmount / totalAmount) * 100 : 0;
  }

  private calculatePreferredSupplierUsage(transactions: any[]): number {
    const preferredTransactions = transactions.filter(t => t.is_preferred_supplier);
    const totalAmount = transactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const preferredAmount = preferredTransactions.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    return totalAmount > 0 ? (preferredAmount / totalAmount) * 100 : 0;
  }

  private calculateDataQuality(transactions: any[]): number {
    let qualityScore = 100;
    const total = transactions.length;
    
    if (total === 0) return 0;
    
    const missingCategory = transactions.filter(t => !t.category_id).length;
    const missingSupplier = transactions.filter(t => !t.supplier_id).length;
    const missingAmount = transactions.filter(t => !t.amount).length;
    
    qualityScore -= (missingCategory / total) * 30;
    qualityScore -= (missingSupplier / total) * 30;
    qualityScore -= (missingAmount / total) * 40;
    
    return Math.max(0, Math.min(100, qualityScore));
  }

  private calculateClassificationAccuracy(transactions: any[]): number {
    // Placeholder - would compare ML classification vs manual classification
    return 85;
  }

  private generateInsights(categories: any[], maverickPct: number, tailPct: number): any[] {
    const insights = [];
    
    if (maverickPct > 10) {
      insights.push({
        type: 'maverick_spend',
        severity: 'high',
        message: `Maverick spend at ${maverickPct.toFixed(1)}% exceeds 10% threshold`,
        recommendation: 'Implement guided buying and strengthen approval workflows',
      });
    }
    
    if (tailPct > 20) {
      insights.push({
        type: 'tail_spend',
        severity: 'medium',
        message: `Tail spend represents ${tailPct.toFixed(1)}% of transactions`,
        recommendation: 'Consolidate tail spend suppliers and implement catalog buying',
      });
    }
    
    const highConcentration = categories.filter(c => c.supplier_concentration_hhi > 0.25);
    if (highConcentration.length > 0) {
      insights.push({
        type: 'supplier_concentration',
        severity: 'medium',
        message: `${highConcentration.length} categories have high supplier concentration (HHI > 0.25)`,
        recommendation: 'Diversify supplier base to reduce supply chain risk',
      });
    }
    
    return insights;
  }

  private generateRecommendations(categories: any[], savingsOpportunities: any[]): any[] {
    const recommendations = [];
    
    const totalSavings = savingsOpportunities.reduce((sum, o) => sum + Number(o.estimated_annual_savings || 0), 0);
    if (totalSavings > 0) {
      recommendations.push({
        priority: 'high',
        title: `Total identified savings: $${totalSavings.toLocaleString()}`,
        action: 'Prioritize top 3 savings opportunities for immediate action',
      });
    }
    
    const quickWins = savingsOpportunities.filter(o => o.complexity === SavingsOpportunityComplexity.LOW);
    if (quickWins.length > 0) {
      recommendations.push({
        priority: 'high',
        title: `${quickWins.length} quick-win opportunities identified`,
        action: 'Execute low-complexity savings initiatives first',
      });
    }
    
    return recommendations;
  }
}