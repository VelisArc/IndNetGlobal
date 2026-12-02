import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { NegotiationSession, NegotiationSessionState } from '../entities/negotiation-session.entity';
import { NegotiationMessage } from '../entities/negotiation-message.entity';
import { NegotiationStrategy } from '../entities/negotiation-strategy.entity';
import { SupplierNegotiationProfile } from '../entities/supplier-negotiation-profile.entity';
import { NegotiationRule } from '../entities/negotiation-rule.entity';
import { PriceBenchmark } from '../entities/price-benchmark.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';

import {
  calculateZOPA,
  calculateOpeningAnchor,
  generateConcessionPlan,
  calculateCounterOffer,
  calculateNegotiationPowerIndex,
  optimizeConcessionSequence,
  NegotiationPosition,
} from '../negotiation-math.util';

export interface CounterOfferSuggestion {
  sessionId: string;
  round: number;
  supplierOffer: any;
  suggestedCounter: any;
  concession: any;
  confidence: number;
  rationale: string;
  alternativeOffers: Array<{
    label: string;
    offer: any;
    pros: string[];
    cons: string[];
  }>;
  complianceStatus: {
    compliant: boolean;
    violations: Array<{ rule: string; severity: string; message: string }>;
  };
  humanApprovalRequired: boolean;
  estimatedImpact: {
    savingsImpact: number;
    relationshipImpact: 'positive' | 'neutral' | 'negative';
    riskLevel: 'low' | 'medium' | 'high';
  };
}

@Injectable()
export class CounterOfferGenerator {
  private readonly logger = new Logger(CounterOfferGenerator.name);

