import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SpendCategory } from '../entities/spend-category.entity';
import { SavingsOpportunity } from '../entities/savings-opportunity.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { ContractAnalysis } from '../entities/contract-analysis.entity';

import {
  SavingsOpportunityType,
  SavingsOpportunityStatus,
  SavingsOpportunityComplexity,
} from '../entities';

@Injectable()
export class SavingsIdentificationEngine {
  private readonly logger = new Logger(SavingsIdentificationEngine.name);

  constructor(
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(SavingsOpportunity)
    private readonly savingsRepo: Repository<SavingsOpportunity>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(ContractAnalysis)
    private readonly contractRepo: Repository<ContractAnalysis>,
  ) {}

  async identify(
    organizationId: string,
    userId: string,
    analysisId?: string,
  ): Promise<any[]> {
    // Get categories with spend data
    const categories = await this.categoryRepo.find({
      where: { organization_id: organizationId },
      order: { spend_amount: 'DESC' },
    });

    const opportunities: any[] = [];

    for (const category of categories) {
      // 1. Supplier Consolidation
      if (category.unique_suppliers > 5 && category.spend_amount > 100000) {
        opportunities.push(this.createConsolidationOpportunity(category, userId));
      }

      // 2. Maverick Spend Control
      if (category.maverick_spend_percentage > 10) {
        opportunities.push(this.createMaverickControlOpportunity(category, userId));
      }

      // 3. Volume Leverage
      if (category.spend_amount > 500000 && category.supplier_count > 1) {
        opportunities.push(this.createVolumeLeverageOpportunity(category, userId));
      }

      // 4. Contract Coverage
      if (category.contract_coverage_percentage < 80) {
        opportunities.push(this.createContractCoverageOpportunity(category, userId));
      }

      // 5. Tail Spend Consolidation
      if (category.tail_spend_percentage > 15) {
        opportunities.push(this.createTailSpendOpportunity(category, userId));
      }

      // 6. Payment Terms Optimization
      opportunities.push(this.createPaymentTermsOpportunity(category, userId));

      // 7. Specification Optimization
      if (category.price_variance > 0.2) {
        opportunities.push(this.createSpecificationOpportunity(category, userId));
      }
    }

    // 8. Cross-category opportunities
    const crossCategory = await this.identifyCrossCategoryOpportunities(organizationId, categories, userId);
    opportunities.push(...crossCategory);

    // Save to database
    for (const opp of opportunities) {
      await this.savingsRepo.save(
        this.savingsRepo.create({
          ...opp,
          organization_id: organizationId,
          created_by: userId,
        }),
      );
    }

    return opportunities;
  }

