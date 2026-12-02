import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { SpendCategory } from '../entities/spend-category.entity';
import { PriceOptimization } from '../entities/price-optimization.entity';
import { SupplierRiskScore } from '../entities/supplier-risk-score.entity';

import {
  NegotiationStrategy,
  NegotiationPhase,
  NegotiationStatus,
  NegotiationApproach,
} from '../entities';

@Injectable()
export class NegotiationAdvisorEngine {
  private readonly logger = new Logger(NegotiationAdvisorEngine.name);

  constructor(
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(SpendCategory)
    private readonly categoryRepo: Repository<SpendCategory>,
    @InjectRepository(PriceOptimization)
    private readonly priceOptRepo: Repository<PriceOptimization>,
    @InjectRepository(SupplierRiskScore)
    private readonly riskScoreRepo: Repository<SupplierRiskScore>,
    @InjectRepository(NegotiationStrategy)
    private readonly negotiationRepo: Repository<NegotiationStrategy>,
  ) {}

  async createStrategy(
    organizationId: string,
    userId: string,
    data: Partial<NegotiationStrategy>,
  ): Promise<NegotiationStrategy> {
    const supplier = await this.supplierRepo.findOne({
      where: { id: data.supplier_id, organization_id: organizationId },
    });

    if (!supplier) throw new Error('Supplier not found');

    const category = data.category_id ? await this.categoryRepo.findOne({
      where: { id: data.category_id, organization_id: organizationId },
    }) : null;

    // Get price optimizations for context
    const priceOpts = await this.priceOptRepo.find({
      where: { supplier_id: supplier.id, organization_id: organizationId },
    });

    // Get risk score
    const riskScore = await this.riskScoreRepo.findOne({
      where: { supplier_id: supplier.id, organization_id: organizationId },
      order: { calculated_at: 'DESC' },
    });

    // Determine negotiation approach
    const approach = this.determineApproach(supplier, riskScore, category);

    // Build strategy
    const strategy = this.negotiationRepo.create({
      ...data,
      organization_id: organizationId,
      supplier_id: supplier.id,
      status: NegotiationStatus.PLANNED,
      phase: NegotiationPhase.PREPARATION,
      approach,
      objectives: this.generateObjectives(approach, supplier, category, priceOpts),
      target_outcomes: this.generateTargetOutcomes(approach, priceOpts, category),
      walkaway_position: this.calculateWalkawayPosition(priceOpts, category),
      batna: this.calculateBATNA(supplier, category, organizationId),
      watna: this.calculateWATNA(supplier, category),
      zopa: this.calculateZOPA(priceOpts, supplier),
      key_issues: this.identifyKeyIssues(approach, supplier, category, priceOpts, riskScore),
      tradeables: this.generateTradeables(approach, supplier, category),
      concessions: this.planConcessions(approach, priceOpts),
      negotiation_team: this.recommendTeam(approach, category),
      supplier_team: this.predictSupplierTeam(supplier),
      supplier_interests: this.inferSupplierInterests(supplier, riskScore),
      supplier_constraints: this.inferSupplierConstraints(supplier, riskScore),
      supplier_priorities: this.inferSupplierPriorities(supplier, approach),
      power_analysis: this.analyzePower(organizationId, supplier, category),
      tactics: this.recommendTactics(approach, supplier, riskScore),
      counter_tactics: this.anticipateCounterTactics(approach, supplier),
      question_strategy: this.generateQuestionStrategy(approach, supplier),
      opening_position: this.calculateOpeningPosition(priceOpts, approach),
      target_position: this.calculateTargetPosition(priceOpts, approach),
      current_position: {},
      estimated_value: this.estimateNegotiationValue(priceOpts, category),
      lead_negotiator: userId,
      created_by: userId,
    });

    return this.negotiationRepo.save(strategy);
  }

