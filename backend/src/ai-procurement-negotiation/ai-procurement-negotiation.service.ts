import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NegotiationSession } from './entities/negotiation-session.entity';
import { NegotiationMessage } from './entities/negotiation-message.entity';
import { NegotiationStrategy } from './entities/negotiation-strategy.entity';
import { SupplierNegotiationProfile } from './entities/supplier-negotiation-profile.entity';
import { NegotiationTemplate } from './entities/negotiation-template.entity';
import { NegotiationOutcome } from './entities/negotiation-outcome.entity';
import { PriceBenchmark } from './entities/price-benchmark.entity';
import { NegotiationRule } from './entities/negotiation-rule.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { NegotiationSessionManager } from './services/negotiation-session.manager';
import { NegotiationMessageProcessor } from './services/negotiation-message.processor';
import { CounterOfferGenerator } from './services/counter-offer.generator';
import { NegotiationStrategyEngine } from './engines/negotiation-strategy.engine';
import { SupplierBehaviorAnalyzer } from './engines/supplier-behavior.analyzer';
import { PriceOptimizationEngine } from './engines/price-optimization.engine';
import { ContractTermsOptimizer } from './engines/contract-terms.optimizer';

import { NegotiationSessionStatus, NegotiationType, NegotiationMode } from './entities/negotiation-session.entity';
import { MessageType, MessageSender } from './entities/negotiation-message.entity';

export interface NegotiationDashboard {
  sessions: {
    active: number;
    completed: number;
    totalSavings: number;
    averageSavingsPercentage: number;
    successRate: number;
  };
  opportunities: Array<{
    sessionId: string;
    sessionNumber: string;
    supplierName: string;
    type: NegotiationType;
    savingsPotential: number;
    urgency: 'low' | 'medium' | 'high';
  }>;
  performance: {
    roundsAverage: number;
    durationAverage: number;
    aiEffectiveness: number;
    topCategories: Array<{ category: string; savings: number }>;
  };
  alerts: Array<{
    type: 'deadlock' | 'expiring' | 'overdue' | 'high_value';
    sessionId: string;
    message: string;
    severity: 'info' | 'warning' | 'critical';
  }>;
}

@Injectable()
export class AiProcurementNegotiationService {
  private readonly logger = new Logger(AiProcurementNegotiationService.name);

