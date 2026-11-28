import {
  Injectable,
  Logger } from '@nestjs/common';
import { InjectRepository,
  InjectDataSource } from '@nestjs/typeorm';
import {
  Repository,
  DataSource,
  In,
} from 'typeorm';

import { Quote } from '../../procurement/entities/quote.entity';
import { QuoteLineItem } from '../../procurement/entities/quote-line-item.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity'
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { LlmIntegrationService } from './llm-integration.service';

export interface NegotiationContext {
  quote_id: string;
  organization_id: string;
  target_price?: number;
  target_lead_time?: number;
  must_have_terms?: string[];
  nice_to_have_terms?: string[];
  walk_away_price?: number;
  walk_away_lead_time?: number;
  budget_constraint?: number;
  volume_commitment?: number;
  relationship_importance?: 'low' | 'medium' | 'high';
}

export interface NegotiationStrategy {
  approach: 'collaborative' | 'competitive' | 'compromise' | 'accommodating';
  opening_position: NegotiationPosition;
  target_position: NegotiationPosition;
  walk_away_position: NegotiationPosition;
  concessions: Concession[];
  tactics: NegotiationTactic[];
  batna: BATNA;
  timeline: NegotiationTimeline;
}

export interface NegotiationPosition {
  price: number;
  lead_time_days: number;
  payment_terms: string;
  warranty_months: number;
  other_terms: Record<string, any>;
}

export interface Concession {
  item: string;
  value: number;
  cost_to_us: number;
  value_to_supplier: number;
  priority: number; // 1 = first to concede
  condition?: string;
}

export interface NegotiationTactic {
  name: string;
  description: string;
  when_to_use: string;
  risk_level: 'low' | 'medium' | 'high';
}

export interface BATNA {
  description: string;
  estimated_cost: number;
  feasibility: 'high' | 'medium' | 'low';
  alternatives: AlternativeOption[];
}

export interface AlternativeOption {
  description: string;
  cost: number;
  lead_time: number;
  pros: string[];
  cons: string[];
}

export interface NegotiationTimeline {
  preparation_deadline: Date;
  first_contact_target: Date;
  negotiation_window_days: number;
  final_deadline: Date;
}

export interface NegotiationSimulationResult {
  scenario: string;
  probability: number;
  outcome: NegotiationOutcome;
  key_insights: string[];
}

export interface NegotiationOutcome {
  final_price: number;
  final_lead_time: number;
  final_terms: Record<string, any>;
  total_concessions_made: number;
  total_concessions_received: number;
  relationship_impact: 'positive' | 'neutral' | 'negative';
  satisfaction_score: number; // 0-100
}

export interface CounterOfferAnalysis {
  original_quote: Quote;
  counter_offer: Record<string, any>;
  analysis: OfferAnalysis;
  recommended_response: ResponseRecommendation;
}

export interface OfferAnalysis {
  price_movement: number; // percentage
  lead_time_movement: number; // days
  terms_changes: TermsChange[];
  concession_value: number;
  aggressiveness: 'low' | 'medium' | 'high';
  signals: string[];
}

export interface TermsChange {
  term: string;
  original: any;
  counter: any;
  impact: 'favorable' | 'unfavorable' | 'neutral';
  significance: 'high' | 'medium' | 'low';
}

export interface ResponseRecommendation {
  action: 'accept' | 'counter' | 'reject' | 'request_clarification';
  counter_offer?: Record<string, any>;
  reasoning: string[];
  talking_points: string[];
  risks: string[];
}

@Injectable()
export class NegotiationService {
  private readonly logger = new Logger(NegotiationService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    @InjectRepository(QuoteLineItem)
    private readonly lineItemRepo: Repository<QuoteLineItem>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    private readonly llmService: LlmIntegrationService,
  ) {}