  private determineApproach(
    supplier: SupplierProfile,
    riskScore: SupplierRiskScore | null,
    category: SpendCategory | null,
  ): NegotiationApproach {
    // Collaborative for strategic suppliers
    if ((supplier as any).is_strategic || supplier.is_preferred || (riskScore && riskScore.overall_risk_level === 'low' && riskScore.overall_score < 30)) {
      return NegotiationApproach.COLLABORATIVE;
    }

    // Principled for high-value, complex negotiations
    if (category && category.spend_amount > 1000000) {
      return NegotiationApproach.PRINCIPLED;
    }

    // Competitive for leverage categories
    if (category && category.supplier_count > 5) {
      return NegotiationApproach.COMPETITIVE;
    }

    // Compromise for bottleneck situations
    if (category && category.unique_suppliers && category.unique_suppliers < 3) {
      return NegotiationApproach.COMPROMISE;
    }

    return NegotiationApproach.PRINCIPLED;
  }

  private generateObjectives(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
    category: SpendCategory | null,
    priceOpts: PriceOptimization[],
  ): any[] {
    const objectives = [];

    // Primary objective
    const totalSavings = priceOpts.reduce((sum, o) => sum + Number(o.estimated_annual_savings || 0), 0);
    objectives.push({
      objective: 'Achieve cost savings',
      target: `$${totalSavings.toLocaleString()} annually`,
      priority: 'critical',
      metric: 'annual_savings',
    });

    // Approach-specific objectives
    switch (approach) {
      case NegotiationApproach.COLLABORATIVE:
        objectives.push(
          { objective: 'Strengthen strategic partnership', target: '3-year agreement with joint roadmap', priority: 'high' },
          { objective: 'Enable joint innovation', target: '2 innovation projects/year', priority: 'medium' },
          { objective: 'Improve supply chain visibility', target: 'Real-time data sharing', priority: 'medium' },
        );
        break;
      case NegotiationApproach.COMPETITIVE:
        objectives.push(
          { objective: 'Maximize price reduction', target: '10-15% below current', priority: 'critical' },
          { objective: 'Secure favorable payment terms', target: 'Net 60 with 2/10 discount', priority: 'high' },
          { objective: 'Reduce contract lock-in', target: '1-year with auto-renewal opt-out', priority: 'medium' },
        );
        break;
      case NegotiationApproach.PRINCIPLED:
        objectives.push(
          { objective: 'Fair value-based agreement', target: 'Market-aligned pricing with gain-share', priority: 'critical' },
          { objective: 'Balanced risk allocation', target: 'Mutual liability caps', priority: 'high' },
          { objective: 'Performance-based incentives', target: 'SLA-linked pricing', priority: 'medium' },
        );
        break;
      case NegotiationApproach.COMPROMISE:
        objectives.push(
          { objective: 'Secure supply continuity', target: 'Capacity reservation + backup', priority: 'critical' },
          { objective: 'Moderate price improvement', target: '3-5% reduction', priority: 'high' },
          { objective: 'Flexible contract terms', target: 'Balanced termination rights', priority: 'medium' },
        );
        break;
    }

    return objectives;
  }

  private generateTargetOutcomes(
    approach: NegotiationApproach,
    priceOpts: PriceOptimization[],
    category: SpendCategory | null,
  ): Record<string, any> {
    const totalSavings = priceOpts.reduce((sum, o) => sum + Number(o.estimated_annual_savings || 0), 0);
    
    return {
      primary: {
        price_reduction_pct: priceOpts.length > 0 
          ? priceOpts.reduce((sum, o) => sum + Number(o.price_reduction_percentage || 0), 0) / priceOpts.length
          : 10,
        annual_savings: totalSavings,
        payment_terms: 'Net 45 with 2/10 discount',
        contract_length: approach === NegotiationApproach.COLLABORATIVE ? '3 years' : '2 years',
      },
      secondary: {
        quality_improvement: 'PPM < 100',
        delivery_improvement: 'OTIF > 98%',
        innovation_commitment: approach === NegotiationApproach.COLLABORATIVE ? '2 projects/year' : '0',
        sustainability_targets: 'Carbon reduction 20% over 3 years',
        contract_flexibility: 'Mutual termination with 90-day notice',
      },
      walk_away: {
        min_price_reduction: 3,
        max_contract_length: 3,
        unacceptable_terms: ['Unlimited liability', 'No termination for convenience', 'Exclusive supply without volume commitment'],
      },
    };
  }

