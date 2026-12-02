import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NegotiationStrategy } from '../entities/negotiation-strategy.entity';
import { NegotiationSession } from '../entities/negotiation-session.entity';
import { SupplierNegotiationProfile } from '../entities/supplier-negotiation-profile.entity';
import { NegotiationRule } from '../entities/negotiation-rule.entity';
import { PriceBenchmark } from '../entities/price-benchmark.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ActivityService } from '../../activity/activity.service';

import {
  calculateZOPA,
  calculateOpeningAnchor,
  generateConcessionPlan,
  calculateCounterOffer,
  calculateNegotiationPowerIndex,
  optimizeConcessionSequence,
  NegotiationPosition,
  ConcessionPlan,
  ZOPA,
} from '../negotiation-math.util';

export interface StrategyRecommendation {
  strategyId: string;
  strategyName: string;
  type: string;
  matchScore: number;
  rationale: string;
  configuration: any;
}

export interface NegotiationAnalysis {
  zopa: ZOPA;
  powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>;
  recommendedStrategy: StrategyRecommendation | null;
  concessionPlan: ConcessionPlan | null;
  riskAssessment: {
    level: 'low' | 'medium' | 'high' | 'critical';
    factors: string[];
    mitigation: string[];
  };
  marketInsights: {
    benchmarkPrice?: number;
    marketTrend?: string;
    competitivePosition?: string;
  };
}

export interface CounterOfferRecommendation {
  counterOffer: number;
  concession: number;
  rationale: string;
  confidence: number;
  alternativeStrategies: Array<{
    strategy: string;
    counterOffer: number;
    pros: string[];
    cons: string[];
  }>;
  ruleChecks: Array<{
    ruleId: string;
    ruleName: string;
    triggered: boolean;
    action: string;
    severity: string;
  }>;
}

@Injectable()
export class NegotiationStrategyEngine {
  private readonly logger = new Logger(NegotiationStrategyEngine.name);

  constructor(
    @InjectRepository(NegotiationStrategy)
    private readonly strategyRepo: Repository<NegotiationStrategy>,
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(SupplierNegotiationProfile)
    private readonly supplierProfileRepo: Repository<SupplierNegotiationProfile>,
    @InjectRepository(NegotiationRule)
    private readonly ruleRepo: Repository<NegotiationRule>,
    @InjectRepository(PriceBenchmark)
    private readonly benchmarkRepo: Repository<PriceBenchmark>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly activityService: ActivityService,
  ) {}

