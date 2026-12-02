import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { SupplierNegotiationProfile } from '../entities/supplier-negotiation-profile.entity';
import { NegotiationSession } from '../entities/negotiation-session.entity';
import { NegotiationMessage } from '../entities/negotiation-message.entity';
import { NegotiationOutcome } from '../entities/negotiation-outcome.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { OrderItem } from '../../procurement/entities/order-item.entity';
import { QualityNcr } from '../../quality/entities/quality-ncr.entity';
import { AuditService } from '../../audit/audit.service';

export interface SupplierBehaviorAnalysis {
  supplierId: string;
  supplierName: string;
  analysisDate: Date;
  negotiationStyle: {
    detected: string;
    confidence: number;
    evidence: string[];
  };
  responsiveness: {
    level: string;
    averageResponseTimeHours: number;
    trend: 'improving' | 'stable' | 'declining';
  };
  behavioralPatterns: {
    openingPositionTendency: string;
    concessionPattern: string;
    decisionMakingSpeed: string;
    approvalLevels: number;
    usesAnchoring: boolean;
    usesTimePressure: boolean;
    usesGoodCopBadCop: boolean;
    sharesInformation: string;
    respondsToData: string;
    valuesRelationship: string;
    walksAwayEasily: boolean;
    escalatesQuickly: boolean;
  };
  historicalPerformance: {
    totalNegotiations: number;
    successRate: number;
    averageRounds: number;
    averageDurationDays: number;
    averageSavingsAchieved: number;
    walkAwaysInitiated: number;
    deadlocksEncountered: number;
  };
  financialProfile: {
    typicalDiscountRange: { min: number; max: number };
    volumeDiscountTiers: Array<{ minVolume: number; maxVolume?: number; discountPercentage: number }>;
    priceStability: string;
    creditTermsFlexibility: string;
  };
  riskFactors: {
    financialStability: string;
    supplyReliability: string;
    qualityConsistency: string;
    dependencyRisk: string;
  };
  competitiveIntelligence: {
    knownCompetitors: Array<{ competitorId: string; competitorName: string; winRateAgainst: number }>;
    marketPosition: string;
    uniqueSellingPoints: string[];
    weaknesses: string[];
  };
  aiInsights: {
    predictedOpeningPosition: any;
    predictedWalkAwayPoint: any;
    optimalStrategy: string;
    recommendedTactics: string[];
    riskWarnings: string[];
    opportunityAreas: string[];
    confidenceScore: number;
  };
}

@Injectable()
export class SupplierBehaviorAnalyzer {
  private readonly logger = new Logger(SupplierBehaviorAnalyzer.name);

  constructor(
    @InjectRepository(SupplierNegotiationProfile)
    private readonly profileRepo: Repository<SupplierNegotiationProfile>,
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(NegotiationMessage)
    private readonly messageRepo: Repository<NegotiationMessage>,
    @InjectRepository(NegotiationOutcome)
    private readonly outcomeRepo: Repository<NegotiationOutcome>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(QualityNcr)
    private readonly ncrRepo: Repository<QualityNcr>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Analyze supplier behavior from all available data
   */
  async analyzeSupplierBehavior(
    organizationId: string,
    supplierId: string,
    userId: string
  ): Promise<SupplierBehaviorAnalysis> {
    // Get or create profile
    let profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });

    // Gather all data
    const sessions = await this.getSupplierSessions(organizationId, supplierId);
    const messages = await this.getSupplierMessages(organizationId, supplierId);
    const outcomes = await this.getSupplierOutcomes(organizationId, supplierId);
    const pos = await this.getSupplierPurchaseOrders(organizationId, supplierId);
    const ncrs = await this.getSupplierNCRs(organizationId, supplierId);

    // Analyze each dimension
    const negotiationStyle = this.analyzeNegotiationStyle(sessions, messages, outcomes);
    const responsiveness = this.analyzeResponsiveness(messages, sessions);
    const behavioralPatterns = this.analyzeBehavioralPatterns(sessions, messages, outcomes);
    const historicalPerformance = this.calculateHistoricalPerformance(sessions, outcomes, messages);
    const financialProfile = this.analyzeFinancialProfile(pos, sessions, outcomes);
    const riskFactors = await this.assessRiskFactors(organizationId, supplierId, pos, ncrs, outcomes);
    const competitiveIntelligence = this.analyzeCompetitiveIntelligence(sessions, outcomes);
    const aiInsights = await this.generateAIInsights(
      organizationId,
      supplierId,
      sessions,
      messages,
      outcomes,
      behavioralPatterns,
      historicalPerformance
    );