  private calculateWalkawayPosition(priceOpts: PriceOptimization[], category: SpendCategory | null): Record<string, any> {
    return {
      min_price_reduction: 3,
      max_price: priceOpts.length > 0 
        ? Math.max(...priceOpts.map(o => Number(o.current_price || 0))) 
        : 0,
      unacceptable_terms: [
        'Unlimited liability exposure',
        'No termination for convenience',
        'Exclusive supply without minimum volume',
        'Price increases without cap',
        'No quality or delivery guarantees',
      ],
      max_contract_years: 3,
      min_payment_terms: 'Net 30',
    };
  }

  private calculateBATNA(supplier: SupplierProfile, category: SpendCategory | null, organization_id: string): Record<string, any> {
    // Best Alternative to Negotiated Agreement
    const hasAlternatives = category && category.unique_suppliers && category.unique_suppliers > 1;
    
    return {
      description: hasAlternatives 
        ? 'Switch to alternative qualified supplier' 
        : 'Develop internal capability or find new source',
      estimated_cost: hasAlternatives ? '5-10% transition cost' : 'High - 12-18 months',
      timeline: hasAlternatives ? '3-6 months' : '12-18 months',
      risk: hasAlternatives ? 'Medium - qualification required' : 'High - supply disruption risk',
      leverage: hasAlternatives ? 'Strong - credible alternative' : 'Weak - limited options',
      preparation_needed: hasAlternatives 
        ? 'Qualify 2 backup suppliers, run pilot' 
        : 'Invest in internal capability, market scan',
    };
  }

  private calculateWATNA(supplier: SupplierProfile, category: SpendCategory | null): Record<string, any> {
    // Worst Alternative to Negotiated Agreement
    return {
      description: 'No agreement - supply disruption',
      impact: 'Critical - production stoppage',
      cost: 'Very high - expedite fees, lost revenue',
      timeline: 'Immediate',
      probability: category && category.unique_suppliers && category.unique_suppliers < 2 ? 'High' : 'Medium',
    };
  }

  private calculateZOPA(priceOpts: PriceOptimization[], supplier: SupplierProfile): Record<string, any> {
    // Zone of Possible Agreement
    const buyerMax = priceOpts.length > 0 
      ? Math.min(...priceOpts.map(o => Number(o.target_price || o.current_price || 0)))
      : 0;
    
    // Estimate supplier minimum (would need supplier cost data)
    const supplierMin = buyerMax * 0.85; // Rough estimate
    
    return {
      buyer_range: { min: buyerMax * 0.9, max: buyerMax },
      supplier_range: { min: supplierMin, max: buyerMax * 1.1 },
      overlap: buyerMax > supplierMin ? { min: supplierMin, max: buyerMax } : null,
      overlap_percentage: buyerMax > supplierMin ? ((buyerMax - supplierMin) / buyerMax) * 100 : 0,
      assessment: buyerMax > supplierMin ? 'Positive ZOPA - agreement likely' : 'Negative ZOPA - creative solutions needed',
    };
  }

  private identifyKeyIssues(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
    category: SpendCategory | null,
    priceOpts: PriceOptimization[],
    riskScore: SupplierRiskScore | null,
  ): any[] {
    const issues = [];

    // Price
    const avgReduction = priceOpts.length > 0
      ? priceOpts.reduce((sum, o) => sum + Number(o.price_reduction_percentage || 0), 0) / priceOpts.length
      : 10;
    issues.push({
      issue: 'Price',
      importance: 'critical',
      current_position: `Current pricing`,
      target: `${avgReduction.toFixed(1)}% reduction`,
      flexibility: approach === NegotiationApproach.COMPETITIVE ? 'low' : 'medium',
    });

    // Payment terms
    issues.push({
      issue: 'Payment Terms',
      importance: 'high',
      current_position: (supplier as any).payment_terms || 'Net 30',
      target: 'Net 45 with 2/10 discount',
      flexibility: 'medium',
    });

    // Contract length
    issues.push({
      issue: 'Contract Duration',
      importance: 'high',
      current_position: 'Annual renewal',
      target: approach === NegotiationApproach.COLLABORATIVE ? '3 years' : '2 years',
      flexibility: 'high',
    });

    // Quality/SLA
    if (riskScore && riskScore.quality_score < 70) {
      issues.push({
        issue: 'Quality Performance',
        importance: 'high',
        current_position: `Quality score: ${riskScore.quality_score}`,
        target: 'PPM < 100, CAPA required',
        flexibility: 'low',
      });
    }

    // Delivery
    if (riskScore && riskScore.delivery_score < 70) {
      issues.push({
        issue: 'Delivery Reliability',
        importance: 'high',
        current_position: `Delivery score: ${riskScore.delivery_score}`,
        target: 'OTIF > 98%',
        flexibility: 'low',
      });
    }

    // Liability
    issues.push({
      issue: 'Liability Cap',
      importance: 'critical',
      current_position: 'Unlimited / Not specified',
      target: '1x annual contract value',
      flexibility: 'low',
    });

    // Termination
    issues.push({
      issue: 'Termination Rights',
      importance: 'high',
      current_position: 'For cause only',
      target: 'Mutual termination for convenience (90 days)',
      flexibility: 'medium',
    });

    // Intellectual Property
    if (category && (category.is_strategic || category.is_critical)) {
      issues.push({
        issue: 'IP Ownership',
        importance: 'high',
        current_position: 'Supplier owns all',
        target: 'Buyer owns foreground IP, license to supplier',
        flexibility: 'medium',
      });
    }

    return issues;
  }