  /**
   * Analyze negotiation context and recommend optimal strategy
   */
  async analyzeNegotiationContext(
    organizationId: string,
    sessionId: string,
    userId: string
  ): Promise<NegotiationAnalysis> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy'],
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    // Get supplier profile
    const supplierProfile = await this.supplierProfileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: session.supplier_id },
    });

    // Get applicable benchmarks
    const benchmarks = await this.getRelevantBenchmarks(organizationId, session);

    // Get applicable strategies
    const strategies = await this.getApplicableStrategies(organizationId, session);

    // Get active rules
    const rules = await this.getActiveRules(organizationId, session);

    // Calculate ZOPA
    const ourPosition = this.extractPosition(session, 'buyer');
    const supplierPosition = this.extractPosition(session, 'supplier');
    const zopa = calculateZOPA(
      ourPosition.min,
      ourPosition.max,
      supplierPosition.min,
      supplierPosition.max
    );

    // Calculate negotiation power
    const powerIndex = calculateNegotiationPowerIndex({
      buyerSpendShare: await this.calculateBuyerSpendShare(organizationId, session.supplier_id),
      supplierDependency: await this.calculateSupplierDependency(organizationId, session.supplier_id),
      alternativeSuppliers: await this.countAlternativeSuppliers(organizationId, session),
      switchingCost: await this.estimateSwitchingCost(organizationId, session),
      marketConcentration: await this.getMarketConcentration(organizationId, session),
      informationAsymmetry: await this.estimateInformationAsymmetry(supplierProfile),
      relationshipStrength: supplierProfile?.historical_performance?.success_rate ? supplierProfile.historical_performance.success_rate / 100 : 0.5,
      timePressure: this.calculateTimePressure(session),
    });

    // Recommend strategy
    const recommendedStrategy = await this.recommendStrategy(
      organizationId,
      session,
      supplierProfile,
      benchmarks,
      strategies,
      powerIndex,
      zopa
    );

    // Generate concession plan
    const concessionPlan = recommendedStrategy
      ? generateConcessionPlan(
          ourPosition.current,
          ourPosition.target,
          ourPosition.min,
          session.ai_configuration?.max_rounds || 10,
          recommendedStrategy.configuration?.concession_strategy?.type || 'gradual'
        )
      : null;

    // Risk assessment
    const riskAssessment = this.assessRisks(session, supplierProfile, zopa, powerIndex);

    // Market insights
    const marketInsights = await this.generateMarketInsights(organizationId, session, benchmarks);

    return {
      zopa,
      powerIndex,
      recommendedStrategy,
      concessionPlan,
      riskAssessment,
      marketInsights,
    };
  }

  /**
   * Generate counter-offer recommendation
   */
  async generateCounterOffer(
    organizationId: string,
    sessionId: string,
    supplierOffer: number,
    userId: string
  ): Promise<CounterOfferRecommendation> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy'],
    });

    if (!session) {
      throw new NotFoundException('Negotiation session not found');
    }

    const supplierProfile = await this.supplierProfileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: session.supplier_id },
    });

    const ourPosition = this.extractPosition(session, 'buyer');
    const supplierPosition = this.extractSupplierPosition(session, supplierOffer);

    const round = session.current_state?.round || 1;
    const maxRounds = session.ai_configuration?.max_rounds || 10;

    // Calculate base counter-offer
    const baseRecommendation = calculateCounterOffer(
      supplierOffer,
      ourPosition,
      supplierPosition,
      round,
      maxRounds,
      supplierProfile?.historical_performance?.success_rate ? supplierProfile.historical_performance.success_rate / 100 : 0.5
    );

    // Check rules
    const ruleChecks = await this.checkRules(organizationId, session, supplierOffer, baseRecommendation.counterOffer);

    // Generate alternative strategies
    const alternativeStrategies = this.generateAlternativeStrategies(
      supplierOffer,
      ourPosition,
      supplierPosition,
      round,
      maxRounds
    );

    // Apply rule modifications
    let finalCounterOffer = baseRecommendation.counterOffer;
    let finalConcession = baseRecommendation.concession;
    let finalRationale = baseRecommendation.rationale;
    let finalConfidence = baseRecommendation.confidence;

    for (const check of ruleChecks) {
      if (check.triggered && check.severity === 'block') {
        finalCounterOffer = ourPosition.current; // Hold position
        finalConcession = 0;
        finalRationale = `Blocked by rule: ${check.ruleName} - ${check.message}`;
        finalConfidence = 0.1;
        break;
      } else if (check.triggered && check.action === 'modify_offer' && check.parameters?.adjusted_value) {
        finalCounterOffer = check.parameters.adjusted_value;
        finalConcession = ourPosition.current - finalCounterOffer;
        finalRationale += ` | Modified by rule: ${check.ruleName}`;
      } else if (check.triggered && check.action === 'require_approval') {
        finalRationale += ` | Requires approval: ${check.ruleName}`;
      }
    }

    // Audit the recommendation
    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_counter_offer_recommended',
      resource_type: 'negotiation_session',
      resource_id: sessionId,
      metadata: {
        supplier_offer: supplierOffer,
        recommended_counter: finalCounterOffer,
        concession: finalConcession,
        confidence: finalConfidence,
        rules_triggered: ruleChecks.filter(r => r.triggered).map(r => r.ruleId),
      },
    });

    return {
      counterOffer: finalCounterOffer,
      concession: finalConcession,
      rationale: finalRationale,
      confidence: finalConfidence,
      alternativeStrategies,
      ruleChecks,
    };
  }

  /**
   * Get recommended negotiation strategy for a context
   */
  async recommendStrategy(
    organizationId: string,
    session: NegotiationSession,
    supplierProfile: SupplierNegotiationProfile | null,
    benchmarks: PriceBenchmark[],
    strategies: NegotiationStrategy[],
    powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>,
    zopa: ZOPA
  ): Promise<StrategyRecommendation | null> {
    if (strategies.length === 0) return null;

    let bestStrategy: StrategyRecommendation | null = null;
    let bestScore = -1;

    for (const strategy of strategies) {
      let score = 0;
      const rationale: string[] = [];

      // Type matching
      if (this.strategyTypeMatches(session.type, strategy.type)) {
        score += 30;
        rationale.push(`Strategy type ${strategy.type} matches negotiation type ${session.type}`);
      }

      // Context applicability
      if (this.isStrategyApplicable(strategy, session)) {
        score += 20;
        rationale.push('Strategy applicable to current context');
      }

      // Power alignment
      if (this.alignsWithPowerIndex(strategy, powerIndex)) {
        score += 15;
        rationale.push('Strategy aligns with negotiation power');
      }

      // ZOPA compatibility
      if (this.compatibleWithZOPA(strategy, zopa)) {
        score += 15;
        rationale.push('Strategy compatible with ZOPA');
      }

      // Supplier profile alignment
      if (supplierProfile && this.alignsWithSupplierProfile(strategy, supplierProfile)) {
        score += 10;
        rationale.push('Strategy aligns with supplier profile');
      }

      // Historical success
      if (strategy.success_rate && strategy.success_rate > 60) {
        score += 10;
        rationale.push(`High historical success rate: ${strategy.success_rate}%`);
      }

      // Usage and learning
      if (strategy.usage_count > 5 && strategy.configuration?.learning?.enabled) {
        score += 5;
        rationale.push('Strategy has learning enabled with sufficient usage');
      }

      if (score > bestScore) {
        bestScore = score;
        bestStrategy = {
          strategyId: strategy.id,
          strategyName: strategy.name,
          type: strategy.type,
          matchScore: Math.min(100, score),
          rationale: rationale.join('; '),
          configuration: strategy.configuration,
        };
      }
    }

    return bestStrategy;
  }

  /**
   * Create a new negotiation strategy
   */
  async createStrategy(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: string;
      configuration?: any;
      tactics?: any[];
      guardrails?: any;
      ai_prompts?: any;
      applicable_contexts?: any[];
    }
  ): Promise<NegotiationStrategy> {
    // If this is set as default, unset other defaults
    if (data.configuration?.is_default) {
      await this.strategyRepo.update(
        { organization_id: organizationId, is_default: true },
        { is_default: false }
      );
    }

    const strategy = this.strategyRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description,
      type: data.type as any,
      configuration: data.configuration || {},
      tactics: data.tactics || [],
      guardrails: data.guardrails || {},
      ai_prompts: data.ai_prompts || {},
      applicable_contexts: data.applicable_contexts || [],
      created_by: userId,
    });

    const saved = await this.strategyRepo.save(strategy);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'negotiation_strategy_created',
      resource_type: 'negotiation_strategy',
      resource_id: saved.id,
      metadata: { name: saved.name, type: saved.type },
    });

    return saved;
  }

  /**
   * Update strategy based on negotiation outcomes (learning)
   */
  async updateStrategyFromOutcome(
    organizationId: string,
    strategyId: string,
    outcome: {
      success: boolean;
      savings_percentage?: number;
      rounds: number;
      duration_minutes: number;
      supplier_concessions: any[];
      our_concessions: any[];
    }
  ): Promise<void> {
    const strategy = await this.strategyRepo.findOne({
      where: { id: strategyId, organization_id: organizationId },
    });

    if (!strategy || !strategy.configuration?.learning?.enabled) return;

    // Update usage statistics
    strategy.usage_count += 1;
    
    if (outcome.success) {
      const currentSuccessRate = strategy.success_rate || 0;
      const currentAvgSavings = strategy.average_savings || 0;
      const currentAvgRounds = strategy.average_rounds || 0;
      
      strategy.success_rate = Math.round(
        (currentSuccessRate * (strategy.usage_count - 1) + 100) / strategy.usage_count * 100
      ) / 100;
      
      if (outcome.savings_percentage !== undefined) {
        strategy.average_savings = Math.round(
          (currentAvgSavings * (strategy.usage_count - 1) + outcome.savings_percentage) / strategy.usage_count * 100
        ) / 100;
      }
      
      strategy.average_rounds = Math.round(
        (currentAvgRounds * (strategy.usage_count - 1) + outcome.rounds) / strategy.usage_count
      );
    }

    // Learn from concessions
    if (strategy.configuration.learning.update_frequency === 'per_session') {
      await this.learnFromConcessions(strategy, outcome);
    }

    await this.strategyRepo.save(strategy);
  }

  /**
   * Get strategy performance analytics
   */
  async getStrategyAnalytics(
    organizationId: string,
    strategyId?: string
  ): Promise<{
    strategies: Array<{
      id: string;
      name: string;
      type: string;
      usage_count: number;
      success_rate: number;
      average_savings: number;
      average_rounds: number;
      trend: 'improving' | 'stable' | 'declining';
    }>;
    overall: {
      total_strategies: number;
      avg_success_rate: number;
      avg_savings: number;
      best_performing_type: string;
    };
  }> {
    const query = this.strategyRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .andWhere('s.is_active = true');

    if (strategyId) {
      query.andWhere('s.id = :strategyId', { strategyId });
    }

    const strategies = await query.getMany();

    const strategyAnalytics = strategies.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      usage_count: s.usage_count,
      success_rate: s.success_rate || 0,
      average_savings: s.average_savings || 0,
      average_rounds: s.average_rounds || 0,
      trend: this.calculateTrend(s),
    }));

    const overall = {
      total_strategies: strategies.length,
      avg_success_rate: strategies.length > 0
        ? strategies.reduce((sum, s) => sum + (s.success_rate || 0), 0) / strategies.length
        : 0,
      avg_savings: strategies.length > 0
        ? strategies.reduce((sum, s) => sum + (s.average_savings || 0), 0) / strategies.length
        : 0,
      best_performing_type: this.getBestPerformingType(strategies),
    };

    return { strategies: strategyAnalytics, overall };
  }

  // ==================== Private Helper Methods ====================

  private async getRelevantBenchmarks(
    organizationId: string,
    session: NegotiationSession
  ): Promise<PriceBenchmark[]> {
    const category = session.context?.category;
    const subcategory = session.context?.subcategory;

    return this.benchmarkRepo.find({
      where: {
        organization_id: organizationId,
        category: category || '',
        subcategory: subcategory || '',
        status: 'approved' as any,
        effective_date: LessThanOrEqual(new Date()),
      },
      order: { effective_date: 'DESC' },
      take: 10,
    });
  }

  private async getApplicableStrategies(
    organizationId: string,
    session: NegotiationSession
  ): Promise<NegotiationStrategy[]> {
    return this.strategyRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
      },
      order: { is_default: 'DESC', success_rate: 'DESC' },
    });
  }

  private async getActiveRules(
    organizationId: string,
    session: NegotiationSession
  ): Promise<NegotiationRule[]> {
    return this.ruleRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
      },
      order: { priority: 'ASC' },
    });
  }

  private extractPosition(session: NegotiationSession, party: 'buyer' | 'supplier'): NegotiationPosition {
    const context = session.context || {};
    const currentState: any = session.current_state || {};
    
    if (party === 'buyer') {
      return {
        min: context.target_price || context.current_price * 0.7 || 0,
        target: context.target_price || context.current_price * 0.85 || 0,
        max: context.current_price || 0,
        current: currentState.current_offer?.price || context.current_price || 0,
      };
    } else {
      return {
        min: context.current_price * 0.9 || 0,
        target: context.current_price * 1.05 || 0,
        max: context.current_price * 1.2 || 0,
        current: currentState.last_counter_offer?.price || context.current_price * 1.1 || 0,
      };
    }
  }

  private extractSupplierPosition(session: NegotiationSession, supplierOffer: number): NegotiationPosition {
    const context = session.context || {};
    return {
      min: context.current_price * 0.9 || supplierOffer * 0.95,
      target: supplierOffer,
      max: context.current_price * 1.2 || supplierOffer * 1.1,
      current: supplierOffer,
    };
  }

  private async calculateBuyerSpendShare(organizationId: string, supplierId: string): Promise<number> {
    // This would query actual spend data - simplified for now
    return 0.3;
  }

  private async calculateSupplierDependency(organizationId: string, supplierId: string): Promise<number> {
    // This would calculate based on sole-source items, critical components, etc.
    return 0.4;
  }

  private async countAlternativeSuppliers(organizationId: string, session: NegotiationSession): Promise<number> {
    const category = session.context?.category;
    if (!category) return 3;
    
    // This would query supplier database for alternatives
    return 3;
  }

  private async estimateSwitchingCost(organizationId: string, session: NegotiationSession): Promise<number> {
    // Based on qualification requirements, tooling, certifications, etc.
    return 0.5;
  }

  private async getMarketConcentration(organizationId: string, session: NegotiationSession): Promise<number> {
    // HHI or similar concentration measure
    return 0.4;
  }

  private estimateInformationAsymmetry(supplierProfile: SupplierNegotiationProfile | null): number {
    if (!supplierProfile) return 0.7;
    
    const behavioral: any = supplierProfile.behavioral_patterns || {};
    let asymmetry = 0.5;
    
    if (behavioral.shares_information === 'minimal') asymmetry += 0.2;
    else if (behavioral.shares_information === 'guarded') asymmetry += 0.1;
    else if (behavioral.shares_information === 'open') asymmetry -= 0.2;
    
    if (behavioral.responds_to_data === 'poorly') asymmetry += 0.1;
    else if (behavioral.responds_to_data === 'negatively') asymmetry += 0.15;
    
    return Math.max(0, Math.min(1, asymmetry));
  }

  private calculateTimePressure(session: NegotiationSession): number {
    if (!session.expires_at) return 0.2;
    
    const now = new Date();
    const hoursUntilExpiry = (session.expires_at.getTime() - now.getTime()) / (1000 * 60 * 60);
    
    if (hoursUntilExpiry < 24) return 0.9;
    if (hoursUntilExpiry < 72) return 0.7;
    if (hoursUntilExpiry < 168) return 0.5;
    return 0.2;
  }

  private async checkRules(
    organizationId: string,
    session: NegotiationSession,
    supplierOffer: number,
    ourCounterOffer: number
  ): Promise<Array<{
    ruleId: string;
    ruleName: string;
    triggered: boolean;
    action: string;
    severity: string;
    message?: string;
    parameters?: any;
  }>> {
    const rules = await this.getActiveRules(organizationId, session);
    const results = [];

    for (const rule of rules) {
      const triggered = this.evaluateRuleCondition(rule, session, supplierOffer, ourCounterOffer);
      
      results.push({
        ruleId: rule.id,
        ruleName: rule.name,
        triggered,
        action: rule.action?.type || 'none',
        severity: rule.severity,
        message: rule.action?.message,
        parameters: rule.action?.parameters,
      });
    }

    return results;
  }

  private evaluateRuleCondition(
    rule: NegotiationRule,
    session: NegotiationSession,
    supplierOffer: number,
    ourCounterOffer: number
  ): boolean {
    if (!rule.condition) return false;

    const context = {
      supplier_offer: supplierOffer,
      our_counter: ourCounterOffer,
      round: session.current_state?.round || 1,
      concession_made: session.current_state?.current_offer 
        ? session.current_state.current_offer.price - ourCounterOffer 
        : 0,
      session_value: session.context?.estimated_volume * session.context?.current_price || 0,
      ...session.context,
    };

    const fieldValue = this.getNestedValue(context, rule.condition.field);
    const conditionValue = rule.condition.value;

    switch (rule.condition.operator) {
      case 'eq': return fieldValue === conditionValue;
      case 'neq': return fieldValue !== conditionValue;
      case 'gt': return fieldValue > conditionValue;
      case 'gte': return fieldValue >= conditionValue;
      case 'lt': return fieldValue < conditionValue;
      case 'lte': return fieldValue <= conditionValue;
      case 'in': return Array.isArray(conditionValue) && conditionValue.includes(fieldValue);
      case 'nin': return Array.isArray(conditionValue) && !conditionValue.includes(fieldValue);
      default: return false;
    }
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private generateAlternativeStrategies(
    supplierOffer: number,
    ourPosition: NegotiationPosition,
    supplierPosition: NegotiationPosition,
    round: number,
    maxRounds: number
  ): Array<{
    strategy: string;
    counterOffer: number;
    pros: string[];
    cons: string[];
  }> {
    const alternatives = [];

    // Aggressive strategy
    const aggressive = calculateCounterOffer(supplierOffer, ourPosition, supplierPosition, round, maxRounds, 0.2);
    alternatives.push({
      strategy: 'aggressive',
      counterOffer: aggressive.counterOffer,
      pros: ['Maximizes savings', 'Strong anchoring', 'Signals resolve'],
      cons: ['Risk of walk-away', 'Damages relationship', 'May trigger escalation'],
    });

    // Collaborative strategy
    const collaborative = calculateCounterOffer(supplierOffer, ourPosition, supplierPosition, round, maxRounds, 0.8);
    alternatives.push({
      strategy: 'collaborative',
      counterOffer: collaborative.counterOffer,
      pros: ['Builds relationship', 'Encourages reciprocity', 'Sustainable long-term'],
      cons: ['May leave value on table', 'Perceived as weak', 'Slower progress'],
    });

    // Split-the-difference
    const midpoint = (ourPosition.current + supplierOffer) / 2;
    alternatives.push({
      strategy: 'split_difference',
      counterOffer: Math.round(midpoint * 100) / 100,
      pros: ['Fair perception', 'Quick resolution', 'Mutual satisfaction'],
      cons: ['May not reflect true value', 'Ignores leverage', 'Habit-forming'],
    });

    return alternatives;
  }

  private assessRisks(
    session: NegotiationSession,
    supplierProfile: SupplierNegotiationProfile | null,
    zopa: ZOPA,
    powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>
  ): {
    level: 'low' | 'medium' | 'high' | 'critical';
    factors: string[];
    mitigation: string[];
  } {
    const factors: string[] = [];
    const mitigation: string[] = [];
    let riskScore = 0;

    if (!zopa.exists) {
      factors.push('No Zone of Possible Agreement - fundamental price gap');
      mitigation.push('Reassess requirements or explore alternative suppliers');
      mitigation.push('Consider value engineering or specification changes');
      riskScore += 40;
    } else if (zopa.overlapSize !== undefined && zopa.overlapSize < (zopa.buyerRange.max - zopa.buyerRange.min) * 0.1) {
      factors.push('Very narrow ZOPA - limited room for agreement');
      mitigation.push('Focus on non-price terms to create value');
      mitigation.push('Explore creative deal structures');
      riskScore += 20;
    }

    if (powerIndex.interpretation === 'weak' || powerIndex.interpretation === 'very_weak') {
      factors.push(`Weak negotiation power (${powerIndex.interpretation})`);
      mitigation.push('Strengthen alternatives before negotiating');
      mitigation.push('Consider coalition buying or volume pooling');
      riskScore += 25;
    }

    if (supplierProfile) {
      if (supplierProfile.behavioral_patterns?.walks_away_easily) {
        factors.push('Supplier known to walk away easily');
        mitigation.push('Prepare strong BATNA');
        mitigation.push('Avoid aggressive anchoring');
        riskScore += 15;
      }

      if (supplierProfile.behavioral_patterns?.uses_time_pressure) {
        factors.push('Supplier uses time pressure tactics');
        mitigation.push('Set clear timeline expectations early');
        mitigation.push('Avoid artificial deadlines');
        riskScore += 10;
      }

      if (supplierProfile.risk_factors?.financial_stability === 'low') {
        factors.push('Supplier financial instability risk');
        mitigation.push('Request financial guarantees');
        mitigation.push('Structure payments with milestones');
        riskScore += 20;
      }
    }

    if (session.ai_configuration?.autonomy_level && session.ai_configuration.autonomy_level > 0.8) {
      factors.push('High AI autonomy - limited human oversight');
      mitigation.push('Enable approval checkpoints');
      mitigation.push('Set stricter guardrails');
      riskScore += 10;
    }

    let level: 'low' | 'medium' | 'high' | 'critical';
    if (riskScore >= 60) level = 'critical';
    else if (riskScore >= 40) level = 'high';
    else if (riskScore >= 20) level = 'medium';
    else level = 'low';

    return { level, factors, mitigation };
  }

  private async generateMarketInsights(
    organizationId: string,
    session: NegotiationSession,
    benchmarks: PriceBenchmark[]
  ): Promise<{
    benchmarkPrice?: number;
    marketTrend?: string;
    competitivePosition?: string;
  }> {
    if (benchmarks.length === 0) return {};

    const latestBenchmark = benchmarks[0];
    
    return {
      benchmarkPrice: latestBenchmark.benchmark_price,
      marketTrend: latestBenchmark.market_context?.market_trend,
      competitivePosition: this.assessCompetitivePosition(session, latestBenchmark),
    };
  }

  private assessCompetitivePosition(
    session: NegotiationSession,
    benchmark: PriceBenchmark
  ): string {
    const currentPrice = session.context?.current_price || 0;
    const benchmarkPrice = benchmark.benchmark_price;
    
    if (currentPrice <= benchmarkPrice * 0.9) return 'advantaged';
    if (currentPrice <= benchmarkPrice * 1.1) return 'at_market';
    if (currentPrice <= benchmarkPrice * 1.2) return 'disadvantaged';
    return 'significantly_disadvantaged';
  }

  private strategyTypeMatches(sessionType: string, strategyType: string): boolean {
    const typeMap: Record<string, string[]> = {
      'price': ['competitive', 'anchoring', 'principled', 'data_driven'],
      'volume_discount': ['collaborative', 'principled', 'relationship'],
      'payment_terms': ['principled', 'collaborative', 'time_based'],
      'delivery_terms': ['collaborative', 'principled'],
      'contract_renewal': ['relationship', 'collaborative', 'principled'],
      'new_contract': ['data_driven', 'principled', 'competitive'],
      'dispute_resolution': ['principled', 'collaborative', 'relationship'],
    };
    
    return typeMap[sessionType]?.includes(strategyType) || strategyType === 'custom';
  }

  private isStrategyApplicable(strategy: NegotiationStrategy, session: NegotiationSession): boolean {
    if (!strategy.applicable_contexts || strategy.applicable_contexts.length === 0) return true;
    
    return strategy.applicable_contexts.some(ctx => {
      if (ctx.category && ctx.category !== session.context?.category) return false;
      if (ctx.supplier_tier && ctx.supplier_tier.length > 0) {
        // Would check supplier tier
      }
      if (ctx.spend_range) {
        const spend = session.context?.estimated_volume * session.context?.current_price || 0;
        if (spend < ctx.spend_range.min || spend > (ctx.spend_range.max || Infinity)) return false;
      }
      return true;
    });
  }

  private alignsWithPowerIndex(strategy: NegotiationStrategy, powerIndex: ReturnType<typeof calculateNegotiationPowerIndex>): boolean {
    const config = strategy.configuration || {};
    
    if (powerIndex.interpretation === 'very_strong' || powerIndex.interpretation === 'strong') {
      return ['competitive', 'anchoring', 'data_driven'].includes(strategy.type) ||
             config.opening_position?.strategy === 'aggressive';
    } else if (powerIndex.interpretation === 'weak' || powerIndex.interpretation === 'very_weak') {
      return ['collaborative', 'relationship', 'principled'].includes(strategy.type) ||
             config.opening_position?.strategy === 'reasonable';
    }
    return true; // Balanced power works with most strategies
  }

  private compatibleWithZOPA(strategy: NegotiationStrategy, zopa: ZOPA): boolean {
    if (!zopa.exists) return false;
    
    const config = strategy.configuration || {};
    const walkAwayEnabled = config.walk_away?.enabled;
    
    if (walkAwayEnabled && !zopa.exists) return false;
    
    return true;
  }

  private alignsWithSupplierProfile(strategy: NegotiationStrategy, profile: SupplierNegotiationProfile): boolean {
    const config = strategy.configuration || {};
    const behavioral: any = profile.behavioral_patterns || {};
    
    if (profile.negotiation_style === 'competitive' && strategy.type === 'collaborative') {
      return false; // Mismatch
    }
    
    if (behavioral.responds_to_data === 'well' && strategy.type === 'data_driven') {
      return true;
    }
    
    if (behavioral.values_relationship === 'high' && strategy.type === 'relationship') {
      return true;
    }
    
    return true;
  }

  private async learnFromConcessions(
    strategy: NegotiationStrategy,
    outcome: {
      supplier_concessions: any[];
      our_concessions: any[];
    }
  ): Promise<void> {
    // Analyze concession patterns and update strategy
    const ourTotalConcession = outcome.our_concessions.reduce((sum, c) => sum + (c.value_given || 0), 0);
    const supplierTotalConcession = outcome.supplier_concessions.reduce((sum, c) => sum + (c.value_given || 0), 0);
    
    const reciprocityRatio = ourTotalConcession > 0 ? supplierTotalConcession / ourTotalConcession : 0;
    
    if (reciprocityRatio < 0.5 && strategy.configuration.concession_strategy?.require_reciprocity) {
      // Supplier not reciprocating - adjust strategy
      strategy.configuration.concession_strategy.concession_pace = 'slow';
    }
  }

  private calculateTrend(strategy: NegotiationStrategy): 'improving' | 'stable' | 'declining' {
    // Simplified - would compare recent vs historical performance
    if (strategy.success_rate && strategy.success_rate > 70) return 'improving';
    if (strategy.success_rate && strategy.success_rate < 40) return 'declining';
    return 'stable';
  }

  private getBestPerformingType(strategies: NegotiationStrategy[]): string {
    const typePerformance: Record<string, { total: number; count: number }> = {};
    
    for (const s of strategies) {
      if (!typePerformance[s.type]) {
        typePerformance[s.type] = { total: 0, count: 0 };
      }
      typePerformance[s.type].total += s.success_rate || 0;
      typePerformance[s.type].count++;
    }
    
    let bestType = 'principled';
    let bestScore = 0;
    
    for (const [type, perf] of Object.entries(typePerformance)) {
      const avg = perf.total / perf.count;
      if (avg > bestScore) {
        bestScore = avg;
        bestType = type;
      }
    }
    
    return bestType;
  }

  // Scheduled tasks
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailyStrategyOptimization(): Promise<void> {
    this.logger.log('Running daily strategy optimization');
    // Would analyze all strategies and optimize configurations
  }
}