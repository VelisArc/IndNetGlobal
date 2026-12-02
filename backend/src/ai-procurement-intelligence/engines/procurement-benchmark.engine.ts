import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SpendCategory } from '../entities/spend-category.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { TaxInvoice as Invoice } from '../../compliance/entities/tax-invoice.entity';

import { ProcurementBenchmark, BenchmarkType, BenchmarkMetric } from '../entities';

interface BenchmarkData {
  metric: BenchmarkMetric;
  currentValue: number;
  benchmarkValue: number;
  percentileRank: number;
  gap: number;
  gapPercentage: number;
  trend: string;
  improvementPotential: number;
  priority: string;
  category_id?: string;
  [key: string]: any;
}

@Injectable()
export class ProcurementBenchmarkEngine {
  private readonly logger = new Logger(ProcurementBenchmarkEngine.name);

  // Industry benchmarks (would come from external data sources)
  private readonly industryBenchmarks: Record<BenchmarkMetric, { value: number; source: string }> = {
    [BenchmarkMetric.SPEND_UNDER_MANAGEMENT]: { value: 75, source: 'APQC 2024' },
    [BenchmarkMetric.CONTRACT_COMPLIANCE]: { value: 90, source: 'CAPS Research 2024' },
    [BenchmarkMetric.SUPPLIER_CONSOLIDATION]: { value: 0.25, source: 'Hackett Group 2024' },
    [BenchmarkMetric.PROCUREMENT_CYCLE_TIME]: { value: 14, source: 'APQC 2024' },
    [BenchmarkMetric.COST_REDUCTION]: { value: 8, source: 'Deloitte CPO Survey 2024' },
    [BenchmarkMetric.SAVINGS_REALIZATION]: { value: 85, source: 'CAPS Research 2024' },
    [BenchmarkMetric.MAVERICK_SPEND_RATE]: { value: 5, source: 'APQC 2024' },
    [BenchmarkMetric.TAIL_SPEND_RATE]: { value: 15, source: 'Hackett Group 2024' },
    [BenchmarkMetric.SUPPLIER_DIVERSITY]: { value: 15, source: 'ISM 2024' },
    [BenchmarkMetric.SUSTAINABLE_SPEND]: { value: 25, source: 'EcoVadis 2024' },
    [BenchmarkMetric.DIGITAL_ADOPTION]: { value: 65, source: 'Gartner 2024' },
    [BenchmarkMetric.PROCESS_EFFICIENCY]: { value: 70, source: 'Hackett Group 2024' },
    [BenchmarkMetric.STAKEHOLDER_SATISFACTION]: { value: 80, source: 'CAPS Research 2024' },
    [BenchmarkMetric.RISK_MANAGEMENT]: { value: 70, source: 'Gartner 2024' },
    [BenchmarkMetric.INNOVATION_CONTRIBUTION]: { value: 10, source: 'CAPS Research 2024' },
  };

  constructor(
    @InjectRepository(ProcurementBenchmark)
    private readonly benchmarkRepo: Repository<ProcurementBenchmark>,
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
  ) {}

  async run(organizationId: string, userId: string): Promise<any[]> {
    const benchmarks: any[] = [];

    // Calculate current metrics
    const metrics = await this.calculateMetrics(organizationId);

    // Compare against benchmarks
    for (const [metric, currentValue] of Object.entries(metrics)) {
      const benchmark = this.industryBenchmarks[metric as BenchmarkMetric];
      if (!benchmark) continue;

      const benchmarkData = this.calculateBenchmark(
        metric as BenchmarkMetric,
        currentValue,
        benchmark.value,
        organizationId,
      );

      const record = this.benchmarkRepo.create({
        ...benchmarkData,
        organization_id: organizationId,
        benchmark_type: BenchmarkType.INDUSTRY,
        data_source: benchmark.source,
        created_by: userId,
      });

      benchmarks.push(record);
    }

    // Category-level benchmarks
    const categoryBenchmarks = await this.runCategoryBenchmarks(organizationId, userId);
    benchmarks.push(...categoryBenchmarks);

    // Save all benchmarks
    await this.benchmarkRepo.save(benchmarks);

    return benchmarks;
  }