  async developStrategy(context: NegotiationContext): Promise<NegotiationStrategy> {
    const quote = await this.quoteRepo.findOne({
      where: { id: context.quote_id },
      relations: ['supplier_profile', 'line_items', 'quote_request'],
    });

    if (!quote) throw new Error('Quote not found');

    const supplier = quote.supplier_profile;
    const marketData = await this.getMarketData(quote);
    const supplierProfile = await this.analyzeSupplier(supplier);

    // Determine negotiation approach
    const approach = this.determineApproach(context, supplierProfile, marketData);

    // Calculate positions
    const opening = this.calculateOpeningPosition(quote, context, marketData);
    const target = this.calculateTargetPosition(quote, context, marketData);
    const walkAway = this.calculateWalkAwayPosition(quote, context);

    // Design concessions
    const concessions = this.designConcessions(quote, context, marketData);

    // Select tactics
    const tactics = this.selectTactics(approach, supplierProfile, context);

    // Define BATNA
    const batna = await this.defineBATNA(context, quote, marketData);

    // Set timeline
    const timeline = this.setTimeline(quote);

    return {
      approach,
      opening_position: opening,
      target_position: target,
      walk_away_position: walkAway,
      concessions,
      tactics,
      batna,
      timeline,
    };
  }

  private async getMarketData(quote: Quote): Promise<any> {
    // Get competitive quotes for same items
    const componentNames = (quote.line_items || []).map((li) => li.component_name);

    const competitiveQuotes = await this.quoteRepo
      .createQueryBuilder('q')
      .innerJoin('q.line_items', 'li')
      .where('li.component_name IN (:...names)', { names: componentNames })
      .andWhere('q.status IN (:...statuses)', { statuses: ['accepted', 'converted'] })
      .andWhere('q.id != :quoteId', { quoteId: quote.id })
      .andWhere('q.created_at >= :since', { since: new Date(Date.now() - 180 * 86400000) })
      .orderBy('q.created_at', 'DESC')
      .limit(20)
      .getMany();

    // Calculate market benchmarks
    const benchmarks: Record<string, { avg: number; min: number; max: number; count: number }> = {};

    for (const cq of competitiveQuotes) {
      for (const item of cq.line_items || []) {
        if (!benchmarks[item.component_name]) {
          benchmarks[item.component_name] = { avg: 0, min: Infinity, max: 0, count: 0 };
        }
        const b = benchmarks[item.component_name];
        b.avg = (b.avg * b.count + Number(item.unit_price)) / (b.count + 1);
        b.min = Math.min(b.min, Number(item.unit_price));
        b.max = Math.max(b.max, Number(item.unit_price));
        b.count++;
      }
    }

    return { competitive_quotes: competitiveQuotes, benchmarks };
  }

  private async analyzeSupplier(supplier: SupplierProfile | null): Promise<any> {
    if (!supplier) return { type: 'unknown', power: 'medium' };

    // Get supplier's quote history
    const quoteCount = await this.quoteRepo.count({ where: { supplier_profile_id: supplier.id } });
    const acceptedQuotes = await this.quoteRepo.count({
      where: { supplier_profile_id: supplier.id, status: In(['accepted', 'converted']) },
    });

    const winRate = quoteCount > 0 ? acceptedQuotes / quoteCount : 0;

    // Determine supplier type and bargaining power
    let type = 'standard';
    let power = 'medium';

    if (supplier.is_premium || Number(supplier.trust_score || 0) >= 0.8) {
      type = 'strategic';
      power = 'high';
    } else if (winRate > 0.7) {
      type = 'preferred';
      power = 'medium-high';
    } else if (winRate < 0.3) {
      type = 'struggling';
      power = 'low';
    }

    return {
      type,
      power,
      win_rate: winRate,
      reliability: Number(supplier.reliability_score || 50),
      financial_health: Number(supplier.financial_health_score || 50),
      capacity_utilization: 0.5, // Neutral estimate; profile data does not expose current load.
      relationship_length: 0, // Would calculate from first quote
    };
  }

  private determineApproach(
    context: NegotiationContext,
    supplierProfile: any,
    marketData: any,
  ): NegotiationStrategy['approach'] {
    // High relationship importance + strong supplier = collaborative
    if (context.relationship_importance === 'high' && supplierProfile.power === 'high') {
      return 'collaborative';
    }

    // Strong market alternatives + low relationship = competitive
    if (Object.keys(marketData.benchmarks).length > 3 && context.relationship_importance !== 'high') {
      return 'competitive';
    }

    // Balanced = compromise
    if (supplierProfile.power === 'medium' && Object.keys(marketData.benchmarks).length > 1) {
      return 'compromise';
    }

    // Weak position = accommodating
    return 'accommodating';
  }