  private generateTradeables(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
    category: SpendCategory | null,
  ): any[] {
    const tradeables = [
      {
        item: 'Volume Commitment',
        value_to_us: 'high',
        cost_to_us: 'low',
        value_to_supplier: 'high',
        cost_to_supplier: 'low',
        description: 'Guarantee minimum annual volume',
      },
      {
        item: 'Contract Length',
        value_to_us: 'medium',
        cost_to_us: 'low',
        value_to_supplier: 'high',
        cost_to_supplier: 'low',
        description: 'Extend from 1 to 3 years',
      },
      {
        item: 'Payment Terms',
        value_to_us: 'medium',
        cost_to_us: 'low (cash flow)',
        value_to_supplier: 'medium',
        cost_to_supplier: 'medium',
        description: 'Faster payment for discount',
      },
      {
        item: 'Forecast Sharing',
        value_to_us: 'low',
        cost_to_us: 'low',
        value_to_supplier: 'high',
        cost_to_supplier: 'low',
        description: 'Share 12-month rolling forecast',
      },
      {
        item: 'Joint Innovation',
        value_to_us: 'high',
        cost_to_us: 'medium',
        value_to_supplier: 'high',
        cost_to_supplier: 'medium',
        description: 'Co-develop next-gen products',
      },
      {
        item: 'Supplier Development',
        value_to_us: 'medium',
        cost_to_us: 'medium',
        value_to_supplier: 'high',
        cost_to_supplier: 'low',
        description: 'Invest in supplier capability building',
      },
      {
        item: 'Data/Analytics Access',
        value_to_us: 'low',
        cost_to_us: 'low',
        value_to_supplier: 'high',
        cost_to_supplier: 'low',
        description: 'Provide demand analytics dashboard',
      },
    ];

    // Filter based on approach
    if (approach === NegotiationApproach.COMPETITIVE) {
      return tradeables.filter(t => t.value_to_us === 'high' || t.cost_to_supplier === 'high');
    }
    if (approach === NegotiationApproach.COLLABORATIVE) {
      return tradeables; // All tradeables available
    }
    return tradeables;
  }

  private planConcessions(
    approach: NegotiationApproach,
    priceOpts: PriceOptimization[],
  ): any[] {
    const concessions = [];

    // Concession 1: Contract length for price
    concessions.push({
      concession: 'Extend contract from 2 to 3 years',
      value: 'high',
      cost: 'low',
      condition: 'In exchange for 2% additional price reduction',
      priority: 1,
    });

    // Concession 2: Payment terms for price
    concessions.push({
      concession: 'Offer Net 30 instead of Net 45',
      value: 'medium',
      cost: 'medium (cash flow)',
      condition: 'In exchange for 1% price reduction',
      priority: 2,
    });

    // Concession 3: Volume commitment
    concessions.push({
      concession: 'Guarantee 80% of forecasted volume',
      value: 'high',
      cost: 'low',
      condition: 'In exchange for volume tier pricing',
      priority: 3,
    });

    // Concession 4: Forecast sharing
    concessions.push({
      concession: 'Share monthly demand forecast',
      value: 'low',
      cost: 'low',
      condition: 'In exchange for priority allocation',
      priority: 4,
    });

    return concessions;
  }