  constructor(
    @InjectRepository(NegotiationSession)
    private readonly sessionRepo: Repository<NegotiationSession>,
    @InjectRepository(NegotiationMessage)
    private readonly messageRepo: Repository<NegotiationMessage>,
    @InjectRepository(NegotiationStrategy)
    private readonly strategyRepo: Repository<NegotiationStrategy>,
    @InjectRepository(SupplierNegotiationProfile)
    private readonly profileRepo: Repository<SupplierNegotiationProfile>,
    @InjectRepository(NegotiationTemplate)
    private readonly templateRepo: Repository<NegotiationTemplate>,
    @InjectRepository(NegotiationOutcome)
    private readonly outcomeRepo: Repository<NegotiationOutcome>,
    @InjectRepository(PriceBenchmark)
    private readonly benchmarkRepo: Repository<PriceBenchmark>,
    @InjectRepository(NegotiationRule)
    private readonly ruleRepo: Repository<NegotiationRule>,
    private readonly sessionManager: NegotiationSessionManager,
    private readonly messageProcessor: NegotiationMessageProcessor,
    private readonly counterOfferGenerator: CounterOfferGenerator,
    private readonly strategyEngine: NegotiationStrategyEngine,
    private readonly supplierBehaviorAnalyzer: SupplierBehaviorAnalyzer,
    private readonly priceOptimizationEngine: PriceOptimizationEngine,
    private readonly contractTermsOptimizer: ContractTermsOptimizer,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Get comprehensive negotiation dashboard
   */
  async getDashboard(organizationId: string, userId: string): Promise<NegotiationDashboard> {
    // Get active sessions
    const activeSessions = await this.sessionRepo.find({
      where: {
        organization_id: organizationId,
        status: In([NegotiationSessionStatus.IN_PROGRESS, NegotiationSessionStatus.PENDING_SUPPLIER, NegotiationSessionStatus.PAUSED]),
      },
      order: { updated_at: 'DESC' },
    });

    // Get completed sessions
    const completedSessions = await this.sessionRepo.find({
      where: {
        organization_id: organizationId,
        status: NegotiationSessionStatus.COMPLETED,
      },
      order: { completed_at: 'DESC' },
      take: 50,
    });

    // Calculate stats
    const totalSavings = completedSessions.reduce((sum, s) => sum + (s.estimated_savings || 0), 0);
    const avgSavingsPct = completedSessions.length > 0
      ? completedSessions.reduce((sum, s) => sum + (s.savings_percentage || 0), 0) / completedSessions.length
      : 0;

    const failedSessions = await this.sessionRepo.count({
      where: { organization_id: organizationId, status: NegotiationSessionStatus.FAILED },
    });
    
    const successRate = completedSessions.length > 0
      ? (completedSessions.length / (completedSessions.length + failedSessions)) * 100
      : 0;

    // Build opportunities list
    const opportunities = activeSessions
      .map(session => ({
        sessionId: session.id,
        sessionNumber: session.session_number,
        supplierName: session.supplier_id, // Would join with supplier
        type: session.type,
        savingsPotential: session.estimated_savings || 0,
        urgency: this.calculateUrgency(session),
      }))
      .sort((a, b) => b.savingsPotential - a.savingsPotential)
      .slice(0, 10);

    // Performance metrics
    const avgRounds = completedSessions.length > 0
      ? completedSessions.reduce((sum, s) => sum + s.total_rounds, 0) / completedSessions.length
      : 0;
    
    const durations = completedSessions
      .filter(s => s.started_at && s.completed_at)
      .map(s => (s.completed_at.getTime() - s.started_at.getTime()) / (1000 * 60 * 60 * 24));
    
    const durationAverage = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;

    const aiEffectiveness = await this.calculateAieffectiveness(organizationId, completedSessions);

    const topCategories = await this.getTopCategories(organizationId, completedSessions);

    // Generate alerts
    const alerts = await this.generateAlerts(organizationId, activeSessions);

    return {
      sessions: {
        active: activeSessions.length,
        completed: completedSessions.length,
        totalSavings: Math.round(totalSavings * 100) / 100,
        averageSavingsPercentage: Math.round(avgSavingsPct * 100) / 100,
        successRate: Math.round(successRate * 100) / 100,
      },
      opportunities,
      performance: {
        roundsAverage: Math.round(avgRounds * 100) / 100,
        durationAverage: Math.round(durationAverage * 100) / 100,
        aiEffectiveness,
        topCategories,
      },
      alerts,
    };
  }

  /**
   * Generate autonomous negotiation for a PO or requisition
   */
  async createAutonomousNegotiation(
    organizationId: string,
    userId: string,
    data: {
      supplier_id: string;
      type: NegotiationType;
      purchase_order_id?: string;
      requisition_id?: string;
      target_savings_percentage?: number;
      autonomy_level?: number;
      max_rounds?: number;
      expiry_days?: number;
    }
  ): Promise<NegotiationSession> {
    // Create session
    const session = await this.sessionManager.createSession(organizationId, userId, {
      supplier_id: data.supplier_id,
      type: data.type,
      mode: data.autonomy_level ? NegotiationMode.AUTONOMOUS : NegotiationMode.ASSISTED,
      purchase_order_id: data.purchase_order_id,
      requisition_id: data.requisition_id,
      ai_configuration: {
        autonomy_level: data.autonomy_level || 0.8,
        max_rounds: data.max_rounds || 10,
        escalation_threshold: 0.7,
        learning_enabled: true,
        use_historical_data: true,
        use_market_intelligence: true,
        use_supplier_profile: true,
        agent_persona: 'balanced',
        response_strategy: 'calculated',
        concession_strategy: 'principled',
      },
      expires_at: data.expiry_days 
        ? new Date(Date.now() + data.expiry_days * 24 * 60 * 60 * 1000)
        : undefined,
    });

    // Analyze supplier behavior
    await this.supplierBehaviorAnalyzer.analyzeSupplierBehavior(
      organizationId,
      data.supplier_id,
      userId
    );

    // Start session
    await this.sessionManager.startSession(organizationId, session.id, userId);

    this.logger.log(`Autonomous negotiation session created: ${session.session_number}`);

    return session;
  }

  /**
   * Process next step in autonomous negotiation
   */
  async processNegotiationStep(
    organizationId: string,
    sessionId: string,
    userId?: string
  ): Promise<{
    action: 'offer' | 'counter_offer' | 'concede' | 'wait' | 'complete' | 'escalate' | 'pause';
    data: any;
    rationale: string;
  }> {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId, organization_id: organizationId },
      relations: ['strategy'],
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    // If not autonomous or too early, wait for input
    if (session.mode !== NegotiationMode.AUTONOMOUS) {
      return { action: 'wait', data: null, rationale: 'Session requires human input' };
    }

    const autonomyLevel = session.ai_configuration?.autonomy_level || 0;
    const round = session.current_state?.round || 0;
    const maxRounds = session.ai_configuration?.max_rounds || 10;

    // Check exit conditions
    if (round >= maxRounds) {
      return { action: 'complete', data: { reason: 'Max rounds reached' }, rationale: 'Maximum rounds exceeded' };
    }

    if (session.current_state?.deadlock_detected) {
      return { action: 'escalate', data: { reason: session.current_state.deadlock_reason }, rationale: 'Deadlock detected' };
    }

    // Check if we have a supplier offer to respond to
    const lastMessage = await this.messageRepo.findOne({
      where: { session_id: sessionId, organization_id: organizationId },
      order: { created_at: 'DESC' },
    });

    if (!lastMessage || lastMessage.sender !== MessageSender.SUPPLIER) {
      // No supplier response yet - generate opening offer
      const opening = await this.generateOpeningOffer(organizationId, session);
      return {
        action: 'offer',
        data: opening,
        rationale: 'Generating opening offer based on market analysis',
      };
    }

    // Process supplier message and decide
    const processed = await this.messageProcessor.processMessage(organizationId, lastMessage.id);

    // Decide action based on analysis
    if (processed.analysis.recommendedResponse.strategy === 'accept_and_close') {
      return { action: 'complete', data: { reason: 'Acceptable terms received' }, rationale: 'Supplier terms meet objectives' };
    }

    if (processed.analysis.risksIdentified.length > 0 && 
        processed.analysis.risksIdentified.some(r => r.likelihood > 0.8 && r.impact > 0.8)) {
      if (autonomyLevel < 0.9) {
        return { action: 'pause', data: { reason: 'High-risk terms' }, rationale: 'Human intervention required for high-risk terms' };
      }
    }

    // Generate counter offer
    if (lastMessage.type === MessageType.COUNTER_OFFER || lastMessage.type === MessageType.OFFER) {
      const supplierOffer = lastMessage.structured_data?.offer_details;
      
      if (supplierOffer) {
        const suggestion = await this.counterOfferGenerator.generateCounterOffer(
          organizationId,
          sessionId,
          supplierOffer,
          userId || session.created_by
        );

        return {
          action: 'counter_offer',
          data: suggestion.suggestedCounter,
          rationale: suggestion.rationale,
        };
      }
    }

    return { action: 'wait', data: null, rationale: 'Awaiting additional information' };
  }

