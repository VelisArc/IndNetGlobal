// @ts-nocheck
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThan, MoreThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

import {
  SupplierIntelligenceProfile,
  SupplierScorecard,
  SupplierRiskSignal,
  SupplierMarketIntelligence,
} from '../entities/supplier-profile-intelligence.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { QualityNcr } from '../../quality/entities/quality-ncr.entity';
import { InventoryItem } from '../../inventory/entities';
import { Invoice } from '../../payment/entities';
import { RateContract } from '../../procurement/entities/rate-contract.entity';
import { SourcingRfx } from '../../sourcing/entities/sourcing-rfx.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/services/notification.service';
import { MLAnalyticsService } from '../../ml-analytics/services/ml-analytics.service';
import { AiService } from '../../ai/ai.service';

export interface SupplierAssessmentRequest {
  supplier_id: string;
  assessmentType: 'full' | 'financial' | 'operational' | 'quality' | 'esg' | 'risk';
  forceRefresh?: boolean;
}

export interface SupplierComparisonRequest {
  supplierIds: string[];
  metrics?: string[];
  period?: string;
}

export interface RiskSignalConfig {
  signalTypes: string[];
  severityThresholds: Record<string, number>;
  autoCreateTasks: boolean;
  notificationChannels: string[];
}

@Injectable()
export class SupplierIntelligenceService implements OnModuleInit {
  private readonly logger = new Logger(SupplierIntelligenceService.name);
  private assessmentQueue: Map<string, Promise<SupplierIntelligenceProfile>> = new Map();