  private calculateOpeningPosition(
    quote: Quote,
    context: NegotiationContext,
    marketData: any,
  ): NegotiationPosition {
    const currentPrice = Number(quote.total_amount || 0);
    const benchmarkPrice = this.calculateBenchmarkPrice(quote, marketData);

    // Open at 10-15% below target (anchor low)
    const targetPrice = context.target_price || benchmarkPrice * 0.95;
    const openingPrice = Math.round(targetPrice * 0.88);

    const currentLeadTime = Math.max(...(quote.line_items || []).map((li) => Number(li.lead_time_days || 30)));
    const targetLeadTime = context.target_lead_time || Math.max(14, currentLeadTime - 7);
    const openingLeadTime = Math.max(7, targetLeadTime - 7);

    return {
      price: openingPrice,
      lead_time_days: openingLeadTime,
      payment_terms: 'Net 60', // Open with better terms
      warranty_months: 24,
      other_terms: {
        volume_discount: '5% at 2x quantity',
        price_lock: '12 months',
        quality_penalty: '2% per defect',
      },
    };
  }

  private calculateTargetPosition(
    quote: Quote,
    context: NegotiationContext,
    marketData: any,
  ): NegotiationPosition {
    const benchmarkPrice = this.calculateBenchmarkPrice(quote, marketData);
    const targetPrice = context.target_price || Math.round(benchmarkPrice * 0.95);

    return {
      price: targetPrice,
      lead_time_days: context.target_lead_time || Math.max(14, Math.max(...(quote.line_items || []).map((li) => Number(li.lead_time_days || 30))) - 7),
      payment_terms: 'Net 45',
      warranty_months: 18,
      other_terms: {
        volume_discount: '3% at 1.5x quantity',
        price_lock: '6 months',
      },
    };
  }

  private calculateWalkAwayPosition(
    quote: Quote,
    context: NegotiationContext,
  ): NegotiationPosition {
    const currentPrice = Number(quote.total_amount || 0);

    return {
      price: context.walk_away_price || Math.round(currentPrice * 1.05),
      lead_time_days: context.walk_away_lead_time || Math.max(...(quote.line_items || []).map((li) => Number(li.lead_time_days || 30))) + 14,
      payment_terms: quote.payment_terms || 'Net 30',
      warranty_months: 12,
      other_terms: {},
    };
  }

  private calculateBenchmarkPrice(quote: Quote, marketData: any): number {
    if (!quote.line_items?.length) return Number(quote.total_amount || 0);

    let totalBenchmark = 0;
    let hasBenchmark = false;

    for (const item of quote.line_items) {
      const benchmark = marketData.benchmarks[item.component_name];
      if (benchmark && benchmark.count >= 3) {
        totalBenchmark += benchmark.avg * Number(item.quantity);
        hasBenchmark = true;
      }
    }

    if (hasBenchmark) return Math.round(totalBenchmark);

    // Fallback to current quote total
    return Number(quote.total_amount || 0);
  }

  private designConcessions(
    quote: Quote,
    context: NegotiationContext,
    marketData: any,
  ): Concession[] {
    const concessions: Concession[] = [];
    const benchmarkPrice = this.calculateBenchmarkPrice(quote, marketData);
    const currentPrice = Number(quote.total_amount || 0);
    const priceGap = currentPrice - benchmarkPrice;

    // Price concession (most valuable)
    if (priceGap > 0) {
      concessions.push({
        item: 'Unit price reduction',
        value: Math.round(priceGap * 0.5), // Concede half the gap
        cost_to_us: Math.round(priceGap * 0.5),
        value_to_supplier: Math.round(priceGap * 0.7), // Supplier values it more
        priority: 3, // Concede later
        condition: 'In exchange for volume commitment or longer contract',
      });
    }

    // Payment terms concession
    concessions.push({
      item: 'Payment terms improvement',
      value: 0, // No direct cost
      cost_to_us: currentPrice * 0.01, // Cost of capital for 15 days
      value_to_supplier: currentPrice * 0.02, // Supplier values cash flow
      priority: 1, // Concede first - low cost, high value to supplier
      condition: 'In exchange for price reduction',
    });

    // Lead time concession
    concessions.push({
      item: 'Extended lead time',
      value: 7, // days
      cost_to_us: 0,
      value_to_supplier: currentPrice * 0.01,
      priority: 2,
      condition: 'If supplier cannot meet target lead time',
    });

    // Warranty concession
    concessions.push({
      item: 'Warranty extension',
      value: 6, // months
      cost_to_us: currentPrice * 0.005,
      value_to_supplier: currentPrice * 0.01,
      priority: 4,
    });

    // Volume commitment (our concession)
    if (context.volume_commitment) {
      concessions.push({
        item: 'Volume commitment',
        value: context.volume_commitment,
        cost_to_us: 0,
        value_to_supplier: benchmarkPrice * 0.1,
        priority: 1, // Offer early to anchor value
        condition: 'In exchange for 5% price reduction',
      });
    }

    return concessions.sort((a, b) => a.priority - b.priority);
  }

