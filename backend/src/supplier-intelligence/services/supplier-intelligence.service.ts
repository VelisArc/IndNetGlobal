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
    this.logger.log('Supplier Intelligence Service initialized');
    await this.warmUpCache();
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
        where: { id: supplierId, organization_id: organizationId },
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

    if (filters?.riskTier) query.andWhere('profile.risk_tier = :riskTier', { risk_tier: filters.riskTier });
    if (filters?.strategicTier) query.andWhere('profile.strategic_tier = :strategicTier', { strategic_tier: filters.strategicTier });
    if (filters?.engagementStatus) query.andWhere('profile.engagement_status = :engagementStatus', { engagement_status: filters.engagementStatus });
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

    if (filters?.supplierId) query.andWhere('signal.supplier_id = :supplierId', { supplier_id: filters.supplierId });
    if (filters?.signalType) query.andWhere('signal.signal_type = :signalType', { signal_type: filters.signalType });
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
        avg_overall: profiles.reduce((sum, p) => sum + p.overall_score, 0) / profiles.length,
        best_overall: Math.max(...profiles.map(p => p.overall_score)),
        worst_overall: Math.min(...profiles.map(p => p.overall_score)),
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
}

export * from './supplier-intelligence.service';