  /**
   * Execute negotiation step result
   */
  async executeNegotiationAction(
    organizationId: string,
    sessionId: string,
    action: string,
    data: any,
    userId: string
  ): Promise<NegotiationSession> {
    switch (action) {
      case 'offer':
      case 'counter_offer':
        return this.sessionManager.submitOffer(
          organizationId,
          sessionId,
          userId,
          data,
          action === 'counter_offer'
        );
      
      case 'concede':
        return this.sessionManager.makeConcession(organizationId, sessionId, userId, data);
      
      case 'pause':
        return this.sessionManager.pauseSession(organizationId, sessionId, userId, data?.reason || 'Automated pause');
      
      case 'escalate':
        // Handle escalation
        this.eventEmitter.emit('negotiation.escalation', {
          organizationId,
          sessionId,
          data,
        });
        return this.sessionManager.getSession(organizationId, sessionId, userId);
      
      default:
        throw new BadRequestException(`Unknown action: ${action}`);
    }
  }

  // ==================== Private Methods ====================

  private async generateOpeningOffer(
    organizationId: string,
    session: NegotiationSession
  ): Promise<any> {
    const context = session.context || {};
    const objectives = session.objectives || {};

    // Calculate opening anchor
    const targetPrice = context.target_price || (context.current_price ? context.current_price * 0.9 : 0);
    const marketPrice = context.market_data?.benchmark_price || targetPrice;
    
    const anchorPrice = calculateAnchorPrice(targetPrice, marketPrice);

    const offer: any = {
      subtotal: anchorPrice,
      total_amount: anchorPrice,
      currency: context.currency || 'USD',
      payment_terms: {
        terms: 'Net 60',
        days: 60,
      },
      conditions: ['Opening offer based on market benchmarks and volume projection'],
    };

    if (context.estimated_volume) {
      offer.items = [{
        product_id: context.category || 'unknown',
        product_name: context.category || 'Products',
        quantity: context.estimated_volume,
        uom: context.volume_uom || 'EA',
        unit_price: anchorPrice,
        total_price: anchorPrice * context.estimated_volume,
      }];
    }

    return offer;
  }