  private recommendTeam(
    approach: NegotiationApproach,
    category: SpendCategory | null,
  ): any[] {
    const team = [
      { role: 'Lead Negotiator', name: 'Procurement Manager', responsibilities: ['Strategy', 'Relationship', 'Final decisions'] },
      { role: 'Commercial Lead', name: 'Senior Buyer', responsibilities: ['Pricing', 'Terms', 'Contract details'] },
    ];

    if (category && category.spend_amount > 500000) {
      team.push({ role: 'Finance', name: 'Finance Business Partner', responsibilities: ['TCO analysis', 'Payment terms', 'Financial modeling'] });
    }

    if (category && (category.is_strategic || category.is_critical)) {
      team.push({ role: 'Technical', name: 'Engineering Lead', responsibilities: ['Specifications', 'Quality', 'Innovation'] });
      team.push({ role: 'Legal', name: 'Legal Counsel', responsibilities: ['Liability', 'IP', 'Termination', 'Compliance'] });
    }

    if (approach === NegotiationApproach.COLLABORATIVE) {
      team.push({ role: 'Relationship Manager', name: 'SRM Lead', responsibilities: ['Partnership governance', 'Joint planning', 'Escalation path'] });
    }

    return team;
  }

  private predictSupplierTeam(supplier: SupplierProfile): any[] {
    return [
      { role: 'Account Manager', name: 'TBD', influence: 'high' },
      { role: 'Sales Director', name: 'TBD', influence: 'high' },
      { role: 'Technical Lead', name: 'TBD', influence: 'medium' },
      { role: 'Commercial/Finance', name: 'TBD', influence: 'medium' },
    ];
  }

  private inferSupplierInterests(
    supplier: SupplierProfile,
    riskScore: SupplierRiskScore | null,
  ): any[] {
    const interests = [
      { interest: 'Revenue growth', priority: 'critical', evidence: 'All suppliers seek revenue growth' },
      { interest: 'Margin protection', priority: 'high', evidence: 'Pricing pressure from buyers' },
      { interest: 'Capacity utilization', priority: 'high', evidence: 'Fixed cost recovery' },
      { interest: 'Long-term visibility', priority: 'medium', evidence: 'Production planning' },
      { interest: 'Risk reduction', priority: 'medium', evidence: 'Concentration risk' },
    ];

    if (riskScore && riskScore.financial_score < 50) {
      interests.push({ interest: 'Cash flow improvement', priority: 'critical', evidence: 'Low financial health score' });
    }

    if (supplier.annual_revenue && supplier.annual_revenue < 10000000) {
      interests.push({ interest: 'Customer diversification', priority: 'high', evidence: 'Small supplier seeking new accounts' });
    }

    return interests;
  }

  private inferSupplierConstraints(
    supplier: SupplierProfile,
    riskScore: SupplierRiskScore | null,
  ): any[] {
    const constraints = [
      { constraint: 'Capacity limits', severity: 'medium', description: 'Cannot exceed current capacity without investment' },
      { constraint: 'Raw material costs', severity: 'high', description: 'Commodity price exposure' },
      { constraint: 'Regulatory compliance', severity: 'high', description: 'Must maintain certifications' },
      { constraint: 'Labor agreements', severity: 'medium', description: 'Union contracts, wage floors' },
    ];

    if (riskScore && riskScore.financial_score < 40) {
      constraints.push({ constraint: 'Financial covenants', severity: 'critical', description: 'Lender restrictions on pricing/terms' });
    }

    if (supplier.single_site) {
      constraints.push({ constraint: 'Single facility risk', severity: 'high', description: 'No backup production' });
    }

    return constraints;
  }