  private async calculateMetrics(organizationId: string): Promise<Record<BenchmarkMetric, number>> {
    // Fetch data
    const categories = await this.categoryRepo.find({ where: { organization_id: organizationId } });
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const invoices = await this.invoiceRepo.find({ where: { organization_id: organizationId } });

    const totalSpend = categories.reduce((sum, c) => sum + Number(c.spend_amount || 0), 0);
    const contractedSpend = categories.reduce((sum, c) => sum + Number(c.spend_amount || 0) * (c.contract_coverage_percentage || 0) / 100, 0);
    const maverickSpend = categories.reduce((sum, c) => sum + Number(c.maverick_spend_amount || 0), 0);
    const tailSpend = categories.reduce((sum, c) => sum + Number(c.tail_spend_amount || 0), 0);
    const totalSuppliers = categories.reduce((sum, c) => sum + (c.unique_suppliers || c.supplier_count || 0), 0);
    const consolidatedSuppliers = categories.reduce((sum, c) => sum + Math.min(3, c.unique_suppliers || c.supplier_count || 0), 0);

    // Calculate cycle time (simplified)
    let avgCycleTime = 14;
    if (pos.length > 0) {
      const cycleTimes = pos.map(po => {
        const orderDate = (po as any).order_date || po.created_at;
        const approvedAt = (po as any).approved_at || po.acknowledgment_date;
        if (orderDate && approvedAt) {
          return (new Date(approvedAt).getTime() - new Date(orderDate).getTime()) / (1000 * 60 * 60 * 24);
        }
        return 14;
      });
      avgCycleTime = cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length;
    }

    // Savings realization
    const identifiedSavings = categories.reduce((sum, c) => sum + Number(c.savings_potential || 0), 0);
    const realizedSavings = 0; // Would come from tracking

    return {
      [BenchmarkMetric.SPEND_UNDER_MANAGEMENT]: totalSpend > 0 ? (contractedSpend / totalSpend) * 100 : 0,
      [BenchmarkMetric.CONTRACT_COMPLIANCE]: totalSpend > 0 ? (contractedSpend / totalSpend) * 100 : 0,
      [BenchmarkMetric.SUPPLIER_CONSOLIDATION]: totalSuppliers > 0 ? 1 - (consolidatedSuppliers / totalSuppliers) : 0,
      [BenchmarkMetric.PROCUREMENT_CYCLE_TIME]: avgCycleTime,
      [BenchmarkMetric.COST_REDUCTION]: 0, // Would track YoY
      [BenchmarkMetric.SAVINGS_REALIZATION]: identifiedSavings > 0 ? (realizedSavings / identifiedSavings) * 100 : 0,
      [BenchmarkMetric.MAVERICK_SPEND_RATE]: totalSpend > 0 ? (maverickSpend / totalSpend) * 100 : 0,
      [BenchmarkMetric.TAIL_SPEND_RATE]: totalSpend > 0 ? (tailSpend / totalSpend) * 100 : 0,
      [BenchmarkMetric.SUPPLIER_DIVERSITY]: 0, // Would need diversity data
      [BenchmarkMetric.SUSTAINABLE_SPEND]: 0, // Would need sustainability data
      [BenchmarkMetric.DIGITAL_ADOPTION]: 50, // Placeholder
      [BenchmarkMetric.PROCESS_EFFICIENCY]: 60, // Placeholder
      [BenchmarkMetric.STAKEHOLDER_SATISFACTION]: 70, // Placeholder
      [BenchmarkMetric.RISK_MANAGEMENT]: 60, // Placeholder
      [BenchmarkMetric.INNOVATION_CONTRIBUTION]: 5, // Placeholder
    };
  }

