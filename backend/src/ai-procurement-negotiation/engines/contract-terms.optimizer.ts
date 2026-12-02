import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NegotiationSession } from '../entities/negotiation-session.entity';
import { NegotiationTemplate } from '../entities/negotiation-template.entity';
import { NegotiationOutcome } from '../entities/negotiation-outcome.entity';
import { NegotiationRule } from '../entities/negotiation-rule.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Contract } from '../../contracts/entities/contract.entity';
import { AuditService } from '../../audit/audit.service';

export interface ContractTermOptimization {
  sessionId: string;
  currentTerms: any;
  optimizedTerms: any;
  improvements: Array<{
    term: string;
    currentValue: any;
    optimizedValue: any;
    impact: 'cost_savings' | 'risk_reduction' | 'flexibility' | 'performance' | 'compliance';
    estimatedValue: number;
    rationale: string;
  }>;
  riskAssessment: {
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
    termRisks: Array<{
      term: string;
      riskLevel: 'low' | 'medium' | 'high' | 'critical';
      description: string;
      mitigation: string;
    }>;
  };
  complianceCheck: {
    compliant: boolean;
    violations: Array<{
      term: string;
      requirement: string;
      currentValue: any;
      requiredValue: any;
    }>;
  };
  negotiationStrategy: {
    priorityTerms: string[];
    concessionOrder: string[];
    walkAwayTerms: string[];
    tradeOffs: Array<{
      give: string;
      receive: string;
      value: number;
    }>;
  };
}

export interface StandardTermLibrary {
  category: string;
  applicableCategories: string[];
  terms: Array<{
    termId: string;
    name: string;
    description: string;
    standardLanguage: string;
    fallbackLanguage: string;
    negotiationGuidance: {
      priority: 'critical' | 'high' | 'medium' | 'low';
      typicalRange: any;
      walkAwayPosition: any;
      concessionStrategy: string;
      leveragePoints: string[];
    };
    riskProfile: {
      buyerRisk: 'low' | 'medium' | 'high';
      supplierRisk: 'low' | 'medium' | 'high';
      keyConcerns: string[];
    };
    complianceTags: string[];
    applicableCategories: string[];
  }>;
}

@Injectable()
export class ContractTermsOptimizer {
  private readonly logger = new Logger(ContractTermsOptimizer.name);

