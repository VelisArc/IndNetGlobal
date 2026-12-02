import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { NegotiationMessage } from '../entities/negotiation-message.entity';
import { NegotiationSession } from '../entities/negotiation-session.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

import { MessageType, MessageSender, MessageChannel } from '../entities/negotiation-message.entity';

export interface ProcessedMessage {
  message: NegotiationMessage;
  analysis: {
    sentiment: 'positive' | 'neutral' | 'negative';
    intent: string;
    confidence: number;
    keyPoints: string[];
    concessionsDetected: Array<{
      type: string;
      value: any;
      significance: 'low' | 'medium' | 'high';
    }>;
    risksIdentified: Array<{
      risk: string;
      likelihood: number;
      impact: number;
    }>;
    opportunitiesIdentified: Array<{
      opportunity: string;
      potentialValue: number;
      feasibility: number;
    }>;
    recommendedResponse: {
      strategy: string;
      keyPoints: string[];
      suggestedConcessions?: any[];
    };
  };
  actionRequired: boolean;
  suggestedActions: string[];
}

export interface MessageThread {
  sessionId: string;
  messages: NegotiationMessage[];
  summary: {
    totalMessages: number;
    buyerMessages: number;
    supplierMessages: number;
    rounds: number;
    currentStatus: string;
    keyIssues: string[];
    concessionsExchanged: number;
    sentimentTrend: 'improving' | 'stable' | 'deteriorating';
  };
  analytics: {
    averageResponseTimeHours: number;
    messageLengthTrend: 'increasing' | 'decreasing' | 'stable';
    topicDistribution: Record<string, number>;
    escalationRisk: 'low' | 'medium' | 'high';
  };
}

@Injectable()
export class NegotiationMessageProcessor {
  private readonly logger = new Logger(NegotiationMessageProcessor.name);