  private calculateBenchmark(
    metric: BenchmarkMetric,
    currentValue: number,
    benchmarkValue: number,
    organization_id: string,
  ): BenchmarkData {
    let gap = 0;
    let gapPercentage = 0;
    let isAbove = false;
    let trend = 'stable';
    let priority = 'medium';

    // For metrics where higher is better
    const higherIsBetter = [
      BenchmarkMetric.SPEND_UNDER_MANAGEMENT,
      BenchmarkMetric.CONTRACT_COMPLIANCE,
      BenchmarkMetric.SAVINGS_REALIZATION,
      BenchmarkMetric.SUPPLIER_DIVERSITY,
      BenchmarkMetric.SUSTAINABLE_SPEND,
      BenchmarkMetric.DIGITAL_ADOPTION,
      BenchmarkMetric.PROCESS_EFFICIENCY,
      BenchmarkMetric.STAKEHOLDER_SATISFACTION,
      BenchmarkMetric.RISK_MANAGEMENT,
      BenchmarkMetric.INNOVATION_CONTRIBUTION,
    ];

    // For metrics where lower is better
    const lowerIsBetter = [
      BenchmarkMetric.SUPPLIER_CONSOLIDATION,
      BenchmarkMetric.PROCUREMENT_CYCLE_TIME,
      BenchmarkMetric.MAVERICK_SPEND_RATE,
      BenchmarkMetric.TAIL_SPEND_RATE,
    ];

    if (higherIsBetter.includes(metric)) {
      gap = benchmarkValue - currentValue;
      gapPercentage = benchmarkValue > 0 ? (gap / benchmarkValue) * 100 : 0;
      isAbove = currentValue >= benchmarkValue;
      
      if (currentValue > benchmarkValue * 1.1) trend = 'improving';
      else if (currentValue < benchmarkValue * 0.9) trend = 'declining';
    } else if (lowerIsBetter.includes(metric)) {
      gap = currentValue - benchmarkValue;
      gapPercentage = benchmarkValue > 0 ? (gap / benchmarkValue) * 100 : 0;
      isAbove = currentValue <= benchmarkValue;
      
      if (currentValue < benchmarkValue * 0.9) trend = 'improving';
      else if (currentValue > benchmarkValue * 1.1) trend = 'declining';
    }

    // Priority based on gap
    if (Math.abs(gapPercentage) > 30) priority = 'critical';
    else if (Math.abs(gapPercentage) > 20) priority = 'high';
    else if (Math.abs(gapPercentage) > 10) priority = 'medium';
    else priority = 'low';

    // Improvement potential
    const improvementPotential = Math.abs(gap) * (metric === BenchmarkMetric.COST_REDUCTION ? 1000000 : 1);

    return {
      metric,
      metric_name: this.getMetricName(metric),
      current_value: currentValue,
      benchmark_value: benchmarkValue,
      percentile_rank: this.calculatePercentile(currentValue, benchmarkValue, higherIsBetter.includes(metric)),
      gap,
      gap_percentage: gapPercentage,
      trend,
      period: '2024',
      is_above_benchmark: isAbove,
      improvement_potential: improvementPotential,
      priority,
      action_items: this.generateActionItems(metric, gapPercentage, isAbove),
    } as any;
  }

  private getMetricName(metric: BenchmarkMetric): string {
    const names: Record<BenchmarkMetric, string> = {
      [BenchmarkMetric.SPEND_UNDER_MANAGEMENT]: 'Spend Under Management',
      [BenchmarkMetric.CONTRACT_COMPLIANCE]: 'Contract Compliance Rate',
      [BenchmarkMetric.SUPPLIER_CONSOLIDATION]: 'Supplier Consolidation Ratio',
      [BenchmarkMetric.PROCUREMENT_CYCLE_TIME]: 'Procurement Cycle Time (days)',
      [BenchmarkMetric.COST_REDUCTION]: 'Cost Reduction Achieved (%)',
      [BenchmarkMetric.SAVINGS_REALIZATION]: 'Savings Realization Rate',
      [BenchmarkMetric.MAVERICK_SPEND_RATE]: 'Maverick Spend Rate (%)',
      [BenchmarkMetric.TAIL_SPEND_RATE]: 'Tail Spend Rate (%)',
      [BenchmarkMetric.SUPPLIER_DIVERSITY]: 'Supplier Diversity Spend (%)',
      [BenchmarkMetric.SUSTAINABLE_SPEND]: 'Sustainable Spend (%)',
      [BenchmarkMetric.DIGITAL_ADOPTION]: 'Digital Adoption Maturity',
      [BenchmarkMetric.PROCESS_EFFICIENCY]: 'Process Efficiency Score',
      [BenchmarkMetric.STAKEHOLDER_SATISFACTION]: 'Stakeholder Satisfaction',
      [BenchmarkMetric.RISK_MANAGEMENT]: 'Risk Management Maturity',
      [BenchmarkMetric.INNOVATION_CONTRIBUTION]: 'Innovation Contribution (%)',
    };
    return names[metric];
  }

