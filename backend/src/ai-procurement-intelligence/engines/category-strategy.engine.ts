import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SpendCategory } from '../entities/spend-category.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';

import {
  CategoryStrategy,
  CategoryStrategyStatus,
  CategoryStrategyApproach,
  CategoryMaturity,
} from '../entities';

@Injectable()
export class CategoryStrategyEngine {
  private readonly logger = new Logger(CategoryStrategyEngine.name);

  constructor(
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
  ) {}

  async create(
    organizationId: string,
    userId: string,
    data: Partial<CategoryStrategy>,
  ): Promise<CategoryStrategy> {
    const category = await this.categoryRepo.findOne({
      where: { id: data.category_id, organization_id: organizationId },
    });

    if (!category) throw new Error('Category not found');

    // Determine Kraljic quadrant and approach
    const kraljic = this.determineKraljicQuadrant(category);
    const approach = this.determineApproach(kraljic);
    const maturity = await this.assessMaturity(organizationId, category.id);

    const strategy = new CategoryStrategy();
    strategy.organization_id = organizationId;
    strategy.category_id = category.id;
    strategy.name = data.name || `${category.category_name} Strategy`;
    strategy.description = data.description || `Strategic approach for ${category.category_name} category`;
    strategy.status = CategoryStrategyStatus.DRAFT;
    strategy.approach = approach;
    strategy.maturity_level = maturity;
    strategy.target_maturity = data.target_maturity || CategoryMaturity.MANAGED;
    strategy.annual_spend = category.spend_amount;
    strategy.supplier_count = category.supplier_count;
    strategy.contract_coverage = category.contract_coverage_percentage;
    strategy.savings_target = category.savings_potential || category.spend_amount * 0.1;
    
    // Market analysis
    const market = await this.analyzeMarket(category);
    strategy.market_attractiveness = market.attractiveness;
    strategy.competitive_intensity = market.competitiveIntensity;
    strategy.supplier_power = market.supplierPower;
    strategy.buyer_power = market.buyerPower;
    strategy.substitution_threat = market.substitutionThreat;
    strategy.new_entrant_threat = market.newEntrantThreat;

    // Objectives
    strategy.key_objectives = this.generateObjectives(approach, kraljic);
    strategy.strategic_initiatives = this.generateInitiatives(approach, category);
    strategy.sourcing_strategy = this.generateSourcingStrategy(approach, category);
    strategy.supplier_management_strategy = this.generateSupplierMgmtStrategy(approach, category);
    strategy.contract_strategy = this.generateContractStrategy(approach, category);
    strategy.risk_management_strategy = this.generateRiskStrategy(approach, category);
    strategy.performance_targets = this.generateKPIs(approach, category);
    strategy.kpis = this.generateKPIDefinitions(approach);

    strategy.timeline = this.generateTimeline(approach);
    strategy.budget = category.spend_amount * 0.02; // 2% of spend
    strategy.resource_requirements = this.generateResourceRequirements(approach);
    strategy.governance_model = this.generateGovernanceModel(approach);
    strategy.next_review_date = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    strategy.created_by = userId;

    return strategy;
  }

  private determineKraljicQuadrant(category: SpendCategory): string {
    const spend = category.spend_amount || 0;
    const supplierCount = category.unique_suppliers || category.supplier_count || 0;
    const risk = category.risk_score || 50;

    // High spend, low supplier count, high risk = Strategic
    // High spend, high supplier count, low risk = Leverage
    // Low spend, low supplier count, high risk = Bottleneck
    // Low spend, high supplier count, low risk = Routine

    const isHighSpend = spend > 1000000;
    const isHighRisk = risk > 60 || supplierCount < 3;
    const isHighSupplyRisk = supplierCount < 5;

    if (isHighSpend && isHighSupplyRisk) return 'STRATEGIC';
    if (isHighSpend && !isHighSupplyRisk) return 'LEVERAGE';
    if (!isHighSpend && isHighSupplyRisk) return 'BOTTLENECK';
    return 'ROUTINE';
  }

  private determineApproach(kraljic: string): CategoryStrategyApproach {
    const approaches: Record<string, CategoryStrategyApproach> = {
      STRATEGIC: CategoryStrategyApproach.STRATEGIC,
      LEVERAGE: CategoryStrategyApproach.LEVERAGE,
      BOTTLENECK: CategoryStrategyApproach.BOTTLENECK,
      ROUTINE: CategoryStrategyApproach.ROUTINE,
    };
    return approaches[kraljic] || CategoryStrategyApproach.LEVERAGE;
  }