    // Update or create profile
    if (!profile) {
      profile = this.profileRepo.create({
        organization_id: organizationId,
        supplier_id: supplierId,
        supplier_name: sessions[0]?.supplier_id ? 'Unknown' : undefined,
        created_by: userId,
      });
    }

    profile.negotiation_style = negotiationStyle.detected as any;
    profile.style_confidence = negotiationStyle.confidence;
    profile.responsiveness = responsiveness.level as any;
    profile.average_response_time_hours = responsiveness.averageResponseTimeHours;
    profile.behavioral_patterns = behavioralPatterns;
    profile.historical_performance = historicalPerformance;
    profile.financial_profile = financialProfile;
    profile.risk_factors = riskFactors;
    profile.competitive_intelligence = competitiveIntelligence;
    profile.ai_insights = aiInsights;
    profile.updated_by = userId;

    await this.profileRepo.save(profile);

    await this.auditService.log({
      organization_id: organizationId,
      userId: userId,
      action: 'supplier_behavior_analyzed',
      resource_type: 'supplier_negotiation_profile',
      resource_id: profile.id,
      metadata: {
        supplier_id: supplierId,
        negotiation_style: negotiationStyle.detected,
        confidence: negotiationStyle.confidence,
        total_negotiations: historicalPerformance.totalNegotiations,
      },
    });