  constructor(
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(NegotiationMessage)
    private readonly messageRepo: Repository<NegotiationMessage>,
    @InjectRepository(NegotiationStrategy)
    private readonly strategyRepo: Repository<NegotiationStrategy>,
    @InjectRepository(SupplierNegotiationProfile)
    private readonly profileRepo: Repository<SupplierNegotiationProfile>,
    @InjectRepository(NegotiationRule)
    private readonly ruleRepo: Repository<NegotiationRule>,
    @InjectRepository(PriceBenchmark)
    private readonly benchmarkRepo: Repository<PriceBenchmark>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Generate intelligent counter-offer for supplier's offer
   */
  async generateCounterOffer(
    organizationId: string,
    sessionId: string,
    supplierOffer: {
      items?: Array<{
        product_id: string;
        product_name: string;
        quantity: number;
        uom: string;
        unit_price: number;
        total_price: number;
      }>;
      subtotal: number;
      total_amount: number;
      currency: string;
      payment_terms?: any;
      delivery_terms?: any;
      conditions?: string[];
    },
    userId: string
  ): Promise<CounterOfferSuggestion> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy'],
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    // Get context data
    const supplierProfile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: session.supplier_id },
    });

    const rules = await this.getApplicableRules(organizationId, session);
    const benchmarks = await this.getApplicableBenchmarks(organizationId, session);

    const round = (session.current_state?.round || 0) + 1;
    const maxRounds = session.ai_configuration?.max_rounds || 10;

    // Calculate positions
    const ourPosition = this.extractOurPosition(session);
    const supplierPosition = this.extractSupplierPosition(supplierOffer);

    // Calculate power index
    const powerIndex = calculateNegotiationPowerIndex({
      buyerSpendShare: this.estimateBuyerSpendShare(session),
      supplierDependency: this.estimateSupplierDependency(session, supplierProfile),
      alternativeSuppliers: this.countAlternatives(session, benchmarks),
      switchingCost: this.estimateSwitchingCost(session, supplierProfile),
      marketConcentration: this.estimateMarketConcentration(benchmarks),
      informationAsymmetry: this.estimateInformationAsymmetry(supplierProfile),
      relationshipStrength: supplierProfile?.historical_performance?.success_rate 
        ? supplierProfile.historical_performance.success_rate / 100 : 0.5,
      timePressure: this.calculateTimePressure(session),
    });

    // Generate base counter-offer
    const baseCounter = this.calculateBaseCounter(
      session,
      supplierOffer,
      ourPosition,
      supplierPosition,
      round,
      maxRounds,
      powerIndex,
      supplierProfile,
      benchmarks
    );

    // Apply rules
    const compliance = this.checkCompliance(rules, session, baseCounter, supplierOffer);

    // Generate alternatives
    const alternatives = this.generateAlternativeOffers(
      supplierOffer,
      ourPosition,
      supplierPosition,
      round,
      maxRounds
    );

    // Determine if human approval needed
    const humanApprovalRequired = this.requiresHumanApproval(
      compliance,
      session,
      baseCounter,
      powerIndex
    );

    // Calculate impact
    const impact = this.calculateImpact(
      session,
      supplierOffer,
      baseCounter,
      powerIndex
    );

    const suggestion: CounterOfferSuggestion = {
      sessionId,
      round,
      supplierOffer,
      suggestedCounter: baseCounter.counter,
      concession: baseCounter.concession,
      confidence: baseCounter.confidence,
      rationale: baseCounter.rationale,
      alternativeOffers: alternatives,
      complianceStatus: compliance,
      humanApprovalRequired,
      estimatedImpact: impact,
    };

    // Audit the generation
    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'counter_offer_generated',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: {
        round,
        supplier_total: supplierOffer.total_amount,
        suggested_total: baseCounter.counter.total_amount,
        confidence: baseCounter.confidence,
        human_approval_required: humanApprovalRequired,
      },
    });

    return suggestion;
  }

  /**
   * Generate counter offers for multiple issues
   */
  async generatePackageOffer(
    organizationId: string,
    sessionId: string,
    supplierOffer: any,
    issues: Array<{
      id: string;
      name: string;
      currentValue: any;
      targetValue: any;
      walkAwayValue: any;
      priority: 'critical' | 'high' | 'medium' | 'low';
      negotiable: boolean;
    }>,
    userId: string
  ): Promise<{
    packageOffers: Array<{
      label: string;
      totalScore: number;
      offers: Record<string, any>;
      rationale: string;
    }>;
    recommendedSequence: string[];
    tradeOffSuggestions: Array<{
      give: string;
      receive: string;
      rationale: string;
    }>;
  }> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    // Score different package combinations
    const packageOffers: Array<{
      label: string;
      totalScore: number;
      offers: Record<string, any>;
      rationale: string;
    }> = [];

    // Conservative package (meet targets on critical, hold on others)
    packageOffers.push({
      label: 'Conservative',
      totalScore: this.scorePackage(issues, 'conservative'),
      offers: this.buildPackage(issues, 'conservative'),
      rationale: 'Meets critical targets, maintains positions on non-critical issues',
    });

    // Balanced package (moderate concessions on all)
    packageOffers.push({
      label: 'Balanced',
      totalScore: this.scorePackage(issues, 'balanced'),
      offers: this.buildPackage(issues, 'balanced'),
      rationale: 'Balanced concessions across all issues, targets most outcomes',
    });

    // Aggressive package (push all)
    packageOffers.push({
      label: 'Aggressive',
      totalScore: this.scorePackage(issues, 'aggressive'),
      offers: this.buildPackage(issues, 'aggressive'),
      rationale: 'Pushes for optimal outcomes on all issues, higher rejection risk',
    });

    packageOffers.sort((a, b) => b.totalScore - a.totalScore);

    // Determine sequence based on issue priority and trade value
    const recommendedSequence = issues
      .filter(i => i.negotiable)
      .sort((a, b) => {
        const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      })
      .map(i => i.id);

    // Generate trade-off suggestions
    const tradeOffSuggestions = this.generateTradeOffs(issues, session);

    return {
      packageOffers,
      recommendedSequence,
      tradeOffSuggestions,
    };
  }

  // ==================== Private Methods ====================

  private async getApplicableRules(
    organizationId: string,
    session: NegotiationSession
  ): Promise<NegotiationRule[]> {
    return this.ruleRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  private async getApplicableBenchmarks(
    organizationId: string,
    session: NegotiationSession
  ): Promise<PriceBenchmark[]> {
    return this.benchmarkRepo.find({
      where: {
        organization_id: organizationId,
        category: session.context?.category || '',
        status: 'approved' as any,
      },
      order: { effective_date: 'DESC' },
      take: 5,
    });
  }

  private extractOurPosition(session: NegotiationSession): NegotiationPosition {
    const context = session.context || {};
    const currentState: NegotiationSessionState = session.current_state || {
      round: 0,
      current_offer: null,
      last_counter_offer: null,
      best_offer: null,
      concessions_made: [],
      supplier_concessions: [],
      issues_resolved: [],
      issues_pending: [],
      deadlock_detected: false,
    };
    
    return {
      min: context.target_price || (context.current_price ? context.current_price * 0.7 : 0),
      target: context.target_price || (context.current_price ? context.current_price * 0.85 : 0),
      max: context.current_price || 0,
      current: currentState.current_offer?.total_amount || context.current_price || 0,
    };
  }

  private extractSupplierPosition(supplierOffer: any): NegotiationPosition {
    return {
      min: supplierOffer.total_amount * 0.95,
      target: supplierOffer.total_amount,
      max: supplierOffer.total_amount * 1.05,
      current: supplierOffer.total_amount,
    };
  }

  private estimateBuyerSpendShare(session: NegotiationSession): number {
    // Would query actual spend data
    return 0.3;
  }

  private estimateSupplierDependency(
    session: NegotiationSession,
    profile: SupplierNegotiationProfile | null
  ): number {
    if (!profile) return 0.5;
    return profile.risk_factors?.dependency_risk === 'high' ? 0.8 : 0.4;
  }

  private countAlternatives(
    session: NegotiationSession,
    benchmarks: PriceBenchmark[]
  ): number {
    const quotes = session.context?.competitive_quotes || [];
    return Math.max(2, quotes.length);
  }

  private estimateSwitchingCost(
    session: NegotiationSession,
    profile: SupplierNegotiationProfile | null
  ): number {
    // Based on qualification requirements, tooling, certifications
    return 0.5;
  }

  private estimateMarketConcentration(benchmarks: PriceBenchmark[]): number {
    if (benchmarks.length === 0) return 0.5;
    
    const prices = benchmarks.map(b => b.benchmark_price);
    const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
    const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    
    // Lower coefficient of variation = more concentrated
    return Math.min(1, Math.max(0, 1 - cv));
  }

  private estimateInformationAsymmetry(profile: SupplierNegotiationProfile | null): number {
    if (!profile) return 0.6;
    
    const behavioral: any = profile.behavioral_patterns || {};
    let asymmetry = 0.5;
    
    if (behavioral.shares_information === 'minimal') asymmetry += 0.2;
    else if (behavioral.shares_information === 'guarded') asymmetry += 0.1;
    else if (behavioral.shares_information === 'open') asymmetry -= 0.2;
    
    return Math.max(0, Math.min(1, asymmetry));
  }

  private calculateTimePressure(session: NegotiationSession): number {
    if (!session.expires_at) return 0.2;
    
    const hoursUntilExpiry = (session.expires_at.getTime() - Date.now()) / (1000 * 60 * 60);
    
    if (hoursUntilExpiry < 24) return 0.9;
    if (hoursUntilExpiry < 72) return 0.7;
    if (hoursUntilExpiry < 168) return 0.5;
    return 0.2;
  }

  private calculateBaseCounter(
    session: NegotiationSession,
    supplierOffer: any,
    ourPosition: NegotiationPosition,
    supplierPosition: NegotiationPosition,
    round: number,
    maxRounds: number,
    powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>,
    supplierProfile: SupplierNegotiationProfile | null,
    benchmarks: PriceBenchmark[]
  ): { counter: any; concession: any; confidence: number; rationale: string } {
    // Get current offer price
    const currentPrice = supplierOffer.total_amount;
    
    // Calculate counter price
    const recommendation = calculateCounterOffer(
      currentPrice,
      ourPosition,
      supplierPosition,
      round,
      maxRounds,
      powerIndex.interpretation === 'very_strong' || powerIndex.interpretation === 'strong'
        ? 0.3 // Lower relationship weight when strong
        : powerIndex.interpretation === 'weak' || powerIndex.interpretation === 'very_weak'
        ? 0.8 // Higher when weak
        : 0.5
    );

    // Build counter offer based on supplier's offer structure
    const counter: any = {
      subtotal: recommendation.counterOffer,
      total_amount: recommendation.counterOffer,
      currency: supplierOffer.currency,
      conditions: [],
    };

    // Adjust per-item prices if applicable
    if (supplierOffer.items && supplierOffer.items.length > 0) {
      const counterFactor = supplierOffer.total_amount > 0 
        ? recommendation.counterOffer / supplierOffer.total_amount 
        : 1;
      
      counter.items = supplierOffer.items.map((item: any) => ({
        ...item,
        unit_price: Math.round(item.unit_price * counterFactor * 100) / 100,
        total_price: Math.round(item.total_price * counterFactor * 100) / 100,
      }));
    }

    // Keep payment/delivery terms unless negotiating those
    if (supplierOffer.payment_terms && session.type !== 'payment_terms') {
      counter.payment_terms = supplierOffer.payment_terms;
    }
    if (supplierOffer.delivery_terms && session.type !== 'delivery_terms') {
      counter.delivery_terms = supplierOffer.delivery_terms;
    }

    // Add response conditions based on context
    if (round === 1) {
      counter.conditions.push('Initial counter based on market analysis');
    }

    const concession = {
      price: currentPrice,
      conceded_amount: currentPrice - recommendation.counterOffer,
      concession_percentage: currentPrice > 0 
        ? Math.round(((currentPrice - recommendation.counterOffer) / currentPrice) * 100 * 100) / 100 
        : 0,
    };

    return {
      counter,
      concession,
      confidence: recommendation.confidence,
      rationale: recommendation.rationale,
    };
  }

  private checkCompliance(
    rules: NegotiationRule[],
    session: NegotiationSession,
    counter: any,
    supplierOffer: any
  ): { compliant: boolean; violations: Array<{ rule: string; severity: string; message: string }> } {
    const violations: Array<{ rule: string; severity: string; message: string }> = [];
    
    const context = {
      counter_total: counter.total_amount,
      supplier_total: supplierOffer.total_amount,
      concession: counter.total_amount - supplierOffer.total_amount,
      round: session.current_state?.round || 0,
      ...session.context,
    };

    for (const rule of rules) {
      if (!rule.condition) continue;
      
      const triggered = this.evaluateCondition(rule.condition, context);
      
      if (triggered && rule.action?.type === 'block') {
        violations.push({
          rule: rule.name,
          severity: rule.severity,
          message: rule.action?.message || `Rule violation: ${rule.name}`,
        });
      } else if (triggered && rule.severity === 'block') {
        violations.push({
          rule: rule.name,
          severity: rule.severity,
          message: rule.action?.message || `Rule violation: ${rule.name}`,
        });
      }
    }

    return {
      compliant: violations.length === 0,
      violations,
    };
  }

  private evaluateCondition(condition: any, context: any): boolean {
    const value = this.getNestedValue(context, condition.field);
    const target = condition.value;

    switch (condition.operator) {
      case 'eq': return value === target;
      case 'neq': return value !== target;
      case 'gt': return value > target;
      case 'gte': return value >= target;
      case 'lt': return value < target;
      case 'lte': return value <= target;
      case 'in': return Array.isArray(target) && target.includes(value);
      case 'contains': return typeof value === 'string' && value.includes(target);
      default: return false;
    }
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((curr, key) => curr?.[key], obj);
  }

  private generateAlternativeOffers(
    supplierOffer: any,
    ourPosition: NegotiationPosition,
    supplierPosition: NegotiationPosition,
    round: number,
    maxRounds: number
  ): Array<{ label: string; offer: any; pros: string[]; cons: string[] }> {
    const alternatives = [];

    // Aggressive
    const aggressive = calculateCounterOffer(
      supplierOffer.total_amount,
      ourPosition,
      supplierPosition,
      round,
      maxRounds,
      0.2
    );
    alternatives.push({
      label: 'Aggressive',
      offer: {
        total_amount: aggressive.counterOffer,
        currency: supplierOffer.currency,
      },
      pros: ['Maximum savings potential', 'Strong anchoring effect', 'Signals resolve'],
      cons: ['Higher rejection risk', 'May damage relationship', 'Could trigger escalation'],
    });

    // Moderate
    const moderate = calculateCounterOffer(
      supplierOffer.total_amount,
      ourPosition,
      supplierPosition,
      round,
      maxRounds,
      0.5
    );
    alternatives.push({
      label: 'Moderate',
      offer: {
        total_amount: moderate.counterOffer,
        currency: supplierOffer.currency,
      },
      pros: ['Balanced approach', 'Good acceptance probability', 'Preserves relationship'],
      cons: ['May leave some value on table', 'Standard approach'],
    });

    // Split difference
    const midpoint = (supplierOffer.total_amount + ourPosition.target) / 2;
    alternatives.push({
      label: 'Split Difference',
      offer: {
        total_amount: Math.round(midpoint * 100) / 100,
        currency: supplierOffer.currency,
      },
      pros: ['Perceived as fair', 'Quick resolution', 'Mutual satisfaction'],
      cons: ['May not reflect true value', 'Ignores our leverage', 'Sets precedent'],
    });

    return alternatives;
  }

  private requiresHumanApproval(
    compliance: { compliant: boolean; violations: any[] },
    session: NegotiationSession,
    counter: any,
    powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>
  ): boolean {
    // Non-compliant always requires approval
    if (!compliance.compliant) return true;

    // High autonomy AI with no issues - may not need approval
    const autonomyLevel = session.ai_configuration?.autonomy_level || 0;
    
    // Low autonomy requires approval
    if (autonomyLevel < 0.5) return true;

    // High value transactions
    const totalValue = counter.total_amount || 0;
    if (totalValue > 1000000) return true;

    // Weak negotiation position
    if (powerIndex.interpretation === 'weak' || powerIndex.interpretation === 'very_weak') {
      return true;
    }

    // Early rounds with aggressive concessions
    const round = session.current_state?.round || 0;
    if (round <= 2 && counter.concession?.concession_percentage > 15) {
      return true;
    }

    return false;
  }

  private calculateImpact(
    session: NegotiationSession,
    supplierOffer: any,
    counter: any,
    powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>
  ): {
    savingsImpact: number;
    relationshipImpact: 'positive' | 'neutral' | 'negative';
    riskLevel: 'low' | 'medium' | 'high';
  } {
    const savingsImpact = counter.total_amount - supplierOffer.total_amount;
    
    // Relationship impact based on concession size
    let relationshipImpact: 'positive' | 'neutral' | 'negative' = 'neutral';
    const concessionPct = supplierOffer.total_amount > 0
      ? (savingsImpact / supplierOffer.total_amount) * 100
      : 0;
    
    if (Math.abs(concessionPct) < 2) relationshipImpact = 'positive';
    else if (Math.abs(concessionPct) > 15) relationshipImpact = 'negative';

    // Risk based on power and round
    let riskLevel: 'low' | 'medium' | 'high' = 'low';
    if (powerIndex.interpretation === 'very_weak' || powerIndex.interpretation === 'weak') {
      riskLevel = 'high';
    } else if (Math.abs(concessionPct) > 15) {
      riskLevel = 'high';
    } else if (powerIndex.interpretation === 'balanced' || Math.abs(concessionPct) > 8) {
      riskLevel = 'medium';
    }

    return {
      savingsImpact: Math.round(savingsImpact * 100) / 100,
      relationshipImpact,
      riskLevel,
    };
  }

  private scorePackage(
    issues: Array<{ id: string; targetValue: any; walkAwayValue: any; priority: string }>,
    style: 'conservative' | 'balanced' | 'aggressive'
  ): number {
    let score = 0;
    
    for (const issue of issues) {
      const priorityWeight = { critical: 4, high: 3, medium: 2, low: 1 }[issue.priority] || 1;
      
      let achievement = 0;
      if (style === 'conservative' && issue.priority === 'critical') {
        achievement = 1; // Full achievement on critical
      } else if (style === 'balanced') {
        achievement = 0.7; // Partial achievement
      } else if (style === 'aggressive') {
        achievement = 0.9; // Push hard
      }
      
      score += priorityWeight * achievement;
    }
    
    return score;
  }

  private buildPackage(
    issues: Array<{ id: string; targetValue: any; walkAwayValue: any; priority: string }>,
    style: 'conservative' | 'balanced' | 'aggressive'
  ): Record<string, any> {
    const offers: Record<string, any> = {};
    
    for (const issue of issues) {
      let value;
      
      if (style === 'conservative') {
        value = issue.priority === 'critical' ? issue.targetValue : issue.walkAwayValue;
      } else if (style === 'balanced') {
        // Midpoint between target and walk-away
        if (typeof issue.targetValue === 'number' && typeof issue.walkAwayValue === 'number') {
          value = (issue.targetValue + issue.walkAwayValue) / 2;
        } else {
          value = issue.targetValue;
        }
      } else {
        value = issue.targetValue;
      }
      
      offers[issue.id] = value;
    }
    
    return offers;
  }

  private generateTradeOffs(
    issues: Array<{ id: string; name: string; targetValue: any; walkAwayValue: any; priority: string; negotiable: boolean }>,
    session: NegotiationSession
  ): Array<{ give: string; receive: string; rationale: string }> {
    const trades = [];
    
    // Group issues by importance
    const criticalIssues = issues.filter(i => i.priority === 'critical' && i.negotiable);
    const flexibleIssues = issues.filter(i => (i.priority === 'medium' || i.priority === 'low') && i.negotiable);
    
    // Trade flexible issues for critical wins
    for (const critical of criticalIssues.slice(0, 3)) {
      for (const flexible of flexibleIssues.slice(0, 3)) {
        trades.push({
          give: flexible.name,
          receive: critical.name,
          rationale: `Concede on ${flexible.name} (${flexible.priority}) to secure ${critical.name} (${critical.priority})`,
        });
      }
    }
    
    return trades.slice(0, 6);
  }
}