  private selectTactics(
    approach: NegotiationStrategy['approach'],
    supplierProfile: any,
    context: NegotiationContext,
  ): NegotiationTactic[] {
    const allTactics: NegotiationTactic[] = [
      {
        name: 'Anchoring',
        description: 'Open with aggressive but credible position to set reference point',
        when_to_use: 'First offer',
        risk_level: 'medium',
      },
      {
        name: 'Boulwarism',
        description: 'Make single, fair, final offer - take it or leave it',
        when_to_use: 'When you have strong BATNA and time pressure',
        risk_level: 'high',
      },
      {
        name: 'Nibbling',
        description: 'Ask for small concessions after agreement in principle',
        when_to_use: 'Near close, for minor terms',
        risk_level: 'low',
      },
      {
        name: 'Good Cop / Bad Cop',
        description: 'Use team dynamics - one tough, one reasonable',
        when_to_use: 'Multi-party negotiations',
        risk_level: 'medium',
      },
      {
        name: 'Flinching',
        description: 'Show visible surprise at their offer to signal unacceptability',
        when_to_use: 'When they make first offer',
        risk_level: 'low',
      },
      {
        name: 'Silence',
        description: 'Pause after their offer to create pressure',
        when_to_use: 'After any offer',
        risk_level: 'low',
      },
      {
        name: 'Bracketing',
        description: 'Counter such that your target is midpoint',
        when_to_use: 'When countering their offer',
        risk_level: 'medium',
      },
      {
        name: 'Trade-offs / Logrolling',
        description: 'Concede on low-priority items for high-priority gains',
        when_to_use: 'Throughout negotiation',
        risk_level: 'low',
      },
      {
        name: 'Future Business Promise',
        description: 'Offer future volume for current concessions',
        when_to_use: 'When supplier values relationship',
        risk_level: 'low',
      },
      {
        name: 'Competitive Pressure',
        description: 'Reference alternative suppliers/quotes',
        when_to_use: 'When you have alternatives',
        risk_level: 'medium',
      },
    ];

    // Select tactics based on approach
    let selected = [];

    switch (approach) {
      case 'collaborative':
        selected = ['Trade-offs / Logrolling', 'Future Business Promise', 'Silence', 'Anchoring'];
        break;
      case 'competitive':
        selected = ['Competitive Pressure', 'Anchoring', 'Bracketing', 'Flinching'];
        break;
      case 'compromise':
        selected = ['Bracketing', 'Trade-offs / Logrolling', 'Nibbling', 'Silence'];
        break;
      case 'accommodating':
        selected = ['Future Business Promise', 'Silence', 'Trade-offs / Logrolling'];
        break;
    }

    // Add relationship-specific tactics
    if (context.relationship_importance === 'high') {
      selected = [...new Set([...selected, 'Future Business Promise', 'Trade-offs / Logrolling'])];
    }

    // Add supplier-specific tactics
    if (supplierProfile.power === 'high') {
      selected = [...new Set([...selected, 'Future Business Promise', 'Silence'])];
    }

    return allTactics.filter((t) => selected.includes(t.name));
  }