  private calculatePercentile(current: number, benchmark: number, higherIsBetter: boolean): number {
    // Simplified percentile calculation
    if (higherIsBetter) {
      if (current >= benchmark * 1.2) return 95;
      if (current >= benchmark * 1.1) return 85;
      if (current >= benchmark) return 70;
      if (current >= benchmark * 0.9) return 50;
      if (current >= benchmark * 0.8) return 30;
      return 15;
    } else {
      if (current <= benchmark * 0.8) return 95;
      if (current <= benchmark * 0.9) return 85;
      if (current <= benchmark) return 70;
      if (current <= benchmark * 1.1) return 50;
      if (current <= benchmark * 1.2) return 30;
      return 15;
    }
  }

  private generateActionItems(metric: BenchmarkMetric, gapPercentage: number, isAbove: boolean): any[] {
    if (isAbove) {
      return [{ action: 'Maintain current performance', priority: 'low', description: 'Continue best practices' }];
    }

    const actions: Partial<Record<BenchmarkMetric, any[]>> = {
      [BenchmarkMetric.SPEND_UNDER_MANAGEMENT]: [
        { action: 'Implement guided buying', priority: 'high' },
        { action: 'Expand contract coverage', priority: 'high' },
        { action: 'Automate purchase requisitions', priority: 'medium' },
      ],
      [BenchmarkMetric.CONTRACT_COMPLIANCE]: [
        { action: 'Contract compliance audit', priority: 'high' },
        { action: 'Implement contract management system', priority: 'high' },
        { action: 'Supplier performance scorecards', priority: 'medium' },
      ],
      [BenchmarkMetric.SUPPLIER_CONSOLIDATION]: [
        { action: 'Supplier rationalization program', priority: 'high' },
        { action: 'Volume consolidation tenders', priority: 'high' },
        { action: 'Strategic supplier segmentation', priority: 'medium' },
      ],
      [BenchmarkMetric.PROCUREMENT_CYCLE_TIME]: [
        { action: 'Process automation (RPA)', priority: 'high' },
        { action: 'Parallel approval workflows', priority: 'medium' },
        { action: 'Template standardization', priority: 'medium' },
      ],
      [BenchmarkMetric.MAVERICK_SPEND_RATE]: [
        { action: 'Guided buying implementation', priority: 'critical' },
        { action: 'Catalog coverage expansion', priority: 'high' },
        { action: 'Approval workflow enforcement', priority: 'high' },
      ],
      [BenchmarkMetric.TAIL_SPEND_RATE]: [
        { action: 'Tail spend consolidation', priority: 'high' },
        { action: 'P-card/Marketplace for low-value', priority: 'medium' },
        { action: 'Supplier rationalization', priority: 'high' },
      ],
      [BenchmarkMetric.DIGITAL_ADOPTION]: [
        { action: 'E-procurement platform upgrade', priority: 'high' },
        { action: 'Analytics dashboard deployment', priority: 'medium' },
        { action: 'Supplier portal enhancement', priority: 'medium' },
      ],
    };

    return actions[metric] || [{ action: 'Analyze root cause', priority: 'medium', description: 'Investigate performance gap' }];
  }

  private async runCategoryBenchmarks(organizationId: string, userId: string): Promise<any[]> {
    const categories = await this.categoryRepo.find({ where: { organization_id: organizationId } });
    const benchmarks: any[] = [];

    for (const category of categories) {
      if (category.spend_amount < 100000) continue;

      // Benchmark category-specific metrics
      const categoryMetrics = [
        { metric: BenchmarkMetric.CONTRACT_COMPLIANCE, value: category.contract_coverage_percentage },
        { metric: BenchmarkMetric.MAVERICK_SPEND_RATE, value: category.maverick_spend_percentage },
        { metric: BenchmarkMetric.SUPPLIER_CONSOLIDATION, value: category.unique_suppliers > 5 ? 0.3 : 0.1 },
      ];

      for (const cm of categoryMetrics) {
        const benchmark = this.industryBenchmarks[cm.metric];
        if (!benchmark) continue;

        const data = this.calculateBenchmark(cm.metric, cm.value, benchmark.value, organizationId);
        data.category_id = category.id;

        benchmarks.push(this.benchmarkRepo.create({
          ...data,
          organization_id: organizationId,
          category_id: category.id,
          benchmark_type: BenchmarkType.INDUSTRY,
          data_source: benchmark.source,
          created_by: userId,
        }));
      }
    }

    return benchmarks;
  }
}