  private inferSupplierPriorities(
    supplier: SupplierProfile,
    approach: NegotiationApproach,
  ): any[] {
    return [
      { priority: 'Price/Revenue', weight: approach === NegotiationApproach.COMPETITIVE ? 0.4 : 0.3 },
      { priority: 'Volume Certainty', weight: 0.25 },
      { priority: 'Payment Terms/Cash Flow', weight: 0.15 },
      { priority: 'Contract Duration', weight: 0.15 },
      { priority: 'Risk Allocation', weight: 0.1 },
      { priority: 'Relationship/Strategic Value', weight: approach === NegotiationApproach.COLLABORATIVE ? 0.15 : 0.05 },
    ];
  }

  private analyzePower(
    organizationId: string,
    supplier: SupplierProfile,
    category: SpendCategory | null,
  ): Record<string, any> {
    let buyerPower = 50;
    let supplierPower = 50;

    // Buyer power factors
    if (category) {
      if (category.spend_amount > 1000000) buyerPower += 20;
      if (category.unique_suppliers && category.unique_suppliers > 5) buyerPower += 15;
      if (category.contract_coverage_percentage > 80) buyerPower += 10;
    }

    // Supplier power factors
    if ((supplier as any).is_strategic || supplier.is_preferred) supplierPower += 20;
    if (category && category.unique_suppliers && category.unique_suppliers < 3) supplierPower += 25;
    if (supplier.annual_revenue && supplier.annual_revenue > 100000000) supplierPower += 10;
    if (supplier.patent_count && supplier.patent_count > 10) supplierPower += 15;

    return {
      buyer_power: Math.min(100, buyerPower),
      supplier_power: Math.min(100, supplierPower),
      balance: buyerPower > supplierPower ? 'Buyer advantage' : supplierPower > buyerPower ? 'Supplier advantage' : 'Balanced',
      key_buyer_levers: ['Volume', 'Alternative suppliers', 'Contract coverage', 'Payment terms'],
      key_supplier_levers: ['Unique capability', 'Switching costs', 'Strategic importance', 'IP/Innovation'],
    };
  }

  private recommendTactics(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
    riskScore: SupplierRiskScore | null,
  ): any[] {
    const tactics = [];

    switch (approach) {
      case NegotiationApproach.COLLABORATIVE:
        tactics.push(
          { tactic: 'Joint Problem Solving', description: 'Frame issues as shared challenges', when: 'Throughout' },
          { tactic: 'Expand the Pie', description: 'Identify value-creating tradeables', when: 'Exploration' },
          { tactic: 'Build Trust', description: 'Share information strategically', when: 'Opening' },
          { tactic: 'Future Casting', description: 'Paint vision of long-term partnership', when: 'Closing' },
        );
        break;
      case NegotiationApproach.COMPETITIVE:
        tactics.push(
          { tactic: 'Anchoring', description: 'Open with aggressive but credible target', when: 'Opening' },
          { tactic: 'Competitive Benchmarking', description: 'Reference market rates constantly', when: 'Throughout' },
          { tactic: 'Time Pressure', description: 'Set deadlines for decisions', when: 'Bargaining' },
          { tactic: 'Walk Away Readiness', description: 'Credibly signal BATNA', when: 'Closing' },
        );
        break;
      case NegotiationApproach.PRINCIPLED:
        tactics.push(
          { tactic: 'Separate People from Problem', description: 'Focus on interests, not positions', when: 'Throughout' },
          { tactic: 'Objective Criteria', description: 'Use market data, benchmarks, standards', when: 'Bargaining' },
          { tactic: 'Invent Options', description: 'Brainstorm before deciding', when: 'Exploration' },
          { tactic: 'Insist on Fair Process', description: 'Transparent evaluation criteria', when: 'Throughout' },
        );
        break;
      case NegotiationApproach.COMPROMISE:
        tactics.push(
          { tactic: 'Split the Difference', description: 'Meet in middle on key issues', when: 'Bargaining' },
          { tactic: 'Logrolling', description: 'Trade low-priority for high-priority items', when: 'Bargaining' },
          { tactic: 'Package Deals', description: 'Bundle issues for simultaneous resolution', when: 'Closing' },
        );
        break;
    }

    // Risk-based tactics
    if (riskScore && riskScore.overall_risk_level === 'critical') {
      tactics.push({
        tactic: 'Risk Mitigation First',
        description: 'Address quality/delivery risks before price',
        when: 'Opening',
      });
    }

    return tactics;
  }