  private async defineBATNA(
    context: NegotiationContext,
    quote: Quote,
    marketData: any,
  ): Promise<BATNA> {
    const alternatives: AlternativeOption[] = [];

    // Alternative 1: Other suppliers from competitive quotes
    for (const cq of marketData.competitive_quotes.slice(0, 3)) {
      alternatives.push({
        description: `Switch to ${cq.supplier_profile?.company_name || 'alternative supplier'}`,
        cost: Number(cq.total_amount || 0),
        lead_time: Math.max(...(cq.line_items || []).map((li) => Number(li.lead_time_days || 30))),
        pros: ['Established pricing', 'Known quality'],
        cons: ['Requalification needed', 'Relationship reset'],
      });
    }

    // Alternative 2: Internal manufacturing
    alternatives.push({
      description: 'In-house production',
      cost: Number(quote.total_amount || 0) * 1.2,
      lead_time: 60,
      pros: ['Full control', 'IP protection', 'Long-term cost savings'],
      cons: ['High capex', 'Long setup', 'Resource intensive'],
    });

    // Alternative 3: Redesign/Substitute
    alternatives.push({
      description: 'Component redesign or substitution',
      cost: Number(quote.total_amount || 0) * 0.8,
      lead_time: 90,
      pros: ['Potential cost reduction', 'Supply chain simplification'],
      cons: ['Engineering effort', 'Requalification', 'Risk of delays'],
    });

    const bestAlt = alternatives.reduce((best, current) =>
      current.cost < best.cost ? current : best,
    );

    return {
      description: `Best alternative: ${bestAlt.description} at ₹${bestAlt.cost.toLocaleString()}`,
      estimated_cost: bestAlt.cost,
      feasibility: bestAlt.cost < Number(quote.total_amount || 0) * 1.1 ? 'high' : 'medium',
      alternatives,
    };
  }

  private setTimeline(quote: Quote): NegotiationTimeline {
    const now = new Date();
    const validity = quote.valid_until ? new Date(quote.valid_until) : new Date(now.getTime() + 30 * 86400000);

    return {
      preparation_deadline: new Date(now.getTime() + 2 * 86400000),
      first_contact_target: new Date(now.getTime() + 3 * 86400000),
      negotiation_window_days: Math.max(1, Math.ceil((validity.getTime() - now.getTime()) / 86400000) - 3),
      final_deadline: new Date(validity.getTime() - 2 * 86400000),
    };
  }

  async simulateNegotiation(
    strategy: NegotiationStrategy,
    supplierProfile: any,
    iterations = 100,
  ): Promise<NegotiationSimulationResult[]> {
    const results: NegotiationSimulationResult[] = [];

    const scenarios = [
      { name: 'Best Case', priceFactor: 0.92, leadTimeFactor: 0.9, prob: 0.15 },
      { name: 'Likely Case', priceFactor: 0.97, leadTimeFactor: 0.95, prob: 0.5 },
      { name: 'Tough Case', priceFactor: 1.02, leadTimeFactor: 1.1, prob: 0.25 },
      { name: 'Walk Away', priceFactor: 1.08, leadTimeFactor: 1.2, prob: 0.1 },
    ];

    for (const scenario of scenarios) {
      const outcome = this.simulateScenario(strategy, scenario, supplierProfile);
      results.push({
        scenario: scenario.name,
        probability: scenario.prob,
        outcome,
        key_insights: this.generateScenarioInsights(scenario, outcome, strategy),
      });
    }

    return results;
  }

  private simulateScenario(
    strategy: NegotiationStrategy,
    scenario: any,
    supplierProfile: any,
  ): NegotiationOutcome {
    const targetPrice = strategy.target_position.price;
    const walkAwayPrice = strategy.walk_away_position.price;

    let finalPrice = Math.round(targetPrice * scenario.priceFactor);
    let finalLeadTime = Math.round(strategy.target_position.lead_time_days * scenario.leadTimeFactor);

    // Cap at walk-away
    if (finalPrice > walkAwayPrice) {
      finalPrice = walkAwayPrice;
    }

    const concessionsMade = strategy.concessions.filter((c) => c.priority <= 2).length;
    const concessionsReceived = scenario.name === 'Best Case' ? 3 : scenario.name === 'Likely Case' ? 2 : 1;

    return {
      final_price: finalPrice,
      final_lead_time: finalLeadTime,
      final_terms: {
        payment_terms: strategy.target_position.payment_terms,
        warranty_months: strategy.target_position.warranty_months,
      },
      total_concessions_made: concessionsMade,
      total_concessions_received: concessionsReceived,
      relationship_impact: scenario.name === 'Walk Away' ? 'negative' : scenario.name === 'Best Case' ? 'positive' : 'neutral',
      satisfaction_score: scenario.name === 'Best Case' ? 85 : scenario.name === 'Likely Case' ? 70 : scenario.name === 'Tough Case' ? 50 : 30,
    };
  }