  private readonly standardTerms: StandardTermLibrary[] = [
    {
      category: 'payment_terms',
      applicableCategories: ['all', 'payment_terms'],
      terms: [
        {
          termId: 'payment_terms_net',
          name: 'Net Payment Terms',
          description: 'Number of days after invoice receipt for payment',
          standardLanguage: 'Payment due net {days} days from invoice date',
          fallbackLanguage: 'Payment due net {fallback_days} days from invoice date',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: { min: 30, max: 90 },
            walkAwayPosition: 30,
            concessionStrategy: 'Extend in exchange for early payment discount',
            leveragePoints: ['Volume commitment', 'Long-term contract', 'Preferred supplier status'],
          },
          riskProfile: {
            buyerRisk: 'low',
            supplierRisk: 'high',
            keyConcerns: ['Cash flow impact', 'Working capital'],
          },
          complianceTags: ['financial', 'cash_flow'],
          applicableCategories: ['all'],
        },
        {
          termId: 'early_payment_discount',
          name: 'Early Payment Discount',
          description: 'Discount for payment before net terms',
          standardLanguage: '{percentage}% discount if paid within {days} days',
          fallbackLanguage: 'No early payment discount',
          negotiationGuidance: {
            priority: 'medium',
            typicalRange: { min: 1, max: 3 },
            walkAwayPosition: 0,
            concessionStrategy: 'Offer in exchange for extended net terms',
            leveragePoints: ['Predictable cash flow', 'Reduced collection costs'],
          },
          riskProfile: {
            buyerRisk: 'low',
            supplierRisk: 'low',
            keyConcerns: ['Margin erosion', 'Administrative complexity'],
          },
          complianceTags: ['financial'],
          applicableCategories: ['all'],
        },
      ],
    },
    {
      category: 'delivery_terms',
      applicableCategories: ['all', 'delivery_terms'],
      terms: [
        {
          termId: 'incoterms',
          name: 'Incoterms',
          description: 'International commercial terms defining delivery responsibilities',
          standardLanguage: 'Delivery {incoterm} {location}',
          fallbackLanguage: 'Delivery DAP Buyer Warehouse',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: ['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'],
            walkAwayPosition: 'DAP',
            concessionStrategy: 'Accept supplier-preferred incoterm with cost adjustment',
            leveragePoints: ['Volume', 'Logistics control', 'Risk allocation'],
          },
          riskProfile: {
            buyerRisk: 'medium',
            supplierRisk: 'medium',
            keyConcerns: ['Risk transfer point', 'Cost allocation', 'Customs clearance'],
          },
          complianceTags: ['logistics', 'customs', 'risk'],
          applicableCategories: ['all'],
        },
        {
          termId: 'delivery_lead_time',
          name: 'Delivery Lead Time',
          description: 'Standard lead time from order to delivery',
          standardLanguage: 'Standard lead time: {days} calendar days from order confirmation',
          fallbackLanguage: 'Standard lead time: {fallback_days} calendar days',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: { min: 1, max: 90 },
            walkAwayPosition: 14,
            concessionStrategy: 'Accept longer lead time for safety stock or consignment',
            leveragePoints: ['Forecast sharing', 'Blanket orders', 'Consignment inventory'],
          },
          riskProfile: {
            buyerRisk: 'high',
            supplierRisk: 'low',
            keyConcerns: ['Stockout risk', 'Inventory carrying cost', 'Demand variability'],
          },
          complianceTags: ['operations', 'inventory'],
          applicableCategories: ['all'],
        },
      ],
    },
    {
      category: 'quality_terms',
      applicableCategories: ['all', 'quality_terms'],
      terms: [
        {
          termId: 'acceptance_criteria',
          name: 'Acceptance Criteria',
          description: 'Standards and process for accepting delivered goods',
          standardLanguage: 'Goods accepted per {specification} within {days} days of delivery. Non-conforming goods rejected at supplier expense.',
          fallbackLanguage: 'Goods accepted per agreed specifications within 10 business days',
          negotiationGuidance: {
            priority: 'critical',
            typicalRange: { inspectionDays: { min: 5, max: 30 } },
            walkAwayPosition: { inspectionDays: 5, rejectionRights: true },
            concessionStrategy: 'Extend inspection window for statistical sampling',
            leveragePoints: ['Quality history', 'Certification requirements', 'Automated inspection'],
          },
          riskProfile: {
            buyerRisk: 'high',
            supplierRisk: 'medium',
            keyConcerns: ['Defective product risk', 'Replacement lead time', 'Production disruption'],
          },
          complianceTags: ['quality', 'compliance', 'risk'],
          applicableCategories: ['manufacturing', 'critical_components', 'regulated'],
        },
        {
          termId: 'warranty_period',
          name: 'Warranty Period',
          description: 'Duration of warranty coverage for defects',
          standardLanguage: 'Warranty period: {months} months from delivery/acceptance',
          fallbackLanguage: 'Warranty period: 12 months from delivery',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: { min: 6, max: 36 },
            walkAwayPosition: 12,
            concessionStrategy: 'Extend warranty for price premium or volume commitment',
            leveragePoints: ['Product reliability data', 'Maintenance contracts', 'Spare parts availability'],
          },
          riskProfile: {
            buyerRisk: 'low',
            supplierRisk: 'high',
            keyConcerns: ['Long-term liability', 'Spare parts cost', 'Reputation'],
          },
          complianceTags: ['quality', 'legal'],
          applicableCategories: ['equipment', 'machinery', 'electronics', 'capital_goods'],
        },
      ],
    },
    {
      category: 'liability_terms',
      applicableCategories: ['all', 'liability_terms'],
      terms: [
        {
          termId: 'limitation_of_liability',
          name: 'Limitation of Liability',
          description: 'Cap on supplier liability for damages',
          standardLanguage: 'Supplier liability capped at {multiple}x annual contract value, excluding {exclusions}',
          fallbackLanguage: 'Supplier liability capped at 1x annual contract value',
          negotiationGuidance: {
            priority: 'critical',
            typicalRange: { min: 1, max: 3 },
            walkAwayPosition: 1,
            concessionStrategy: 'Increase cap for mutual limitation or insurance requirements',
            leveragePoints: ['Insurance coverage', 'Risk sharing', 'Contract value'],
          },
          riskProfile: {
            buyerRisk: 'high',
            supplierRisk: 'high',
            keyConcerns: ['Uncapped exposure', 'Insurance availability', 'Catastrophic loss'],
          },
          complianceTags: ['legal', 'risk', 'insurance'],
          applicableCategories: ['all'],
        },
        {
          termId: 'indemnification',
          name: 'Indemnification',
          description: 'Supplier obligation to indemnify buyer for third-party claims',
          standardLanguage: 'Supplier indemnifies buyer against third-party claims arising from {triggers}',
          fallbackLanguage: 'Supplier indemnifies buyer for IP infringement and safety violations',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: ['IP infringement', 'Safety violations', 'Regulatory non-compliance', 'All claims'],
            walkAwayPosition: ['IP infringement', 'Safety violations'],
            concessionStrategy: 'Limit to specific triggers with notice and cooperation requirements',
            leveragePoints: ['Supplier control over risk', 'Insurance', 'Regulatory compliance'],
          },
          riskProfile: {
            buyerRisk: 'medium',
            supplierRisk: 'high',
            keyConcerns: ['Unlimited exposure', 'Defense costs', 'Reputational damage'],
          },
          complianceTags: ['legal', 'compliance', 'ip'],
          applicableCategories: ['technology', 'software', 'pharma', 'regulated'],
        },
      ],
    },
    {
      category: 'commercial_terms',
      applicableCategories: ['all', 'commercial_terms'],
      terms: [
        {
          termId: 'price_adjustment',
          name: 'Price Adjustment Mechanism',
          description: 'Formula and frequency for price changes',
          standardLanguage: 'Prices adjusted {frequency} based on {index} with {cap}% annual cap',
          fallbackLanguage: 'Prices fixed for contract term',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: { frequency: ['annual', 'semi-annual', 'quarterly'], cap: { min: 3, max: 10 } },
            walkAwayPosition: { frequency: 'annual', cap: 5 },
            concessionStrategy: 'Accept index-based adjustment with cap for longer term',
            leveragePoints: ['Volume commitment', 'Multi-year contract', 'Cost transparency'],
          },
          riskProfile: {
            buyerRisk: 'high',
            supplierRisk: 'medium',
            keyConcerns: ['Cost predictability', 'Input cost volatility', 'Margin protection'],
          },
          complianceTags: ['financial', 'commercial'],
          applicableCategories: ['commodities', 'long_term', 'volatile_markets'],
        },
        {
          termId: 'volume_commitment',
          name: 'Volume Commitment',
          description: 'Minimum or committed purchase volumes',
          standardLanguage: 'Buyer commits to {minimum}% of forecast / {quantity} units annually',
          fallbackLanguage: 'No minimum volume commitment',
          negotiationGuidance: {
            priority: 'high',
            typicalRange: { min: 50, max: 100 },
            walkAwayPosition: 0,
            concessionStrategy: 'Offer commitment for price discounts or capacity reservation',
            leveragePoints: ['Price reduction', 'Priority allocation', 'Capacity guarantee'],
          },
          riskProfile: {
            buyerRisk: 'medium',
            supplierRisk: 'low',
            keyConcerns: ['Demand uncertainty', 'Inventory risk', 'Flexibility loss'],
          },
          complianceTags: ['commercial', 'planning'],
          applicableCategories: ['strategic', 'custom', 'capacity_constrained'],
        },
      ],
    },
    {
      category: 'contract_management',
      applicableCategories: ['all', 'contract_management'],
      terms: [
        {
          termId: 'termination_for_convenience',
          name: 'Termination for Convenience',
          description: 'Right to terminate without cause',
          standardLanguage: 'Either party may terminate with {notice_days} days written notice',
          fallbackLanguage: 'Termination for convenience not permitted',
          negotiationGuidance: {
            priority: 'medium',
            typicalRange: { min: 30, max: 180 },
            walkAwayPosition: 90,
            concessionStrategy: 'Longer notice period for termination fee waiver',
            leveragePoints: ['Flexibility', 'Market conditions', 'Strategic changes'],
          },
          riskProfile: {
            buyerRisk: 'low',
            supplierRisk: 'high',
            keyConcerns: ['Revenue certainty', 'Capacity planning', 'Investment recovery'],
          },
          complianceTags: ['legal', 'flexibility'],
          applicableCategories: ['services', 'non_strategic', 'pilot'],
        },
        {
          termId: 'force_majeure',
          name: 'Force Majeure',
          description: 'Relief from obligations due to extraordinary events',
          standardLanguage: 'Performance excused for force majeure events exceeding {days} days. Either party may terminate after {termination_days} days.',
          fallbackLanguage: 'Standard force majeure clause with 30/90 day termination',
          negotiationGuidance: {
            priority: 'medium',
            typicalRange: { excuseDays: { min: 15, max: 60 }, terminationDays: { min: 60, max: 180 } },
            walkAwayPosition: { excuseDays: 30, terminationDays: 90 },
            concessionStrategy: 'Extend excuse period for specific risk allocation',
            leveragePoints: ['Risk sharing', 'Insurance', 'Business continuity'],
          },
          riskProfile: {
            buyerRisk: 'medium',
            supplierRisk: 'medium',
            keyConcerns: ['Supply disruption', 'Contract enforceability', 'Recovery planning'],
          },
          complianceTags: ['legal', 'risk', 'bcp'],
          applicableCategories: ['all'],
        },
      ],
    },
  ];

  constructor(
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(NegotiationTemplate)
    private readonly templateRepo: Repository<NegotiationTemplate>,
    @InjectRepository(NegotiationOutcome)
    private readonly outcomeRepo: Repository<NegotiationOutcome>,
    @InjectRepository(NegotiationRule)
    private readonly ruleRepo: Repository<NegotiationRule>,
    @InjectRepository(Contract)
    private readonly contractRepo: Repository<Contract>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Optimize contract terms for a negotiation session
   */
  async optimizeContractTerms(
    organizationId: string,
    sessionId: string,
    userId: string
  ): Promise<ContractTermOptimization> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy'],
    });

    if (!session) {
      throw new Error('Negotiation session not found');
    }

    // Get current terms from session context or existing contract
    const currentTerms = this.extractCurrentTerms(session);

    // Get applicable standard terms
    const applicableTerms = this.getApplicableStandardTerms(session);

    // Get historical outcomes for similar negotiations
    const historicalOutcomes = await this.getHistoricalOutcomes(organizationId, session);

    // Get organization rules
    const rules = await this.getOrganizationRules(organizationId, session);

    // Optimize each term
    const improvements = this.optimizeTerms(
      currentTerms,
      applicableTerms,
      historicalOutcomes,
      rules,
      session
    );

    // Assess risks
    const riskAssessment = this.assessTermRisks(currentTerms, improvements, session);

    // Check compliance
    const complianceCheck = this.checkCompliance(currentTerms, improvements, organizationId, session);

    // Generate negotiation strategy
    const negotiationStrategy = this.generateTermNegotiationStrategy(improvements, session);

    const optimizedTerms = this.applyImprovements(currentTerms, improvements);

    return {
      sessionId,
      currentTerms,
      optimizedTerms,
      improvements,
      riskAssessment,
      complianceCheck,
      negotiationStrategy,
    };
  }

  /**
   * Get standard term library for a category
   */
  getStandardTerms(category?: string): StandardTermLibrary[] {
    if (category) {
      return this.standardTerms.filter(t => t.category === category);
    }
    return this.standardTerms;
  }

  /**
   * Create custom term template for organization
   */
  async createTermTemplate(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      category: string;
      terms: Array<{
        termId: string;
        name: string;
        standardLanguage: string;
        fallbackLanguage: string;
        negotiationGuidance: any;
        riskProfile: any;
        complianceTags: string[];
      }>;
    }
  ): Promise<NegotiationTemplate> {
    const template = this.templateRepo.create({
      organization_id: organizationId,
      name: data.name,
      category: data.category as any,
      issue_templates: data.terms.map(t => ({
        issue_id: t.termId,
        name: t.name,
        type: data.category,
        description: t.standardLanguage,
        priority: t.negotiationGuidance.priority,
        negotiable: true,
        buyer_position_template: t.standardLanguage,
        acceptable_range: t.negotiationGuidance.typicalRange,
        concession_strategy: t.negotiationGuidance.concessionStrategy,
      })),
      created_by: userId,
    });

    return this.templateRepo.save(template);
  }

  /**
   * Analyze contract term patterns across organization
   */
  async analyzeTermPatterns(
    organizationId: string,
    category?: string
  ): Promise<{
    mostNegotiatedTerms: Array<{ term: string; frequency: number; avgConcession: number }>;
    commonConcessions: Array<{ term: string; typicalConcession: string }>;
    walkAwayTerms: string[];
    successfulPatterns: Array<{ pattern: string; successRate: number }>;
    riskHotspots: Array<{ term: string; riskLevel: string; frequency: number }>;
  }> {
    const outcomes = await this.outcomeRepo
      .createQueryBuilder('o')
      .innerJoin('negotiation_sessions', 's', 'o.session_id = s.id')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('o.status IN (:...statuses)', { statuses: ['agreement_reached', 'partial_agreement'] })
      .getMany();

    const termStats: Record<string, { count: number; concessions: any[]; walkAways: number }> = {};

    for (const outcome of outcomes) {
      if (outcome.final_terms) {
        // Analyze each term category
        for (const [category, terms] of Object.entries(outcome.final_terms)) {
          if (Array.isArray(terms)) {
            for (const term of terms) {
              const key = `${category}.${term}`;
              if (!termStats[key]) {
                termStats[key] = { count: 0, concessions: [], walkAways: 0 };
              }
              termStats[key].count++;
            }
          }
        }
      }

      if (outcome.agreed_concessions) {
        for (const concession of outcome.agreed_concessions) {
          const key = concession.issue;
          if (!termStats[key]) {
            termStats[key] = { count: 0, concessions: [], walkAways: 0 };
          }
          termStats[key].concessions.push(concession);
        }
      }
    }

    // Filter by category if specified
    const filteredStats = category
      ? Object.fromEntries(Object.entries(termStats).filter(([k]) => k.startsWith(category)))
      : termStats;

    const mostNegotiatedTerms = Object.entries(filteredStats)
      .map(([term, stats]) => ({
        term,
        frequency: stats.count,
        avgConcession: stats.concessions.length > 0
          ? stats.concessions.reduce((sum, c) => sum + (c.net_value_to_buyer || 0), 0) / stats.concessions.length
          : 0,
      }))
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 20);

    const commonConcessions = Object.entries(filteredStats)
      .filter(([_, stats]) => stats.concessions.length > 0)
      .map(([term, stats]) => ({
        term,
        typicalConcession: this.summarizeConcessions(stats.concessions),
      }))
      .slice(0, 15);

    const walkAwayTerms = Object.entries(filteredStats)
      .filter(([_, stats]) => stats.walkAways > 0)
      .map(([term]) => term);

    // Successful patterns would be derived from outcome analysis
    const successfulPatterns = [
      { pattern: 'Volume commitment for price reduction', successRate: 0.78 },
      { pattern: 'Extended payment terms for early payment discount', successRate: 0.65 },
      { pattern: 'Multi-year contract for price stability', successRate: 0.72 },
      { pattern: 'Consignment inventory for reduced lead time', successRate: 0.58 },
    ];

    const riskHotspots = Object.entries(filteredStats)
      .filter(([term, stats]) => {
        const riskTerms = ['limitation_of_liability', 'indemnification', 'warranty', 'termination'];
        return riskTerms.some(r => term.includes(r)) && stats.count > 5;
      })
      .map(([term, stats]) => ({
        term,
        riskLevel: 'high',
        frequency: stats.count,
      }));

    return {
      mostNegotiatedTerms,
      commonConcessions,
      walkAwayTerms,
      successfulPatterns,
      riskHotspots,
    };
  }

  // ==================== Private Methods ====================

  private extractCurrentTerms(session: NegotiationSession): any {
    const terms: any = {};

    // From session context
    if (session.context) {
      if (session.context.payment_terms_days) {
        terms.payment_terms = { net_days: session.context.payment_terms_days };
      }
      if (session.context.incoterms) {
        terms.delivery_terms = { incoterms: session.context.incoterms };
      }
      if (session.context.delivery_lead_time_days) {
        terms.delivery_terms = { ...terms.delivery_terms, lead_time_days: session.context.delivery_lead_time_days };
      }
    }

    // From current state
    if (session.current_state?.current_offer) {
      const offer = session.current_state.current_offer;
      if (offer.payment_terms) terms.payment_terms = offer.payment_terms;
      if (offer.delivery_terms) terms.delivery_terms = offer.delivery_terms;
      if (offer.quality_terms) terms.quality_terms = offer.quality_terms;
    }

    // From objectives
    if (session.objectives?.targets) {
      for (const target of session.objectives.targets) {
        terms[target.metric] = { target: target.target_value };
      }
    }

    return terms;
  }

  private getApplicableStandardTerms(session: NegotiationSession): StandardTermLibrary[] {
    const category = session.context?.category || 'all';
    const negotiationType = session.type;

    return this.standardTerms.filter(library => 
      library.applicableCategories.includes('all') || 
      library.applicableCategories.includes(category) ||
      library.terms.some(t => t.negotiationGuidance.priority === 'critical')
    );
  }

  private async getHistoricalOutcomes(
    organizationId: string,
    session: NegotiationSession
  ): Promise<NegotiationOutcome[]> {
    return this.outcomeRepo
      .createQueryBuilder('o')
      .innerJoin('negotiation_sessions', 's', 'o.session_id = s.id')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.type = :type', { type: session.type })
      .andWhere('o.status IN (:...statuses)', { statuses: ['agreement_reached', 'partial_agreement'] })
      .orderBy('o.created_at', 'DESC')
      .take(20)
      .getMany();
  }

  private async getOrganizationRules(
    organizationId: string,
    session: NegotiationSession
  ): Promise<NegotiationRule[]> {
    return this.ruleRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  private optimizeTerms(
    currentTerms: any,
    standardTerms: StandardTermLibrary[],
    historicalOutcomes: NegotiationOutcome[],
    rules: NegotiationRule[],
    session: NegotiationSession
  ): ContractTermOptimization['improvements'] {
    const improvements: ContractTermOptimization['improvements'] = [];

    for (const library of standardTerms) {
      for (const standardTerm of library.terms) {
        const currentValue = this.getCurrentTermValue(currentTerms, standardTerm.termId);
        const optimizedValue = this.calculateOptimizedValue(
          standardTerm,
          currentValue,
          historicalOutcomes,
          session
        );

        if (this.isImprovement(currentValue, optimizedValue, standardTerm)) {
          improvements.push({
            term: standardTerm.termId,
            currentValue,
            optimizedValue,
            impact: this.determineImpact(standardTerm, currentValue, optimizedValue),
            estimatedValue: this.estimateTermValue(standardTerm, currentValue, optimizedValue, session),
            rationale: this.generateTermRationale(standardTerm, currentValue, optimizedValue, historicalOutcomes),
          });
        }
      }
    }

    // Sort by estimated value descending
    improvements.sort((a, b) => b.estimatedValue - a.estimatedValue);

    return improvements;
  }

  private getCurrentTermValue(currentTerms: any, termId: string): any {
    // Navigate nested object structure
    const paths = [
      termId,
      `payment_terms.${termId}`,
      `delivery_terms.${termId}`,
      `quality_terms.${termId}`,
      `liability_terms.${termId}`,
      `commercial_terms.${termId}`,
      `contract_management.${termId}`,
    ];

    for (const path of paths) {
      const value = path.split('.').reduce((obj, key) => obj?.[key], currentTerms);
      if (value !== undefined) return value;
    }

    return undefined;
  }

  private calculateOptimizedValue(
    standardTerm: StandardTermLibrary['terms'][0],
    currentValue: any,
    historicalOutcomes: NegotiationOutcome[],
    session: NegotiationSession
  ): any {
    const guidance = standardTerm.negotiationGuidance;

    // If no current value, use standard
    if (currentValue === undefined) {
      return this.getStandardValue(standardTerm);
    }

    // If current value is already optimal, keep it
    if (this.isValueOptimal(currentValue, guidance)) {
      return currentValue;
    }

    // Calculate based on historical outcomes
    const historicalValues = this.extractHistoricalValues(historicalOutcomes, standardTerm.termId);
    
    if (historicalValues.length > 0) {
      const avgHistorical = historicalValues.reduce((a, b) => a + b, 0) / historicalValues.length;
      return this.clampToRange(avgHistorical, guidance.typicalRange, guidance.walkAwayPosition);
    }

    // Move towards walk-away position from current
    return this.moveTowardsTarget(currentValue, guidance.walkAwayPosition, 0.5);
  }

  private getStandardValue(standardTerm: StandardTermLibrary['terms'][0]): any {
    const typicalRange = standardTerm.negotiationGuidance.typicalRange;
    // Extract default from standard language or use range midpoint
    if (typicalRange && typeof typicalRange === 'object') {
      if (typicalRange.min !== undefined && typicalRange.max !== undefined) {
        return (typicalRange.min + typicalRange.max) / 2;
      }
      if (Array.isArray(typicalRange)) {
        return typicalRange[Math.floor(typicalRange.length / 2)];
      }
    }
    return null;
  }

  private isValueOptimal(currentValue: any, guidance: StandardTermLibrary['terms'][0]['negotiationGuidance']): boolean {
    // Check if current value is within acceptable range
    if (guidance.typicalRange) {
      if (guidance.typicalRange.min !== undefined && guidance.typicalRange.max !== undefined) {
        return currentValue >= guidance.typicalRange.min && currentValue <= guidance.typicalRange.max;
      }
      if (Array.isArray(guidance.typicalRange)) {
        return guidance.typicalRange.includes(currentValue);
      }
    }
    return false;
  }

  private extractHistoricalValues(outcomes: NegotiationOutcome[], termId: string): number[] {
    const values: number[] = [];
    
    for (const outcome of outcomes) {
      if (outcome.final_terms) {
        // Search in all term categories
        for (const terms of Object.values(outcome.final_terms)) {
          if (Array.isArray(terms)) {
            for (const term of terms) {
              if (typeof term === 'object' && term !== null) {
                for (const [key, value] of Object.entries(term)) {
                  if (key === termId || key.includes(termId)) {
                    if (typeof value === 'number') values.push(value);
                  }
                }
              }
            }
          }
        }
      }
    }
    
    return values;
  }

  private clampToRange(value: number, typicalRange: any, walkAwayPosition: any): number {
    if (!typicalRange) return value;
    
    if (typicalRange.min !== undefined && typicalRange.max !== undefined) {
      const clamped = Math.max(typicalRange.min, Math.min(typicalRange.max, value));
      
      // Don't go beyond walk-away
      if (walkAwayPosition !== undefined) {
        if (walkAwayPosition < typicalRange.min) {
          return Math.max(walkAwayPosition, clamped);
        } else if (walkAwayPosition > typicalRange.max) {
          return Math.min(walkAwayPosition, clamped);
        }
      }
      
      return clamped;
    }
    
    return value;
  }

  private moveTowardsTarget(current: any, target: any, factor: number): any {
    if (typeof current === 'number' && typeof target === 'number') {
      return current + (target - current) * factor;
    }
    return target;
  }

  private isImprovement(currentValue: any, optimizedValue: any, standardTerm: any): boolean {
    if (currentValue === undefined) return true;
    if (optimizedValue === currentValue) return false;
    
    // Check if optimized value is better based on term type
    const guidance = standardTerm.negotiationGuidance;
    
    if (guidance.walkAwayPosition !== undefined) {
      const currentDistance = Math.abs(currentValue - guidance.walkAwayPosition);
      const optimizedDistance = Math.abs(optimizedValue - guidance.walkAwayPosition);
      return optimizedDistance < currentDistance;
    }
    
    return true;
  }

  private determineImpact(
    standardTerm: any,
    currentValue: any,
    optimizedValue: any
  ): ContractTermOptimization['improvements'][0]['impact'] {
    const category = standardTerm.riskProfile?.keyConcerns?.[0]?.toLowerCase() || '';
    
    if (category.includes('cost') || category.includes('cash') || category.includes('financial') || category.includes('margin')) {
      return 'cost_savings';
    }
    if (category.includes('risk') || category.includes('liability') || category.includes('exposure')) {
      return 'risk_reduction';
    }
    if (category.includes('flexibility') || category.includes('freedom') || category.includes('option')) {
      return 'flexibility';
    }
    if (category.includes('performance') || category.includes('quality') || category.includes('delivery')) {
      return 'performance';
    }
    if (category.includes('compliance') || category.includes('regulatory') || category.includes('legal')) {
      return 'compliance';
    }
    
    return 'cost_savings';
  }

  private estimateTermValue(
    standardTerm: any,
    currentValue: any,
    optimizedValue: any,
    session: NegotiationSession
  ): number {
    // Estimate annual value impact
    const annualVolume = session.context?.estimated_volume || 0;
    const unitPrice = session.context?.current_price || 0;
    const annualSpend = annualVolume * unitPrice;

    // Simple heuristics based on term type
    const termId = standardTerm.termId;
    
    if (termId.includes('payment') && typeof optimizedValue === 'number') {
      // Payment terms impact on cash flow
      const daysDiff = Math.abs((currentValue || 0) - optimizedValue);
      return annualSpend * 0.08 * (daysDiff / 365); // 8% cost of capital
    }
    
    if (termId.includes('price') && typeof optimizedValue === 'number') {
      // Direct price impact
      const priceDiff = Math.abs((currentValue || 0) - optimizedValue);
      return annualVolume * priceDiff;
    }
    
    if (termId.includes('lead_time') && typeof optimizedValue === 'number') {
      // Lead time impact on safety stock
      const daysDiff = Math.abs((currentValue || 0) - optimizedValue);
      const dailyDemand = annualVolume / 365;
      const safetyStockReduction = dailyDemand * daysDiff * 0.5; // Rough estimate
      return safetyStockReduction * unitPrice * 0.15; // 15% carrying cost
    }
    
    if (termId.includes('warranty') && typeof optimizedValue === 'number') {
      // Warranty extension value
      const monthsDiff = Math.abs((currentValue || 0) - optimizedValue);
      return annualSpend * 0.02 * (monthsDiff / 12); // 2% of spend per year
    }
    
    if (termId.includes('liability') && typeof optimizedValue === 'number') {
      // Liability cap impact
      const multipleDiff = Math.abs((currentValue || 1) - optimizedValue);
      return annualSpend * 0.5 * multipleDiff; // Rough estimate
    }
    
    // Default estimate
    return annualSpend * 0.01; // 1% of annual spend
  }

  private generateTermRationale(
    standardTerm: any,
    currentValue: any,
    optimizedValue: any,
    historicalOutcomes: NegotiationOutcome[]
  ): string {
    const rationales: string[] = [];
    
    if (currentValue === undefined) {
      rationales.push(`Standard term not currently defined - adopting best practice: ${standardTerm.standardLanguage}`);
    } else {
      rationales.push(`Current value (${currentValue}) optimized to (${optimizedValue}) based on ${standardTerm.negotiationGuidance.priority} priority`);
    }
    
    if (historicalOutcomes.length > 0) {
      rationales.push(`Supported by ${historicalOutcomes.length} historical negotiations`);
    }
    
    rationales.push(`Risk profile: Buyer ${standardTerm.riskProfile.buyerRisk}, Supplier ${standardTerm.riskProfile.supplierRisk}`);
    rationales.push(`Concession strategy: ${standardTerm.negotiationGuidance.concessionStrategy}`);
    
    return rationales.join('; ');
  }

  private applyImprovements(currentTerms: any, improvements: ContractTermOptimization['improvements']): any {
    const optimized = JSON.parse(JSON.stringify(currentTerms));
    
    for (const improvement of improvements) {
      this.setNestedValue(optimized, improvement.term, improvement.optimizedValue);
    }
    
    return optimized;
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    let current = obj;
    
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }
    
    current[keys[keys.length - 1]] = value;
  }

  private assessTermRisks(
    currentTerms: any,
    improvements: ContractTermOptimization['improvements'],
    session: NegotiationSession
  ): ContractTermOptimization['riskAssessment'] {
    const termRisks: ContractTermOptimization['riskAssessment']['termRisks'] = [];
    let maxRiskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
    
    for (const improvement of improvements) {
      const standardTerm = this.findStandardTerm(improvement.term);
      if (!standardTerm) continue;
      
      const riskLevel = standardTerm.riskProfile.buyerRisk;
      termRisks.push({
        term: improvement.term,
        riskLevel,
        description: `${standardTerm.name} carries ${riskLevel} risk for buyer`,
        mitigation: this.getRiskMitigation(improvement.term, riskLevel),
      });
      
      if (this.riskLevelValue(riskLevel) > this.riskLevelValue(maxRiskLevel)) {
        maxRiskLevel = riskLevel;
      }
    }
    
    // Add session-specific risks
    if (session.ai_configuration?.autonomy_level > 0.8) {
      termRisks.push({
        term: 'ai_autonomy',
        riskLevel: 'high',
        description: 'High AI autonomy may agree to unfavorable terms without human review',
        mitigation: 'Enable approval checkpoints for critical terms',
      });
      maxRiskLevel = 'high';
    }
    
    return {
      overallRisk: maxRiskLevel,
      termRisks,
    };
  }

  private findStandardTerm(termId: string): StandardTermLibrary['terms'][0] | null {
    for (const library of this.standardTerms) {
      const found = library.terms.find(t => t.termId === termId);
      if (found) return found;
    }
    return null;
  }

  private riskLevelValue(level: 'low' | 'medium' | 'high' | 'critical'): number {
    const values = { low: 1, medium: 2, high: 3, critical: 4 };
    return values[level];
  }

  private getRiskMitigation(termId: string, riskLevel: string): string {
    const mitigations: Record<string, string> = {
      'limitation_of_liability': 'Require mutual limitation; maintain carve-outs for IP, safety, fraud',
      'indemnification': 'Limit to specific triggers; require notice and cooperation',
      'warranty_period': 'Define clear start/end; exclude misuse; link to maintenance',
      'termination_for_convenience': 'Extend notice period; include termination fee',
      'force_majeure': 'Define specific events; set termination rights after extended period',
      'price_adjustment': 'Use objective index; cap annual increase; require transparency',
      'payment_terms': 'Offer early payment discount for extended terms',
      'delivery_lead_time': 'Implement consignment or safety stock for critical items',
    };
    
    for (const [key, mitigation] of Object.entries(mitigations)) {
      if (termId.includes(key)) return mitigation;
    }
    
    return `Monitor ${termId} closely; establish escalation path`;
  }

  private checkCompliance(
    currentTerms: any,
    improvements: ContractTermOptimization['improvements'],
    organizationId: string,
    session: NegotiationSession
  ): ContractTermOptimization['complianceCheck'] {
    const violations: ContractTermOptimization['complianceCheck']['violations'] = [];
    
    // Check each improvement against compliance rules
    for (const improvement of improvements) {
      const standardTerm = this.findStandardTerm(improvement.term);
      if (!standardTerm) continue;
      
      // Check for mandatory terms
      if (standardTerm.negotiationGuidance.priority === 'critical') {
        if (improvement.currentValue === undefined) {
          violations.push({
            term: improvement.term,
            requirement: `Mandatory term: ${standardTerm.name}`,
            currentValue: improvement.currentValue,
            requiredValue: improvement.optimizedValue,
          });
        }
      }
      
      // Check compliance tags
      if (standardTerm.complianceTags.includes('legal')) {
        // Would check against legal requirements
      }
    }
    
    return {
      compliant: violations.length === 0,
      violations,
    };
  }

  private generateTermNegotiationStrategy(
    improvements: ContractTermOptimization['improvements'],
    session: NegotiationSession
  ): ContractTermOptimization['negotiationStrategy'] {
    // Priority terms (critical and high impact)
    const priorityTerms = improvements
      .filter(i => i.impact === 'cost_savings' || i.impact === 'risk_reduction')
      .slice(0, 5)
      .map(i => i.term);
    
    // Concession order (least to most important)
    const concessionOrder = improvements
      .filter(i => i.impact === 'flexibility' || i.impact === 'performance')
      .map(i => i.term);
    
    // Walk-away terms (critical compliance)
    const walkAwayTerms = improvements
      .filter(i => i.impact === 'compliance' || i.impact === 'risk_reduction')
      .map(i => i.term);
    
    // Trade-offs
    const tradeOffs = improvements
      .filter(i => i.impact === 'cost_savings')
      .slice(0, 3)
      .map(i => ({
        give: this.findTradeOffGive(i.term),
        receive: i.term,
        value: i.estimatedValue,
      }));
    
    return {
      priorityTerms,
      concessionOrder,
      walkAwayTerms,
      tradeOffs,
    };
  }

  private findTradeOffGive(term: string): string {
    const tradeOffs: Record<string, string> = {
      'payment_terms_net': 'early_payment_discount',
      'early_payment_discount': 'payment_terms_net',
      'delivery_lead_time': 'safety_stock_consignment',
      'incoterms': 'logistics_cost_sharing',
      'warranty_period': 'price_premium',
      'limitation_of_liability': 'mutual_limitation',
      'indemnification': 'notice_cooperation_requirements',
      'price_adjustment': 'longer_contract_term',
      'volume_commitment': 'price_discount',
    };
    
    return tradeOffs[term] || 'flexibility_on_other_terms';
  }

  private summarizeConcessions(concessions: any[]): string {
    if (concessions.length === 0) return 'None';
    
    const types = concessions.map(c => c.concession_type || 'unknown');
    const typeCounts = types.reduce((acc, t) => { acc[t] = (acc[t] || 0) + 1; return acc; }, {});
    
    return Object.entries(typeCounts)
      .map(([type, count]) => `${type} (${count}x)`)
      .join(', ');
  }
}