  private async assessMaturity(organizationId: string, categoryId: string): Promise<CategoryMaturity> {
    // Check existing strategy maturity
    // For now, return based on contract coverage and process maturity
    return CategoryMaturity.DEFINED;
  }

  private async analyzeMarket(category: SpendCategory): Promise<any> {
    // Market attractiveness (0-100)
    const spend = category.spend_amount || 0;
    const supplierCount = category.supplier_count || 0;
    const growth = 5; // Would come from market data
    
    let attractiveness = 50;
    if (spend > 5000000) attractiveness += 20;
    if (supplierCount > 10) attractiveness += 15;
    if (growth > 10) attractiveness += 15;
    
    // Porter's Five Forces simplified
    const supplierPower = supplierCount < 5 ? 80 : supplierCount < 10 ? 60 : 40;
    const buyerPower = spend > 1000000 ? 70 : 50;
    const competitiveIntensity = supplierCount > 10 ? 70 : supplierCount > 5 ? 50 : 30;
    const substitutionThreat = 40; // Would need category-specific data
    const newEntrantThreat = 30;

    return {
      attractiveness: Math.min(100, attractiveness),
      competitiveIntensity,
      supplierPower,
      buyerPower,
      substitutionThreat,
      newEntrantThreat,
    };
  }

  private generateObjectives(approach: CategoryStrategyApproach, kraljic: string): any[] {
    const objectivesMap: Record<CategoryStrategyApproach, any[]> = {
      [CategoryStrategyApproach.LEVERAGE]: [
        { objective: 'Maximize volume consolidation', target: 'Reduce supplier count by 40%', timeline: '12 months' },
        { objective: 'Achieve best-in-class pricing', target: '10-15% cost reduction', timeline: '18 months' },
        { objective: 'Standardize specifications', target: '80% standardized specs', timeline: '6 months' },
        { objective: 'Implement competitive bidding', target: '100% tenders for renewals', timeline: '3 months' },
      ],
      [CategoryStrategyApproach.STRATEGIC]: [
        { objective: 'Develop strategic partnerships', target: '3-5 strategic suppliers', timeline: '24 months' },
        { objective: 'Secure supply continuity', target: 'Multi-source critical items', timeline: '12 months' },
        { objective: 'Drive joint innovation', target: '2 innovation projects/year', timeline: '18 months' },
        { objective: 'Align long-term roadmaps', target: '3-year supplier roadmaps', timeline: '12 months' },
      ],
      [CategoryStrategyApproach.BOTTLENECK]: [
        { objective: 'Reduce supply risk', target: 'Qualify 2 backup suppliers', timeline: '6 months' },
        { objective: 'Increase inventory buffers', target: 'Safety stock for critical items', timeline: '3 months' },
        { objective: 'Explore substitution', target: 'Identify alternative materials', timeline: '18 months' },
        { objective: 'Strengthen supplier relationships', target: 'Preferred customer status', timeline: '12 months' },
      ],
      [CategoryStrategyApproach.ROUTINE]: [
        { objective: 'Automate procurement', target: '80% touchless orders', timeline: '12 months' },
        { objective: 'Consolidate tail spend', target: 'Single supplier for 80% of tail', timeline: '6 months' },
        { objective: 'Implement catalog buying', target: '100% catalog coverage', timeline: '6 months' },
        { objective: 'Reduce transaction costs', target: '50% reduction in PO processing', timeline: '9 months' },
      ],
      [CategoryStrategyApproach.CONSOLIDATE]: [
        { objective: 'Consolidate supplier base', target: 'Reduce by 50%', timeline: '12 months' },
        { objective: 'Leverage combined volume', target: '15% price improvement', timeline: '12 months' },
      ],
      [CategoryStrategyApproach.DIVERSIFY]: [
        { objective: 'Diversify supply base', target: 'Add 3+ qualified suppliers', timeline: '12 months' },
        { objective: 'Reduce single-source dependency', target: 'Zero critical single-source', timeline: '18 months' },
      ],
      [CategoryStrategyApproach.INSOURCE]: [
        { objective: 'Evaluate make vs buy', target: 'Business case for insourcing', timeline: '6 months' },
      ],
      [CategoryStrategyApproach.OUTSOURCE]: [
        { objective: 'Outsource non-core', target: 'Transition plan', timeline: '12 months' },
      ],
      [CategoryStrategyApproach.PARTNER]: [
        { objective: 'Establish strategic partnership', target: 'Joint value creation', timeline: '24 months' },
      ],
      [CategoryStrategyApproach.INNOVATE]: [
        { objective: 'Drive category innovation', target: 'New solutions pipeline', timeline: '24 months' },
      ],
    };

    return objectivesMap[approach] || objectivesMap[CategoryStrategyApproach.LEVERAGE];
  }