  private generateScenarioInsights(
    scenario: any,
    outcome: NegotiationOutcome,
    strategy: NegotiationStrategy,
  ): string[] {
    const insights: string[] = [];

    if (scenario.name === 'Best Case') {
      insights.push('Strong position - supplier values relationship and has capacity');
      insights.push('Volume commitment and future business promise are effective levers');
    } else if (scenario.name === 'Likely Case') {
      insights.push('Expect 2-3 rounds of negotiation');
      insights.push('Payment terms and lead time are easiest concessions for supplier');
    } else if (scenario.name === 'Tough Case') {
      insights.push('Supplier may be at capacity or facing cost pressures');
      insights.push('Be prepared to use competitive alternatives as leverage');
    } else {
      insights.push('Walk-away threshold may be reached');
      insights.push('Activate BATNA immediately');
    }

    return insights;
  }

  async analyzeCounterOffer(
    quoteId: string,
    counterOffer: Record<string, any>,
  ): Promise<CounterOfferAnalysis> {
    const quote = await this.quoteRepo.findOne({
      where: { id: quoteId },
      relations: ['line_items', 'supplier_profile'],
    });

    if (!quote) throw new Error('Quote not found');

    const analysis = this.analyzeOffer(quote, counterOffer);
    const recommendation = this.recommendResponse(quote, counterOffer, analysis);

    return {
      original_quote: quote,
      counter_offer: counterOffer,
      analysis,
      recommended_response: recommendation,
    };
  }

  private analyzeOffer(quote: Quote, counter: Record<string, any>): OfferAnalysis {
    const originalPrice = Number(quote.total_amount || 0);
    const counterPrice = Number(counter.total_amount || counter.price || 0);

    const priceMovement = originalPrice > 0 ? ((counterPrice - originalPrice) / originalPrice) * 100 : 0;

    const originalLeadTime = Math.max(...(quote.line_items || []).map((li) => Number(li.lead_time_days || 30)));
    const counterLeadTime = Number(counter.lead_time_days || originalLeadTime);
    const leadTimeMovement = counterLeadTime - originalLeadTime;

    const termsChanges: TermsChange[] = [];

    if (counter.payment_terms && counter.payment_terms !== quote.payment_terms) {
      termsChanges.push({
        term: 'Payment Terms',
        original: quote.payment_terms,
        counter: counter.payment_terms,
        impact: this.assessPaymentTermsImpact(quote.payment_terms, counter.payment_terms),
        significance: 'high',
      });
    }

    if (counter.warranty_months && counter.warranty_months !== (quote.warranty_terms ? 12 : 0)) {
      termsChanges.push({
        term: 'Warranty',
        original: quote.warranty_terms || 'Standard',
        counter: `${counter.warranty_months} months`,
        impact: counter.warranty_months > 12 ? 'favorable' : 'unfavorable',
        significance: 'medium',
      });
    }

    const concessionValue = this.calculateConcessionValue(quote, counter, termsChanges);

    let aggressiveness: 'low' | 'medium' | 'high' = 'low';
    if (priceMovement > 5) aggressiveness = 'high';
    else if (priceMovement > 0) aggressiveness = 'medium';

    const signals: string[] = [];
    if (priceMovement < -5) signals.push('Supplier willing to discount significantly');
    if (leadTimeMovement < -7) signals.push('Supplier can accelerate delivery');
    if (termsChanges.some((t) => t.impact === 'favorable')) signals.push('Supplier offering improved terms');

    return {
      price_movement: Math.round(priceMovement * 100) / 100,
      lead_time_movement: leadTimeMovement,
      terms_changes: termsChanges,
      concession_value: concessionValue,
      aggressiveness,
      signals,
    };
  }

  private assessPaymentTermsImpact(original: string | undefined, counter: string): 'favorable' | 'unfavorable' | 'neutral' {
    const getDays = (terms: string) => {
      const match = terms.match(/net\s*(\d+)/i);
      return match ? parseInt(match[1]) : 30;
    };

    const origDays = getDays(original || 'Net 30');
    const counterDays = getDays(counter);

    return counterDays > origDays ? 'favorable' : counterDays < origDays ? 'unfavorable' : 'neutral';
  }