  constructor(
    @InjectRepository(NegotiationMessage)
    private readonly messageRepo: Repository<NegotiationMessage>,
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Process incoming message with AI analysis
   */
  async processMessage(
    organizationId: string,
    messageId: string
  ): Promise<ProcessedMessage> {
    const message = await this.messageRepo.findOne({
      where: { id: messageId, organization_id: organizationId },
      relations: ['session'],
    });

    if (!message) {
      throw new Error('Message not found');
    }

    // Skip if already analyzed
    if (message.ai_analysis && !message.is_ai_generated) {
      const existing = this.normalizeAnalysis(message.ai_analysis);
      const { actionRequired, suggestedActions } = this.determineActions(message, existing);
      return { message, analysis: existing, actionRequired, suggestedActions };
    }

    // Perform AI analysis
    const analysis = await this.analyzeMessage(message);

    // Update message with analysis
    message.ai_analysis = analysis;
    await this.messageRepo.save(message);

    // Check for actionable items
    const { actionRequired, suggestedActions } = this.determineActions(message, analysis);

    // Emit events for significant findings
    if (analysis.concessionsDetected.length > 0) {
      this.eventEmitter.emit('negotiation.concession.detected', {
        organizationId,
        sessionId: message.session_id,
        messageId: message.id,
        concessions: analysis.concessionsDetected,
      });
    }

    if (analysis.risksIdentified.some(r => r.likelihood > 0.7 && r.impact > 0.7)) {
      this.eventEmitter.emit('negotiation.high_risk.detected', {
        organizationId,
        sessionId: message.session_id,
        messageId: message.id,
        risks: analysis.risksIdentified.filter(r => r.likelihood > 0.7 && r.impact > 0.7),
      });
    }

    return {
      message,
      analysis,
      actionRequired,
      suggestedActions,
    };
  }

  /**
   * Analyze message content using AI
   */
  private async analyzeMessage(message: NegotiationMessage): Promise<ProcessedMessage['analysis']> {
    // Build context for analysis
    const context = this.buildAnalysisContext(message);

    try {
      // Use AI intelligence service for analysis
      // In production, this would call an LLM or ML model
      const analysis = await this.performAIAnalysis(message, context);
      return analysis;
    } catch (error) {
      this.logger.warn(`AI analysis failed for message ${message.id}: ${error.message}`);
      return this.getDefaultAnalysis();
    }
  }

  /**
   * Build context for message analysis
   */
  private buildAnalysisContext(message: NegotiationMessage): any {
    return {
      messageType: message.type,
      sender: message.sender,
      roundNumber: message.round_number,
      content: message.content,
      structuredData: message.structured_data,
      sessionType: message.session?.type,
      sessionContext: message.session?.context,
      sessionObjectives: message.session?.objectives,
    };
  }

  /**
   * Perform AI analysis (placeholder for actual AI integration)
   */
  private async performAIAnalysis(
    message: NegotiationMessage,
    context: any
  ): Promise<ProcessedMessage['analysis']> {
    // This is a sophisticated rule-based analysis
    // In production, replace with actual LLM/ML model calls
    
    const content = message.content.toLowerCase();
    const structuredData = message.structured_data || {};

    // Sentiment analysis
    const sentiment = this.analyzeSentiment(content);

    // Intent detection
    const intent = this.detectIntent(message.type, content, structuredData);

    // Extract key points
    const keyPoints = this.extractKeyPoints(content, structuredData);

    // Detect concessions
    const concessionsDetected = this.detectConcessions(message, structuredData);

    // Identify risks
    const risksIdentified = this.identifyRisks(content, structuredData, context);

    // Identify opportunities
    const opportunitiesIdentified = this.identifyOpportunities(content, structuredData, context);

    // Generate recommended response
    const recommendedResponse = this.generateRecommendedResponse(
      message,
      sentiment,
      intent,
      concessionsDetected,
      risksIdentified,
      opportunitiesIdentified
    );

    return {
      sentiment,
      intent,
      confidence: this.calculateConfidence(sentiment, intent, concessionsDetected.length),
      keyPoints,
      concessionsDetected,
      risksIdentified,
      opportunitiesIdentified,
      recommendedResponse,
    };
  }

  private analyzeSentiment(content: string): 'positive' | 'neutral' | 'negative' {
    const positiveWords = ['agree', 'accept', 'pleased', 'happy', 'good', 'excellent', 'great', 'fair', 'reasonable', 'flexible', 'cooperate', 'partnership', 'value', 'benefit', 'win-win'];
    const negativeWords = ['reject', 'refuse', 'unacceptable', 'disappointed', 'concerned', 'difficult', 'impossible', 'cannot', 'will not', 'unfair', 'unreasonable', 'walk away', 'deadlock', 'issue', 'problem', 'risk', 'delay'];

    let score = 0;
    for (const word of positiveWords) {
      if (content.includes(word)) score++;
    }
    for (const word of negativeWords) {
      if (content.includes(word)) score--;
    }

    if (score > 1) return 'positive';
    if (score < -1) return 'negative';
    return 'neutral';
  }

  private detectIntent(
    messageType: MessageType,
    content: string,
    structuredData: any
  ): string {
    // Map message type to intent
    const typeIntentMap: Record<MessageType, string> = {
      [MessageType.OFFER]: 'propose_terms',
      [MessageType.COUNTER_OFFER]: 'counter_propose',
      [MessageType.ACCEPTANCE]: 'accept_terms',
      [MessageType.REJECTION]: 'reject_terms',
      [MessageType.CLARIFICATION]: 'seek_clarification',
      [MessageType.CONCESSION]: 'make_concession',
      [MessageType.WALK_AWAY]: 'terminate_negotiation',
      [MessageType.PAUSE_REQUEST]: 'pause_negotiation',
      [MessageType.RESUME_REQUEST]: 'resume_negotiation',
      [MessageType.ESCALATION]: 'escalate_issue',
      [MessageType.INFORMATION_REQUEST]: 'request_information',
      [MessageType.INFORMATION_PROVIDED]: 'provide_information',
      [MessageType.TERMS_PROPOSAL]: 'propose_terms',
      [MessageType.TERMS_AGREEMENT]: 'agree_terms',
      [MessageType.FINAL_AGREEMENT]: 'finalize_agreement',
      [MessageType.SYSTEM_NOTIFICATION]: 'system_notification',
    };

    let intent = typeIntentMap[messageType] || 'unknown';

    // Refine based on content
    if (content.includes('discount') || content.includes('price reduction')) {
      intent = 'request_price_reduction';
    } else if (content.includes('extend') && content.includes('payment')) {
      intent = 'request_extended_payment';
    } else if (content.includes('delivery') && content.includes('earlier')) {
      intent = 'request_faster_delivery';
    } else if (content.includes('quality') || content.includes('specification')) {
      intent = 'discuss_quality';
    } else if (content.includes('warranty') || content.includes('guarantee')) {
      intent = 'discuss_warranty';
    } else if (content.includes('volume') && content.includes('commit')) {
      intent = 'offer_volume_commitment';
    }

    return intent;
  }

  private extractKeyPoints(content: string, structuredData: any): string[] {
    const points: string[] = [];

    // From structured data
    if (structuredData.offer_details) {
      const offer = structuredData.offer_details;
      if (offer.items?.length) {
        points.push(`${offer.items.length} items proposed`);
      }
      if (offer.total_amount) {
        points.push(`Total: ${offer.total_amount} ${offer.currency}`);
      }
      if (offer.payment_terms) {
        points.push(`Payment: ${offer.payment_terms.terms} (${offer.payment_terms.days} days)`);
      }
      if (offer.delivery_terms) {
        points.push(`Delivery: ${offer.delivery_terms.incoterms} ${offer.delivery_terms.location}`);
      }
    }

    if (structuredData.concession_details) {
      points.push(`Concession: ${structuredData.concession_details.description}`);
    }

    if (structuredData.clarification_details) {
      points.push(`Clarification: ${structuredData.clarification_details.topic}`);
    }

    if (structuredData.escalation_details) {
      points.push(`Escalation: ${structuredData.escalation_details.reason}`);
    }

    // From content - extract numbers, dates, specific terms
    const priceMatches = content.match(/\$?\d+(?:,\d{3})*(?:\.\d{2})?/g);
    if (priceMatches) {
      points.push(`Prices mentioned: ${priceMatches.slice(0, 3).join(', ')}`);
    }

    const dateMatches = content.match(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/g);
    if (dateMatches) {
      points.push(`Dates mentioned: ${dateMatches.slice(0, 3).join(', ')}`);
    }

    const percentageMatches = content.match(/\d+(?:\.\d+)?%/g);
    if (percentageMatches) {
      points.push(`Percentages: ${percentageMatches.slice(0, 3).join(', ')}`);
    }

    return points.slice(0, 10);
  }

  private detectConcessions(
    message: NegotiationMessage,
    structuredData: any
  ): ProcessedMessage['analysis']['concessionsDetected'] {
    const concessions: ProcessedMessage['analysis']['concessionsDetected'] = [];

    // From structured data
    if (structuredData.concession_details) {
      const cd = structuredData.concession_details;
      concessions.push({
        type: cd.concession_type,
        value: { original: cd.original_value, new: cd.new_value },
        significance: this.assessConcessionSignificance(cd),
      });
    }

    // From content analysis
    const content = message.content.toLowerCase();
    
    const concessionPatterns = [
      { pattern: 'reduce price', type: 'price', significance: 'high' },
      { pattern: 'lower price', type: 'price', significance: 'high' },
      { pattern: 'discount', type: 'price', significance: 'medium' },
      { pattern: 'extend payment', type: 'payment', significance: 'medium' },
      { pattern: 'longer payment', type: 'payment', significance: 'medium' },
      { pattern: 'faster delivery', type: 'delivery', significance: 'medium' },
      { pattern: 'shorter lead time', type: 'delivery', significance: 'high' },
      { pattern: 'improve quality', type: 'quality', significance: 'high' },
      { pattern: 'extend warranty', type: 'warranty', significance: 'medium' },
      { pattern: 'additional service', type: 'service', significance: 'low' },
      { pattern: 'include training', type: 'service', significance: 'low' },
      { pattern: 'waive fee', type: 'fee', significance: 'medium' },
    ];

    for (const { pattern, type, significance } of concessionPatterns) {
      if (content.includes(pattern)) {
        concessions.push({
          type,
          value: { description: pattern },
          significance: significance as any,
        });
      }
    }

    return concessions;
  }

  private assessConcessionSignificance(concessionDetails: any): 'low' | 'medium' | 'high' {
    // Assess based on value impact
    const impact = concessionDetails.value_impact || 0;
    if (impact > 0.1) return 'high';
    if (impact > 0.05) return 'medium';
    return 'low';
  }

  private identifyRisks(
    content: string,
    structuredData: any,
    context: any
  ): ProcessedMessage['analysis']['risksIdentified'] {
    const risks: ProcessedMessage['analysis']['risksIdentified'] = [];

    // Risk patterns
    const riskPatterns = [
      { pattern: 'walk away', risk: 'Negotiation termination', likelihood: 0.9, impact: 0.9 },
      { pattern: 'deadlock', risk: 'Negotiation deadlock', likelihood: 0.8, impact: 0.8 },
      { pattern: 'cannot accept', risk: 'Terms rejection', likelihood: 0.7, impact: 0.7 },
      { pattern: 'unacceptable', risk: 'Terms rejection', likelihood: 0.8, impact: 0.7 },
      { pattern: 'delay', risk: 'Delivery delay', likelihood: 0.6, impact: 0.6 },
      { pattern: 'quality issue', risk: 'Quality problems', likelihood: 0.7, impact: 0.8 },
      { pattern: 'force majeure', risk: 'Force majeure event', likelihood: 0.3, impact: 0.9 },
      { pattern: 'bankrupt', risk: 'Supplier insolvency', likelihood: 0.2, impact: 0.95 },
      { pattern: 'acquisition', risk: 'Supplier acquisition', likelihood: 0.2, impact: 0.6 },
      { pattern: 'price increase', risk: 'Cost escalation', likelihood: 0.6, impact: 0.7 },
      { pattern: 'capacity', risk: 'Capacity constraints', likelihood: 0.5, impact: 0.6 },
      { pattern: 'compliance', risk: 'Compliance violation', likelihood: 0.4, impact: 0.8 },
      { pattern: 'regulatory', risk: 'Regulatory change', likelihood: 0.3, impact: 0.7 },
      { pattern: 'single source', risk: 'Single source dependency', likelihood: 0.5, impact: 0.7 },
    ];

    for (const { pattern, risk, likelihood, impact } of riskPatterns) {
      if (content.includes(pattern)) {
        risks.push({ risk, likelihood, impact });
      }
    }

    // Check structured data for risks
    if (structuredData.escalation_details) {
      risks.push({
        risk: `Escalation: ${structuredData.escalation_details.reason}`,
        likelihood: 0.8,
        impact: structuredData.escalation_details.severity === 'critical' ? 0.9 : 0.6,
      });
    }

    return risks.slice(0, 10);
  }

  private identifyOpportunities(
    content: string,
    structuredData: any,
    context: any
  ): ProcessedMessage['analysis']['opportunitiesIdentified'] {
    const opportunities: ProcessedMessage['analysis']['opportunitiesIdentified'] = [];

    const opportunityPatterns = [
      { pattern: 'volume discount', opportunity: 'Volume discount available', value: 0.15, feasibility: 0.8 },
      { pattern: 'long-term', opportunity: 'Long-term contract pricing', value: 0.1, feasibility: 0.7 },
      { pattern: 'partnership', opportunity: 'Strategic partnership', value: 0.2, feasibility: 0.6 },
      { pattern: 'early payment', opportunity: 'Early payment discount', value: 0.02, feasibility: 0.9 },
      { pattern: 'consignment', opportunity: 'Consignment inventory', value: 0.1, feasibility: 0.5 },
      { pattern: 'blanket order', opportunity: 'Blanket order pricing', value: 0.08, feasibility: 0.7 },
      { pattern: 'standardize', opportunity: 'Specification standardization', value: 0.12, feasibility: 0.6 },
      { pattern: 'alternative', opportunity: 'Alternative materials/sources', value: 0.15, feasibility: 0.5 },
      { pattern: 'bundle', opportunity: 'Bundle pricing', value: 0.1, feasibility: 0.7 },
      { pattern: 'innovation', opportunity: 'Joint innovation', value: 0.25, feasibility: 0.4 },
    ];

    for (const { pattern, opportunity, value, feasibility } of opportunityPatterns) {
      if (content.includes(pattern)) {
        opportunities.push({
          opportunity,
          potentialValue: value,
          feasibility,
        });
      }
    }

    return opportunities.slice(0, 8);
  }

  private generateRecommendedResponse(
    message: NegotiationMessage,
    sentiment: string,
    intent: string,
    concessions: any[],
    risks: any[],
    opportunities: any[]
  ): ProcessedMessage['analysis']['recommendedResponse'] {
    let strategy = 'acknowledge_and_respond';
    const keyPoints: string[] = [];
    const suggestedConcessions: any[] = [];

    // Base strategy on message type and sentiment
    if (message.type === MessageType.OFFER || message.type === MessageType.COUNTER_OFFER) {
      if (sentiment === 'positive') {
        strategy = 'build_on_positive_momentum';
        keyPoints.push('Acknowledge constructive approach');
        keyPoints.push('Identify areas of agreement');
      } else if (sentiment === 'negative') {
        strategy = 'address_concerns_and_reanchor';
        keyPoints.push('Acknowledge concerns without conceding');
        keyPoints.push('Re-anchor to objective criteria');
      } else {
        strategy = 'explore_interests';
        keyPoints.push('Ask clarifying questions');
        keyPoints.push('Understand underlying interests');
      }
    } else if (message.type === MessageType.CONCESSION) {
      strategy = 'reciprocate_appropriately';
      keyPoints.push('Acknowledge concession');
      if (concessions.length > 0) {
        suggestedConcessions.push({
          type: 'reciprocal',
          description: 'Offer reciprocal concession on lower priority issue',
          value: 'proportional',
        });
      }
    } else if (message.type === MessageType.REJECTION) {
      strategy = 'understand_and_repropose';
      keyPoints.push('Seek specific reasons for rejection');
      keyPoints.push('Explore alternative solutions');
    } else if (message.type === MessageType.ESCALATION) {
      strategy = 'de_escalate_and_structure';
      keyPoints.push('Acknowledge escalation seriously');
      keyPoints.push('Propose structured resolution process');
    }

    // Add risk-based recommendations
    if (risks.some(r => r.likelihood > 0.7 && r.impact > 0.7)) {
      keyPoints.push('High risk detected - consider pause or mediation');
    }

    // Add opportunity-based recommendations
    if (opportunities.some(o => o.potentialValue > 0.1 && o.feasibility > 0.6)) {
      keyPoints.push('Significant opportunity identified - explore in response');
      suggestedConcessions.push({
        type: 'value_creation',
        description: 'Propose value-creating trade based on identified opportunity',
        value: 'high',
      });
    }

    return {
      strategy,
      keyPoints,
      suggestedConcessions: suggestedConcessions.length > 0 ? suggestedConcessions : undefined,
    };
  }

  private calculateConfidence(
    sentiment: string,
    intent: string,
    concessionCount: number
  ): number {
    let confidence = 0.6; // Base confidence

    if (sentiment !== 'neutral') confidence += 0.1;
    if (intent !== 'unknown') confidence += 0.1;
    if (concessionCount > 0) confidence += 0.15;

    return Math.min(0.95, confidence);
  }

  /**
   * Normalise a persisted jsonb analysis payload into the ProcessedMessage
   * shape. Stored records use snake_case keys (`key_points`,
   * `concessions_detected`) so an already-analysed message can be re-read
   * without re-running the model.
   */
  private normalizeAnalysis(stored: Record<string, any>): ProcessedMessage['analysis'] {
    if (!stored) return this.getDefaultAnalysis();
    return {
      sentiment: stored.sentiment || 'neutral',
      intent: stored.intent || 'unknown',
      confidence: typeof stored.confidence === 'number' ? stored.confidence : 0.5,
      keyPoints: stored.keyPoints || stored.key_points || [],
      concessionsDetected: stored.concessionsDetected || stored.concessions_detected || [],
      risksIdentified: stored.risksIdentified || stored.risks_identified || [],
      opportunitiesIdentified: stored.opportunitiesIdentified || stored.opportunities_identified || [],
      recommendedResponse: stored.recommendedResponse || stored.recommended_response || {
        strategy: 'standard_response',
        keyPoints: [],
      },
    };
  }

  private getDefaultAnalysis(): ProcessedMessage['analysis'] {
    return {
      sentiment: 'neutral',
      intent: 'unknown',
      confidence: 0.3,
      keyPoints: ['AI analysis unavailable'],
      concessionsDetected: [],
      risksIdentified: [],
      opportunitiesIdentified: [],
      recommendedResponse: {
        strategy: 'standard_response',
        keyPoints: ['Review message manually', 'Respond based on negotiation strategy'],
      },
    };
  }

  private determineActions(
    message: NegotiationMessage,
    analysis: ProcessedMessage['analysis']
  ): { actionRequired: boolean; suggestedActions: string[] } {
    const actions: string[] = [];
    let actionRequired = false;

    // High priority risks
    const highRisks = analysis.risksIdentified.filter(r => r.likelihood > 0.7 && r.impact > 0.7);
    if (highRisks.length > 0) {
      actionRequired = true;
      actions.push('URGENT: Address high-risk items immediately');
      for (const risk of highRisks) {
        actions.push(`- Mitigate: ${risk.risk}`);
      }
    }

    // Concessions requiring response
    if (analysis.concessionsDetected.length > 0) {
      actionRequired = true;
      actions.push('Evaluate and respond to concessions');
      for (const concession of analysis.concessionsDetected) {
        actions.push(`- Consider reciprocal concession for: ${concession.type}`);
      }
    }

    // Opportunities
    const highValueOpportunities = analysis.opportunitiesIdentified.filter(o => o.potentialValue > 0.1 && o.feasibility > 0.6);
    if (highValueOpportunities.length > 0) {
      actions.push('Explore high-value opportunities');
      for (const opp of highValueOpportunities) {
        actions.push(`- Pursue: ${opp.opportunity} (value: ${(opp.potentialValue * 100).toFixed(0)}%)`);
      }
    }

    // Response strategy
    if (analysis.recommendedResponse.strategy !== 'standard_response') {
      actions.push(`Apply strategy: ${analysis.recommendedResponse.strategy}`);
      for (const point of analysis.recommendedResponse.keyPoints) {
        actions.push(`- ${point}`);
      }
    }

    // Message-specific actions
    if (message.requires_response && !message.is_read) {
      actionRequired = true;
      actions.push('Message requires response - reply before deadline');
    }

    return { actionRequired, suggestedActions: actions };
  }

  /**
   * Get message thread analytics
   */
  async getMessageThread(
    organizationId: string,
    sessionId: string
  ): Promise<MessageThread> {
    const messages = await this.messageRepo.find({
      where: { session_id: sessionId, organization_id: organizationId },
      order: { round_number: 'ASC', created_at: 'ASC' },
    });

    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
    });