    return {
      supplierId,
      supplierName: profile.supplier_name || 'Unknown',
      analysisDate: new Date(),
      negotiationStyle,
      responsiveness,
      behavioralPatterns,
      historicalPerformance,
      financialProfile,
      riskFactors,
      competitiveIntelligence,
      aiInsights,
    };
  }

  /**
   * Predict supplier behavior for upcoming negotiation
   */
  async predictSupplierBehavior(
    organizationId: string,
    supplierId: string,
    context: {
      category?: string;
      estimatedValue?: number;
      negotiationType?: string;
    }
  ): Promise<{
    predictedOpeningPosition: number;
    predictedWalkAwayPoint: number;
    likelyConcessionPattern: string;
    expectedRounds: number;
    probabilityOfAgreement: number;
    keyRiskFactors: string[];
    recommendedApproach: string;
  }> {
    const profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });

    if (!profile) {
      return this.getDefaultPrediction();
    }

    const behavioral: any = profile.behavioral_patterns || {};
    const historical: any = profile.historical_performance || {};
    const financial: any = profile.financial_profile || {};
    const aiInsights: any = profile.ai_insights || {};

    // Predict opening position based on historical tendency
    let predictedOpeningPosition = aiInsights.predicted_opening_position;
    if (!predictedOpeningPosition && context.estimatedValue) {
      switch (behavioral.opening_position_tendency) {
        case 'aggressive':
          predictedOpeningPosition = context.estimatedValue * 1.25;
          break;
        case 'moderate':
          predictedOpeningPosition = context.estimatedValue * 1.1;
          break;
        case 'reasonable':
          predictedOpeningPosition = context.estimatedValue * 1.02;
          break;
        default:
          predictedOpeningPosition = context.estimatedValue * 1.15;
      }
    }

    // Predict walk-away point
    let predictedWalkAwayPoint = aiInsights.predicted_walk_away_point;
    if (!predictedWalkAwayPoint && context.estimatedValue) {
      const typicalDiscount = financial.typical_discount_range 
        ? (financial.typical_discount_range.min + financial.typical_discount_range.max) / 2 
        : 10;
      predictedWalkAwayPoint = context.estimatedValue * (1 - typicalDiscount / 100) * 0.95;
    }

    // Concession pattern
    const likelyConcessionPattern = behavioral.concession_pattern || 'gradual';

    // Expected rounds
    const expectedRounds = historical.average_rounds || 5;

    // Probability of agreement
    let probabilityOfAgreement = historical.success_rate / 100 || 0.5;
    
    // Adjust based on context
    if (context.negotiationType === 'dispute_resolution') {
      probabilityOfAgreement *= 0.7;
    } else if (context.negotiationType === 'contract_renewal' && profile.contractual_preferences?.renewal_behavior === 'auto_renew') {
      probabilityOfAgreement *= 1.2;
    }

    // Risk factors
    const keyRiskFactors: string[] = [];
    if (behavioral.walks_away_easily) keyRiskFactors.push('High walk-away tendency');
    if (behavioral.uses_time_pressure) keyRiskFactors.push('Uses time pressure tactics');
    if (profile.risk_factors?.financial_stability === 'low') keyRiskFactors.push('Financial instability risk');
    if (profile.risk_factors?.supply_reliability === 'low') keyRiskFactors.push('Supply reliability concerns');
    if (historical.deadlocks_encountered > 2) keyRiskFactors.push('History of deadlocks');

    // Recommended approach
    let recommendedApproach = 'balanced';
    if (profile.negotiation_style === 'competitive') recommendedApproach = 'firm_but_fair';
    else if (profile.negotiation_style === 'collaborative') recommendedApproach = 'collaborative';
    else if (profile.negotiation_style === 'avoidant') recommendedApproach = 'structured_process';
    else if (profile.negotiation_style === 'accommodating') recommendedApproach = 'value_creation';

    if (behavioral.responds_to_data === 'well') {
      recommendedApproach += '_data_driven';
    }

    return {
      predictedOpeningPosition: Math.round((predictedOpeningPosition || context.estimatedValue * 1.15) * 100) / 100,
      predictedWalkAwayPoint: Math.round((predictedWalkAwayPoint || context.estimatedValue * 0.85) * 100) / 100,
      likelyConcessionPattern,
      expectedRounds,
      probabilityOfAgreement: Math.round(Math.min(1, Math.max(0, probabilityOfAgreement)) * 100) / 100,
      keyRiskFactors,
      recommendedApproach,
    };
  }

  /**
   * Get supplier negotiation profile
   */
  async getSupplierProfile(
    organizationId: string,
    supplierId: string
  ): Promise<SupplierNegotiationProfile | null> {
    return this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });
  }

  /**
   * Batch analyze multiple suppliers
   */
  async batchAnalyzeSuppliers(
    organizationId: string,
    supplierIds: string[],
    userId: string
  ): Promise<SupplierBehaviorAnalysis[]> {
    const results: SupplierBehaviorAnalysis[] = [];
    
    for (const supplierId of supplierIds) {
      try {
        const analysis = await this.analyzeSupplierBehavior(organizationId, supplierId, userId);
        results.push(analysis);
      } catch (error) {
        this.logger.error(`Failed to analyze supplier ${supplierId}: ${error.message}`);
      }
    }
    
    return results;
  }

  // ==================== Private Analysis Methods ====================

  private async getSupplierSessions(
    organizationId: string,
    supplierId: string
  ): Promise<NegotiationSession[]> {
    return this.sessionRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
    });
  }

  private async getSupplierMessages(
    organizationId: string,
    supplierId: string
  ): Promise<NegotiationMessage[]> {
    const sessions = await this.getSupplierSessions(organizationId, supplierId);
    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) return [];
    
    return this.messageRepo.find({
      where: { session_id: In(sessionIds), sender: 'supplier' as any },
      order: { created_at: 'ASC' },
    });
  }

  private async getSupplierOutcomes(
    organizationId: string,
    supplierId: string
  ): Promise<NegotiationOutcome[]> {
    const sessions = await this.getSupplierSessions(organizationId, supplierId);
    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) return [];
    
    return this.outcomeRepo.find({
      where: { session_id: In(sessionIds) },
    });
  }

  private async getSupplierPurchaseOrders(
    organizationId: string,
    supplierId: string
  ): Promise<PurchaseOrder[]> {
    return this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: 100,
    });
  }

  private async getSupplierNCRs(
    organizationId: string,
    supplierId: string
  ): Promise<QualityNcr[]> {
    return this.ncrRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: 50,
    });
  }

  private analyzeNegotiationStyle(
    sessions: NegotiationSession[],
    messages: NegotiationMessage[],
    outcomes: NegotiationOutcome[]
  ): {
    detected: string;
    confidence: number;
    evidence: string[];
  } {
    if (sessions.length === 0) {
      return { detected: 'unknown', confidence: 0, evidence: ['No negotiation history'] };
    }

    const evidence: string[] = [];
    let competitiveScore = 0;
    let collaborativeScore = 0;
    let avoidantScore = 0;
    let accommodatingScore = 0;
    let principledScore = 0;

    // Analyze messages for style indicators
    for (const msg of messages) {
      if (msg.ai_analysis) {
        if (msg.ai_analysis.intent === 'competitive' || msg.ai_analysis.intent === 'aggressive') {
          competitiveScore += 2;
          evidence.push('Competitive language detected in messages');
        }
        if (msg.ai_analysis.intent === 'collaborative' || msg.ai_analysis.intent === 'cooperative') {
          collaborativeScore += 2;
          evidence.push('Collaborative language detected');
        }
        if (msg.ai_analysis.concessions_detected && msg.ai_analysis.concessions_detected.length > 0) {
          if (msg.sender === 'supplier') {
            accommodatingScore += 1;
          }
        }
      }

      // Check for anchoring
      if (msg.type === 'offer' && msg.round_number === 1) {
        competitiveScore += 1;
        evidence.push('Strong opening anchor detected');
      }

      // Check for time pressure
      if (msg.content.toLowerCase().includes('urgent') || 
          msg.content.toLowerCase().includes('deadline') ||
          msg.content.toLowerCase().includes('expire')) {
        competitiveScore += 1;
        evidence.push('Time pressure tactics observed');
      }
    }

    // Analyze outcomes
    for (const outcome of outcomes) {
      if (outcome.status === 'walk_away_supplier') {
        avoidantScore += 2;
        evidence.push('Supplier has walked away from negotiations');
      }
      if (outcome.status === 'agreement_reached' && outcome.performance_metrics?.relationship_impact === 'positive') {
        collaborativeScore += 2;
        evidence.push('Positive relationship impact in agreements');
      }
    }

    // Analyze concession patterns
    const supplierConcessions = sessions.flatMap(s => s.current_state?.supplier_concessions || []);
    if (supplierConcessions.length > 0) {
      const avgConcession = supplierConcessions.reduce((sum, c) => sum + (c.value_given || 0), 0) / supplierConcessions.length;
      if (avgConcession > 0.1) { // Large concessions
        accommodatingScore += 2;
        evidence.push('Supplier makes significant concessions');
      }
    }

    // Determine dominant style
    const scores = {
      competitive: competitiveScore,
      collaborative: collaborativeScore,
      avoidant: avoidantScore,
      accommodating: accommodatingScore,
      principled: principledScore,
    };

    const maxScore = Math.max(...Object.values(scores));
    const detected = Object.entries(scores).find(([_, v]) => v === maxScore)?.[0] || 'unknown';
    const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);
    const confidence = totalScore > 0 ? Math.min(100, (maxScore / totalScore) * 100) : 0;

    return { detected, confidence: Math.round(confidence), evidence };
  }

  private analyzeResponsiveness(
    messages: NegotiationMessage[],
    sessions: NegotiationSession[]
  ): {
    level: string;
    averageResponseTimeHours: number;
    trend: 'improving' | 'stable' | 'declining';
  } {
    if (messages.length === 0) {
      return { level: 'moderate', averageResponseTimeHours: 24, trend: 'stable' };
    }

    // Calculate response times for supplier messages
    const supplierMessages = messages.filter(m => m.sender === 'supplier');
    const buyerMessages = messages.filter(m => m.sender === 'buyer');

    let totalResponseTime = 0;
    let responseCount = 0;

    for (let i = 1; i < messages.length; i++) {
      const prevMsg = messages[i - 1];
      const currMsg = messages[i];
      
      if (prevMsg.sender === 'buyer' && currMsg.sender === 'supplier') {
        const responseTime = (currMsg.created_at.getTime() - prevMsg.created_at.getTime()) / (1000 * 60 * 60);
        totalResponseTime += responseTime;
        responseCount++;
      }
    }

    const averageResponseTimeHours = responseCount > 0 ? totalResponseTime / responseCount : 24;

    let level: string;
    if (averageResponseTimeHours < 1) level = 'very_fast';
    else if (averageResponseTimeHours < 4) level = 'fast';
    else if (averageResponseTimeHours < 24) level = 'moderate';
    else if (averageResponseTimeHours < 72) level = 'slow';
    else level = 'very_slow';

    // Calculate trend (compare first half vs second half)
    const midPoint = Math.floor(messages.length / 2);
    const firstHalf = messages.slice(0, midPoint);
    const secondHalf = messages.slice(midPoint);

    const firstHalfAvg = this.calculateAvgResponseTime(firstHalf);
    const secondHalfAvg = this.calculateAvgResponseTime(secondHalf);

    let trend: 'improving' | 'stable' | 'declining' = 'stable';
    if (secondHalfAvg < firstHalfAvg * 0.8) trend = 'improving';
    else if (secondHalfAvg > firstHalfAvg * 1.2) trend = 'declining';

    return { level, averageResponseTimeHours: Math.round(averageResponseTimeHours * 100) / 100, trend };
  }

  private calculateAvgResponseTime(messages: NegotiationMessage[]): number {
    if (messages.length < 2) return 24;
    
    let total = 0;
    let count = 0;
    
    for (let i = 1; i < messages.length; i++) {
      const prev = messages[i - 1];
      const curr = messages[i];
      if (prev.sender === 'buyer' && curr.sender === 'supplier') {
        total += (curr.created_at.getTime() - prev.created_at.getTime()) / (1000 * 60 * 60);
        count++;
      }
    }
    
    return count > 0 ? total / count : 24;
  }

  private analyzeBehavioralPatterns(
    sessions: NegotiationSession[],
    messages: NegotiationMessage[],
    outcomes: NegotiationOutcome[]
  ): any {
    const patterns: any = {};

    // Opening position tendency
    const firstOffers = sessions
      .filter(s => s.current_state?.current_offer)
      .map(s => s.current_state!.current_offer);
    
    if (firstOffers.length > 0) {
      const avgFirstOffer = firstOffers.reduce((sum, o) => sum + (o.price || 0), 0) / firstOffers.length;
      const avgTarget = sessions.reduce((sum, s) => sum + (s.context?.target_price || 0), 0) / sessions.length;
      
      if (avgFirstOffer > avgTarget * 1.2) patterns.opening_position_tendency = 'aggressive';
      else if (avgFirstOffer > avgTarget * 1.05) patterns.opening_position_tendency = 'moderate';
      else patterns.opening_position_tendency = 'reasonable';
    } else {
      patterns.opening_position_tendency = 'variable';
    }

    // Concession pattern
    const supplierConcessions = sessions.flatMap(s => s.current_state?.supplier_concessions || []);
    if (supplierConcessions.length > 2) {
      const concessionSizes = supplierConcessions.map(c => c.value_given || 0);
      const firstHalf = concessionSizes.slice(0, Math.floor(concessionSizes.length / 2));
      const secondHalf = concessionSizes.slice(Math.floor(concessionSizes.length / 2));
      
      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      
      if (firstAvg > secondAvg * 2) patterns.concession_pattern = 'large_initial';
      else if (secondAvg > firstAvg * 2) patterns.concession_pattern = 'end_loaded';
      else if (Math.abs(firstAvg - secondAvg) < firstAvg * 0.2) patterns.concession_pattern = 'gradual';
      else patterns.concession_pattern = 'variable';
    } else {
      patterns.concession_pattern = 'gradual';
    }

    // Decision making speed
    const avgRounds = sessions.length > 0 
      ? sessions.reduce((sum, s) => sum + s.total_rounds, 0) / sessions.length 
      : 5;
    
    if (avgRounds < 3) patterns.decision_making_speed = 'fast';
    else if (avgRounds < 6) patterns.decision_making_speed = 'moderate';
    else patterns.decision_making_speed = 'slow';

    // Other patterns from message analysis
    patterns.approval_levels = this.estimateApprovalLevels(messages);
    patterns.uses_anchoring = messages.some(m => m.round_number === 1 && m.type === 'offer' && (m.structured_data?.offer_details?.items?.length || 0) > 0);
    patterns.uses_time_pressure = messages.some(m => 
      m.content.toLowerCase().includes('urgent') || 
      m.content.toLowerCase().includes('deadline')
    );
    patterns.uses_good_cop_bad_cop = this.detectGoodCopBadCop(messages);
    patterns.shares_information = this.assessInformationSharing(messages);
    patterns.responds_to_data = this.assessDataResponse(messages);
    patterns.values_relationship = this.assessRelationshipValue(outcomes);
    patterns.walks_away_easily = outcomes.filter(o => o.status === 'walk_away_supplier').length > 1;
    patterns.escalates_quickly = messages.filter(m => m.type === 'escalation').length > 2;

    return patterns;
  }

  private estimateApprovalLevels(messages: NegotiationMessage[]): number {
    // Look for messages indicating approval needed
    const approvalMessages = messages.filter(m => 
      m.content.toLowerCase().includes('approve') || 
      m.content.toLowerCase().includes('approval') ||
      m.content.toLowerCase().includes('authorize') ||
      m.content.toLowerCase().includes('management')
    );
    return Math.max(1, Math.min(5, approvalMessages.length + 1));
  }

  private detectGoodCopBadCop(messages: NegotiationMessage[]): boolean {
    // Check if multiple supplier contacts with different tones
    const supplierContacts = new Set(
      messages
        .filter(m => m.sender === 'supplier' && m.sender_user_id)
        .map(m => m.sender_user_id)
    );
    
    if (supplierContacts.size < 2) return false;
    
    // Check for tone variation
    const tones = new Set();
    for (const msg of messages.filter(m => m.sender === 'supplier')) {
      if (msg.ai_analysis?.sentiment) {
        tones.add(msg.ai_analysis.sentiment);
      }
    }
    
    return tones.size > 1;
  }

  private assessInformationSharing(messages: NegotiationMessage[]): string {
    const supplierMessages = messages.filter(m => m.sender === 'supplier');
    let infoShared = 0;
    let totalSubstantive = 0;
    
    for (const msg of supplierMessages) {
      if (msg.type === 'information_provided' || msg.type === 'clarification') {
        totalSubstantive++;
        if (msg.structured_data?.clarification_details?.response) infoShared++;
      }
    }
    
    if (totalSubstantive === 0) return 'selective';
    const ratio = infoShared / totalSubstantive;
    if (ratio > 0.7) return 'open';
    if (ratio > 0.4) return 'selective';
    if (ratio > 0.1) return 'guarded';
    return 'minimal';
  }

  private assessDataResponse(messages: NegotiationMessage[]): string {
    // Check how supplier responds to data-driven arguments
    const dataMessages = messages.filter(m => 
      m.content.toLowerCase().includes('data') ||
      m.content.toLowerCase().includes('analysis') ||
      m.content.toLowerCase().includes('benchmark') ||
      m.content.toLowerCase().includes('market')
    );
    
    if (dataMessages.length === 0) return 'moderately';
    
    let positiveResponses = 0;
    for (const msg of dataMessages) {
      if (msg.ai_analysis?.sentiment === 'positive' || msg.type === 'acceptance') {
        positiveResponses++;
      }
    }
    
    const ratio = positiveResponses / dataMessages.length;
    if (ratio > 0.6) return 'well';
    if (ratio > 0.3) return 'moderately';
    if (ratio > 0.1) return 'poorly';
    return 'negatively';
  }

  private assessRelationshipValue(outcomes: NegotiationOutcome[]): string {
    if (outcomes.length === 0) return 'medium';
    
    const positiveImpacts = outcomes.filter(o => o.performance_metrics?.relationship_impact === 'positive').length;
    const negativeImpacts = outcomes.filter(o => o.performance_metrics?.relationship_impact === 'negative').length;
    
    if (positiveImpacts > negativeImpacts * 2) return 'high';
    if (negativeImpacts > positiveImpacts) return 'low';
    return 'medium';
  }

  private calculateHistoricalPerformance(
    sessions: NegotiationSession[],
    outcomes: NegotiationOutcome[],
    messages: NegotiationMessage[] = [],
  ): any {
    const totalNegotiations = sessions.length;
    const successfulNegotiations = outcomes.filter(o => 
      o.status === 'agreement_reached' || o.status === 'partial_agreement'
    ).length;
    const successRate = totalNegotiations > 0 ? (successfulNegotiations / totalNegotiations) * 100 : 0;
    
    const completedSessions = sessions.filter(s => s.status === 'completed');
    const averageRounds = completedSessions.length > 0
      ? completedSessions.reduce((sum, s) => sum + s.total_rounds, 0) / completedSessions.length
      : 0;
    
    const averageDurationDays = completedSessions.length > 0
      ? completedSessions.reduce((sum, s) => {
          if (s.started_at && s.completed_at) {
            return sum + (s.completed_at.getTime() - s.started_at.getTime()) / (1000 * 60 * 60 * 24);
          }
          return sum;
        }, 0) / completedSessions.length
      : 0;
    
    const averageSavingsAchieved = outcomes.length > 0
      ? outcomes.reduce((sum, o) => sum + (o.estimated_savings || 0), 0) / outcomes.length
      : 0;
    
    const walkAwaysInitiated = outcomes.filter(o => o.status === 'walk_away_supplier').length;
    const deadlocksEncountered = sessions.filter(s => s.current_state?.deadlock_detected).length;

    return {
      total_negotiations: totalNegotiations,
      successful_negotiations: successfulNegotiations,
      success_rate: Math.round(successRate * 100) / 100,
      average_rounds: Math.round(averageRounds * 100) / 100,
      average_duration_days: Math.round(averageDurationDays * 100) / 100,
      average_savings_achieved: Math.round(averageSavingsAchieved * 100) / 100,
      average_savings_percentage: outcomes.length > 0
        ? Math.round(outcomes.reduce((sum, o) => sum + (o.savings_percentage || 0), 0) / outcomes.length * 100) / 100
        : 0,
      walk_aways_initiated: walkAwaysInitiated,
      walk_aways_received: outcomes.filter(o => o.status === 'walk_away_buyer').length,
      deadlocks_encountered: deadlocksEncountered,
      escalations: messages.filter(m => m.type === 'escalation').length,
      last_negotiation_at: sessions[0]?.created_at,
      last_negotiation_outcome: outcomes[0]?.status,
    };
  }

  private analyzeFinancialProfile(
    pos: PurchaseOrder[],
    sessions: NegotiationSession[],
    outcomes: NegotiationOutcome[]
  ): any {
    const profile: any = {};

    // Discount range is derived from the spread of realised PO totals for the
    // same supplier: a wide spread signals negotiated variance, a narrow one
    // signals fixed list pricing. The value is the observed p10–p90 spread.
    if (pos.length > 0) {
      const totals = pos
        .map(po => Number(po.total_amount) || 0)
        .filter(v => v > 0)
        .sort((a, b) => a - b);

      if (totals.length >= 3) {
        const p10index = Math.floor(totals.length * 0.1);
        const p90index = Math.min(totals.length - 1, Math.ceil(totals.length * 0.9));
        const p10 = totals[p10index];
        const p90 = totals[p90index];

        profile.typical_discount_range = {
          min: Math.round(((p90 - p10) / p90) * 100 * 100) / 100,
          max: Math.round(((p90 - p10) / p10) * 100 * 100) / 100,
        };
      }
    }

    // Volume discount tiers from outcomes
    const volumeTiers = new Map<number, number>();
    for (const outcome of outcomes) {
      if (outcome.final_terms?.pricing?.volume_tiers) {
        for (const tier of outcome.final_terms.pricing.volume_tiers) {
          const existing = volumeTiers.get(tier.min_volume) || 0;
          volumeTiers.set(tier.min_volume, Math.max(existing, tier.discount_percentage || 0));
        }
      }
    }
    
    profile.volume_discount_tiers = Array.from(volumeTiers.entries())
      .map(([min_volume, discount_percentage]) => ({ min_volume, discount_percentage }))
      .sort((a, b) => a.min_volume - b.min_volume);

    // Price stability
    const prices = pos.map(po => po.total_amount).filter(p => p > 0);
    if (prices.length > 3) {
      const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
      const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
      const cv = Math.sqrt(variance) / mean;
      
      if (cv < 0.05) profile.price_stability = 'stable';
      else if (cv < 0.15) profile.price_stability = 'moderate';
      else profile.price_stability = 'volatile';
    } else {
      profile.price_stability = 'unknown';
    }

    profile.credit_terms_flexibility = 'medium'; // Would analyze payment terms variation

    return profile;
  }

  private async assessRiskFactors(
    organizationId: string,
    supplierId: string,
    pos: PurchaseOrder[],
    ncrs: QualityNcr[],
    outcomes: NegotiationOutcome[]
  ): Promise<any> {
    const risks: any = {};

    // Financial stability - would integrate with external data
    risks.financial_stability = 'medium';

    // Supply reliability from PO delivery performance
    const deliveredPos = pos.filter(po => po.status === 'delivered' || po.status === 'completed');
    const onTimePos = deliveredPos.filter(po => {
      // Would check actual vs promised delivery
      return true; // Simplified
    });
    
    const onTimeRate = deliveredPos.length > 0 ? onTimePos.length / deliveredPos.length : 0.5;
    if (onTimeRate > 0.9) risks.supply_reliability = 'high';
    else if (onTimeRate > 0.7) risks.supply_reliability = 'medium';
    else risks.supply_reliability = 'low';

    // Quality consistency from NCRs
    const recentNcrs = ncrs.filter(n => 
      n.created_at > new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
    );
    
    if (recentNcrs.length === 0) risks.quality_consistency = 'high';
    else if (recentNcrs.length < 3) risks.quality_consistency = 'medium';
    else risks.quality_consistency = 'low';

    // Dependency risk - concentration of spend
    const totalSpend = pos.reduce((sum, po) => sum + (po.total_amount || 0), 0);
    // Would compare to total org spend
    risks.dependency_risk = totalSpend > 1000000 ? 'high' : totalSpend > 100000 ? 'medium' : 'low';

    return risks;
  }

  private analyzeCompetitiveIntelligence(
    sessions: NegotiationSession[],
    outcomes: NegotiationOutcome[]
  ): any {
    // This would be enriched with market data
    return {
      known_competitors: [],
      market_position: 'unknown',
      unique_selling_points: [],
      weaknesses: [],
      account_strategy: 'transactional',
    };
  }

  private async generateAIInsights(
    organizationId: string,
    supplierId: string,
    sessions: NegotiationSession[],
    messages: NegotiationMessage[],
    outcomes: NegotiationOutcome[],
    behavioralPatterns: any,
    historicalPerformance: any
  ): Promise<any> {
    // This would use ML models in production
    // For now, generate rule-based insights
    
    const insights: any = {
      recommended_tactics: [],
      risk_warnings: [],
      opportunity_areas: [],
      confidence_score: 0.5,
    };

    // Recommended tactics based on patterns
    if (behavioralPatterns.responds_to_data === 'well') {
      insights.recommended_tactics.push('Use data-driven arguments and benchmarks');
      insights.opportunity_areas.push('Market intelligence sharing');
    }

    if (behavioralPatterns.values_relationship === 'high') {
      insights.recommended_tactics.push('Invest in relationship building');
      insights.opportunity_areas.push('Long-term partnership discussions');
    }

    if (behavioralPatterns.concession_pattern === 'large_initial') {
      insights.recommended_tactics.push('Anchor aggressively to capture early concessions');
    }

    if (behavioralPatterns.uses_time_pressure) {
      insights.risk_warnings.push('Supplier uses time pressure - set clear timeline expectations');
      insights.recommended_tactics.push('Avoid artificial deadlines; use objective milestones');
    }

    if (behavioralPatterns.walks_away_easily) {
      insights.risk_warnings.push('High walk-away risk - strengthen BATNA before negotiating');
      insights.recommended_tactics.push('Prepare strong alternatives; avoid ultimatums');
    }

    if (historicalPerformance.deadlocks_encountered > 2) {
      insights.risk_warnings.push('History of deadlocks - consider mediation clause');
      insights.recommended_tactics.push('Pre-agree on deadlock resolution mechanism');
    }

    // Predicted positions (simplified)
    const avgTarget = sessions.length > 0
      ? sessions.reduce((sum, s) => sum + (s.context?.target_price || 0), 0) / sessions.length
      : 0;
    
    if (avgTarget > 0) {
      insights.predicted_opening_position = avgTarget * 1.15;
      insights.predicted_walk_away_point = avgTarget * 0.9;
    }

    // Optimal strategy
    if (behavioralPatterns.negotiation_style === 'competitive') {
      insights.optimal_strategy = 'firm_competitive';
    } else if (behavioralPatterns.negotiation_style === 'collaborative') {
      insights.optimal_strategy = 'value_creation';
    } else if (behavioralPatterns.responds_to_data === 'well') {
      insights.optimal_strategy = 'data_driven';
    } else {
      insights.optimal_strategy = 'principled';
    }

    // Confidence based on data availability
    let dataPoints = 0;
    if (sessions.length > 0) dataPoints++;
    if (messages.length > 5) dataPoints++;
    if (outcomes.length > 0) dataPoints++;
    if (historicalPerformance.total_negotiations > 3) dataPoints++;
    
    insights.confidence_score = Math.min(0.9, 0.3 + dataPoints * 0.15);

    return insights;
  }

  private getDefaultPrediction() {
    return {
      predictedOpeningPosition: 0,
      predictedWalkAwayPoint: 0,
      likelyConcessionPattern: 'gradual',
      expectedRounds: 5,
      probabilityOfAgreement: 0.5,
      keyRiskFactors: ['No historical data available'],
      recommendedApproach: 'balanced_data_driven',
    };
  }

  @Cron(CronExpression.EVERY_WEEK)
  async weeklyProfileRefresh(): Promise<void> {
    this.logger.log('Running weekly supplier profile refresh');
    // Would refresh all active supplier profiles
  }
}