  private calculateUrgency(session: NegotiationSession): 'low' | 'medium' | 'high' {
    if (!session.expires_at) {
      // Based on rounds
      const round = session.current_state?.round || 0;
      if (round === 0) return 'high';
      if (round < 3) return 'medium';
      return 'low';
    }
    
    const hoursLeft = (session.expires_at.getTime() - Date.now()) / (1000 * 60 * 60);
    if (hoursLeft < 24) return 'high';
    if (hoursLeft < 72) return 'medium';
    return 'low';
  }

  private async calculateAieffectiveness(
    organizationId: string,
    sessions: NegotiationSession[]
  ): Promise<number> {
    // Calculate based on AI-generated message effectiveness
    let aiMessages = 0;
    let successfulAiMessages = 0;

    for (const session of sessions) {
      const messages = await this.messageRepo.find({
        where: { session_id: session.id, organization_id: organizationId, is_ai_generated: true },
      });

      for (const msg of messages) {
        aiMessages++;
        if (msg.type === MessageType.ACCEPTANCE || msg.type === MessageType.COUNTER_OFFER) {
          successfulAiMessages++;
        }
      }
    }

    return aiMessages > 0 ? Math.round((successfulAiMessages / aiMessages) * 100) : 0;
  }

  private async getTopCategories(
    organizationId: string,
    sessions: NegotiationSession[]
  ): Promise<Array<{ category: string; savings: number }>> {
    const categoryMap = new Map<string, number>();

    for (const session of sessions) {
      const category = session.context?.category || 'Uncategorized';
      const savings = session.estimated_savings || 0;
      categoryMap.set(category, (categoryMap.get(category) || 0) + savings);
    }

    return Array.from(categoryMap.entries())
      .map(([category, savings]) => ({ category, savings }))
      .sort((a, b) => b.savings - a.savings)
      .slice(0, 5);
  }