  private createConsolidationOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.spend_amount * 0.08; // 8% typical consolidation savings
    return {
      category_id: category.id,
      title: `Supplier Consolidation: ${category.category_name}`,
      description: `Category has ${category.unique_suppliers} active suppliers. Consolidating to top 3 strategic suppliers could yield 5-15% savings through volume leverage and reduced management overhead.`,
      type: SavingsOpportunityType.SUPPLIER_CONSOLIDATION,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.MEDIUM,
      estimated_annual_savings: savings,
      estimated_implementation_cost: savings * 0.1,
      roi_percentage: 900,
      payback_period_months: 3,
      confidence_score: 75,
      affected_spend: category.spend_amount,
      affected_suppliers: category.unique_suppliers,
      affected_categories: 1,
      current_state: { supplier_count: category.unique_suppliers, contract_coverage: category.contract_coverage_percentage },
      future_state: { target_supplier_count: 3, expected_coverage: 90 },
      implementation_steps: [
        'Analyze supplier performance and capability matrix',
        'Identify top 3 strategic suppliers based on TCO',
        'Negotiate volume consolidation agreements',
        'Develop transition plan with milestones',
        'Execute phased transition over 12 months',
        'Monitor performance and realize savings',
      ],
      key_assumptions: [
        'Top 3 suppliers can absorb additional volume',
        'Quality and delivery performance maintained',
        'No significant switching costs',
        'Stakeholder buy-in secured',
      ],
      risks: [
        { risk: 'Supplier capacity constraints', likelihood: 'Medium', impact: 'High', mitigation: 'Qualify backup suppliers' },
        { risk: 'Stakeholder resistance to change', likelihood: 'Medium', impact: 'Medium', mitigation: 'Change management program' },
        { risk: 'Service level degradation', likelihood: 'Low', impact: 'High', mitigation: 'SLAs with penalties' },
      ],
      timeline_weeks: 16,
      target_completion_date: new Date(Date.now() + 16 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createMaverickControlOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.maverick_spend_amount * 0.3;
    return {
      category_id: category.id,
      title: `Maverick Spend Control: ${category.category_name}`,
      description: `${category.maverick_spend_percentage.toFixed(1)}% of spend ($${category.maverick_spend_amount.toLocaleString()}) is off-contract. Implementing guided buying and catalog enforcement can recover 20-30% of maverick spend.`,
      type: SavingsOpportunityType.MAVERICK_SPEND_CONTROL,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.LOW,
      estimated_annual_savings: savings,
      estimated_implementation_cost: 25000,
      roi_percentage: (savings / 25000) * 100,
      payback_period_months: 2,
      confidence_score: 85,
      affected_spend: category.maverick_spend_amount,
      affected_suppliers: 0,
      affected_categories: 1,
      current_state: { maverick_percentage: category.maverick_spend_percentage, maverick_amount: category.maverick_spend_amount },
      future_state: { target_maverick_percentage: 3, controlled_amount: category.maverick_spend_amount * 0.7 },
      implementation_steps: [
        'Identify all maverick transactions and root causes',
        'Map maverick spend to existing contracts/catalog',
        'Implement guided buying in e-procurement system',
        'Configure approval workflows for non-catalog items',
        'Communicate policy changes to requestors',
        'Monitor compliance and iterate',
      ],
      key_assumptions: [
        'E-procurement system supports guided buying',
        'Catalog covers 80%+ of common purchases',
        'Requestors will adopt new process',
      ],
      risks: [
        { risk: 'User adoption resistance', likelihood: 'Medium', impact: 'Medium', mitigation: 'Training and communication campaign' },
        { risk: 'Catalog gaps for specialized items', likelihood: 'Low', impact: 'Low', mitigation: 'Exception process with fast approval' },
      ],
      timeline_weeks: 8,
      target_completion_date: new Date(Date.now() + 8 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createVolumeLeverageOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.spend_amount * 0.06;
    return {
      category_id: category.id,
      title: `Volume Leverage: ${category.category_name}`,
      description: `High-spend category ($${category.spend_amount.toLocaleString()}) with ${category.supplier_count} suppliers. Leveraging total organizational volume across business units can achieve 5-10% price improvements.`,
      type: SavingsOpportunityType.VOLUME_LEVERAGE,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.MEDIUM,
      estimated_annual_savings: savings,
      estimated_implementation_cost: savings * 0.15,
      roi_percentage: 567,
      payback_period_months: 6,
      confidence_score: 70,
      affected_spend: category.spend_amount,
      affected_suppliers: category.supplier_count,
      affected_categories: 1,
      implementation_steps: [
        'Aggregate demand across all business units',
        'Define consolidated requirements and specifications',
        'Run competitive tender for consolidated volume',
        'Negotiate enterprise-wide pricing agreements',
        'Implement unified contracts across organization',
        'Track compliance and savings realization',
      ],
      timeline_weeks: 20,
      target_completion_date: new Date(Date.now() + 20 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createContractCoverageOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const uncoveredSpend = category.spend_amount * (1 - category.contract_coverage_percentage / 100);
    const savings = uncoveredSpend * 0.12;
    return {
      category_id: category.id,
      title: `Contract Coverage Improvement: ${category.category_name}`,
      description: `Only ${category.contract_coverage_percentage.toFixed(1)}% of spend is under contract. Bringing uncovered spend under negotiated agreements can reduce prices by 10-15% and improve compliance.`,
      type: SavingsOpportunityType.CONTRACT_RENEGOTIATION,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.HIGH,
      estimated_annual_savings: savings,
      estimated_implementation_cost: savings * 0.2,
      roi_percentage: 400,
      payback_period_months: 9,
      confidence_score: 65,
      affected_spend: uncoveredSpend,
      affected_suppliers: category.supplier_count,
      affected_categories: 1,
      implementation_steps: [
        'Identify all off-contract spend and suppliers',
        'Prioritize by spend value and risk',
        'Develop negotiation strategy per supplier',
        'Execute negotiations with target terms',
        'Implement contract management workflows',
        'Monitor contract compliance',
      ],
      timeline_weeks: 24,
      target_completion_date: new Date(Date.now() + 24 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createTailSpendOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.tail_spend_amount * 0.15;
    return {
      category_id: category.id,
      title: `Tail Spend Consolidation: ${category.category_name}`,
      description: `Tail spend represents ${category.tail_spend_percentage.toFixed(1)}% of transactions ($${category.tail_spend_amount.toLocaleString()}) across many low-value suppliers. Consolidation to preferred vendors can reduce transaction costs and improve pricing.`,
      type: SavingsOpportunityType.TAIL_SPEND_CONSOLIDATION,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.LOW,
      estimated_annual_savings: savings,
      estimated_implementation_cost: 15000,
      roi_percentage: (savings / 15000) * 100,
      payback_period_months: 2,
      confidence_score: 80,
      affected_spend: category.tail_spend_amount,
      affected_suppliers: Math.floor(category.unique_suppliers * 0.8),
      affected_categories: 1,
      implementation_steps: [
        'Analyze tail spend transaction patterns',
        'Identify top 20% of tail suppliers by spend',
        'Negotiate master agreements with preferred tail suppliers',
        'Implement catalog/p-card for remaining tail items',
        'Decommission inactive tail suppliers',
        'Monitor tail spend reduction',
      ],
      timeline_weeks: 8,
      target_completion_date: new Date(Date.now() + 8 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createPaymentTermsOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.spend_amount * 0.015; // 1.5% from extended terms
    return {
      category_id: category.id,
      title: `Payment Terms Optimization: ${category.category_name}`,
      description: `Extending payment terms from current average to 60-90 days can improve cash flow and generate implicit savings through working capital optimization.`,
      type: SavingsOpportunityType.PAYMENT_TERMS_OPTIMIZATION,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.LOW,
      estimated_annual_savings: savings,
      estimated_implementation_cost: 5000,
      roi_percentage: (savings / 5000) * 100,
      payback_period_months: 1,
      confidence_score: 75,
      affected_spend: category.spend_amount,
      affected_suppliers: category.supplier_count,
      affected_categories: 1,
      implementation_steps: [
        'Analyze current payment terms by supplier',
        'Benchmark against industry standards',
        'Segment suppliers by strategic importance',
        'Negotiate extended terms with non-strategic suppliers',
        'Implement dynamic discounting for early payment',
        'Track DPO improvement and cash flow impact',
      ],
      timeline_weeks: 12,
      target_completion_date: new Date(Date.now() + 12 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private createSpecificationOpportunity(category: SpendCategory, userId: string): Partial<SavingsOpportunity> {
    const savings = category.spend_amount * 0.05;
    return {
      category_id: category.id,
      title: `Specification Optimization: ${category.category_name}`,
      description: `Price variance of ${(category.price_variance * 100).toFixed(1)}% indicates over-specification or inconsistent requirements. Standardizing specifications can reduce costs by 3-8% without impacting quality.`,
      type: SavingsOpportunityType.SPECIFICATION_OPTIMIZATION,
      status: SavingsOpportunityStatus.IDENTIFIED,
      complexity: SavingsOpportunityComplexity.MEDIUM,
      estimated_annual_savings: savings,
      estimated_implementation_cost: savings * 0.2,
      roi_percentage: 400,
      payback_period_months: 6,
      confidence_score: 60,
      affected_spend: category.spend_amount,
      affected_suppliers: category.supplier_count,
      affected_categories: 1,
      implementation_steps: [
        'Analyze specification differences across purchases',
        'Engage engineering to define minimum viable specs',
        'Develop standardized specification sheets',
        'Qualify suppliers against standardized specs',
        'Negotiate pricing based on optimized specs',
        'Implement spec change management process',
      ],
      timeline_weeks: 16,
      target_completion_date: new Date(Date.now() + 16 * 7 * 24 * 60 * 60 * 1000),
    };
  }

  private async identifyCrossCategoryOpportunities(
    organizationId: string,
    categories: SpendCategory[],
    userId: string,
  ): Promise<Partial<SavingsOpportunity>[]> {
    const opportunities: Partial<SavingsOpportunity>[] = [];

    // Bundle categories with common suppliers
    const supplierCategoryMap = new Map<string, SpendCategory[]>();
    for (const cat of categories) {
      // Would need supplier-category mapping
    }

    // Demand management across categories
    const totalSpend = categories.reduce((sum, c) => sum + c.spend_amount, 0);
    if (totalSpend > 10000000) {
      opportunities.push({
        title: 'Enterprise Demand Management Program',
        description: 'Cross-category demand management to reduce overall consumption and optimize specifications.',
        type: SavingsOpportunityType.DEMAND_MANAGEMENT,
        status: SavingsOpportunityStatus.IDENTIFIED,
        complexity: SavingsOpportunityComplexity.HIGH,
        estimated_annual_savings: totalSpend * 0.03,
        estimated_implementation_cost: 100000,
        confidence_score: 55,
        timeline_weeks: 26,
        implementation_steps: [
          'Establish cross-functional demand council',
          'Analyze consumption patterns across categories',
          'Identify substitution and elimination opportunities',
          'Implement demand governance process',
          'Track demand reduction and savings',
        ],
      });
    }

    return opportunities;
  }
}