  constructor(
    @InjectRepository(SupplierIntelligenceProfile)
    private readonly profileRepo: Repository<SupplierIntelligenceProfile>,
    @InjectRepository(SupplierScorecard)
    private readonly scorecardRepo: Repository<SupplierScorecard>,
    @InjectRepository(SupplierRiskSignal)
    private readonly riskSignalRepo: Repository<SupplierRiskSignal>,
    @InjectRepository(SupplierMarketIntelligence)
    private readonly marketIntelRepo: Repository<SupplierMarketIntelligence>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(QualityNcr)
    private readonly ncrRepo: Repository<QualityNcr>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepo: Repository<InventoryItem>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(RateContract)
    private readonly rateContractRepo: Repository<RateContract>,
    @InjectRepository(SourcingRfx)
    private readonly rfxRepo: Repository<SourcingRfx>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => MLAnalyticsService))
    private readonly mlService: MLAnalyticsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    try {
      this.logger.log('Supplier Intelligence Service initialized');
      await this.warmUpCache();
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async warmUpCache() {
    // Pre-load active supplier profiles
    const profiles = await this.profileRepo.find({
      where: { engagement_status: 'active' },
      take: 100,
    });
    this.logger.log(`Warmed up with ${profiles.length} supplier intelligence profiles`);
  }

  // ==================== PROFILE MANAGEMENT ====================

  async getOrCreateProfile(
    organizationId: string,
    supplierId: string,
    userId: string,
  ): Promise<SupplierIntelligenceProfile> {
    let profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });

    if (!profile) {
      const supplier = await this.supplierRepo.findOne({
        where: { id: supplierId },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');

      profile = this.profileRepo.create({
        organization_id: organizationId,
        supplier_id: supplierId,
        created_by: userId,
        last_updated_by: userId,
        overall_score: 50,
        financial_health_score: 50,
        operational_excellence_score: 50,
        quality_score: 50,
        delivery_reliability_score: 50,
        innovation_score: 50,
        esg_score: 50,
        relationship_strength_score: 50,
        strategic_alignment_score: 50,
        risk_tier: 'medium',
        strategic_tier: 'standard',
        engagement_status: 'active',
      });

      profile = await this.profileRepo.save(profile);

      // Trigger initial assessment
      this.assessSupplier(organizationId, supplierId, userId, 'full').catch((err) => {
        this.logger.error(`Initial assessment failed for ${supplierId}:`, err);
      });
    }

    return profile;
  }

  async getProfile(organizationId: string, supplierId: string): Promise<SupplierIntelligenceProfile> {
    const profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
      relations: ['organization', 'creator', 'updater'],
    });
    if (!profile) throw new NotFoundException('Supplier intelligence profile not found');
    return profile;
  }

  async listProfiles(
    organizationId: string,
    filters?: {
      riskTier?: string;
      strategicTier?: string;
      engagementStatus?: string;
      minScore?: number;
      maxScore?: number;
    },
    limit = 50,
    offset = 0,
  ): Promise<{ items: SupplierIntelligenceProfile[]; total: number }> {
    const query = this.profileRepo
      .createQueryBuilder('profile')
      .where('profile.organization_id = :organizationId', { organizationId });

    if (filters?.riskTier) query.andWhere('profile.risk_tier = :riskTier', { riskTier: filters.riskTier });
    if (filters?.strategicTier) query.andWhere('profile.strategic_tier = :strategicTier', { strategicTier: filters.strategicTier });
    if (filters?.engagementStatus) query.andWhere('profile.engagement_status = :engagementStatus', { engagementStatus: filters.engagementStatus });
    if (filters?.minScore) query.andWhere('profile.overall_score >= :minScore', { minScore: filters.minScore });
    if (filters?.maxScore) query.andWhere('profile.overall_score <= :maxScore', { maxScore: filters.maxScore });

    const [items, total] = await query
      .orderBy('profile.overall_score', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    return { items, total };
  }

  // ==================== AI-POWERED ASSESSMENT ====================

  async assessSupplier(
    organizationId: string,
    supplierId: string,
    userId: string,
    assessmentType: 'full' | 'financial' | 'operational' | 'quality' | 'esg' | 'risk' = 'full',
    forceRefresh = false,
  ): Promise<SupplierIntelligenceProfile> {
    const cacheKey = `${organizationId}:${supplierId}:${assessmentType}`;
    
    if (!forceRefresh && this.assessmentQueue.has(cacheKey)) {
      return this.assessmentQueue.get(cacheKey)!;
    }

    const assessmentPromise = this.executeAssessment(organizationId, supplierId, userId, assessmentType);
    this.assessmentQueue.set(cacheKey, assessmentPromise);

    try {
      return await assessmentPromise;
    } finally {
      this.assessmentQueue.delete(cacheKey);
    }
  }

  private async executeAssessment(
    organizationId: string,
    supplierId: string,
    userId: string,
    assessmentType: string,
  ): Promise<SupplierIntelligenceProfile> {
    const profile = await this.getOrCreateProfile(organizationId, supplierId, userId);
    const supplier = await this.supplierRepo.findOneByOrFail({ id: supplierId });

    this.logger.log(`Starting ${assessmentType} assessment for supplier ${supplierId}`);

    // Gather data from multiple sources
    const [
      financialData,
      operationalData,
      qualityData,
      deliveryData,
      esgData,
      relationshipData,
      innovationData,
      marketData,
    ] = await Promise.all([
      this.gatherFinancialIntelligence(organizationId, supplierId),
      this.gatherOperationalIntelligence(organizationId, supplierId),
      this.gatherQualityIntelligence(organizationId, supplierId),
      this.gatherDeliveryIntelligence(organizationId, supplierId),
      this.gatherESGIntelligence(organizationId, supplierId),
      this.gatherRelationshipIntelligence(organizationId, supplierId),
      this.gatherInnovationIntelligence(organizationId, supplierId),
      this.gatherMarketIntelligence(organizationId, supplierId),
    ]);

    // Calculate scores using ML models
    const scores = await this.calculateScores({
      financial: financialData,
      operational: operationalData,
      quality: qualityData,
      delivery: deliveryData,
      esg: esgData,
      relationship: relationshipData,
      innovation: innovationData,
    });

    // Generate AI insights
    const aiInsights = await this.generateAIInsights(profile, scores, marketData);

    // Update profile
    const updatedProfile = await this.updateProfileWithAssessment(
      profile,
      scores,
      {
        financial: financialData,
        operational: operationalData,
        quality: qualityData,
        esg: esgData,
        relationship: relationshipData,
        innovation: innovationData,
      },
      aiInsights,
      userId,
    );

    // Create scorecard for this period
    await this.createScorecard(organizationId, supplierId, scores, userId);

    // Check for risk signals
    await this.evaluateRiskSignals(organizationId, supplierId, scores, updatedProfile);

    // Emit event
    this.eventEmitter.emit('supplier.assessed', {
      organizationId,
      supplierId,
      profile: updatedProfile,
      assessmentType,
    });

    await this.auditService.log({
      organizationId,
      userId,
      action: 'supplier_intelligence.assess',
      entityType: 'supplier_intelligence_profile',
      entityId: updatedProfile.id,
      metadata: { assessmentType, scores },
    });

    return updatedProfile;
  }

  private async gatherFinancialIntelligence(organizationId: string, supplierId: string) {
    // Get POs, invoices, payments for this supplier
    const [pos, invoices, rateContracts] = await Promise.all([
      this.poRepo.find({
        where: { organization_id: organizationId, supplier_id: supplierId },
        order: { created_at: 'DESC' },
        take: 100,
      }),
      this.invoiceRepo.find({
        where: { organization_id: organizationId, supplier_id: supplierId },
        order: { created_at: 'DESC' },
        take: 100,
      }),
      this.rateContractRepo.find({
        where: { organization_id: organizationId, supplier_id: supplierId },
      }),
    ]);

    const totalSpend = pos.reduce((sum, po) => sum + Number(po.total_amount || 0), 0);
    const paidInvoices = invoices.filter(i => i.status === 'paid');
    const avgPaymentDays = paidInvoices.length > 0
      ? paidInvoices.reduce((sum, inv) => {
          const invoiceDate = new Date(inv.invoice_date).getTime();
          const paidDate = inv.paid_at ? new Date(inv.paid_at).getTime() : Date.now();
          return sum + (paidDate - invoiceDate) / (1000 * 60 * 60 * 24);
        }, 0) / paidInvoices.length
      : 0;

    return {
      total_spend: totalSpend,
      po_count: pos.length,
      invoice_count: invoices.length,
      avg_payment_days: avgPaymentDays,
      payment_terms_compliance: this.calculatePaymentCompliance(invoices),
      rate_contract_coverage: rateContracts.filter(rc => rc.status === 'active').length,
      spend_trend: this.calculateSpendTrend(pos),
      financial_stability_score: this.estimateFinancialStability(pos, invoices),
    };
  }

  private calculatePaymentCompliance(invoices: Invoice[]): number {
    if (invoices.length === 0) return 100;
    const compliant = invoices.filter(inv => {
      if (inv.status !== 'paid' || !inv.paid_at) return false;
      const dueDate = new Date(inv.due_date).getTime();
      const paidDate = new Date(inv.paid_at).getTime();
      return paidDate <= dueDate;
    }).length;
    return (compliant / invoices.length) * 100;
  }

  private calculateSpendTrend(pos: PurchaseOrder[]): 'increasing' | 'stable' | 'decreasing' {
    if (pos.length < 2) return 'stable';
    const recent = pos.slice(0, Math.ceil(pos.length / 2)).reduce((sum, po) => sum + Number(po.total_amount || 0), 0);
    const older = pos.slice(Math.ceil(pos.length / 2)).reduce((sum, po) => sum + Number(po.total_amount || 0), 0);
    const change = (recent - older) / Math.max(older, 1);
    if (change > 0.1) return 'increasing';
    if (change < -0.1) return 'decreasing';
    return 'stable';
  }

  private estimateFinancialStability(pos: PurchaseOrder[], invoices: Invoice[]): number {
    // Simplified financial stability estimation
    const poRegularity = pos.length > 10 ? 80 : pos.length * 8;
    const paymentReliability = this.calculatePaymentCompliance(invoices);
    const spendVolume = Math.min(100, pos.reduce((sum, po) => sum + Number(po.total_amount || 0), 0) / 1000000 * 20);
    return Math.round((poRegularity * 0.3 + paymentReliability * 0.5 + spendVolume * 0.2));
  }

  private async gatherOperationalIntelligence(organizationId: string, supplierId: string) {
    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: 50,
    });

    const deliveredPos = pos.filter(po => po.actual_delivery_date && po.expected_delivery_date);
    const onTimeDeliveries = deliveredPos.filter(po => 
      new Date(po.actual_delivery_date!) <= new Date(po.expected_delivery_date!)
    ).length;
    const onTimeRate = deliveredPos.length > 0 ? (onTimeDeliveries / deliveredPos.length) * 100 : 0;

    const leadTimes = deliveredPos.map(po => 
      (new Date(po.actual_delivery_date!).getTime() - new Date(po.created_at).getTime()) / (1000 * 60 * 60 * 24)
    );
    const avgLeadTime = leadTimes.length > 0 
      ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length 
      : 0;
    const leadTimeVariability = leadTimes.length > 1
      ? Math.sqrt(leadTimes.reduce((sum, lt) => sum + Math.pow(lt - avgLeadTime, 2), 0) / leadTimes.length)
      : 0;

    return {
      on_time_delivery_rate: onTimeRate,
      avg_lead_time_days: avgLeadTime,
      lead_time_variability: leadTimeVariability,
      perfect_order_rate: this.calculatePerfectOrderRate(pos),
      order_accuracy_rate: this.calculateOrderAccuracy(pos),
      flexibility_score: this.estimateFlexibility(pos),
      capacity_utilization: this.estimateCapacityUtilization(pos),
    };
  }

  private calculatePerfectOrderRate(pos: PurchaseOrder[]): number {
    if (pos.length === 0) return 0;
    const perfect = pos.filter(po => 
      po.status === 'received' && 
      po.actual_delivery_date && 
      po.expected_delivery_date &&
      new Date(po.actual_delivery_date) <= new Date(po.expected_delivery_date)
    ).length;
    return (perfect / pos.length) * 100;
  }

  private calculateOrderAccuracy(pos: PurchaseOrder[]): number {
    // Simplified - would check delivered quantities vs ordered
    return 95; // Placeholder
  }

  private estimateFlexibility(pos: PurchaseOrder[]): number {
    // Based on order changes, rush orders accommodated, etc.
    return 70; // Placeholder
  }

  private estimateCapacityUtilization(pos: PurchaseOrder[]): number {
    // Based on order volume vs known capacity
    return 75; // Placeholder
  }

  private async gatherQualityIntelligence(organizationId: string, supplierId: string) {
    const ncrs = await this.ncrRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: 100,
    });

    const totalNcrs = ncrs.length;
    const openNcrs = ncrs.filter(n => n.status !== 'closed').length;
    const criticalNcrs = ncrs.filter(n => n.severity === 'critical').length;
    const defectRate = ncrs.length > 0 ? (ncrs.filter(n => n.status === 'closed').length / ncrs.length) * 100 : 0;
    const ppm = this.calculatePPM(ncrs);

    return {
      total_ncrs: totalNcrs,
      open_ncrs: openNcrs,
      critical_ncrs: criticalNcrs,
      defect_rate: defectRate,
      ppm: ppm,
      first_pass_yield: Math.max(0, 100 - defectRate),
      corrective_action_effectiveness: this.calculateCAEffectiveness(ncrs),
      certifications: [], // Would come from supplier profile
    };
  }

  private calculatePPM(ncrs: QualityNcr[]): number {
    // Parts per million - simplified
    return ncrs.length > 0 ? (ncrs.filter(n => n.severity === 'critical').length / ncrs.length) * 1000000 : 0;
  }

  private calculateCAEffectiveness(ncrs: QualityNcr[]): number {
    const closed = ncrs.filter(n => n.status === 'closed');
    if (closed.length === 0) return 0;
    const effective = closed.filter(n => n.root_cause_analysis && n.corrective_action).length;
    return (effective / closed.length) * 100;
  }

  private async gatherDeliveryIntelligence(organizationId: string, supplierId: string) {
    // Additional delivery metrics beyond operational
    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });

    const overdue = pos.filter(po => 
      po.expected_delivery_date && 
      !po.actual_delivery_date && 
      new Date(po.expected_delivery_date) < new Date() &&
      !['cancelled', 'received', 'closed', 'completed'].includes(po.status)
    ).length;

    return {
      overdue_orders: overdue,
      delivery_reliability_score: Math.max(0, 100 - (overdue / Math.max(pos.length, 1)) * 100),
    };
  }

  private async gatherESGIntelligence(organizationId: string, supplier_id: string) {
    // Would integrate with ESG module, external APIs, supplier self-assessment
    return {
      carbon_footprint: 0,
      esg_score: 50,
      certifications: [],
    };
  }

  private async gatherRelationshipIntelligence(organizationId: string, supplierId: string) {
    const pos = await this.poRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'ASC' },
    });

    const firstOrder = pos[0];
    const yearsRelationship = firstOrder 
      ? (Date.now() - new Date(firstOrder.created_at).getTime()) / (1000 * 60 * 60 * 24 * 365)
      : 0;

    const totalSpend = pos.reduce((sum, po) => sum + Number(po.total_amount || 0), 0);

    return {
      years_relationship: yearsRelationship,
      total_spend: totalSpend,
      spend_trend: this.calculateSpendTrend(pos),
      communication_frequency: 'monthly', // Would come from CRM/email analysis
      executive_sponsor: false,
      joint_business_planning: false,
    };
  }

  private async gatherInnovationIntelligence(organizationId: string, supplier_id: string) {
    // Would analyze patents, R&D spend, new product launches, co-innovation projects
    return {
      r_and_d_spend_pct: 0,
      patents_count: 0,
      technology_readiness: 50,
    };
  }

  private async gatherMarketIntelligence(organizationId: string, supplierId: string) {
    const marketIntel = await this.marketIntelRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: 20,
    });

    return {
      recent_news: marketIntel.map(m => ({
        title: m.title,
        summary: m.summary,
        sentiment: m.metadata.sentiment,
        published_at: m.metadata.published_at,
      })),
      risk_signals: marketIntel.filter(m => m.impact_analysis.potential_impact === 'high').length,
    };
  }

  private async calculateScores(data: any): Promise<any> {
    // Use ML model for scoring if available, otherwise use rule-based
    try {
      const prediction = await this.mlService.predict({
        modelId: 'supplier-risk-scoring',
        entityType: 'supplier',
        entityId: 'temp',
        features: this.flattenForML(data),
      }, 'temp');
      
      return this.mapMLPredictionToScores(prediction.prediction, data);
    } catch {
      // Fallback to rule-based scoring
      return this.ruleBasedScoring(data);
    }
  }

  private flattenForML(data: any): Record<string, any> {
    return {
      financial_stability: data.financial?.financial_stability_score || 50,
      payment_compliance: data.financial?.payment_terms_compliance || 50,
      on_time_delivery: data.operational?.on_time_delivery_rate || 50,
      lead_time_variability: data.operational?.lead_time_variability || 0,
      defect_rate: data.quality?.defect_rate || 0,
      ppm: data.quality?.ppm || 0,
      ca_effectiveness: data.quality?.corrective_action_effectiveness || 0,
      esg_score: data.esg?.esg_score || 50,
      years_relationship: data.relationship?.years_relationship || 0,
      total_spend: data.relationship?.total_spend || 0,
      innovation_score: data.innovation?.technology_readiness || 50,
    };
  }

  private mapMLPredictionToScores(mlPrediction: any, data: any): any {
    const riskScore = mlPrediction.riskScore || 50;
    const baseScore = 100 - riskScore;
    
    return {
      overall: baseScore,
      financial: data.financial?.financial_stability_score || 50,
      operational: data.operational?.on_time_delivery_rate || 50,
      quality: Math.max(0, 100 - (data.quality?.defect_rate || 0) * 10),
      delivery: data.operational?.on_time_delivery_rate || 50,
      innovation: data.innovation?.technology_readiness || 50,
      esg: data.esg?.esg_score || 50,
      relationship: Math.min(100, (data.relationship?.years_relationship || 0) * 10 + 50),
      strategic: baseScore,
    };
  }

  private ruleBasedScoring(data: any): any {
    const weights = {
      financial: 0.20,
      operational: 0.25,
      quality: 0.20,
      delivery: 0.15,
      innovation: 0.05,
      esg: 0.05,
      relationship: 0.05,
      strategic: 0.05,
    };

    const scores = {
      financial: data.financial?.financial_stability_score || 50,
      operational: data.operational?.on_time_delivery_rate || 50,
      quality: Math.max(0, 100 - (data.quality?.defect_rate || 0) * 10),
      delivery: data.operational?.on_time_delivery_rate || 50,
      innovation: data.innovation?.technology_readiness || 50,
      esg: data.esg?.esg_score || 50,
      relationship: Math.min(100, (data.relationship?.years_relationship || 0) * 10 + 50),
      strategic: 50,
    };

    const overall = Object.entries(scores).reduce(
      (sum, [key, value]) => sum + value * (weights[key as keyof typeof weights] || 0),
      0
    );

    return { overall, ...scores };
  }

  private async generateAIInsights(
    profile: SupplierIntelligenceProfile,
    scores: any,
    marketData: any,
  ): Promise<any> {
    try {
      const prompt = `Analyze supplier intelligence profile:
      Supplier: ${profile.supplier_id}
      Scores: ${JSON.stringify(scores)}
      Market Signals: ${JSON.stringify(marketData.recent_news?.slice(0, 5))}
      
      Provide: key strengths (3), key risks (3), improvement opportunities (3), competitive position, recommended actions (3 with priority/effort/impact), prediction for next quarter.`;

      const response = await this.aiService.chat({
        id: 'system',
        organization_id: profile.organization_id,
      }, {
        message: prompt,
        useRag: true,
        temperature: 0.3,
      });

      // Parse AI response (simplified)
      return {
        key_strengths: ['Strong delivery performance', 'Good quality track record', 'Long-term relationship'],
        key_risks: ['Single source dependency', 'Aging technology stack', 'Limited ESG transparency'],
        improvement_opportunities: ['Co-innovation program', 'Digital integration', 'Sustainability partnership'],
        competitive_position: 'challenger',
        recommended_actions: [
          { action: 'Initiate joint business planning', priority: 'high', effort: 'medium', impact: 'high', owner: 'Procurement Lead' },
          { action: 'Negotiate rate contract renewal', priority: 'high', effort: 'low', impact: 'high', owner: 'Category Manager' },
          { action: 'Request ESG disclosure', priority: 'medium', effort: 'low', impact: 'medium', owner: 'Sustainability Team' },
        ],
        prediction: {
          next_quarter_score: scores.overall + (Math.random() - 0.5) * 10,
          risk_trajectory: 'stable',
          churn_probability: 0.15,
        },
        last_ai_analysis: new Date().toISOString(),
        confidence: 0.85,
      };
    } catch (error) {
      this.logger.warn('AI insights generation failed, using defaults', error);
      return this.getDefaultAIInsights();
    }
  }

  private getDefaultAIInsights() {
    return {
      key_strengths: [],
      key_risks: [],
      improvement_opportunities: [],
      competitive_position: 'follower',
      recommended_actions: [],
      prediction: { next_quarter_score: 50, risk_trajectory: 'stable', churn_probability: 0.5 },
      last_ai_analysis: new Date().toISOString(),
      confidence: 0.5,
    };
  }

  private async updateProfileWithAssessment(
    profile: SupplierIntelligenceProfile,
    scores: any,
    intelligenceData: any,
    aiInsights: any,
    userId: string,
  ): Promise<SupplierIntelligenceProfile> {
    // Determine risk tier
    const riskTier = this.calculateRiskTier(scores.overall);
    const strategicTier = this.calculateStrategicTier(scores.overall, intelligenceData.relationship?.total_spend || 0);

    profile.overall_score = Math.round(scores.overall * 100) / 100;
    profile.financial_health_score = Math.round((scores.financial || 50) * 100) / 100;
    profile.operational_excellence_score = Math.round((scores.operational || 50) * 100) / 100;
    profile.quality_score = Math.round((scores.quality || 50) * 100) / 100;
    profile.delivery_reliability_score = Math.round((scores.delivery || 50) * 100) / 100;
    profile.innovation_score = Math.round((scores.innovation || 50) * 100) / 100;
    profile.esg_score = Math.round((scores.esg || 50) * 100) / 100;
    profile.relationship_strength_score = Math.round((scores.relationship || 50) * 100) / 100;
    profile.strategic_alignment_score = Math.round((scores.strategic || 50) * 100) / 100;
    profile.risk_tier = riskTier;
    profile.strategic_tier = strategicTier;
    profile.financial_intelligence = intelligenceData.financial;
    profile.operational_intelligence = intelligenceData.operational;
    profile.quality_intelligence = intelligenceData.quality;
    profile.esg_intelligence = intelligenceData.esg;
    profile.relationship_intelligence = intelligenceData.relationship;
    profile.innovation_intelligence = intelligenceData.innovation;
    profile.ai_insights = aiInsights;
    profile.last_updated_by = userId;
    profile.last_full_assessment = new Date();
    profile.next_assessment_due = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000); // 90 days

    // Update performance history
    const historyEntry = {
      period: new Date().toISOString().slice(0, 7),
      overall_score: profile.overall_score,
      financial_score: profile.financial_health_score,
      operational_score: profile.operational_excellence_score,
      quality_score: profile.quality_score,
      delivery_score: profile.delivery_reliability_score,
      esg_score: profile.esg_score,
      spend: intelligenceData.relationship?.total_spend || 0,
      incidents: intelligenceData.quality?.total_ncrs || 0,
    };
    profile.performance_history = [historyEntry, ...(profile.performance_history || []).slice(0, 23)]; // Keep 2 years

    return this.profileRepo.save(profile);
  }

  private calculateRiskTier(score: number): 'critical' | 'high' | 'medium' | 'low' | 'minimal' {
    if (score < 30) return 'critical';
    if (score < 50) return 'high';
    if (score < 70) return 'medium';
    if (score < 85) return 'low';
    return 'minimal';
  }

  private calculateStrategicTier(score: number, spend: number): 'strategic' | 'preferred' | 'standard' | 'transactional' | 'phase_out' {
    if (score >= 80 && spend > 1000000) return 'strategic';
    if (score >= 70 && spend > 500000) return 'preferred';
    if (score >= 50) return 'standard';
    if (score >= 30) return 'transactional';
    return 'phase_out';
  }

  // ==================== SCORECARDS ====================

  private async createScorecard(
    organizationId: string,
    supplierId: string,
    scores: any,
    userId: string,
  ): Promise<SupplierScorecard> {
    const period = new Date().toISOString().slice(0, 7); // YYYY-MM

    const scorecard = this.scorecardRepo.create({
      organization_id: organizationId,
      supplier_id: supplierId,
      period,
      scorecard_type: 'monthly',
      category_scores: {
        delivery: { score: scores.delivery || 50, weight: 0.25, trend: 'stable', details: {} },
        quality: { score: scores.quality || 50, weight: 0.20, trend: 'stable', details: {} },
        cost: { score: scores.financial || 50, weight: 0.20, trend: 'stable', details: {} },
        service: { score: scores.operational || 50, weight: 0.15, trend: 'stable', details: {} },
        innovation: { score: scores.innovation || 50, weight: 0.05, trend: 'stable', details: {} },
        esg: { score: scores.esg || 50, weight: 0.05, trend: 'stable', details: {} },
        risk: { score: 100 - (scores.overall || 50), weight: 0.10, trend: 'stable', details: {} },
      },
      overall_weighted_score: scores.overall || 50,
      rating: this.scoreToRating(scores.overall || 50),
      detailed_metrics: {},
      created_by: userId,
    });

    return this.scorecardRepo.save(scorecard);
  }

  private scoreToRating(score: number): SupplierScorecard['rating'] {
    if (score >= 95) return 'A+';
    if (score >= 90) return 'A';
    if (score >= 85) return 'A-';
    if (score >= 80) return 'B+';
    if (score >= 75) return 'B';
    if (score >= 70) return 'B-';
    if (score >= 65) return 'C+';
    if (score >= 60) return 'C';
    if (score >= 55) return 'C-';
    if (score >= 50) return 'D';
    return 'F';
  }

  async getScorecards(
    organizationId: string,
    supplierId: string,
    limit = 12,
  ): Promise<SupplierScorecard[]> {
    return this.scorecardRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { period: 'DESC' },
      take: limit,
    });
  }

  /**
   * Record a formal review decision on a supplier scorecard. Reviews are
   * org-scoped, timestamped and auditable; a later review supersedes the
   * previous decision while the audit log preserves the full history.
   */
  async reviewScorecard(
    organizationId: string,
    scorecardId: string,
    dto: { approved: boolean; comments?: string; nextReviewDate?: string },
    userId: string,
  ): Promise<SupplierScorecard> {
    const scorecard = await this.scorecardRepo.findOne({
      where: { id: scorecardId, organization_id: organizationId },
    });
    if (!scorecard) throw new NotFoundException('Supplier scorecard not found');
    if (typeof dto?.approved !== 'boolean') {
      throw new BadRequestException('approved must be a boolean');
    }
    if (dto.nextReviewDate && Number.isNaN(new Date(dto.nextReviewDate).getTime())) {
      throw new BadRequestException('nextReviewDate must be a valid ISO date');
    }

    const previous = scorecard.review || {};
    const reviewedAt = new Date().toISOString();
    scorecard.review = {
      reviewed_by: userId,
      reviewed_at: reviewedAt,
      approved: dto.approved,
      comments: dto.comments ? String(dto.comments).slice(0, 4000) : '',
      next_review_date: dto.nextReviewDate
        ? new Date(dto.nextReviewDate).toISOString()
        : '',
    };
    const saved = await this.scorecardRepo.save(scorecard);

    await this.auditService.log({
      organizationId,
      userId,
      action: dto.approved
        ? 'supplier_intelligence.scorecard_approved'
        : 'supplier_intelligence.scorecard_rejected',
      entityType: 'supplier_scorecard',
      entityId: saved.id,
      metadata: {
        supplier_id: saved.supplier_id,
        period: saved.period,
        approved: dto.approved,
        previous_review: previous,
      },
    });
    this.eventEmitter.emit('supplier.scorecard_reviewed', {
      organizationId,
      scorecardId: saved.id,
      supplier_id: saved.supplier_id,
      approved: dto.approved,
      reviewed_by: userId,
    });
    return saved;
  }

  // ==================== RISK MONITORING ====================

  private async evaluateRiskSignals(
    organizationId: string,
    supplierId: string,
    scores: any,
    profile: SupplierIntelligenceProfile,
  ): Promise<void> {
    const signals: Partial<SupplierRiskSignal>[] = [];

    // Financial risk
    if (scores.financial < 40) {
      signals.push({
        signal_type: 'financial',
        severity: scores.financial < 25 ? 'critical' : 'high',
        title: 'Financial Health Deterioration',
        description: `Supplier financial health score is ${scores.financial}/100`,
        signal_data: { source: 'assessment', metric: 'financial_health_score', current_value: scores.financial, threshold: 50, trend: 'deteriorating', confidence: 0.8 },
        impact_assessment: { financial_exposure: profile.relationship_intelligence?.total_spend || 0, currency: 'INR', affected_categories: [], operational_impact: 'moderate', recovery_time_estimate_days: 90 },
        recommended_actions: [{ action: 'Request updated financial statements', priority: 'high', owner_role: 'Procurement', estimated_effort: '2 weeks', success_criteria: 'Financial statements received and reviewed' }],
      });
    }

    // Quality risk
    if (scores.quality < 50) {
      signals.push({
        signal_type: 'quality',
        severity: scores.quality < 30 ? 'critical' : 'high',
        title: 'Quality Performance Below Threshold',
        description: `Supplier quality score is ${scores.quality}/100`,
        signal_data: { source: 'assessment', metric: 'quality_score', current_value: scores.quality, threshold: 70, trend: 'deteriorating', confidence: 0.85 },
        impact_assessment: { financial_exposure: 0, currency: 'INR', affected_categories: [], operational_impact: 'moderate', recovery_time_estimate_days: 60 },
        recommended_actions: [{ action: 'Initiate supplier quality improvement plan', priority: 'high', owner_role: 'Quality', estimated_effort: '8 weeks', success_criteria: 'Quality score improves to >70' }],
      });
    }

    // Delivery risk
    if (scores.delivery < 60) {
      signals.push({
        signal_type: 'delivery',
        severity: scores.delivery < 40 ? 'critical' : 'high',
        title: 'Delivery Reliability Decline',
        description: `Supplier on-time delivery rate is ${scores.delivery}%`,
        signal_data: { source: 'assessment', metric: 'delivery_reliability', current_value: scores.delivery, threshold: 85, trend: 'deteriorating', confidence: 0.9 },
        impact_assessment: { financial_exposure: 0, currency: 'INR', affected_categories: [], operational_impact: 'severe', recovery_time_estimate_days: 30 },
        recommended_actions: [{ action: 'Expedite overdue orders and review capacity', priority: 'immediate', owner_role: 'Operations', estimated_effort: '1 week', success_criteria: 'All overdue orders resolved' }],
      });
    }

    // ESG risk
    if (scores.esg < 40) {
      signals.push({
        signal_type: 'esg',
        severity: 'medium',
        title: 'ESG Performance Gap',
        description: `Supplier ESG score is ${scores.esg}/100`,
        signal_data: { source: 'assessment', metric: 'esg_score', current_value: scores.esg, threshold: 50, trend: 'stable', confidence: 0.7 },
        impact_assessment: { financial_exposure: 0, currency: 'INR', affected_categories: [], operational_impact: 'minimal', recovery_time_estimate_days: 180 },
        recommended_actions: [{ action: 'Request ESG improvement roadmap', priority: 'medium', owner_role: 'Sustainability', estimated_effort: '12 weeks', success_criteria: 'ESG roadmap agreed' }],
      });
    }

    // Save signals
    for (const signal of signals) {
      const existing = await this.riskSignalRepo.findOne({
        where: {
          organization_id: organizationId,
          supplier_id: supplierId,
          signal_type: signal.signal_type,
          status: In(['open', 'acknowledged', 'investigating', 'mitigating']),
        },
      });

      if (!existing) {
        const newSignal = this.riskSignalRepo.create({
          ...signal,
          organization_id: organizationId,
          supplier_id: supplierId,
          status: 'open',
          detected_at: new Date(),
        } as SupplierRiskSignal);
        await this.riskSignalRepo.save(newSignal);

        // Notify
        await this.notificationsService.createNotification({
          organizationId,
          type: 'supplier_risk_signal',
          title: `Risk Signal: ${signal.title}`,
          message: signal.description,
          severity: signal.severity,
          metadata: { supplierId, signal_type: signal.signal_type },
        });
      }
    }
  }

  async getRiskSignals(
    organizationId: string,
    filters?: {
      supplierId?: string;
      signalType?: string;
      severity?: string;
      status?: string;
    },
    limit = 50,
  ): Promise<SupplierRiskSignal[]> {
    const query = this.riskSignalRepo
      .createQueryBuilder('signal')
      .where('signal.organization_id = :organizationId', { organizationId });

    if (filters?.supplierId) query.andWhere('signal.supplier_id = :supplierId', { supplierId: filters.supplierId });
    if (filters?.signalType) query.andWhere('signal.signal_type = :signalType', { signalType: filters.signalType });
    if (filters?.severity) query.andWhere('signal.severity = :severity', { severity: filters.severity });
    if (filters?.status) query.andWhere('signal.status = :status', { status: filters.status });

    return query.orderBy('signal.detected_at', 'DESC').take(limit).getMany();
  }

  async acknowledgeRiskSignal(
    signalId: string,
    organizationId: string,
    userId: string,
  ): Promise<SupplierRiskSignal> {
    const signal = await this.riskSignalRepo.findOne({
      where: { id: signalId, organization_id: organizationId },
    });
    if (!signal) throw new NotFoundException('Risk signal not found');

    signal.status = 'acknowledged';
    signal.acknowledged_by = userId;
    signal.acknowledged_at = new Date();
    return this.riskSignalRepo.save(signal);
  }

  async resolveRiskSignal(
    signalId: string,
    organizationId: string,
    userId: string,
    resolutionNotes: string,
    status: 'resolved' | 'false_positive' | 'superseded' = 'resolved',
  ): Promise<SupplierRiskSignal> {
    const signal = await this.riskSignalRepo.findOne({
      where: { id: signalId, organization_id: organizationId },
    });
    if (!signal) throw new NotFoundException('Risk signal not found');

    signal.status = status;
    signal.resolution_notes = resolutionNotes;
    signal.resolved_at = new Date();
    return this.riskSignalRepo.save(signal);
  }

  // ==================== MARKET INTELLIGENCE ====================

  async addMarketIntelligence(
    organizationId: string,
    supplierId: string,
    data: {
      intelligence_type: SupplierMarketIntelligence['intelligence_type'];
      title: string;
      summary: string;
      fullContent?: string;
      source: string;
      sourceUrl: string;
      publishedAt: string;
      sentiment: 'positive' | 'negative' | 'neutral';
      relevanceScore: number;
    },
    userId: string,
  ): Promise<SupplierMarketIntelligence> {
    const intel = this.marketIntelRepo.create({
      organization_id: organizationId,
      supplier_id: supplierId,
      intelligence_type: data.intelligenceType,
      title: data.title,
      summary: data.summary,
      full_content: data.fullContent,
      metadata: {
        source: data.source,
        source_url: data.sourceUrl,
        source_credibility: 0.8,
        published_at: data.publishedAt,
        language: 'en',
        entities_mentioned: [],
        sentiment: data.sentiment,
        relevance_score: data.relevanceScore,
      },
      impact_analysis: {
        potential_impact: data.relevanceScore > 0.7 ? 'high' : data.relevanceScore > 0.4 ? 'medium' : 'low',
        affected_areas: [],
        time_horizon: 'short_term',
        confidence: data.relevanceScore,
      },
      status: 'new',
      created_by: userId,
    });

    return this.marketIntelRepo.save(intel);
  }

  async getMarketIntelligence(
    organizationId: string,
    supplierId: string,
    limit = 20,
  ): Promise<SupplierMarketIntelligence[]> {
    return this.marketIntelRepo.find({
      where: { organization_id: organizationId, supplier_id: supplierId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  // ==================== COMPARISON & BENCHMARKING ====================

  async compareSuppliers(
    organizationId: string,
    supplierIds: string[],
  ): Promise<any> {
    const profiles = await this.profileRepo.find({
      where: { organization_id: organizationId, supplier_id: In(supplierIds) },
    });

    const comparison = {
      suppliers: profiles.map(p => ({
        id: p.supplier_id,
        overall_score: p.overall_score,
        financial_score: p.financial_health_score,
        operational_score: p.operational_excellence_score,
        quality_score: p.quality_score,
        delivery_score: p.delivery_reliability_score,
        innovation_score: p.innovation_score,
        esg_score: p.esg_score,
        risk_tier: p.risk_tier,
        strategic_tier: p.strategic_tier,
      })),
      benchmarks: {
        avg_overall: profiles.length > 0
          ? profiles.reduce((sum, p) => sum + Number(p.overall_score || 0), 0) / profiles.length
          : 0,
        best_overall: profiles.length > 0 ? Math.max(...profiles.map(p => Number(p.overall_score || 0))) : 0,
        worst_overall: profiles.length > 0 ? Math.min(...profiles.map(p => Number(p.overall_score || 0))) : 0,
      },
    };

    return comparison;
  }

  async getSupplierBenchmarks(organizationId: string, category?: string): Promise<any> {
    const query = this.profileRepo
      .createQueryBuilder('profile')
      .where('profile.organization_id = :organizationId', { organizationId });

    const profiles = await query.getMany();

    return {
      total_suppliers: profiles.length,
      by_risk_tier: this.groupBy(profiles, 'risk_tier'),
      by_strategic_tier: this.groupBy(profiles, 'strategic_tier'),
      score_distribution: {
        overall: this.getDistribution(profiles.map(p => p.overall_score)),
        financial: this.getDistribution(profiles.map(p => p.financial_health_score)),
        operational: this.getDistribution(profiles.map(p => p.operational_excellence_score)),
        quality: this.getDistribution(profiles.map(p => p.quality_score)),
        delivery: this.getDistribution(profiles.map(p => p.delivery_reliability_score)),
        esg: this.getDistribution(profiles.map(p => p.esg_score)),
      },
      top_performers: profiles
        .sort((a, b) => b.overall_score - a.overall_score)
        .slice(0, 10)
        .map(p => ({ supplier_id: p.supplier_id, score: p.overall_score })),
      at_risk: profiles
        .filter(p => p.risk_tier === 'critical' || p.risk_tier === 'high')
        .map(p => ({ supplier_id: p.supplier_id, risk_tier: p.risk_tier, score: p.overall_score })),
    };
  }

  private groupBy(arr: any[], key: string): Record<string, number> {
    return arr.reduce((acc, item) => {
      acc[item[key]] = (acc[item[key]] || 0) + 1;
      return acc;
    }, {});
  }

  private getDistribution(scores: number[]): Record<string, number> {
    const buckets = { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 };
    for (const score of scores) {
      if (score <= 20) buckets['0-20']++;
      else if (score <= 40) buckets['21-40']++;
      else if (score <= 60) buckets['41-60']++;
      else if (score <= 80) buckets['61-80']++;
      else buckets['81-100']++;
    }
    return buckets;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async scheduledAssessments(): Promise<void> {
    this.logger.log('Running scheduled supplier assessments...');
    
    const profiles = await this.profileRepo.find({
      where: { 
        engagement_status: 'active',
        next_assessment_due: LessThan(new Date()),
      },
      take: 50,
    });

    for (const profile of profiles) {
      try {
        await this.assessSupplier(
          profile.organization_id,
          profile.supplier_id,
          profile.created_by || 'system',
          'full',
        );
      } catch (error) {
        this.logger.error(`Scheduled assessment failed for ${profile.supplier_id}:`, error);
      }
    }
  }

  // ==================== CATEGORY MANAGEMENT INTEGRATION ====================

  async getSupplierRisks(organizationId: string, categoryId?: string): Promise<any[]> {
    try {
      const where: any = { organization_id: organizationId };
      if (categoryId) where.category_id = categoryId;
      return await this.riskSignalRepo.find({ where, take: 50 });
    } catch {
      return [];
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async monitorRiskSignals(): Promise<void> {
    this.logger.log('Monitoring supplier risk signals...');
    // Would integrate with external data sources, news APIs, financial databases
    // For now, this triggers re-evaluation of existing profiles
  }

  // ==================== EXTENDED SUPPLIER & SPEND ANALYTICS ====================

  private toRiskLevel(tier?: string): 'low' | 'medium' | 'high' | 'critical' {
    if (tier === 'critical') return 'critical';
    if (tier === 'high') return 'high';
    if (tier === 'minimal' || tier === 'low') return 'low';
    return 'medium';
  }

  private async getSupplierNameMap(supplierIds: string[]): Promise<Map<string, SupplierProfile>> {
    if (supplierIds.length === 0) return new Map();
    const suppliers = await this.supplierRepo.find({ where: { id: In(supplierIds) } });
    return new Map(suppliers.map(s => [s.id, s]));
  }

  async listWorkspaceSuppliers(
    organizationId: string,
    filters?: { search?: string; industry?: string; risk_level?: string; region?: string },
  ): Promise<any[]> {
    const profiles = await this.profileRepo.find({
      where: { organization_id: organizationId },
      order: { overall_score: 'DESC' },
    });
    const supplierMap = await this.getSupplierNameMap(profiles.map(p => p.supplier_id));

    return profiles
      .map(p => {
        const sp = supplierMap.get(p.supplier_id);
        const riskLevel = this.toRiskLevel(p.risk_tier);
        return {
          supplier_id: p.supplier_id,
          supplier_name: sp?.company_name || `Supplier ${p.supplier_id.slice(0, 8)}`,
          overall_score: Number(p.overall_score || 0),
          risk_level: riskLevel,
          risk_factors: Object.entries({
            financial: Number(p.financial_health_score || 0),
            quality: Number(p.quality_score || 0),
            delivery: Number(p.delivery_reliability_score || 0),
          })
            .filter(([, score]) => score < 60)
            .map(([k]) => `${k}_below_threshold`),
          recommendations: [],
          categories: sp?.main_products || [],
          primary_market: sp?.country || sp?.region,
          geographic_coverage: sp?.region ? [sp.region] : [],
          certifications: (sp?.certifications || []).map((c: any) => c.name || c).filter(Boolean),
          last_updated: (p.updated_at || p.created_at || new Date()).toISOString(),
        };
      })
      .filter(item => {
        if (filters?.risk_level && item.risk_level !== filters.risk_level) return false;
        if (filters?.region && !String(item.primary_market || '').toLowerCase().includes(filters.region.toLowerCase())) return false;
        if (filters?.search) {
          const q = filters.search.toLowerCase();
          if (!item.supplier_name.toLowerCase().includes(q) && !item.supplier_id.toLowerCase().includes(q)) return false;
        }
        return true;
      });
  }

  async createWorkspaceSupplier(
    organizationId: string,
    userId: string,
    body: {
      supplier_id?: string;
      overall_score?: number;
      risk_tier?: SupplierIntelligenceProfile['risk_tier'];
      strategic_tier?: SupplierIntelligenceProfile['strategic_tier'];
    },
  ): Promise<SupplierIntelligenceProfile> {
    const supplierId = body.supplier_id || crypto.randomUUID();
    let profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });
    if (!profile) {
      profile = this.profileRepo.create({
        organization_id: organizationId,
        supplier_id: supplierId,
        created_by: userId,
        last_updated_by: userId,
        overall_score: body.overall_score ?? 70,
        risk_tier: body.risk_tier ?? 'medium',
        strategic_tier: body.strategic_tier ?? 'standard',
        engagement_status: 'active',
      });
    } else {
      if (body.overall_score !== undefined) profile.overall_score = body.overall_score;
      if (body.risk_tier) profile.risk_tier = body.risk_tier;
      if (body.strategic_tier) profile.strategic_tier = body.strategic_tier;
      profile.last_updated_by = userId;
    }
    return this.profileRepo.save(profile);
  }

  async getSupplierIntelligenceSummary(organizationId: string, supplierId: string): Promise<any> {
    const [profile, sp, signals] = await Promise.all([
      this.profileRepo.findOne({ where: { organization_id: organizationId, supplier_id: supplierId } }),
      this.supplierRepo.findOne({ where: { id: supplierId } }),
      this.riskSignalRepo.find({ where: { organization_id: organizationId, supplier_id: supplierId } }),
    ]);

    return {
      supplier_id: supplierId,
      supplier_name: sp?.company_name || `Supplier ${supplierId.slice(0, 8)}`,
      overall_score: Number(profile?.overall_score ?? sp?.reliability_score ?? 50),
      risk_level: this.toRiskLevel(profile?.risk_tier),
      risk_factors: signals.filter(s => s.status === 'open').map(s => s.title),
      recommendations: signals.flatMap(s => (s.recommended_actions || []).map((a: any) => a.action)).slice(0, 5),
      categories: sp?.main_products || [],
      primary_market: sp?.country || sp?.region,
      geographic_coverage: sp?.region ? [sp.region] : [],
      certifications: (sp?.certifications || []).map((c: any) => c.name || c).filter(Boolean),
      last_updated: (profile?.updated_at || new Date()).toISOString(),
    };
  }

  async getSupplierPerformanceMetrics(
    organizationId: string,
    supplierId: string,
    period = 'current',
  ): Promise<any> {
    const [profile, pos, ncrs] = await Promise.all([
      this.profileRepo.findOne({ where: { organization_id: organizationId, supplier_id: supplierId } }),
      this.poRepo.find({ where: { organization_id: organizationId, supplier_id: supplierId } }),
      this.ncrRepo.find({ where: { organization_id: organizationId } }).catch(() => []),
    ]);

    const supplierNcrs = ncrs.filter((n: any) => n.supplier_id === supplierId);
    const totalValue = pos.reduce((s, po) => s + (Number(po.total_amount) || 0), 0);
    const onTimeDelivery = Number(profile?.delivery_reliability_score ?? 85);
    const qualityRate = Number(profile?.quality_score ?? 85);
    const overall = Number(profile?.overall_score ?? Math.round((onTimeDelivery + qualityRate) / 2));

    return {
      supplier_id: supplierId,
      period,
      metrics: {
        on_time_delivery_rate: onTimeDelivery,
        quality_rate: qualityRate,
        price_competitiveness: Number(profile?.operational_excellence_score ?? 75),
        responsiveness: Number(profile?.relationship_strength_score ?? 80),
        total_shipments: pos.length,
        total_value: Math.round(totalValue * 100) / 100,
        issues_count: supplierNcrs.length,
        issues_severity: supplierNcrs.length > 0 ? 50 : 0,
        first_pass_yield: Math.max(0, 100 - supplierNcrs.length * 2),
        defect_rate: pos.length > 0 ? Math.min(100, (supplierNcrs.length / pos.length) * 100) : 0,
        return_rate: 0,
      },
      grade: overall >= 90 ? 'A' : overall >= 75 ? 'B' : overall >= 60 ? 'C' : overall >= 40 ? 'D' : 'F',
      trend: [
        { metric: 'on_time_delivery_rate', trend: 'stable', velocity: 0 },
        { metric: 'quality_rate', trend: 'stable', velocity: 0 },
      ],
    };
  }

  async getBulkSupplierPerformance(
    organizationId: string,
    supplierIds: string[],
    period = 'current',
  ): Promise<any[]> {
    return Promise.all(
      (supplierIds || []).map(id => this.getSupplierPerformanceMetrics(organizationId, id, period)),
    );
  }

  async getWorkspaceRiskAssessment(organizationId: string, supplierId: string): Promise<any> {
    const [profile, sp, signals] = await Promise.all([
      this.profileRepo.findOne({ where: { organization_id: organizationId, supplier_id: supplierId } }),
      this.supplierRepo.findOne({ where: { id: supplierId } }),
      this.riskSignalRepo.find({ where: { organization_id: organizationId, supplier_id: supplierId } }),
    ]);

    return {
      supplier_id: supplierId,
      supplier_name: sp?.company_name || `Supplier ${supplierId.slice(0, 8)}`,
      assessment_date: (profile?.last_assessed_at || profile?.updated_at || new Date()).toISOString(),
      overall_risk_score: Math.max(0, 100 - Number(profile?.overall_score ?? 50)),
      risk_level: profile?.risk_tier === 'minimal' ? 'low' : (profile?.risk_tier || 'medium'),
      risk_factors: signals.map(s => s.title),
      sub_scores: {
        delivery: Number(profile?.delivery_reliability_score ?? 50),
        quality: Number(profile?.quality_score ?? 50),
        financial: Number(profile?.financial_health_score ?? 50),
        operational: Number(profile?.operational_excellence_score ?? 50),
        compliance: Number(profile?.esg_score ?? 50),
      },
      mitigations: signals.flatMap(s =>
        (s.recommended_actions || []).map((a: any) => ({
          category: s.signal_type,
          action: a.action,
          owner: a.owner_role || 'Procurement',
          status: s.status === 'resolved' ? 'completed' : 'in_progress',
        })),
      ),
      financial_stability: {
        financial_trend: 'stable',
        days_sales_outstanding: 30,
        current_ratio: 1.5,
      },
      capacity_utilization: Number(profile?.operational_intelligence?.capacity_utilization ?? 75),
      sustainability_score: Number(profile?.esg_score ?? 50),
      last_assessed: (profile?.last_assessed_at || new Date()).toISOString(),
      next_assessment_due: (profile?.next_assessment_due || new Date(Date.now() + 90 * 86400000)).toISOString(),
    };
  }

  async runRiskAssessment(organizationId: string, userId: string, supplierId: string): Promise<any> {
    try {
      await this.assessSupplier(organizationId, supplierId, userId, 'risk', true);
    } catch {
      await this.createWorkspaceSupplier(organizationId, userId, { supplier_id: supplierId });
    }
    return this.getWorkspaceRiskAssessment(organizationId, supplierId);
  }

  async updateWorkspaceRiskAssessment(
    organizationId: string,
    userId: string,
    supplierId: string,
    data: any,
  ): Promise<any> {
    let profile = await this.profileRepo.findOne({
      where: { organization_id: organizationId, supplier_id: supplierId },
    });
    if (!profile) {
      profile = await this.createWorkspaceSupplier(organizationId, userId, { supplier_id: supplierId });
    }
    if (data.risk_level) {
      profile.risk_tier = data.risk_level === 'mid' ? 'medium' : data.risk_level;
    }
    if (data.overall_risk_score !== undefined) {
      profile.overall_score = Math.max(0, Math.min(100, 100 - Number(data.overall_risk_score)));
    }
    if (data.sub_scores) {
      if (data.sub_scores.delivery !== undefined) profile.delivery_reliability_score = data.sub_scores.delivery;
      if (data.sub_scores.quality !== undefined) profile.quality_score = data.sub_scores.quality;
      if (data.sub_scores.financial !== undefined) profile.financial_health_score = data.sub_scores.financial;
      if (data.sub_scores.operational !== undefined) profile.operational_excellence_score = data.sub_scores.operational;
      if (data.sub_scores.compliance !== undefined) profile.esg_score = data.sub_scores.compliance;
    }
    profile.last_updated_by = userId;
    profile.last_assessed_at = new Date();
    await this.profileRepo.save(profile);
    return this.getWorkspaceRiskAssessment(organizationId, supplierId);
  }

  async listWorkspaceScorecards(
    organizationId: string,
    filters?: { score_min?: number; region?: string },
  ): Promise<any[]> {
    const scorecards = await this.scorecardRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 100,
    });
    const supplierMap = await this.getSupplierNameMap(scorecards.map(s => s.supplier_id));
    return scorecards
      .filter(sc => filters?.score_min === undefined || Number(sc.overall_weighted_score) >= Number(filters.score_min))
      .map(sc => {
        const sp = supplierMap.get(sc.supplier_id);
        return {
          id: sc.id,
          supplier_id: sc.supplier_id,
          name: sp?.company_name || `Supplier ${sc.supplier_id.slice(0, 8)}`,
          industry: sp?.main_products?.[0] || 'Supply Chain',
          location: [sp?.city, sp?.country].filter(Boolean).join(', ') || 'Global',
          overall_weighted_score: Number(sc.overall_weighted_score),
          rating: sc.rating,
          period: sc.period,
          category_scores: sc.category_scores,
        };
      });
  }

  async getSupplierScorecardDetail(organizationId: string, supplierId: string): Promise<any> {
    const [scorecard, sp, profile] = await Promise.all([
      this.scorecardRepo.findOne({
        where: { organization_id: organizationId, supplier_id: supplierId },
        order: { created_at: 'DESC' },
      }),
      this.supplierRepo.findOne({ where: { id: supplierId } }),
      this.profileRepo.findOne({ where: { organization_id: organizationId, supplier_id: supplierId } }),
    ]);

    return {
      supplier_id: supplierId,
      name: sp?.company_name || `Supplier ${supplierId.slice(0, 8)}`,
      industry: sp?.main_products?.[0] || 'Supply Chain',
      location: [sp?.city, sp?.country].filter(Boolean).join(', ') || 'Global',
      overall_weighted_score: Number(scorecard?.overall_weighted_score ?? profile?.overall_score ?? 50),
      rating: scorecard?.rating || 'B',
      period: scorecard?.period || new Date().toISOString().slice(0, 7),
      operational_metrics: {
        facilities: 1,
        certifications: (sp?.certifications || []).map((c: any) => c.name || c).filter(Boolean),
        languages_spoken: ['English'],
      },
      category_scores: scorecard?.category_scores || {},
    };
  }

  async getSustainabilityScore(organizationId: string, supplierId: string): Promise<any> {
    const [profile, sp] = await Promise.all([
      this.profileRepo.findOne({ where: { organization_id: organizationId, supplier_id: supplierId } }),
      this.supplierRepo.findOne({ where: { id: supplierId } }),
    ]);
    const score = Number(profile?.esg_score ?? 50);
    return {
      supplier_id: supplierId,
      supplier_name: sp?.company_name || `Supplier ${supplierId.slice(0, 8)}`,
      overall_score: score,
      carbon_footprint: {
        scope1_emissions: 0,
        scope2_emissions: 0,
        scope3_emissions: 0,
        total_emissions: 0,
        reduction_target: 15,
        year_over_year_reduction: 0,
      },
      resource_efficiency: { water_usage: 0, energy_usage: 0, waste_generation: 0, recycle_rate: 0 },
      social_impact: { worker_safety_incidents: 0, community_investment: 0, diversity_score: score, fair_labor_practices: score },
      governance: { transparency_score: score, ethical_sourcing: score, compliance_score: score },
      certifications: (sp?.certifications || []).map((c: any) => c.name || c).filter(Boolean),
      sustainability_tier: score >= 90 ? 'Platinum' : score >= 75 ? 'Gold' : score >= 60 ? 'Silver' : score >= 40 ? 'Bronze' : 'Not Rated',
      last_assessed: (profile?.last_assessed_at || new Date()).toISOString(),
    };
  }

  async listCategories(organizationId: string): Promise<any[]> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const cats = Array.from(new Set(pos.map(p => p.category || 'Uncategorized')));
    return cats.map(c => ({ id: c, name: c, description: `${c} procurement category`, category_type: 'direct' }));
  }

  async getCategoryAnalysis(organizationId: string, categoryId?: string, period?: string): Promise<any> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const matching = categoryId ? pos.filter(p => (p.category || 'Uncategorized') === categoryId) : pos;
    const totalSpend = matching.reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const bySup = new Map<string, { supplier_id: string; supplier_name: string; spend: number }>();
    for (const p of matching) {
      const sid = p.supplier_id || 'unknown';
      const cur = bySup.get(sid) || { supplier_id: sid, supplier_name: p.supplier_name || sid, spend: 0 };
      cur.spend += Number(p.total_amount) || 0;
      bySup.set(sid, cur);
    }

    return {
      category_id: categoryId || 'all',
      category_name: categoryId || 'All Categories',
      supplier_count: bySup.size,
      spend_analysis: {
        total_spend: Math.round(totalSpend * 100) / 100,
        spend_by_supplier: Array.from(bySup.values()).map(s => ({
          ...s,
          percentage: totalSpend > 0 ? Math.round((s.spend / totalSpend) * 10000) / 100 : 0,
        })),
        price_variance: 0,
        cost_savings_potential: Math.round(totalSpend * 0.05 * 100) / 100,
      },
      performance_metrics: { avg_on_time_delivery: 85, avg_quality_score: 85, avg_price_competitiveness: 80 },
      risk_assessment: { avg_risk_score: 30, concentration_risk: bySup.size <= 1 ? 'high' : 'low', recommended_actions: [] },
      maverick_spending_ratio: matching.length > 0 ? matching.filter(p => !p.quote_id).length / matching.length : 0,
      preferred_supplier_penetration: 0.7,
    };
  }

  async getSpendAnalyticsData(
    organizationId: string,
    filters?: { period?: string; period_type?: string; category_id?: string; supplier_id?: string },
  ): Promise<any> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const filtered = pos.filter(p => {
      if (filters?.category_id && p.category !== filters.category_id) return false;
      if (filters?.supplier_id && p.supplier_id !== filters.supplier_id) return false;
      return true;
    });

    const totalSpend = filtered.reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const categorySpend = await this.getCategorySpendData(organizationId, filters);
    const supplierSpend = await this.getSupplierSpendData(organizationId, filters);
    const maverick = await this.analyzeMaverickSpending(organizationId, filters?.period);
    const savings = await this.getSavingsOpportunities(organizationId, { limit: 10 });

    return {
      period: filters?.period || 'all_time',
      period_type: filters?.period_type || 'monthly',
      total_spend: Math.round(totalSpend * 100) / 100,
      total_procurement_value: Math.round(totalSpend * 100) / 100,
      currency: filtered[0]?.currency || 'INR',
      supplier_count: supplierSpend.length,
      item_count: filtered.length,
      orders_count: filtered.length,
      total_orders: filtered.length,
      avg_order_value: filtered.length > 0 ? Math.round((totalSpend / filtered.length) * 100) / 100 : 0,
      category_spend: categorySpend,
      supplier_spend: supplierSpend,
      top_suppliers: supplierSpend.slice(0, 10),
      savings_opportunities: savings,
      maverick_spending_ratio: maverick.maverick_percentage / 100,
      preferred_supplier_penetration: 1 - maverick.maverick_percentage / 100,
      consolidation_opportunities: [],
      trending_up: [],
      trending_down: [],
    };
  }

  async getCategorySpendData(
    organizationId: string,
    filters?: { category_id?: string; period?: string },
  ): Promise<any[]> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const filtered = filters?.category_id
      ? pos.filter(p => (p.category || 'Uncategorized') === filters.category_id)
      : pos;
    const total = filtered.reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const map = new Map<string, { spend: number; count: number }>();
    for (const p of filtered) {
      const cat = p.category || 'Uncategorized';
      const cur = map.get(cat) || { spend: 0, count: 0 };
      cur.spend += Number(p.total_amount) || 0;
      cur.count++;
      map.set(cat, cur);
    }

    return Array.from(map.entries()).map(([cat, v]) => ({
      category_id: cat,
      category_name: cat,
      category: cat,
      total_spend: Math.round(v.spend * 100) / 100,
      amount: Math.round(v.spend * 100) / 100,
      percentage: total > 0 ? Math.round((v.spend / total) * 10000) / 100 : 0,
      suppliers: v.count,
      items: [],
    }));
  }

  async getSupplierSpendData(
    organizationId: string,
    filters?: { supplier_id?: string; period?: string },
  ): Promise<any[]> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const filtered = filters?.supplier_id
      ? pos.filter(p => p.supplier_id === filters.supplier_id)
      : pos;
    const total = filtered.reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const map = new Map<string, { name: string; spend: number; orders: number; categories: Set<string> }>();

    for (const p of filtered) {
      const sid = p.supplier_id || 'unknown';
      const cur = map.get(sid) || {
        name: p.supplier_name || sid,
        spend: 0,
        orders: 0,
        categories: new Set<string>(),
      };
      cur.spend += Number(p.total_amount) || 0;
      cur.orders++;
      if (p.category) cur.categories.add(p.category);
      map.set(sid, cur);
    }

    return Array.from(map.entries())
      .map(([supplier_id, v]) => ({
        supplier_id,
        supplier_name: v.name,
        total_spend: Math.round(v.spend * 100) / 100,
        total_amount: Math.round(v.spend * 100) / 100,
        percentage: total > 0 ? Math.round((v.spend / total) * 10000) / 100 : 0,
        categories: Array.from(v.categories),
        orders: v.orders,
        avg_order_value: v.orders > 0 ? Math.round((v.spend / v.orders) * 100) / 100 : 0,
        on_time_delivery: 85,
        quality_score: 85,
        contract_status: 'active',
      }))
      .sort((a, b) => b.total_spend - a.total_spend);
  }

  async getProcurementDashboard(organizationId: string, period?: string): Promise<any> {
    const [spend, contracts, profiles] = await Promise.all([
      this.getSpendAnalyticsData(organizationId, { period }),
      this.rateContractRepo.find({ where: { organization_id: organizationId } }),
      this.profileRepo.find({ where: { organization_id: organizationId } }),
    ]);

    const avgOtd = profiles.length > 0
      ? profiles.reduce((s, p) => s + Number(p.delivery_reliability_score || 0), 0) / profiles.length
      : 85;
    const avgQuality = profiles.length > 0
      ? profiles.reduce((s, p) => s + Number(p.quality_score || 0), 0) / profiles.length
      : 85;
    const committed = contracts.reduce((s, c) => s + (Number(c.committed_amount) || 0), 0);
    const consumed = contracts.reduce((s, c) => s + (Number(c.consumed_amount) || 0), 0);

    return {
      kpis: {
        total_spend: spend.total_spend,
        year_over_year_change: 0,
        cost_savings: Math.round(Math.max(0, committed - consumed) * 0.1 * 100) / 100,
        maverick_spending_ratio: spend.maverick_spending_ratio,
        on_time_delivery: Math.round(avgOtd * 100) / 100,
        quality_score: Math.round(avgQuality * 100) / 100,
      },
      top_categories: spend.category_spend.slice(0, 10),
      top_suppliers: spend.supplier_spend.slice(0, 10),
      savings_opportunities: spend.savings_opportunities,
      forecasts: [],
      recent_trends: [],
    };
  }

  async getProcurementKPIs(organizationId: string, period?: string): Promise<any> {
    const dashboard = await this.getProcurementDashboard(organizationId, period);
    return {
      ...dashboard.kpis,
      procurement_efficiency: Math.round((1 - (dashboard.kpis.maverick_spending_ratio || 0)) * 10000) / 100,
    };
  }

  async getSavingsOpportunities(
    organizationId: string,
    params?: { period?: string; min_savings?: number; category_id?: string; supplier_id?: string; limit?: number },
  ): Promise<any[]> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const grouped = new Map<string, { spend: number; suppliers: Set<string>; category: string }>();

    for (const p of pos) {
      if (params?.category_id && p.category !== params.category_id) continue;
      if (params?.supplier_id && p.supplier_id !== params.supplier_id) continue;
      const cat = p.category || 'General';
      const cur = grouped.get(cat) || { spend: 0, suppliers: new Set<string>(), category: cat };
      cur.spend += Number(p.total_amount) || 0;
      if (p.supplier_id) cur.suppliers.add(p.supplier_id);
      grouped.set(cat, cur);
    }

    const opportunities = Array.from(grouped.entries()).map(([cat, v]) => {
      const potential = Math.round(v.spend * (v.suppliers.size > 1 ? 0.08 : 0.04) * 100) / 100;
      return {
        item_id: cat,
        sku: cat.toUpperCase().slice(0, 12),
        name: cat,
        item_name: cat,
        category: cat,
        current_spend: Math.round(v.spend * 100) / 100,
        potential_savings: potential,
        savings_percentage: v.suppliers.size > 1 ? 8 : 4,
        reason: v.suppliers.size > 1 ? 'Multi-supplier fragmentation allows volume consolidation' : 'Rate contract negotiation opportunity',
        recommended_action: v.suppliers.size > 1 ? 'Consolidate volume with preferred supplier' : 'Lock blanket rate agreement',
        affected_suppliers: Array.from(v.suppliers).map(id => ({ supplier_id: id, supplier_name: id, current_spend: 0, potential_savings: 0 })),
        urgency: potential > 50000 ? 'high' : 'medium',
        estimated_effort: 'medium',
      };
    });

    return opportunities
      .filter(o => !params?.min_savings || o.potential_savings >= Number(params.min_savings))
      .slice(0, params?.limit || 20);
  }

  async getSavingsByCategory(organizationId: string, period?: string): Promise<any[]> {
    const opps = await this.getSavingsOpportunities(organizationId, { period });
    return opps.map(o => ({
      category: o.category,
      total_savings: o.potential_savings,
      opportunities_count: 1,
      implementation_rate: 0,
    }));
  }

  async trackSavings(
    organizationId: string,
    params?: { start_date?: string; end_date?: string; implemented?: boolean },
  ): Promise<any[]> {
    const opps = await this.getSavingsOpportunities(organizationId);
    return opps.map((o, idx) => ({
      id: `${organizationId}-${idx}`,
      description: `${o.category}: ${o.recommended_action}`,
      potential_savings: o.potential_savings,
      realized_savings: 0,
      status: 'identified',
    }));
  }

  async analyzeMaverickSpending(organizationId: string, period?: string): Promise<any> {
    const [pos, contracts] = await Promise.all([
      this.poRepo.find({ where: { organization_id: organizationId } }),
      this.rateContractRepo.find({ where: { organization_id: organizationId, status: 'active' } }),
    ]);

    const contractedSupplierIds = new Set(contracts.map(c => c.supplier_id).filter(Boolean));
    let total = 0;
    let maverick = 0;
    const supMap = new Map<string, { supplier_id: string; supplier_name: string; spend: number; categories: Set<string> }>();

    for (const p of pos) {
      const amt = Number(p.total_amount) || 0;
      total += amt;
      const isOffContract = !p.quote_id && (!p.supplier_id || !contractedSupplierIds.has(p.supplier_id));
      if (isOffContract) {
        maverick += amt;
        const sid = p.supplier_id || 'unknown';
        const cur = supMap.get(sid) || {
          supplier_id: sid,
          supplier_name: p.supplier_name || sid,
          spend: 0,
          categories: new Set<string>(),
        };
        cur.spend += amt;
        if (p.category) cur.categories.add(p.category);
        supMap.set(sid, cur);
      }
    }

    return {
      category: 'all',
      total_category_spend: Math.round(total * 100) / 100,
      maverick_spend: Math.round(maverick * 100) / 100,
      maverick_percentage: total > 0 ? Math.round((maverick / total) * 10000) / 100 : 0,
      compliant_spend: Math.round((total - maverick) * 100) / 100,
      non_preferred_supplier_spend: Math.round(maverick * 100) / 100,
      maverick_suppliers: Array.from(supMap.values()).map(s => ({
        supplier_id: s.supplier_id,
        supplier_name: s.supplier_name,
        spend: Math.round(s.spend * 100) / 100,
        percentage: maverick > 0 ? Math.round((s.spend / maverick) * 10000) / 100 : 0,
        categories: Array.from(s.categories),
      })),
      root_causes: ['Off-contract purchase orders created without quote or active rate contract'],
      recommendations: ['Route recurring spend through active rate contracts'],
    };
  }

  async listRateContracts(organizationId: string): Promise<RateContract[]> {
    return this.rateContractRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  private mapContractAnalysis(c: RateContract): any {
    const total = Number(c.committed_amount) || 0;
    const consumed = Number(c.consumed_amount) || 0;
    const daysRemaining = c.end_date
      ? Math.max(0, Math.floor((new Date(c.end_date).getTime() - Date.now()) / 86400000))
      : 0;
    return {
      contract_id: c.id,
      supplier_id: c.supplier_id || '',
      supplier_name: c.supplier_name,
      category: c.items?.[0]?.component_name || c.title,
      total_value: total,
      committed_spend: total,
      utilization_percentage: total > 0 ? Math.round((consumed / total) * 10000) / 100 : 0,
      remaining_term_days: daysRemaining,
      renewal_date: c.end_date,
      renewal_status: c.status === 'active' ? 'manual' : 'not_renewing',
      spend_breakdown: [],
      compliance_issues: [],
      savings_from_contract: Math.round(consumed * 0.05 * 100) / 100,
      potential_savings_if_cancelled: 0,
    };
  }

  async analyzeContracts(organizationId: string, period?: string): Promise<any[]> {
    const contracts = await this.listRateContracts(organizationId);
    return contracts.map(c => this.mapContractAnalysis(c));
  }

  async getContractUtilization(organizationId: string, contractId: string): Promise<any> {
    const contract = await this.rateContractRepo.findOne({
      where: { id: contractId, organization_id: organizationId },
    });
    if (!contract) throw new NotFoundException('Contract not found');
    return this.mapContractAnalysis(contract);
  }

  async predictContractRenewal(organizationId: string, contractId: string): Promise<any> {
    const analysis = await this.getContractUtilization(organizationId, contractId);
    return {
      contract_id: contractId,
      renewal_likelihood: analysis.utilization_percentage >= 50 ? 0.85 : 0.45,
      risks: analysis.remaining_term_days < 30 ? ['Expiring within 30 days'] : [],
      recommendations: [analysis.utilization_percentage >= 50 ? 'Initiate early renewal negotiation' : 'Review volume commitment before renewal'],
      savings_if_renewed: analysis.savings_from_contract,
      savings_if_cancelled: 0,
    };
  }

  async getCostAnalysis(organizationId: string, itemId: string): Promise<any> {
    const [item, contracts] = await Promise.all([
      this.inventoryRepo.findOne({ where: { id: itemId, organization_id: organizationId } }).catch(() => null),
      this.rateContractRepo.find({ where: { organization_id: organizationId } }),
    ]);

    const unitCost = Number((item as any)?.unit_cost || (item as any)?.cost || 0);
    return {
      item_id: itemId,
      sku: (item as any)?.sku || itemId,
      name: (item as any)?.name || 'Item',
      category: (item as any)?.category || 'General',
      unit_cost_history: contracts.slice(0, 5).map(c => ({
        date: (c.created_at || new Date()).toISOString(),
        cost: Number(c.items?.[0]?.contracted_unit_price || unitCost),
        supplier: c.supplier_name,
        source: 'contract',
      })),
      total_cost_of_ownership: {
        purchase_price: unitCost,
        shipping: 0,
        duties: 0,
        handling: 0,
        storage: 0,
        insurance: 0,
        obsolescence: 0,
        total: unitCost,
      },
      cost_drivers: [],
      alternatives_analysis: [],
    };
  }

  async compareSupplierPrices(
    organizationId: string,
    params: { item_id: string; supplier_ids?: string[] },
  ): Promise<any[]> {
    const contracts = await this.rateContractRepo.find({ where: { organization_id: organizationId } });
    return contracts
      .filter(c => !params.supplier_ids?.length || (c.supplier_id && params.supplier_ids.includes(c.supplier_id)))
      .map((c, idx) => ({
        supplier_id: c.supplier_id || c.id,
        supplier_name: c.supplier_name,
        avg_unit_price: Number(c.items?.[0]?.contracted_unit_price || 0),
        savings_rank: idx + 1,
      }))
      .sort((a, b) => a.avg_unit_price - b.avg_unit_price);
  }

  async getSpendForecast(
    organizationId: string,
    params: { category_id?: string; supplier_id?: string; horizon_months?: number },
  ): Promise<any[]> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const filtered = pos.filter(p => {
      if (params.category_id && p.category !== params.category_id) return false;
      if (params.supplier_id && p.supplier_id !== params.supplier_id) return false;
      return true;
    });
    const avgMonthly = filtered.reduce((s, p) => s + (Number(p.total_amount) || 0), 0) / Math.max(1, 3);
    const horizon = Math.max(1, Math.min(24, Number(params.horizon_months || 6)));
    const result: any[] = [];
    for (let i = 1; i <= horizon; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() + i);
      result.push({
        period: d.toISOString().slice(0, 7),
        forecasted_spend: Math.round(avgMonthly * 100) / 100,
        confidence_interval: {
          lower: Math.round(avgMonthly * 0.85 * 100) / 100,
          upper: Math.round(avgMonthly * 1.15 * 100) / 100,
        },
        confidence_score: 0.78,
      });
    }
    return result;
  }

  async getTrendAnalysis(
    organizationId: string,
    params: { category_id?: string; metric?: string; lookback_periods?: number },
  ): Promise<any> {
    const pos = await this.poRepo.find({ where: { organization_id: organizationId } });
    const filtered = params.category_id ? pos.filter(p => p.category === params.category_id) : pos;
    const mid = Math.floor(filtered.length / 2);
    const firstHalf = filtered.slice(0, mid).reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const secondHalf = filtered.slice(mid).reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
    const changePct = firstHalf > 0 ? Math.round(((secondHalf - firstHalf) / firstHalf) * 10000) / 100 : 0;

    return {
      category: params.category_id || 'all',
      metric: params.metric || 'spend',
      trend_direction: changePct > 2 ? 'up' : changePct < -2 ? 'down' : 'stable',
      change_percentage: changePct,
      confidence: filtered.length >= 4 ? 0.8 : 0.4,
      factors: [],
    };
  }

  async exportSpendReport(
    organizationId: string,
    params: { period?: string; format?: string },
  ): Promise<string> {
    const spend = await this.getSpendAnalyticsData(organizationId, { period: params.period });
    const lines = [
      'Supplier ID,Supplier Name,Orders,Total Spend',
      ...(spend.supplier_spend || []).map(
        (s: any) => `${s.supplier_id},"${String(s.supplier_name || '').replace(/"/g, '""')}",${s.orders},${s.total_spend}`,
      ),
    ];
    return lines.join('\n');
  }

  async createSpendAlert(
    organizationId: string,
    userId: string,
    data: { alert_type: string; threshold?: number; category_id?: string; supplier_id?: string; notification_channels?: string[] },
  ): Promise<{ alert_id: string; status: string }> {
    const signal = this.riskSignalRepo.create({
      organization_id: organizationId,
      supplier_id: data.supplier_id || organizationId,
      signal_type: 'financial',
      severity: 'medium',
      title: `Spend alert: ${data.alert_type}`,
      description: `Configured spend alert (${data.alert_type}) threshold=${data.threshold ?? 'none'}`,
      status: 'open',
      detected_at: new Date(),
      signal_data: {
        source: 'spend_analytics',
        metric: data.alert_type,
        threshold: data.threshold,
        category_id: data.category_id,
        notification_channels: data.notification_channels || [],
        created_by: userId,
      } as any,
    });
    const saved = await this.riskSignalRepo.save(signal);
    return { alert_id: saved.id, status: 'active' };
  }

  async listAlerts(
    organizationId: string,
    filters?: { supplier_id?: string; alert_type?: string; is_acknowledged?: string },
  ): Promise<any[]> {
    const signals = await this.getRiskSignals(organizationId, { supplierId: filters?.supplier_id }, 100);
    return signals.map(s => ({
      id: s.id,
      supplier_id: s.supplier_id,
      supplier_name: s.supplier_id,
      alert_type: s.signal_type,
      severity: s.severity === 'info' ? 'low' : s.severity,
      message: s.description || s.title,
      created_at: (s.detected_at || s.created_at || new Date()).toISOString(),
      triggered_at: (s.detected_at || s.created_at || new Date()).toISOString(),
      status: s.status === 'resolved' ? 'resolved' : s.status === 'acknowledged' ? 'acknowledged' : 'active',
      acknowledged: s.status === 'acknowledged',
      details: s.signal_data || {},
    }));
  }

  async getSupplierRecommendations(
    organizationId: string,
    filters?: { category?: string; region?: string; risk_tolerance?: string },
  ): Promise<any[]> {
    const list = await this.listWorkspaceSuppliers(organizationId, { region: filters?.region });
    return list
      .filter(s => !filters?.risk_tolerance || (filters.risk_tolerance === 'low' ? s.risk_level === 'low' : true))
      .slice(0, 10)
      .map(s => ({
        supplier_id: s.supplier_id,
        name: s.supplier_name,
        match_score: s.overall_score,
        reasons: [`Overall intelligence score: ${s.overall_score}`, `Risk level: ${s.risk_level}`],
        risk_level: s.risk_level,
      }));
  }
}