  private async generateAlerts(
    organizationId: string,
    sessions: NegotiationSession[]
  ): Promise<NegotiationDashboard['alerts']> {
    const alerts: NegotiationDashboard['alerts'] = [];

    for (const session of sessions) {
      // Deadlock alerts
      if (session.current_state?.deadlock_detected) {
        alerts.push({
          type: 'deadlock',
          sessionId: session.id,
          message: `Deadlock detected in ${session.session_number}: ${session.current_state.deadlock_reason}`,
          severity: 'critical',
        });
      }

      // Expiring sessions
      if (session.expires_at) {
        const hoursLeft = (session.expires_at.getTime() - Date.now()) / (1000 * 60 * 60);
        if (hoursLeft < 24) {
          alerts.push({
            type: 'expiring',
            sessionId: session.id,
            message: `Session ${session.session_number} expires in ${Math.round(hoursLeft)} hours`,
            severity: hoursLeft < 6 ? 'critical' : 'warning',
          });
        }
      }

      // High value sessions
      if (session.estimated_savings && session.estimated_savings > 100000) {
        alerts.push({
          type: 'high_value',
          sessionId: session.id,
          message: `High-value opportunity: ${session.estimated_savings} savings potential`,
          severity: 'info',
        });
      }

      // Pending supplier response
      if (session.status === NegotiationSessionStatus.PENDING_SUPPLIER) {
        const hoursSinceUpdate = (Date.now() - session.updated_at.getTime()) / (1000 * 60 * 60);
        if (hoursSinceUpdate > 48) {
          alerts.push({
            type: 'overdue',
            sessionId: session.id,
            message: `Supplier hasn't responded for ${Math.round(hoursSinceUpdate)} hours`,
            severity: hoursSinceUpdate > 96 ? 'critical' : 'warning',
          });
        }
      }
    }

    // Sort by severity
    const severityOrder = { critical: 3, warning: 2, info: 1 };
    alerts.sort((a, b) => severityOrder[b.severity] - severityOrder[a.severity]);

    return alerts.slice(0, 10);
  }

  // Scheduled tasks
  @Cron(CronExpression.EVERY_HOUR)
  async processAutonomousNegotiations(): Promise<void> {
    const autonomousSessions = await this.sessionRepo.find({
      where: {
        status: In([NegotiationSessionStatus.IN_PROGRESS, NegotiationSessionStatus.PENDING_SUPPLIER]),
        mode: NegotiationMode.AUTONOMOUS,
      },
    });

    for (const session of autonomousSessions) {
      try {
        const step = await this.processNegotiationStep(
          session.organization_id,
          session.id
        );

        if (step.action !== 'wait') {
          this.logger.log(`Auto-processing session ${session.session_number}: ${step.action}`);
          
          // Emit event for external processing
          this.eventEmitter.emit('negotiation.autonomous.action', {
            organizationId: session.organization_id,
            sessionId: session.id,
            action: step.action,
            data: step.data,
            rationale: step.rationale,
          });
        }
      } catch (error) {
        this.logger.error(`Failed to auto-process session ${session.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async generateDailyNegotiationReport(): Promise<void> {
    this.logger.log('Generating daily negotiation report');
    
    // Would generate comprehensive reports
    // For now, just log activity
    const activeSessions = await this.sessionRepo.count({
      where: { status: In([NegotiationSessionStatus.IN_PROGRESS, NegotiationSessionStatus.PENDING_SUPPLIER]) },
    });
    
    this.logger.log(`Active negotiation sessions: ${activeSessions}`);
  }
}

// Helper function
function calculateAnchorPrice(targetPrice: number, marketPrice: number): number {
  if (marketPrice <= 0 || targetPrice <= 0) return targetPrice;
  
  // Anchor 10-15% below target
  const anchor = targetPrice * 0.88;
  
  // Ensure not absurdly far from market
  if (anchor < marketPrice * 0.7) {
    return marketPrice * 0.7;
  }
  
  return Math.round(anchor * 100) / 100;
}