  private generateInitiatives(approach: CategoryStrategyApproach, category: SpendCategory): any[] {
    const initiatives: any[] = [];
    
    switch (approach) {
      case CategoryStrategyApproach.LEVERAGE:
        initiatives.push(
          { name: 'Volume Consolidation Program', description: 'Consolidate spend across business units', priority: 'high' },
          { name: 'Competitive Tender Process', description: 'Run RFP for consolidated volume', priority: 'high' },
          { name: 'Specification Standardization', description: 'Standardize technical specifications', priority: 'medium' },
        );
        break;
      case CategoryStrategyApproach.STRATEGIC:
        initiatives.push(
          { name: 'Strategic Supplier Development', description: 'Invest in supplier capability building', priority: 'high' },
          { name: 'Joint Innovation Program', description: 'Co-develop next-gen solutions', priority: 'high' },
          { name: 'Long-term Agreement Framework', description: '3-5 year agreements with gain-share', priority: 'medium' },
        );
        break;
      case CategoryStrategyApproach.BOTTLENECK:
        initiatives.push(
          { name: 'Supplier Qualification Program', description: 'Qualify alternative sources', priority: 'critical' },
          { name: 'Safety Stock Optimization', description: 'Right-size critical inventory', priority: 'high' },
          { name: 'Substitution Feasibility Study', description: 'Technical evaluation of alternatives', priority: 'medium' },
        );
        break;
      case CategoryStrategyApproach.ROUTINE:
        initiatives.push(
          { name: 'Catalog Implementation', description: 'Deploy self-service catalog', priority: 'high' },
          { name: 'Tail Spend Consolidation', description: 'Single-source low-value items', priority: 'high' },
          { name: 'Process Automation', description: 'RPA for PO processing', priority: 'medium' },
        );
        break;
    }
    
    return initiatives;
  }

  private generateSourcingStrategy(approach: CategoryStrategyApproach, category: SpendCategory): Record<string, any> {
    return {
      approach,
      sourcing_model: this.getSourcingModel(approach),
      supplier_count_target: this.getTargetSupplierCount(approach, category),
      contract_length: this.getContractLength(approach),
      evaluation_criteria: this.getEvaluationCriteria(approach),
      tender_frequency: this.getTenderFrequency(approach),
    };
  }