    const buyerMessages = messages.filter(m => m.sender === MessageSender.BUYER || m.sender === MessageSender.AI_AGENT);
    const supplierMessages = messages.filter(m => m.sender === MessageSender.SUPPLIER);

    // Calculate average response time
    let totalResponseTime = 0;
    let responseCount = 0;
    for (let i = 1; i < messages.length; i++) {
      const prev = messages[i - 1];
      const curr = messages[i];
      if (prev.sender === MessageSender.BUYER && curr.sender === MessageSender.SUPPLIER) {
        totalResponseTime += (curr.created_at.getTime() - prev.created_at.getTime()) / (1000 * 60 * 60);
        responseCount++;
      }
    }

    const averageResponseTimeHours = responseCount > 0 ? totalResponseTime / responseCount : 0;

    // Topic distribution
    const topicDistribution: Record<string, number> = {};
    for (const msg of messages) {
      if (msg.ai_analysis?.key_points) {
        for (const point of msg.ai_analysis.key_points) {
          const topic = this.categorizePoint(point);
          topicDistribution[topic] = (topicDistribution[topic] || 0) + 1;
        }
      }
    }

    // Sentiment trend
    const sentiments = messages
      .filter(m => m.ai_analysis?.sentiment)
      .map(m => m.ai_analysis!.sentiment);
    
