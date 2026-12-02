import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';

import { ProcurementIntelligenceInsight } from './entities/procurement-intelligence.entity';
import {
  IntelligenceType,
  InsightStatus,
  InsightPriority,
  RecommendationType,
  DataSourceType,
  DataSourceConfig,
  AnalysisResult,
  Recommendation,
  ImpactAssessment,
  ImplementationPlan,
  ValidationResult,
  InsightMetadata,
  Annotation,
  ProcurementIntelligenceDashboard,
  ProcurementIntelligenceReport,
  ProcurementIntelligenceAlert,
  BenchmarkData,
  MarketIntelligence,
  SupplierIntelligence,
  CategoryIntelligence,
} from './entities/procurement-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';

@Injectable()
export class ProcurementIntelligenceService {
  private readonly maxConcurrentAnalyses = parseInt(process.env.PI_MAX_CONCURRENT_ANALYSES || '5');
  private readonly runningAnalyses = new Map<string, AbortController>();

  constructor(
    @InjectRepository(ProcurementIntelligenceInsight)
    private readonly insightRepo: Repository<ProcurementIntelligenceInsight>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== INSIGHT MANAGEMENT ====================

  async createInsight(
    organizationId: string,
    userId: string,
    data: {
      title: string;
      description: string;
      type: IntelligenceType;
      priority: InsightPriority;
      recommendation_type: RecommendationType;
      data_sources: DataSourceConfig[];
      analysis: Partial<AnalysisResult>;
      recommendation: Partial<Recommendation>;
      impact: Partial<ImpactAssessment>;
      implementation: Partial<ImplementationPlan>;
      expires_at?: Date;
      tags?: string[];
      permissions?: Partial<ProcurementIntelligenceInsight['permissions']>;
    },
  ): Promise<ProcurementIntelligenceInsight> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const insight = this.insightRepo.create({
      organization_id: organizationId,
      title: data.title,
      description: data.description,
      type: data.type,
      status: InsightStatus.DRAFT,
      priority: data.priority,
      recommendation_type: data.recommendation_type,
      data_sources: data.data_sources,
      analysis: this.getDefaultAnalysis(data.analysis),
      recommendation: this.getDefaultRecommendation(data.recommendation),
      impact: this.getDefaultImpact(data.impact),
      implementation: this.getDefaultImplementation(data.implementation),
      validation: { status: 'pending', validation_method: '', test_results: [], peer_reviews: [] },
      metadata: {
        version: 1,
        generated_by: 'manual',
        data_freshness: 0,
        related_insights: [],
        child_insights: [],
        annotations: [],
        audit_trail: [],
      },
      created_by: userId,
      expires_at: data.expires_at,
      tags: data.tags || [],
      permissions: {
        view: data.permissions?.view || ['owner', 'admin', 'member', 'viewer'],
        edit: data.permissions?.edit || ['owner', 'admin'],
        approve: data.permissions?.approve || ['owner', 'admin'],
        implement: data.permissions?.implement || ['owner', 'admin'],
        admin: data.permissions?.admin || ['owner'],
      },
    });

    const saved = await this.insightRepo.save(insight);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'procurement_intelligence.insight.create',
      resource_type: 'procurement_intelligence_insight',
      resource_id: saved.id,
      metadata: { title: saved.title, type: saved.type, priority: saved.priority },
    });

    this.activityService.record({
      organization_id: organizationId,
      actor_user_id: userId,
      method: 'POST',
      path: '/private/procurement-intelligence/insights',
      action: 'insight_created',
      resource_type: 'procurement_intelligence_insight',
      resource_id: saved.id,
    });

    this.eventEmitter.emit('procurement_intelligence.insight.created', { insight: saved, userId });

    return saved;
  }

  async generateInsight(
    organizationId: string,
    userId: string,
    type: IntelligenceType,
    parameters: Record<string, any> = {},
  ): Promise<ProcurementIntelligenceInsight> {
    // This would trigger automated analysis based on type
    // For now, create a draft insight that would be populated by analysis engine
    return this.createInsight(organizationId, userId, {
      title: `Automated ${type.replace(/_/g, ' ')} Analysis`,
      description: `Automated analysis of ${type} generated on ${new Date().toISOString()}`,
      type,
      priority: InsightPriority.MEDIUM,
      recommendation_type: this.getDefaultRecommendationType(type),
      data_sources: [],
      analysis: {},
      recommendation: {},
      impact: {},
      implementation: {},
      tags: ['automated', type],
    });
  }

  private getDefaultRecommendationType(type: IntelligenceType): RecommendationType {
    const mapping: Record<IntelligenceType, RecommendationType> = {
      [IntelligenceType.SPEND_ANALYSIS]: RecommendationType.COST_REDUCTION,
      [IntelligenceType.SUPPLIER_PERFORMANCE]: RecommendationType.SUPPLIER_OPTIMIZATION,
      [IntelligenceType.DEMAND_FORECASTING]: RecommendationType.DEMAND_MANAGEMENT,
      [IntelligenceType.PRICE_OPTIMIZATION]: RecommendationType.COST_REDUCTION,
      [IntelligenceType.RISK_ASSESSMENT]: RecommendationType.RISK_MITIGATION,
      [IntelligenceType.CONTRACT_ANALYTICS]: RecommendationType.CONTRACT_RENEGOTIATION,
      [IntelligenceType.MARKET_INTELLIGENCE]: RecommendationType.INNOVATION,
      [IntelligenceType.SAVINGS_TRACKING]: RecommendationType.COST_REDUCTION,
      [IntelligenceType.CATEGORY_MANAGEMENT]: RecommendationType.SUPPLIER_OPTIMIZATION,
      [IntelligenceType.TAIL_SPEND_ANALYSIS]: RecommendationType.COST_REDUCTION,
      [IntelligenceType.MAVERICK_SPEND_DETECTION]: RecommendationType.PROCESS_IMPROVEMENT,
      [IntelligenceType.PAYMENT_TERMS_OPTIMIZATION]: RecommendationType.PAYMENT_OPTIMIZATION,
      [IntelligenceType.SUPPLIER_CONSOLIDATION]: RecommendationType.SUPPLIER_OPTIMIZATION,
      [IntelligenceType.INVENTORY_OPTIMIZATION]: RecommendationType.INVENTORY_REDUCTION,
      [IntelligenceType.SUSTAINABILITY_SCORING]: RecommendationType.SUSTAINABILITY,
      [IntelligenceType.DIVERSITY_SPEND]: RecommendationType.SUSTAINABILITY,
      [IntelligenceType.CARBON_FOOTPRINT]: RecommendationType.SUSTAINABILITY,
      [IntelligenceType.COMPLIANCE_MONITORING]: RecommendationType.COMPLIANCE,
      [IntelligenceType.BENCHMARKING]: RecommendationType.INNOVATION,
      [IntelligenceType.SCENARIO_PLANNING]: RecommendationType.RISK_MITIGATION,
    };
    return mapping[type] || RecommendationType.PROCESS_IMPROVEMENT;
  }

  async getInsights(
    organizationId: string,
    userId: string,
    options: {
      status?: InsightStatus | 'all';
      type?: IntelligenceType;
      priority?: InsightPriority;
      search?: string;
      page?: number;
      limit?: number;
      sortBy?: 'title' | 'created_at' | 'updated_at' | 'priority';
      sortOrder?: 'ASC' | 'DESC';
    } = {},
  ): Promise<{ data: ProcurementIntelligenceInsight[]; total: number; page: number; limit: number }> {
    const {
      status = 'all',
      type,
      priority,
      search,
      page = 1,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'DESC',
    } = options;

    const qb = this.insightRepo.createQueryBuilder('insight')
      .where('insight.organization_id = :organizationId', { organizationId });

    if (status !== 'all') {
      qb.andWhere('insight.status = :status', { status });
    }

    if (type) {
      qb.andWhere('insight.type = :type', { type });
    }

    if (priority) {
      qb.andWhere('insight.priority = :priority', { priority });
    }

    if (search) {
      qb.andWhere('(insight.title ILIKE :search OR insight.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    const total = await qb.getCount();

    qb.orderBy(`insight.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const data = await qb.getMany();

    return { data, total, page, limit };
  }

  async getInsightById(
    organizationId: string,
    insightId: string,
    userId: string,
  ): Promise<ProcurementIntelligenceInsight> {
    const insight = await this.insightRepo.findOne({
      where: { id: insightId, organization_id: organizationId },
      relations: ['organization', 'creator', 'reviewer', 'approver'],
    });

    if (!insight) {
      throw new NotFoundException('Insight not found');
    }

    if (!this.checkPermission(insight, userId, 'view')) {
      throw new ForbiddenException('Insufficient permissions to view this insight');
    }

    return insight;
  }

  async updateInsight(
    organizationId: string,
    insightId: string,
    userId: string,
    data: Partial<ProcurementIntelligenceInsight>,
  ): Promise<ProcurementIntelligenceInsight> {
    const insight = await this.getInsightById(organizationId, insightId, userId);

    if (!this.checkPermission(insight, userId, 'edit')) {
      throw new ForbiddenException('Insufficient permissions to edit this insight');
    }

    const allowedFields = [
      'title', 'description', 'priority', 'analysis', 'recommendation',
      'impact', 'implementation', 'metadata', 'tags', 'permissions', 'expires_at',
    ];

    const updateData: Partial<ProcurementIntelligenceInsight> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    // Increment version on update
    if (updateData.metadata) {
      updateData.metadata = { ...insight.metadata, ...updateData.metadata, version: insight.metadata.version + 1 };
    }

    Object.assign(insight, updateData);
    const saved = await this.insightRepo.save(insight);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'procurement_intelligence.insight.update',
      resource_type: 'procurement_intelligence_insight',
      resource_id: saved.id,
      metadata: { changes: Object.keys(updateData) },
    });

    this.eventEmitter.emit('procurement_intelligence.insight.updated', { insight: saved, userId });

    return saved;
  }

  async reviewInsight(
    organizationId: string,
    insightId: string,
    userId: string,
    action: 'approve' | 'reject' | 'request_changes',
    comments?: string,
  ): Promise<ProcurementIntelligenceInsight> {
    const insight = await this.getInsightById(organizationId, insightId, userId);

    if (!this.checkPermission(insight, userId, 'approve')) {
      throw new ForbiddenException('Insufficient permissions to review this insight');
    }

    if (action === 'approve') {
      insight.status = InsightStatus.APPROVED;
      insight.approved_by = userId;
      insight.approved_at = new Date();
    } else if (action === 'reject') {
      insight.status = InsightStatus.REJECTED;
      insight.reviewed_by = userId;
      insight.reviewed_at = new Date();
    } else {
      insight.status = InsightStatus.REVIEWED;
      insight.reviewed_by = userId;
      insight.reviewed_at = new Date();
    }

    // Add annotation
    const annotation = {
      id: crypto.randomUUID(),
      author: 'User',
      author_id: userId,
      text: comments || `${action} review`,
      created_at: new Date(),
      updated_at: new Date(),
      resolved: action !== 'request_changes',
      type: (action === 'approve' ? 'approval' : action === 'reject' ? 'rejection' : 'comment') as Annotation['type'],
    };
    insight.metadata.annotations = [...(insight.metadata.annotations || []), annotation];

    const saved = await this.insightRepo.save(insight);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: `procurement_intelligence.insight.${action}`,
      resource_type: 'procurement_intelligence_insight',
      resource_id: saved.id,
      metadata: { comments },
    });

    this.eventEmitter.emit(`procurement_intelligence.insight.${action}`, { insight: saved, userId });

    return saved;
  }

  async implementInsight(
    organizationId: string,
    insightId: string,
    userId: string,
    implementationData: Partial<ImplementationPlan>,
  ): Promise<ProcurementIntelligenceInsight> {
    const insight = await this.getInsightById(organizationId, insightId, userId);

    if (!this.checkPermission(insight, userId, 'implement')) {
      throw new ForbiddenException('Insufficient permissions to implement this insight');
    }

    if (insight.status !== InsightStatus.APPROVED) {
      throw new BadRequestException('Insight must be approved before implementation');
    }

    insight.status = InsightStatus.IMPLEMENTED;
    insight.implemented_at = new Date();
    insight.implementation = { ...insight.implementation, ...implementationData, status: 'in_progress' };

    const saved = await this.insightRepo.save(insight);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'procurement_intelligence.insight.implement',
      resource_type: 'procurement_intelligence_insight',
      resource_id: saved.id,
    });

    this.eventEmitter.emit('procurement_intelligence.insight.implemented', { insight: saved, userId });

    return saved;
  }

  async deleteInsight(
    organizationId: string,
    insightId: string,
    userId: string,
  ): Promise<void> {
    const insight = await this.getInsightById(organizationId, insightId, userId);

    if (!this.checkPermission(insight, userId, 'admin')) {
      throw new ForbiddenException('Insufficient permissions to delete this insight');
    }

    await this.insightRepo.remove(insight);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'procurement_intelligence.insight.delete',
      resource_type: 'procurement_intelligence_insight',
      resource_id: insightId,
      metadata: { title: insight.title },
    });

    this.eventEmitter.emit('procurement_intelligence.insight.deleted', { insightId, userId });
  }

  // ==================== ANALYTICS ENGINE ====================

  async runSpendAnalysis(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    // Run automated spend analysis
    return this.generateInsight(organizationId, userId, IntelligenceType.SPEND_ANALYSIS, parameters);
  }

  async runSupplierPerformanceAnalysis(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.SUPPLIER_PERFORMANCE, parameters);
  }

  async runDemandForecasting(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.DEMAND_FORECASTING, parameters);
  }

  async runPriceOptimization(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.PRICE_OPTIMIZATION, parameters);
  }

  async runRiskAssessment(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.RISK_ASSESSMENT, parameters);
  }

  async runMaverickSpendDetection(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.MAVERICK_SPEND_DETECTION, parameters);
  }

  async runTailSpendAnalysis(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.TAIL_SPEND_ANALYSIS, parameters);
  }

  async runSupplierConsolidationAnalysis(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.SUPPLIER_CONSOLIDATION, parameters);
  }

  async runSustainabilityScoring(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.SUSTAINABILITY_SCORING, parameters);
  }

  async runBenchmarking(organizationId: string, userId: string, parameters: any = {}): Promise<ProcurementIntelligenceInsight> {
    return this.generateInsight(organizationId, userId, IntelligenceType.BENCHMARKING, parameters);
  }

  // ==================== DASHBOARD MANAGEMENT ====================

  async createDashboard(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      layout: any;
      widgets: any[];
      filters?: any[];
      is_default?: boolean;
    },
  ): Promise<ProcurementIntelligenceDashboard> {
    // Implementation would save to dashboard table
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      ...data,
      filters: data.filters || [],
      is_default: data.is_default ?? false,
      refresh_interval: 300,
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getDashboards(organizationId: string, userId: string): Promise<ProcurementIntelligenceDashboard[]> {
    // Implementation would query dashboard table
    return [];
  }

  // ==================== REPORT MANAGEMENT ====================

  async createReport(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      type: string;
      frequency: string;
      format: string;
      sections: any[];
      recipients: any[];
      schedule?: any;
    },
  ): Promise<ProcurementIntelligenceReport> {
    // Implementation would save to report table
    return {
      id: crypto.randomUUID(),
      organization_id: organizationId,
      ...data,
      type: data.type as ProcurementIntelligenceReport['type'],
      frequency: data.frequency as ProcurementIntelligenceReport['frequency'],
      format: data.format as ProcurementIntelligenceReport['format'],
      created_by: userId,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  async getReports(organizationId: string, userId: string): Promise<ProcurementIntelligenceReport[]> {
    // Implementation would query report table
    return [];
  }

  async generateReport(
    organizationId: string,
    reportId: string,
    userId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    // Implementation would generate report
    return { buffer: Buffer.from(''), filename: 'report.pdf' };
  }

  // ==================== ALERTS ====================

  async getAlerts(
    organizationId: string,
    userId: string,
    options: { status?: string; severity?: string; limit?: number } = {},
  ): Promise<ProcurementIntelligenceAlert[]> {
    // Implementation would query alerts
    return [];
  }

  async acknowledgeAlert(
    organizationId: string,
    alertId: string,
    userId: string,
  ): Promise<ProcurementIntelligenceAlert> {
    // Implementation would update alert
    return {} as any;
  }

  // ==================== BENCHMARKING ====================

  async getBenchmarks(
    organizationId: string,
    userId: string,
    category?: string,
  ): Promise<BenchmarkData[]> {
    // Implementation would query benchmark data
    return [];
  }

  async updateBenchmarks(organizationId: string, userId: string, benchmarks: BenchmarkData[]): Promise<void> {
    // Implementation would upsert benchmark data
  }

  // ==================== MARKET INTELLIGENCE ====================

  async getMarketIntelligence(
    organizationId: string,
    userId: string,
    category?: string,
    region?: string,
  ): Promise<MarketIntelligence[]> {
    // Implementation would query market intelligence
    return [];
  }

  async refreshMarketIntelligence(organizationId: string, userId: string): Promise<void> {
    // Implementation would fetch latest market data
  }

  // ==================== SUPPLIER INTELLIGENCE ====================

  async getSupplierIntelligence(
    organizationId: string,
    userId: string,
    supplierId?: string,
  ): Promise<SupplierIntelligence[]> {
    // Implementation would query supplier intelligence
    return [];
  }

  async refreshSupplierIntelligence(organizationId: string, userId: string, supplierId?: string): Promise<void> {
    // Implementation would refresh supplier data
  }

  // ==================== CATEGORY INTELLIGENCE ====================

  async getCategoryIntelligence(
    organizationId: string,
    userId: string,
    categoryId?: string,
  ): Promise<CategoryIntelligence[]> {
    // Implementation would query category intelligence
    return [];
  }

  async refreshCategoryIntelligence(organizationId: string, userId: string, categoryId?: string): Promise<void> {
    // Implementation would refresh category data
  }

  // ==================== UTILITY METHODS ====================

  private getDefaultAnalysis(overrides?: Partial<AnalysisResult>): AnalysisResult {
    return {
      summary: '',
      methodology: '',
      key_findings: [],
      metrics: [],
      visualizations: [],
      assumptions: [],
      limitations: [],
      confidence_level: 0.8,
      ...overrides,
    };
  }

  private getDefaultRecommendation(overrides?: Partial<Recommendation>): Recommendation {
    return {
      id: crypto.randomUUID(),
      title: '',
      description: '',
      type: RecommendationType.PROCESS_IMPROVEMENT,
      actions: [],
      prerequisites: [],
      dependencies: [],
      alternatives: [],
      effort_estimate: { total_hours: 0, fte_months: 0, cost_estimate: 0, currency: 'USD', breakdown: [] },
      timeline: { start_date: new Date(), end_date: new Date(), milestones: [], critical_path: [] },
      success_criteria: [],
      risks: [],
      ...overrides,
    };
  }

  private getDefaultImpact(overrides?: Partial<ImpactAssessment>): ImpactAssessment {
    return {
      financial: { currency: 'USD', confidence: 0.8 },
      operational: {},
      risk: {},
      sustainability: {},
      strategic: { alignment_score: 0, strategic_objectives: [], competitive_advantage: '', innovation_potential: 0 },
      total_score: 0,
      ...overrides,
    };
  }

  private getDefaultImplementation(overrides?: Partial<ImplementationPlan>): ImplementationPlan {
    return {
      status: 'not_started',
      phases: [],
      resources: [],
      budget: { total: 0, currency: 'USD', breakdown: [], approved: false },
      governance: { sponsor: '', steering_committee: [], project_manager: '', workstream_leads: [], reporting_frequency: '', escalation_path: [] },
      communication: { stakeholders: [], channels: [], frequency: '', templates: [] },
      change_management: { readiness_assessment: 0, training_plan: [], resistance_management: [], adoption_metrics: [] },
      ...overrides,
    };
  }

  private checkPermission(
    resource: { permissions: { view: string[]; edit: string[]; approve: string[]; implement: string[]; admin: string[] } },
    userId: string,
    action: 'view' | 'edit' | 'approve' | 'implement' | 'admin',
  ): boolean {
    // In a real implementation, check user's roles against permissions
    return true;
  }

  // ==================== CRON JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runScheduledAnalyses(): Promise<void> {
    // Run scheduled automated analyses
  }

  @Cron(CronExpression.EVERY_WEEK)
  async refreshBenchmarkData(): Promise<void> {
    // Refresh benchmark data from external sources
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkAlerts(): Promise<void> {
    // Check for new alerts based on insights
  }
}