  private getSourcingModel(approach: CategoryStrategyApproach): string {
    const models: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Competitive bidding with volume consolidation',
      [CategoryStrategyApproach.STRATEGIC]: 'Strategic partnership with selected suppliers',
      [CategoryStrategyApproach.BOTTLENECK]: 'Supply assurance with qualified backups',
      [CategoryStrategyApproach.ROUTINE]: 'Automated catalog buying',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Single/single-source with volume leverage',
      [CategoryStrategyApproach.DIVERSIFY]: 'Multi-sourcing with qualification program',
      [CategoryStrategyApproach.INSOURCE]: 'Internal capability assessment',
      [CategoryStrategyApproach.OUTSOURCE]: 'Managed service provider model',
      [CategoryStrategyApproach.PARTNER]: 'Co-investment and joint roadmap',
      [CategoryStrategyApproach.INNOVATE]: 'Innovation partnership model',
    };
    return models[approach];
  }

  private getTargetSupplierCount(approach: CategoryStrategyApproach, category: SpendCategory): number {
    const current = category.supplier_count || 10;
    switch (approach) {
      case CategoryStrategyApproach.LEVERAGE: return Math.max(3, Math.floor(current * 0.3));
      case CategoryStrategyApproach.STRATEGIC: return 3;
      case CategoryStrategyApproach.BOTTLENECK: return Math.max(3, current + 2);
      case CategoryStrategyApproach.ROUTINE: return 1;
      default: return current;
    }
  }

  private getContractLength(approach: CategoryStrategyApproach): string {
    const lengths: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: '2-3 years',
      [CategoryStrategyApproach.STRATEGIC]: '3-5 years',
      [CategoryStrategyApproach.BOTTLENECK]: '1-2 years with options',
      [CategoryStrategyApproach.ROUTINE]: '1 year / evergreen',
      [CategoryStrategyApproach.CONSOLIDATE]: '3-5 years',
      [CategoryStrategyApproach.DIVERSIFY]: '2-3 years',
      [CategoryStrategyApproach.INSOURCE]: 'N/A',
      [CategoryStrategyApproach.OUTSOURCE]: '3-5 years',
      [CategoryStrategyApproach.PARTNER]: '5+ years',
      [CategoryStrategyApproach.INNOVATE]: '3-5 years',
    };
    return lengths[approach];
  }

  private getEvaluationCriteria(approach: CategoryStrategyApproach): any[] {
    const base = [
      { criterion: 'Total Cost of Ownership', weight: 0.30 },
      { criterion: 'Quality & Reliability', weight: 0.25 },
      { criterion: 'Service Level', weight: 0.20 },
      { criterion: 'Innovation Capability', weight: 0.15 },
      { criterion: 'Sustainability', weight: 0.10 },
    ];

    switch (approach) {
      case CategoryStrategyApproach.LEVERAGE:
        base[0].weight = 0.40; base[1].weight = 0.25; base[2].weight = 0.20; base[3].weight = 0.10; base[4].weight = 0.05;
        break;
      case CategoryStrategyApproach.STRATEGIC:
        base[0].weight = 0.20; base[1].weight = 0.25; base[2].weight = 0.20; base[3].weight = 0.20; base[4].weight = 0.15;
        break;
      case CategoryStrategyApproach.BOTTLENECK:
        base[0].weight = 0.15; base[1].weight = 0.30; base[2].weight = 0.30; base[3].weight = 0.15; base[4].weight = 0.10;
        break;
      case CategoryStrategyApproach.ROUTINE:
        base[0].weight = 0.35; base[1].weight = 0.25; base[2].weight = 0.25; base[3].weight = 0.10; base[4].weight = 0.05;
        break;
    }
    return base;
  }

  private getTenderFrequency(approach: CategoryStrategyApproach): string {
    const freq: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Every 2-3 years',
      [CategoryStrategyApproach.STRATEGIC]: 'Every 3-5 years (strategic review annually)',
      [CategoryStrategyApproach.BOTTLENECK]: 'As needed for backup qualification',
      [CategoryStrategyApproach.ROUTINE]: 'Annual catalog refresh',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Every 3-5 years',
      [CategoryStrategyApproach.DIVERSIFY]: 'Every 2-3 years',
      [CategoryStrategyApproach.INSOURCE]: 'N/A',
      [CategoryStrategyApproach.OUTSOURCE]: 'Every 3-5 years',
      [CategoryStrategyApproach.PARTNER]: 'Continuous / annual review',
      [CategoryStrategyApproach.INNOVATE]: 'Continuous / project-based',
    };
    return freq[approach];
  }

  private generateSupplierMgmtStrategy(approach: CategoryStrategyApproach, category: SpendCategory): Record<string, any> {
    return {
      segmentation: this.getSegmentation(approach),
      performance_management: this.getPerformanceMgmt(approach),
      relationship_model: this.getRelationshipModel(approach),
      development_program: this.getDevelopmentProgram(approach),
    };
  }

  private getSegmentation(approach: CategoryStrategyApproach): any[] {
    switch (approach) {
      case CategoryStrategyApproach.LEVERAGE:
        return [{ tier: 'Primary', count: 3, share: '80%' }, { tier: 'Secondary', count: 5, share: '20%' }];
      case CategoryStrategyApproach.STRATEGIC:
        return [{ tier: 'Strategic Partner', count: 3, share: '90%' }, { tier: 'Backup', count: 2, share: '10%' }];
      case CategoryStrategyApproach.BOTTLENECK:
        return [{ tier: 'Primary', count: 1, share: '70%' }, { tier: 'Qualified Backup', count: 2, share: '30%' }];
      case CategoryStrategyApproach.ROUTINE:
        return [{ tier: 'Catalog Supplier', count: 1, share: '100%' }];
      default:
        return [];
    }
  }

  private getPerformanceMgmt(approach: CategoryStrategyApproach): string {
    const mgmt: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Quarterly business reviews, annual benchmarking',
      [CategoryStrategyApproach.STRATEGIC]: 'Monthly strategic reviews, joint planning, innovation tracking',
      [CategoryStrategyApproach.BOTTLENECK]: 'Weekly delivery tracking, monthly risk reviews',
      [CategoryStrategyApproach.ROUTINE]: 'Automated KPI tracking, exception-based reviews',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Quarterly reviews, annual renegotiation',
      [CategoryStrategyApproach.DIVERSIFY]: 'Semi-annual reviews, capability assessments',
      [CategoryStrategyApproach.INSOURCE]: 'Internal KPI tracking',
      [CategoryStrategyApproach.OUTSOURCE]: 'SLAs with monthly governance',
      [CategoryStrategyApproach.PARTNER]: 'Quarterly joint business planning',
      [CategoryStrategyApproach.INNOVATE]: 'Project-based milestones, innovation metrics',
    };
    return mgmt[approach];
  }

  private getRelationshipModel(approach: CategoryStrategyApproach): string {
    const models: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Arm\'s length, competitive',
      [CategoryStrategyApproach.STRATEGIC]: 'Collaborative, value-sharing partnership',
      [CategoryStrategyApproach.BOTTLENECK]: 'Supportive, capacity reservation',
      [CategoryStrategyApproach.ROUTINE]: 'Transactional, automated',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Preferred partner, volume commitment',
      [CategoryStrategyApproach.DIVERSIFY]: 'Competitive but qualified',
      [CategoryStrategyApproach.INSOURCE]: 'Internal transfer pricing',
      [CategoryStrategyApproach.OUTSOURCE]: 'Managed service, outcome-based',
      [CategoryStrategyApproach.PARTNER]: 'Strategic alliance, co-investment',
      [CategoryStrategyApproach.INNOVATE]: 'Innovation partnership, IP sharing',
    };
    return models[approach];
  }

  private getDevelopmentProgram(approach: CategoryStrategyApproach): string {
    const programs: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Supplier capability building for cost/quality',
      [CategoryStrategyApproach.STRATEGIC]: 'Joint R&D, technology roadmap alignment, executive sponsorship',
      [CategoryStrategyApproach.BOTTLENECK]: 'Capacity investment support, quality system development',
      [CategoryStrategyApproach.ROUTINE]: 'Catalog onboarding, process integration',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Scale-up support, standardization',
      [CategoryStrategyApproach.DIVERSIFY]: 'Qualification acceleration, capability gap closure',
      [CategoryStrategyApproach.INSOURCE]: 'Internal capability development',
      [CategoryStrategyApproach.OUTSOURCE]: 'Provider capability certification',
      [CategoryStrategyApproach.PARTNER]: 'Joint investment, shared facilities',
      [CategoryStrategyApproach.INNOVATE]: 'Innovation labs, co-development funding',
    };
    return programs[approach];
  }

  private generateContractStrategy(approach: CategoryStrategyApproach, category: SpendCategory): Record<string, any> {
    return {
      contract_type: this.getContractType(approach),
      pricing_model: this.getPricingModel(approach),
      key_terms: this.getKeyTerms(approach),
      risk_allocation: this.getRiskAllocation(approach),
      governance: this.getContractGovernance(approach),
    };
  }

  private getContractType(approach: CategoryStrategyApproach): string {
    const types: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Framework agreement with call-offs',
      [CategoryStrategyApproach.STRATEGIC]: 'Strategic partnership agreement',
      [CategoryStrategyApproach.BOTTLENECK]: 'Supply assurance agreement',
      [CategoryStrategyApproach.ROUTINE]: 'Catalog/master purchase agreement',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Volume commitment agreement',
      [CategoryStrategyApproach.DIVERSIFY]: 'Multi-supplier framework',
      [CategoryStrategyApproach.INSOURCE]: 'Internal service agreement',
      [CategoryStrategyApproach.OUTSOURCE]: 'Managed services agreement',
      [CategoryStrategyApproach.PARTNER]: 'Strategic alliance agreement',
      [CategoryStrategyApproach.INNOVATE]: 'Co-development agreement',
    };
    return types[approach];
  }

  private getPricingModel(approach: CategoryStrategyApproach): string {
    const models: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Volume-tiered with annual benchmarking',
      [CategoryStrategyApproach.STRATEGIC]: 'Cost-plus with gain-share, innovation incentives',
      [CategoryStrategyApproach.BOTTLENECK]: 'Fixed with capacity reservation fee',
      [CategoryStrategyApproach.ROUTINE]: 'Catalog pricing with annual adjustment',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Volume-tiered, most-favored-nation',
      [CategoryStrategyApproach.DIVERSIFY]: 'Competitive with price matching',
      [CategoryStrategyApproach.INSOURCE]: 'Transfer pricing',
      [CategoryStrategyApproach.OUTSOURCE]: 'Outcome-based, fixed + variable',
      [CategoryStrategyApproach.PARTNER]: 'Cost-plus with shared savings',
      [CategoryStrategyApproach.INNOVATE]: 'Milestone-based + royalty/revenue share',
    };
    return models[approach];
  }

  private getKeyTerms(approach: CategoryStrategyApproach): string[] {
    const terms: Record<CategoryStrategyApproach, string[]> = {
      [CategoryStrategyApproach.LEVERAGE]: ['Volume discounts', 'Annual benchmarking', 'Most favored nation', 'Continuous improvement'],
      [CategoryStrategyApproach.STRATEGIC]: ['Joint roadmap', 'Innovation clauses', 'Gain-share', 'Executive governance', 'Long-term commitment'],
      [CategoryStrategyApproach.BOTTLENECK]: ['Capacity reservation', 'Priority allocation', 'Quality escalation', 'Business continuity'],
      [CategoryStrategyApproach.ROUTINE]: ['Catalog pricing', 'Auto-renewal', 'Self-service ordering', 'Standard terms'],
      [CategoryStrategyApproach.CONSOLIDATE]: ['Volume commitments', 'Consolidation rebates', 'Standardization', 'Transition protection'],
      [CategoryStrategyApproach.DIVERSIFY]: ['Qualification requirements', 'Capacity guarantees', 'Price parity', 'Switching provisions'],
      [CategoryStrategyApproach.INSOURCE]: ['Transfer pricing', 'Capacity allocation', 'Quality standards'],
      [CategoryStrategyApproach.OUTSOURCE]: ['SLAs', 'Performance incentives', 'Transition clauses', 'Exit management'],
      [CategoryStrategyApproach.PARTNER]: ['Joint investment', 'IP ownership', 'Governance board', 'Dispute resolution'],
      [CategoryStrategyApproach.INNOVATE]: ['IP ownership', 'Milestone payments', 'Commercialization rights', 'Exclusivity options'],
    };
    return terms[approach] || [];
  }

  private getRiskAllocation(approach: CategoryStrategyApproach): Record<string, string> {
    return {
      supply_disruption: approach === CategoryStrategyApproach.BOTTLENECK ? 'Supplier' : 'Shared',
      price_volatility: approach === CategoryStrategyApproach.LEVERAGE ? 'Supplier' : 'Buyer',
      quality_failure: 'Supplier',
      regulatory_change: 'Shared',
      demand_volatility: 'Buyer',
    };
  }

  private getContractGovernance(approach: CategoryStrategyApproach): string {
    const gov: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Quarterly business reviews',
      [CategoryStrategyApproach.STRATEGIC]: 'Monthly steering committee, annual strategic review',
      [CategoryStrategyApproach.BOTTLENECK]: 'Weekly ops, monthly risk review',
      [CategoryStrategyApproach.ROUTINE]: 'Automated dashboard, exception reviews',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Quarterly reviews, annual negotiation',
      [CategoryStrategyApproach.DIVERSIFY]: 'Semi-annual reviews',
      [CategoryStrategyApproach.INSOURCE]: 'Internal governance',
      [CategoryStrategyApproach.OUTSOURCE]: 'Monthly SLA reviews, quarterly business reviews',
      [CategoryStrategyApproach.PARTNER]: 'Quarterly joint business planning',
      [CategoryStrategyApproach.INNOVATE]: 'Project steering committee, milestone gates',
    };
    return gov[approach];
  }

  private generateRiskStrategy(approach: CategoryStrategyApproach, category: SpendCategory): Record<string, any> {
    return {
      key_risks: this.identifyKeyRisks(approach, category),
      mitigation_strategies: this.getMitigationStrategies(approach),
      monitoring: this.getRiskMonitoring(approach),
    };
  }

  private identifyKeyRisks(approach: CategoryStrategyApproach, category: SpendCategory): any[] {
    const risks = [];
    
    if (category.supplier_count < 3) {
      risks.push({ risk: 'Single source dependency', likelihood: 'High', impact: 'Critical' });
    }
    if (category.maverick_spend_percentage > 15) {
      risks.push({ risk: 'Maverick spend', likelihood: 'High', impact: 'Medium' });
    }
    if (category.contract_coverage_percentage < 70) {
      risks.push({ risk: 'Contract coverage gaps', likelihood: 'Medium', impact: 'High' });
    }
    if (category.price_variance > 0.3) {
      risks.push({ risk: 'Price volatility', likelihood: 'Medium', impact: 'Medium' });
    }
    
    return risks;
  }

  private getMitigationStrategies(approach: CategoryStrategyApproach): string[] {
    const strategies: Record<CategoryStrategyApproach, string[]> = {
      [CategoryStrategyApproach.LEVERAGE]: ['Multi-year agreements', 'Volume commitments', 'Annual benchmarking'],
      [CategoryStrategyApproach.STRATEGIC]: ['Strategic partnerships', 'Joint innovation', 'Shared risk/reward'],
      [CategoryStrategyApproach.BOTTLENECK]: ['Backup supplier qualification', 'Safety stock', 'Long-term contracts'],
      [CategoryStrategyApproach.ROUTINE]: ['Catalog enforcement', 'Automated compliance', 'Tail consolidation'],
      [CategoryStrategyApproach.CONSOLIDATE]: ['Phased transition', 'Performance guarantees', 'Transition protection'],
      [CategoryStrategyApproach.DIVERSIFY]: ['Qualification program', 'Capacity agreements', 'Regular requalification'],
      [CategoryStrategyApproach.INSOURCE]: ['Capability building', 'Phased transition', 'Knowledge transfer'],
      [CategoryStrategyApproach.OUTSOURCE]: ['SLAs', 'Transition plans', 'Exit clauses'],
      [CategoryStrategyApproach.PARTNER]: ['Joint governance', 'Aligned incentives', 'Continuous alignment'],
      [CategoryStrategyApproach.INNOVATE]: ['IP agreements', 'Milestone gates', 'Commercialization terms'],
    };
    return strategies[approach] || [];
  }

  private getRiskMonitoring(approach: CategoryStrategyApproach): string {
    const monitoring: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Quarterly scorecard, annual market scan',
      [CategoryStrategyApproach.STRATEGIC]: 'Monthly dashboard, quarterly deep-dive, annual strategic review',
      [CategoryStrategyApproach.BOTTLENECK]: 'Weekly supply tracking, monthly risk assessment',
      [CategoryStrategyApproach.ROUTINE]: 'Automated alerts, monthly exception report',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Monthly transition tracking, quarterly reviews',
      [CategoryStrategyApproach.DIVERSIFY]: 'Quarterly capability assessment, annual requalification',
      [CategoryStrategyApproach.INSOURCE]: 'Monthly progress tracking',
      [CategoryStrategyApproach.OUTSOURCE]: 'Real-time SLA monitoring, monthly governance',
      [CategoryStrategyApproach.PARTNER]: 'Continuous alignment, quarterly JBP',
      [CategoryStrategyApproach.INNOVATE]: 'Project milestones, innovation pipeline reviews',
    };
    return monitoring[approach];
  }

  private generateKPIs(approach: CategoryStrategyApproach, category: SpendCategory): Record<string, any> {
    return {
      cost_savings: { target: category.savings_potential || category.spend_amount * 0.1, unit: 'currency' },
      contract_coverage: { target: 90, unit: 'percentage' },
      supplier_count: { target: this.getTargetSupplierCount(approach, category), unit: 'count' },
      maverick_spend: { target: 5, unit: 'percentage' },
      on_time_delivery: { target: 98, unit: 'percentage' },
      quality_ppm: { target: 100, unit: 'ppm' },
      innovation_projects: { target: approach === CategoryStrategyApproach.STRATEGIC ? 3 : 1, unit: 'count' },
      sustainability_score: { target: 70, unit: 'score' },
    };
  }

  private generateKPIDefinitions(approach: CategoryStrategyApproach): any[] {
    return [
      { kpi: 'Total Cost Savings', definition: 'Year-over-year reduction in total category spend', frequency: 'Quarterly' },
      { kpi: 'Contract Coverage', definition: 'Percentage of spend under active contracts', frequency: 'Monthly' },
      { kpi: 'Supplier Consolidation', definition: 'Reduction in active supplier count', frequency: 'Quarterly' },
      { kpi: 'Maverick Spend Rate', definition: 'Off-contract spend as % of total', frequency: 'Monthly' },
      { kpi: 'On-Time Delivery', definition: 'Supplier OTIF performance', frequency: 'Monthly' },
      { kpi: 'Quality Performance', definition: 'Defect rate (PPM)', frequency: 'Monthly' },
      { kpi: 'Innovation Index', definition: 'Number of joint innovation projects', frequency: 'Annually' },
      { kpi: 'Sustainability Score', definition: 'Weighted ESG score of supplier base', frequency: 'Quarterly' },
    ];
  }

  private generateTimeline(approach: CategoryStrategyApproach): Record<string, any> {
    return {
      phase_1: { name: 'Assessment & Planning', duration: '0-3 months', activities: ['Current state analysis', 'Market research', 'Stakeholder alignment'] },
      phase_2: { name: 'Strategy Development', duration: '3-6 months', activities: ['Approach selection', 'Target setting', 'Roadmap creation'] },
      phase_3: { name: 'Execution', duration: '6-18 months', activities: ['Supplier engagement', 'Negotiations', 'Transitions'] },
      phase_4: { name: 'Optimization', duration: '18-24 months', activities: ['Performance tracking', 'Continuous improvement', 'Benefits realization'] },
    };
  }

  private generateResourceRequirements(approach: CategoryStrategyApproach): Record<string, any> {
    return {
      procurement_fte: approach === CategoryStrategyApproach.STRATEGIC ? 2 : 1,
      quality_fte: 0.5,
      legal_fte: 0.25,
      finance_fte: 0.25,
      engineering_fte: approach === CategoryStrategyApproach.STRATEGIC ? 1 : 0.5,
      budget_percentage: 0.02,
      tools: ['Spend analytics', 'Supplier portal', 'Contract management', 'Risk monitoring'],
    };
  }

  private generateGovernanceModel(approach: CategoryStrategyApproach): Record<string, any> {
    return {
      steering_committee: approach === CategoryStrategyApproach.STRATEGIC,
      category_council: true,
      executive_sponsor: approach === CategoryStrategyApproach.STRATEGIC || approach === CategoryStrategyApproach.LEVERAGE,
      review_cadence: this.getReviewCadence(approach),
      escalation_path: ['Category Manager', 'Procurement Director', 'CPO', 'CEO'],
      decision_rights: {
        strategy_approval: 'CPO',
        supplier_selection: 'Category Manager + Quality',
        contract_terms: 'Legal + Procurement',
        budget_allocation: 'Finance + Procurement',
      },
    };
  }

  private getReviewCadence(approach: CategoryStrategyApproach): string {
    const cadence: Record<CategoryStrategyApproach, string> = {
      [CategoryStrategyApproach.LEVERAGE]: 'Quarterly',
      [CategoryStrategyApproach.STRATEGIC]: 'Monthly',
      [CategoryStrategyApproach.BOTTLENECK]: 'Monthly',
      [CategoryStrategyApproach.ROUTINE]: 'Quarterly',
      [CategoryStrategyApproach.CONSOLIDATE]: 'Quarterly',
      [CategoryStrategyApproach.DIVERSIFY]: 'Semi-annually',
      [CategoryStrategyApproach.INSOURCE]: 'Monthly',
      [CategoryStrategyApproach.OUTSOURCE]: 'Monthly',
      [CategoryStrategyApproach.PARTNER]: 'Quarterly',
      [CategoryStrategyApproach.INNOVATE]: 'Project-based',
    };
    return cadence[approach];
  }
}