    let sentimentTrend: 'improving' | 'stable' | 'deteriorating' = 'stable';
    if (sentiments.length >= 4) {
      const firstHalf = sentiments.slice(0, Math.floor(sentiments.length / 2));
      const secondHalf = sentiments.slice(Math.floor(sentiments.length / 2));
      
      const firstScore = this.sentimentScore(firstHalf);
      const secondScore = this.sentimentScore(secondHalf);
      
      if (secondScore > firstScore + 0.2) sentimentTrend = 'improving';
      else if (secondScore < firstScore - 0.2) sentimentTrend = 'deteriorating';
    }

    // Escalation risk
    const escalationMessages = messages.filter(m => m.type === MessageType.ESCALATION).length;
    const walkAwayMessages = messages.filter(m => m.type === MessageType.WALK_AWAY).length;
    const rejectionMessages = messages.filter(m => m.type === MessageType.REJECTION).length;
    
    let escalationRisk: 'low' | 'medium' | 'high' = 'low';
    if (escalationMessages > 0 || walkAwayMessages > 0) escalationRisk = 'high';
    else if (rejectionMessages > 2) escalationRisk = 'medium';

    return {
      sessionId,
      messages,
      summary: {
        totalMessages: messages.length,
        buyerMessages: buyerMessages.length,
        supplierMessages: supplierMessages.length,
        rounds: session?.current_state?.round || 0,
        currentStatus: session?.status || 'unknown',
        keyIssues: this.extractKeyIssues(messages),
        concessionsExchanged: messages.filter(m => m.type === MessageType.CONCESSION).length,
        sentimentTrend,
      },
      analytics: {
        averageResponseTimeHours: Math.round(averageResponseTimeHours * 100) / 100,
        messageLengthTrend: this.calculateMessageLengthTrend(messages),
        topicDistribution,
        escalationRisk,
      },
    };
  }

  private categorizePoint(point: string): string {
    const lower = point.toLowerCase();
    if (lower.includes('price') || lower.includes('cost') || lower.includes('discount') || lower.includes('total')) return 'pricing';
    if (lower.includes('payment') || lower.includes('term') || lower.includes('net')) return 'payment_terms';
    if (lower.includes('delivery') || lower.includes('lead time') || lower.includes('ship') || lower.includes('incoterm')) return 'delivery';
    if (lower.includes('quality') || lower.includes('spec') || lower.includes('defect') || lower.includes('warranty')) return 'quality';
    if (lower.includes('volume') || lower.includes('quantity') || lower.includes('commit')) return 'volume';
    if (lower.includes('service') || lower.includes('support') || lower.includes('training')) return 'services';
    if (lower.includes('legal') || lower.includes('liability') || lower.includes('indemnif') || lower.includes('terminat')) return 'legal';
    return 'other';
  }

  private extractKeyIssues(messages: NegotiationMessage[]): string[] {
    const issues = new Set<string>();
    
    for (const msg of messages) {
      if (msg.ai_analysis?.key_points) {
        for (const point of msg.ai_analysis.key_points) {
          issues.add(point);
        }
      }
      if (msg.structured_data?.clarification_details?.topic) {
        issues.add(msg.structured_data.clarification_details.topic);
      }
      if (msg.structured_data?.escalation_details?.reason) {
        issues.add(msg.structured_data.escalation_details.reason);
      }
    }
    
    return Array.from(issues).slice(0, 10);
  }

  private sentimentScore(sentiments: string[]): number {
    const scores = { positive: 1, neutral: 0, negative: -1 };
    const sum = sentiments.reduce((s, sent) => s + scores[sent], 0);
    return sum / sentiments.length;
  }

  private calculateMessageLengthTrend(messages: NegotiationMessage[]): 'increasing' | 'decreasing' | 'stable' {
    if (messages.length < 4) return 'stable';
    
    const lengths = messages.map(m => m.content.length);
    const firstHalf = lengths.slice(0, Math.floor(lengths.length / 2));
    const secondHalf = lengths.slice(Math.floor(lengths.length / 2));
    
    const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    
    if (secondAvg > firstAvg * 1.2) return 'increasing';
    if (secondAvg < firstAvg * 0.8) return 'decreasing';
    return 'stable';
  }

  /**
   * Batch process unanalyzed messages
   */
  async batchProcessMessages(
    organizationId: string,
    sessionId?: string,
    limit: number = 100
  ): Promise<ProcessedMessage[]> {
    const query = this.messageRepo.createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId })
      .andWhere('m.ai_analysis IS NULL')
      .andWhere('m.is_ai_generated = false')
      .orderBy('m.created_at', 'ASC')
      .take(limit);

    if (sessionId) {
      query.andWhere('m.session_id = :sessionId', { sessionId });
    }

    const messages = await query.getMany();
    const results: ProcessedMessage[] = [];

    for (const message of messages) {
      try {
        const processed = await this.processMessage(organizationId, message.id);
        results.push(processed);
      } catch (error) {
        this.logger.error(`Failed to process message ${message.id}: ${error.message}`);
      }
    }

    return results;
  }
}