  private anticipateCounterTactics(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
  ): any[] {
    return [
      { counter_tactic: 'Anchoring High', our_response: 'Re-anchor with market data, ignore their anchor' },
      { counter_tactic: 'Good Cop/Bad Cop', our_response: 'Address both equally, don\'t play favorites' },
      { counter_tactic: 'Nibbling', our_response: 'Package all issues, no incremental concessions' },
      { counter_tactic: 'Take It or Leave It', our_response: 'Test credibility, explore interests behind position' },
      { counter_tactic: 'Emotional Appeals', our_response: 'Acknowledge, return to objective criteria' },
      { counter_tactic: 'Deadline Pressure', our_response: 'Don\'t rush, verify if real or tactic' },
    ];
  }

  private generateQuestionStrategy(
    approach: NegotiationApproach,
    supplier: SupplierProfile,
  ): any[] {
    return [
      { phase: 'Preparation', questions: [
        'What are your cost drivers for this product?',
        'What volume gives you optimal capacity utilization?',
        'What are your biggest supply chain risks?',
        'How do you measure customer satisfaction?',
      ]},
      { phase: 'Opening', questions: [
        'What does a successful partnership look like to you?',
        'What are your top 3 priorities for this negotiation?',
        'What constraints are you operating under?',
      ]},
      { phase: 'Exploration', questions: [
        'If we guaranteed X volume, what pricing could you offer?',
        'What would it take to improve quality to PPM < 100?',
        'How could we share demand forecasts to help you plan?',
        'What innovation projects are on your roadmap?',
      ]},
      { phase: 'Bargaining', questions: [
        'What\'s the minimum price at your target volume?',
        'Can we structure this as gain-share instead of fixed price?',
        'What happens if demand drops 20%?',
        'How do we handle raw material price spikes?',
      ]},
      { phase: 'Closing', questions: [
        'What would make this a "no-brainer" for your leadership?',
        'Can we agree on a 90-day pilot with these terms?',
        'What\'s the process for annual price reviews?',
      ]},
    ];
  }

  private calculateOpeningPosition(priceOpts: PriceOptimization[], approach: NegotiationApproach): Record<string, any> {
    const avgTarget = priceOpts.length > 0
      ? priceOpts.reduce((sum, o) => sum + Number(o.target_price || 0), 0) / priceOpts.length
      : 0;

    // Opening more aggressive than target
    const aggressiveness = approach === NegotiationApproach.COMPETITIVE ? 0.15 : 
                           approach === NegotiationApproach.COLLABORATIVE ? 0.05 : 0.10;

    return {
      price: avgTarget * (1 - aggressiveness),
      payment_terms: 'Net 60 with 2/10 discount',
      contract_length: '3 years',
      volume_commitment: '100% of forecast',
      quality_target: 'PPM < 50',
      delivery_target: 'OTIF > 99%',
    };
  }

  private calculateTargetPosition(priceOpts: PriceOptimization[], approach: NegotiationApproach): Record<string, any> {
    const avgTarget = priceOpts.length > 0
      ? priceOpts.reduce((sum, o) => sum + Number(o.target_price || 0), 0) / priceOpts.length
      : 0;

    return {
      price: avgTarget,
      payment_terms: 'Net 45 with 2/10 discount',
      contract_length: approach === NegotiationApproach.COLLABORATIVE ? '3 years' : '2 years',
      volume_commitment: '80% of forecast',
      quality_target: 'PPM < 100',
      delivery_target: 'OTIF > 98%',
    };
  }

  private estimateNegotiationValue(priceOpts: PriceOptimization[], category: SpendCategory | null): number {
    const priceSavings = priceOpts.reduce((sum, o) => sum + Number(o.estimated_annual_savings || 0), 0);
    const categorySpend = category?.spend_amount || 0;
    
    // Include value of improved terms, risk reduction, innovation
    const termValue = priceOpts.length > 0 ? priceOpts[0].annual_spend * 0.01 : 0; // Payment terms
    const riskValue = categorySpend * 0.02; // Risk mitigation value
    const innovationValue = category?.is_strategic ? categorySpend * 0.03 : 0;

    return priceSavings + termValue + riskValue + innovationValue;
  }
}