  private calculateConcessionValue(
    quote: Quote,
    counter: Record<string, any>,
    termsChanges: TermsChange[],
  ): number {
    let value = 0;
    const originalPrice = Number(quote.total_amount || 0);

    // Price concession
    if (counter.price) {
      value += originalPrice - Number(counter.price);
    }

    // Terms concessions (estimated)
    for (const change of termsChanges) {
      if (change.impact === 'favorable') {
        if (change.term === 'Payment Terms') value += originalPrice * 0.01; // ~1% per 15 days
        if (change.term === 'Warranty') value += originalPrice * 0.005;
      }
    }

    return Math.round(value * 100) / 100;
  }

  private recommendResponse(
    quote: Quote,
    counter: Record<string, any>,
    analysis: OfferAnalysis,
  ): ResponseRecommendation {
    const originalPrice = Number(quote.total_amount || 0);
    const counterPrice = Number(counter.total_amount || counter.price || 0);
    const originalLeadTime = Math.max(
      0,
      ...(quote.line_items || []).map((item) => Number(item.lead_time_days || 30)),
    );
    const counterLeadTime = Number(counter.lead_time_days ?? originalLeadTime);

    // Check if counter meets target
    const targetPrice = originalPrice * 0.95; // 5% discount target
    const walkAwayPrice = originalPrice * 1.05;

    if (counterPrice <= targetPrice && analysis.lead_time_movement <= 0) {
      return {
        action: 'accept',
        reasoning: ['Counter offer meets price target', 'Lead time acceptable or improved', 'Terms are favorable'],
        talking_points: ['Confirm acceptance', 'Request written confirmation', 'Expedite PO issuance'],
        risks: [],
      };
    }

    if (counterPrice > walkAwayPrice) {
      return {
        action: 'reject',
        reasoning: ['Counter exceeds walk-away price', 'No meaningful concessions offered'],
        talking_points: ['Thank them for counter', 'State position firmly', 'Reference alternatives'],
        risks: ['May lose this supplier for this order', 'Need to activate BATNA'],
      };
    }

    // Counter offer
    const newPrice = Math.max(targetPrice, counterPrice * 0.98); // Split difference slightly in our favor
    const newLeadTime = Math.max(0, Math.min(counterLeadTime, originalLeadTime - 3));

    return {
      action: 'counter',
      counter_offer: {
        price: Math.round(newPrice),
        lead_time_days: newLeadTime,
        payment_terms: 'Net 45',
        warranty_months: 18,
      },
      reasoning: [
        `Counter price ₹${Math.round(newPrice)} splits difference toward target`,
        `Lead time improvement to ${newLeadTime} days`,
        'Improved payment terms as concession',
      ],
      talking_points: [
        'We value the partnership and want to make this work',
        'Our budget is firm at this level',
        'Can offer volume commitment for price stability',
        'Quick decision if terms agreed',
      ],
      risks: ['Supplier may hold firm', 'Time pressure if quote expiring'],
    };
  }

  async generateNegotiationScript(
    strategy: NegotiationStrategy,
    phase: 'opening' | 'counter' | 'closing' | 'walk_away',
  ): Promise<{ script: string; key_points: string[]; responses: Record<string, string> }> {
    const modelConfig = await this.getDefaultModel('chat');
    if (!modelConfig) throw new Error('No model configured');

    const prompt = this.buildScriptPrompt(strategy, phase);

    const response = await this.llmService.chatCompletion(modelConfig, {
      model: modelConfig.model_id,
      messages: [
        { role: 'system', content: 'You are an expert procurement negotiator. Generate practical negotiation scripts.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.5,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
    });

    return JSON.parse(response.content);
  }

  private buildScriptPrompt(strategy: NegotiationStrategy, phase: string): string {
    return `Generate a negotiation script for phase: ${phase}

Strategy:
- Approach: ${strategy.approach}
- Target Price: ₹${strategy.target_position.price}
- Walk Away Price: ₹${strategy.walk_away_position.price}
- Target Lead Time: ${strategy.target_position.lead_time_days} days
- Key Concessions: ${strategy.concessions.map((c) => c.item).join(', ')}
- Tactics: ${strategy.tactics.map((t) => t.name).join(', ')}

Return JSON:
{
  "script": "Natural language script for this phase",
  "key_points": ["Point 1", "Point 2"],
  "responses": {
    "objection_1": "Response to common objection",
    "objection_2": "Response to another objection"
  }
}`;
  }

  private async getDefaultModel(modelType: string) {
    // Would fetch from model config
    return null;
  }
}
