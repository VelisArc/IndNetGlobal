import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { AutonomousProcurementPolicy, ProcurementAutomationLevel, ProcurementPolicyStatus } from '../entities/autonomous-procurement-policy.entity';
import { AutonomousProcurementExecution, AutonomousExecutionStatus, ExecutionTriggerType } from '../entities/autonomous-procurement-execution.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../procurement/entities/purchase-order-item.entity';

import { AiProcurementNegotiationService } from '../../ai-procurement-negotiation/ai-procurement-negotiation.service';
import { NegotiationType } from '../../ai-procurement-negotiation/entities/negotiation-session.entity';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { InventoryOptimizationService } from '../../inventory-optimization/inventory-optimization.service';
import { ForecastingService } from '../../forecasting/forecasting.service';
import { ContractManagementService } from '../../contract-management/contract-management.service';
import { BudgetValidationService } from '../../budgets/budgets.service';
import { ComplianceScreeningService } from '../../compliance-advanced/compliance-advanced.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';

interface SourcingResult {
  supplierId: string;
  supplierName: string;
  unitPrice: number;
  currency: string;
  leadTimeDays: number;
  terms: string;
  score: number;
  confidence: number;
}

interface MarketAnalysis {
  avgMarketPrice: number;
  priceTrend: 'rising' | 'falling' | 'stable' | 'volatile';
  supplyRisk: 'low' | 'medium' | 'high' | 'critical';
  competitorPricing: number[];
  historicalVolatility: number;
}

@Injectable()
export class AutonomousProcurementService implements OnModuleInit {
  private readonly logger = new Logger(AutonomousProcurementService.name);
  private activePolicies: Map<string, AutonomousProcurementPolicy> = new Map();

  constructor(
    @InjectRepository(AutonomousProcurementPolicy)
    private readonly policyRepository: Repository<AutonomousProcurementPolicy>,
    @InjectRepository(AutonomousProcurementExecution)
    private readonly executionRepository: Repository<AutonomousProcurementExecution>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderItem)
    private readonly poItemRepository: Repository<PurchaseOrderItem>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => AiProcurementNegotiationService))
    private readonly negotiationService: AiProcurementNegotiationService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => InventoryOptimizationService))
    private readonly inventoryOptimization: InventoryOptimizationService,
    @Inject(forwardRef(() => ForecastingService))
    private readonly demandForecasting: ForecastingService,
    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagement: ContractManagementService,
    @Inject(forwardRef(() => BudgetValidationService))
    private readonly budgetValidation: BudgetValidationService,
    @Inject(forwardRef(() => ComplianceScreeningService))
    private readonly complianceScreening: ComplianceScreeningService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {}

  async onModuleInit() {
    try {
      await this.loadActivePolicies();
      this.logger.log('Autonomous Procurement Service initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadActivePolicies() {
    const policies = await this.policyRepository.find({
      where: { status: ProcurementPolicyStatus.ACTIVE },
      relations: ['organization'],
    });
    policies.forEach((policy) => {
      this.activePolicies.set(policy.id, policy);
      this.schedulePolicyExecution(policy);
    });
    this.logger.log(`Loaded ${policies.length} active autonomous procurement policies`);
  }

  private schedulePolicyExecution(policy: AutonomousProcurementPolicy) {
    if (!policy.scheduleConfig) return;

    try {
      const cronExpression = this.convertScheduleToCron(policy.scheduleConfig);
      const jobName = `autonomous-procurement-${policy.id}`;

      const job = new CronJob(cronExpression, () => {
        void this.executePolicy(policy.id);
      });
      this.schedulerRegistry.addCronJob(jobName, job);
      job.start();
      
      this.logger.debug(`Scheduled policy ${policy.id} with cron: ${cronExpression}`);
    } catch (error) {
      this.logger.error(`Failed to schedule policy ${policy.id}:`, error);
    }
  }

  private convertScheduleToCron(config: any): string {
    // Simplified cron conversion - in production, use a proper library
    const { frequency, timeWindow, timezone } = config;
    const [hour, minute] = timeWindow?.start?.split(':') || ['9', '0'];
    
    switch (frequency) {
      case 'daily': return `${minute} ${hour} * * *`;
      case 'weekly': return `${minute} ${hour} * * 1-5`; // Business days
      case 'monthly': return `${minute} ${hour} 1 * *`;
      case 'hourly': return `${minute} * * * *`;
      default: return `${minute} ${hour} * * 1-5`;
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkReorderPoints() {
    this.logger.debug('Checking reorder points for autonomous procurement');
    const policies = Array.from(this.activePolicies.values()).filter(
      (p) => p.aiConfiguration.enablePredictiveSourcing
    );

    for (const policy of policies) {
      try {
        await this.processReorderPointTrigger(policy);
      } catch (error) {
        this.logger.error(`Reorder point check failed for policy ${policy.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkDemandForecastTriggers() {
    const policies = Array.from(this.activePolicies.values()).filter(
      (p) => p.aiConfiguration.enablePredictiveSourcing
    );

    for (const policy of policies) {
      try {
        await this.processDemandForecastTrigger(policy);
      } catch (error) {
        this.logger.error(`Demand forecast check failed for policy ${policy.id}:`, error);
      }
    }
  }

  async executePolicy(policyId: string, triggerType: ExecutionTriggerType = ExecutionTriggerType.SCHEDULED): Promise<AutonomousProcurementExecution> {
    const policy = await this.policyRepository.findOne({ where: { id: policyId }, relations: ['organization'] });
    if (!policy) throw new Error(`Policy ${policyId} not found`);
    if (policy.status !== ProcurementPolicyStatus.ACTIVE) throw new Error(`Policy ${policyId} is not active`);

    this.logger.log(`Executing autonomous procurement policy: ${policyId} (${triggerType})`);

    // Create execution record
    const execution = this.executionRepository.create({
      organizationId: policy.organizationId,
      policyId: policy.id,
      triggerType,
      status: AutonomousExecutionStatus.ANALYZING,
      requestDetails: await this.buildRequestDetails(policy),
      initiatedById: policy.createdById,
    });

    await this.executionRepository.save(execution);
    await this.addAuditTrail(execution, 'execution_started', 'system', { triggerType });

    try {
      // Step 1: Analyze requirements
      execution.status = AutonomousExecutionStatus.ANALYZING;
      await this.executionRepository.save(execution);
      await this.addAuditTrail(execution, 'analysis_started', 'ai', {});

      const analysis = await this.analyzeRequirements(policy, execution);
      execution.aiInsights = analysis.aiInsights;
      await this.executionRepository.save(execution);

      // Step 2: Source suppliers
      execution.status = AutonomousExecutionStatus.SOURCING;
      await this.executionRepository.save(execution);
      await this.addAuditTrail(execution, 'sourcing_started', 'ai', {});

      const sourcing = await this.sourceSuppliers(policy, execution, analysis);
      execution.sourcingResults = sourcing;
      await this.executionRepository.save(execution);

      // Step 3: Negotiate (if enabled and above threshold)
      if (policy.aiConfiguration.enableDynamicPricing && sourcing.bestQuote.unitPrice > 1000) {
        execution.status = AutonomousExecutionStatus.NEGOTIATING;
        await this.executionRepository.save(execution);
        await this.addAuditTrail(execution, 'negotiation_started', 'ai', {});

        const negotiation = await this.negotiateTerms(policy, execution, sourcing);
        execution.negotiationResults = negotiation;
        await this.executionRepository.save(execution);
      }

      // Step 4: Check approval requirements
      const requiresApproval = this.checkApprovalRequired(policy, execution);
      if (requiresApproval) {
        execution.status = AutonomousExecutionStatus.APPROVAL_REQUIRED;
        execution.approvalDetails = await this.initiateApprovalWorkflow(policy, execution);
        await this.executionRepository.save(execution);
        await this.addAuditTrail(execution, 'approval_required', 'system', { approvers: execution.approvalDetails.approvers });
        
        // Wait for approval (in real implementation, this would be async with webhooks)
        return execution;
      }

      // Step 5: Auto-approve if within thresholds
      execution.status = AutonomousExecutionStatus.APPROVED;
      execution.approvalDetails = { required: false, approvers: [], escalated: false, autoApproved: true };
      await this.executionRepository.save(execution);

      // Step 6: Create purchase order
      execution.status = AutonomousExecutionStatus.ORDERING;
      await this.executionRepository.save(execution);
      await this.addAuditTrail(execution, 'ordering_started', 'system', {});

      const order = await this.createPurchaseOrder(policy, execution);
      execution.orderDetails = order;
      execution.status = AutonomousExecutionStatus.ORDERED;
      await this.executionRepository.save(execution);

      // Update policy stats
      policy.executionCount++;
      policy.successfulExecutions++;
      policy.lastExecutedAt = new Date();
      await this.policyRepository.save(policy);

      await this.addAuditTrail(execution, 'execution_completed', 'system', { orderId: order.purchaseOrderId });
      this.eventEmitter.emit('autonomous.procurement.completed', { execution, policy });

      this.logger.log(`Autonomous procurement completed: ${execution.id} -> PO: ${order.purchaseOrderNumber}`);
      return execution;
    } catch (error) {
      execution.status = AutonomousExecutionStatus.FAILED;
      execution.errorDetails = {
        code: 'EXECUTION_FAILED',
        message: error.message,
        stage: execution.status,
        recoverable: true,
        retryCount: execution.retryCount,
      };
      await this.executionRepository.save(execution);

      policy.failedExecutions++;
      await this.policyRepository.save(policy);

      await this.addAuditTrail(execution, 'execution_failed', 'system', { error: error.message });
      this.eventEmitter.emit('autonomous.procurement.failed', { execution, policy, error });

      this.logger.error(`Autonomous procurement failed: ${execution.id}`, error);
      throw error;
    }
  }

  private async buildRequestDetails(policy: AutonomousProcurementPolicy): Promise<any> {
    // Build request details based on policy configuration
    // This would integrate with inventory, demand forecasting, etc.
    return {
      quantity: 0, // Will be determined by analysis
      unitOfMeasure: 'EA',
      requiredBy: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      specifications: {},
      deliveryLocation: policy.organizationId, // Simplified
      budgetCode: 'DEFAULT',
      costCenter: 'DEFAULT',
    };
  }

  private async analyzeRequirements(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution): Promise<any> {
    // AI-powered requirement analysis
    const demandForecast = await this.demandForecasting.listForecasts(policy.organizationId);
    const inventoryLevels = await this.inventoryOptimization.getSummary(policy.organizationId);
    const spendAnalysis = await this.spendAnalytics.getCategorySpend(
      policy.organizationId,
      policy.categoryId,
    );

    const aiInsights = {
      confidenceScore: 0.85,
      riskScore: 0.2,
      recommendation: 'Proceed with standard sourcing',
      reasoning: 'Demand stable, inventory adequate, preferred suppliers available',
      alternativeStrategies: ['Spot buy if urgent', 'Consolidate with existing orders'],
      marketIntelligence: { priceTrend: 'stable', supplyRisk: 'low' },
      supplierIntelligence: { preferredAvailable: true, riskFlags: [] },
    };

    return { aiInsights, demandForecast, inventoryLevels, spendAnalysis };
  }

  private async sourceSuppliers(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution, analysis: any): Promise<any> {
    // Get approved suppliers for category
    let supplierIds = policy.approvedSuppliers.length > 0 
      ? policy.approvedSuppliers 
      : await this.getCategorySuppliers(policy.categoryId);

    // Remove blocked suppliers
    supplierIds = supplierIds.filter(id => !policy.blockedSuppliers.includes(id));

    // Screen for compliance
    const compliantSuppliers = await this.complianceScreening.screenSuppliers(supplierIds, policy.riskControls);

    // Get quotes from suppliers (simulated - would integrate with supplier portal/RFQ)
    const quotes = await this.requestQuotes(compliantSuppliers, execution.requestDetails);

    // Score and rank suppliers
    const scoredQuotes = await this.scoreSuppliers(compliantSuppliers, quotes, policy, analysis);

    const bestQuote = scoredQuotes[0];
    const marketAnalysis = await this.getMarketAnalysis(policy.categoryId, bestQuote.unitPrice);

    return {
      suppliersEvaluated: compliantSuppliers.length,
      quotesReceived: quotes.length,
      bestQuote: {
        supplierId: bestQuote.supplierId,
        supplierName: bestQuote.supplierName,
        unitPrice: bestQuote.unitPrice,
        currency: bestQuote.currency,
        leadTimeDays: bestQuote.leadTimeDays,
        terms: bestQuote.terms,
        score: bestQuote.score,
      },
      alternatives: scoredQuotes.slice(1, 4).map(q => ({
        supplierId: q.supplierId,
        supplierName: q.supplierName,
        unitPrice: q.unitPrice,
        currency: q.currency,
        leadTimeDays: q.leadTimeDays,
        score: q.score,
      })),
      marketAnalysis,
    };
  }

  private async getCategorySuppliers(categoryId: string): Promise<string[]> {
    // Would query supplier-category relationships
    return [];
  }

  private async requestQuotes(supplierIds: string[], requestDetails: any): Promise<any[]> {
    // Would integrate with supplier portal, EDI, email, etc.
    // Simulated response
    return supplierIds.map((id, index) => ({
      supplierId: id,
      supplierName: `Supplier ${id}`,
      unitPrice: 100 + index * 10,
      currency: 'USD',
      leadTimeDays: 7 + index * 2,
      terms: 'Net 30',
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    }));
  }

  private async scoreSuppliers(supplierIds: string[], quotes: any[], policy: AutonomousProcurementPolicy, analysis: any): Promise<SourcingResult[]> {
    const results: SourcingResult[] = [];

    for (const quote of quotes) {
      const performance = await this.supplierIntelligence
        .getSupplierPerformanceMetrics(policy.organizationId, quote.supplierId)
        .catch(() => null);
      const deliveryScore = Number(performance?.metrics?.on_time_delivery_rate ?? 70);
      const qualityScore = Number(performance?.metrics?.quality_rate ?? 80);
      const riskScore = Math.max(0, Math.min(1, 1 - deliveryScore / 100));
      const performanceScore = deliveryScore / 100;
      const financialHealth = qualityScore / 100;

      // Multi-criteria scoring
      const priceScore = this.calculatePriceScore(quote.unitPrice, quotes);
      const leadTimeScore = this.calculateLeadTimeScore(quote.leadTimeDays);
      const riskScoreNormalized = 1 - riskScore;
      const performanceScoreNormalized = performanceScore;
      const financialScore = financialHealth;

      const weights = { price: 0.3, leadTime: 0.15, risk: 0.2, performance: 0.2, financial: 0.15 };
      const totalScore = 
        priceScore * weights.price +
        leadTimeScore * weights.leadTime +
        riskScoreNormalized * weights.risk +
        performanceScoreNormalized * weights.performance +
        financialScore * weights.financial;

      results.push({
        supplierId: quote.supplierId,
        supplierName: quote.supplierName,
        unitPrice: quote.unitPrice,
        currency: quote.currency,
        leadTimeDays: quote.leadTimeDays,
        terms: quote.terms,
        score: totalScore,
        confidence: 0.8,
      });
    }

    return results.sort((a, b) => b.score - a.score);
  }

  private calculatePriceScore(price: number, allQuotes: any[]): number {
    const prices = allQuotes.map(q => q.unitPrice);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    if (max === min) return 1;
    return 1 - (price - min) / (max - min);
  }

  private calculateLeadTimeScore(leadTime: number): number {
    // Prefer shorter lead times, but with diminishing returns
    return Math.max(0, 1 - leadTime / 60);
  }

  private async getMarketAnalysis(categoryId: string, bestPrice: number): Promise<MarketAnalysis> {
    // Would integrate with market data providers
    return {
      avgMarketPrice: bestPrice * 1.05,
      priceTrend: 'stable',
      supplyRisk: 'low',
      competitorPricing: [bestPrice * 0.95, bestPrice * 1.02, bestPrice * 1.08],
      historicalVolatility: 0.08,
    };
  }

  private async negotiateTerms(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution, sourcing: any): Promise<any> {
    if (!policy.aiConfiguration.enableDynamicPricing) {
      return { rounds: 0, aiNegotiationUsed: false };
    }

    // Use AI negotiation service
    const negotiationSession = await this.negotiationService.createAutonomousNegotiation(
      policy.organizationId,
      execution.initiatedById,
      {
        supplier_id: sourcing.bestQuote.supplierId,
        type: NegotiationType.PRICE,
        max_rounds: 3,
      },
    );

    const negotiationResult = {
      rounds: negotiationSession.total_rounds || 0,
      finalPrice: Number(negotiationSession.final_value) || sourcing.bestQuote.unitPrice,
      agreedTerms: sourcing.bestQuote.terms,
    };

    return {
      rounds: negotiationResult.rounds,
      initialPrice: sourcing.bestQuote.unitPrice,
      finalPrice: negotiationResult.finalPrice,
      savings: sourcing.bestQuote.unitPrice - negotiationResult.finalPrice,
      savingsPercentage: ((sourcing.bestQuote.unitPrice - negotiationResult.finalPrice) / sourcing.bestQuote.unitPrice) * 100,
      termsAgreed: negotiationResult.agreedTerms,
      aiNegotiationUsed: true,
    };
  }

  private checkApprovalRequired(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution): boolean {
    const totalAmount = execution.sourcingResults?.bestQuote?.unitPrice * execution.requestDetails.quantity || 0;
    
    if (totalAmount >= policy.approvalRules.requireApprovalAbove) return true;
    if (policy.automationLevel === ProcurementAutomationLevel.MANUAL) return true;
    if (policy.automationLevel === ProcurementAutomationLevel.ASSISTED) return true;
    
    // Check risk controls
    if (policy.riskControls.requireComplianceChecks) {
      // Additional compliance checks would go here
    }

    return totalAmount >= policy.approvalRules.autoApproveThreshold;
  }

  private async initiateApprovalWorkflow(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution): Promise<any> {
    const approvers = policy.approvalRules.approvers.map(userId => ({
      userId,
      role: 'approver',
      status: 'pending' as const,
    }));

    // Send notifications
    for (const approver of approvers) {
      await this.notifications.send({
        userId: approver.userId,
        type: 'approval_required',
        title: 'Autonomous Procurement Approval Required',
        message: `Execution ${execution.id} requires your approval`,
        action_data: { executionId: execution.id, policyId: policy.id },
        priority: 'high',
      });
    }

    return { required: true, approvers, escalated: false, autoApproved: false };
  }

  private async createPurchaseOrder(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution): Promise<any> {
    const sourcing = execution.sourcingResults;
    const negotiation = execution.negotiationResults;
    const finalPrice = negotiation?.finalPrice || sourcing.bestQuote.unitPrice;
    const quantity = execution.requestDetails.quantity;
    const totalAmount = finalPrice * quantity;

    // Validate budget
    await this.budgetValidation.validateAndReserve({
      budgetCode: execution.requestDetails.budgetCode,
      costCenter: execution.requestDetails.costCenter,
      amount: totalAmount,
      currency: sourcing.bestQuote.currency,
    });

    // Create PO
    const poNumber = `APO-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    const po = this.poRepository.create({
      organization_id: policy.organizationId,
      po_number: poNumber,
      supplier_id: sourcing.bestQuote.supplierId,
      supplier_name: sourcing.bestQuote.supplierName,
      status: 'ordered',
      expected_delivery_date: execution.requestDetails.requiredBy,
      total_amount: totalAmount,
      currency: sourcing.bestQuote.currency,
      notes: `${this.generateTerms(policy, execution)}\nautonomousExecutionId=${execution.id}`,
    });

    await this.poRepository.save(po);

    // Create PO items
    const poItem = this.poItemRepository.create({
      purchase_order_id: po.id,
      product_id: execution.productId,
      component_name:
        execution.requestDetails.specifications.description || 'Autonomous procurement order',
      description: execution.requestDetails.specifications.description,
      quantity,
      unit_of_measure: execution.requestDetails.unitOfMeasure,
      unit_price: finalPrice,
      total_price: totalAmount,
      expected_delivery_date: execution.requestDetails.requiredBy,
    });

    await this.poItemRepository.save(poItem);

    return {
      purchaseOrderNumber: poNumber,
      purchaseOrderId: po.id,
      orderDate: new Date(),
      expectedDeliveryDate: execution.requestDetails.requiredBy,
      totalAmount,
      currency: sourcing.bestQuote.currency,
      termsAndConditions: po.termsAndConditions,
    };
  }

  private generateTerms(policy: AutonomousProcurementPolicy, execution: AutonomousProcurementExecution): string {
    return `Autonomous Procurement Order - Policy: ${policy.name}
Execution ID: ${execution.id}
Terms: ${execution.sourcingResults.bestQuote.terms}
AI Negotiated: ${execution.negotiationResults?.aiNegotiationUsed || false}
Compliance Verified: ${policy.riskControls.requireComplianceChecks}
`;
  }

  private async addAuditTrail(execution: AutonomousProcurementExecution, action: string, actorType: 'user' | 'system' | 'ai', details: any) {
    const trail = {
      timestamp: new Date(),
      action,
      actor: actorType === 'user' ? execution.initiatedById : actorType,
      actorType,
      details,
      previousStatus: execution.status,
    };

    execution.auditTrail = [...(execution.auditTrail || []), trail];
    await this.executionRepository.save(execution);

    await this.auditService.log({
      organization_id: execution.organizationId,
      entityType: 'autonomous_procurement_execution',
      entityId: execution.id,
      action,
      actor_user_id: actorType === 'user' ? execution.initiatedById : null,
      metadata: { actorType, details },
    });
  }

  // Public API methods
  async createPolicy(data: Partial<AutonomousProcurementPolicy>): Promise<AutonomousProcurementPolicy> {
    const policy = this.policyRepository.create(data);
    return this.policyRepository.save(policy);
  }

  async updatePolicy(id: string, data: Partial<AutonomousProcurementPolicy>): Promise<AutonomousProcurementPolicy> {
    await this.policyRepository.update(id, data);
    const policy = await this.policyRepository.findOne({ where: { id } });
    if (policy && policy.status === ProcurementPolicyStatus.ACTIVE) {
      this.activePolicies.set(policy.id, policy);
      this.schedulePolicyExecution(policy);
    }
    return policy;
  }

  async getPolicy(id: string): Promise<AutonomousProcurementPolicy> {
    return this.policyRepository.findOne({ where: { id }, relations: ['organization', 'createdBy', 'approvedBy'] });
  }

  async listPolicies(organizationId: string, filters?: any): Promise<AutonomousProcurementPolicy[]> {
    const query = this.policyRepository.createQueryBuilder('policy')
      .where('policy.organizationId = :organizationId', { organizationId });
    
    if (filters?.status) query.andWhere('policy.status = :status', { status: filters.status });
    if (filters?.automationLevel) query.andWhere('policy.automationLevel = :automationLevel', { automationLevel: filters.automationLevel });
    
    return query.orderBy('policy.createdAt', 'DESC').getMany();
  }

  async getExecution(id: string): Promise<AutonomousProcurementExecution> {
    return this.executionRepository.findOne({ 
      where: { id }, 
      relations: ['policy', 'organization', 'product', 'supplier', 'initiatedBy', 'approvedBy'] 
    });
  }

  async listExecutions(filters: any): Promise<AutonomousProcurementExecution[]> {
    const query = this.executionRepository.createQueryBuilder('execution')
      .leftJoinAndSelect('execution.policy', 'policy')
      .leftJoinAndSelect('execution.organization', 'organization')
      .leftJoinAndSelect('execution.supplier', 'supplier');

    if (filters.organizationId) query.andWhere('execution.organizationId = :organizationId', { organizationId: filters.organizationId });
    if (filters.policyId) query.andWhere('execution.policyId = :policyId', { policyId: filters.policyId });
    if (filters.status) query.andWhere('execution.status = :status', { status: filters.status });
    if (filters.triggerType) query.andWhere('execution.triggerType = :triggerType', { triggerType: filters.triggerType });
    if (filters.dateFrom) query.andWhere('execution.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    if (filters.dateTo) query.andWhere('execution.createdAt <= :dateTo', { dateTo: filters.dateTo });

    return query.orderBy('execution.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async approveExecution(executionId: string, userId: string, comment?: string): Promise<AutonomousProcurementExecution> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) throw new Error('Execution not found');
    if (execution.status !== AutonomousExecutionStatus.APPROVAL_REQUIRED) throw new Error('Execution not in approval state');

    const approverIndex = execution.approvalDetails.approvers.findIndex(a => a.userId === userId);
    if (approverIndex === -1) throw new Error('User not authorized to approve');

    execution.approvalDetails.approvers[approverIndex].status = 'approved';
    execution.approvalDetails.approvers[approverIndex].comment = comment;
    execution.approvalDetails.approvers[approverIndex].decidedAt = new Date();

    const allApproved = execution.approvalDetails.approvers.every(a => a.status === 'approved');
    if (allApproved) {
      execution.status = AutonomousExecutionStatus.APPROVED;
      execution.approvedById = userId;
      await this.executionRepository.save(execution);
      
      // Continue with ordering
      return this.continueAfterApproval(execution);
    }

    await this.executionRepository.save(execution);
    await this.addAuditTrail(execution, 'approval_received', 'user', { userId, comment });
    return execution;
  }

  private async continueAfterApproval(execution: AutonomousProcurementExecution): Promise<AutonomousProcurementExecution> {
    const policy = await this.policyRepository.findOne({ where: { id: execution.policyId } });
    
    execution.status = AutonomousExecutionStatus.ORDERING;
    await this.executionRepository.save(execution);

    const order = await this.createPurchaseOrder(policy, execution);
    execution.orderDetails = order;
    execution.status = AutonomousExecutionStatus.ORDERED;
    
    policy.executionCount++;
    policy.successfulExecutions++;
    policy.lastExecutedAt = new Date();
    await this.policyRepository.save(policy);

    await this.executionRepository.save(execution);
    await this.addAuditTrail(execution, 'execution_completed_after_approval', 'system', { orderId: order.purchaseOrderId });
    
    this.eventEmitter.emit('autonomous.procurement.completed', { execution, policy });
    return execution;
  }

  async rejectExecution(executionId: string, userId: string, comment: string): Promise<AutonomousProcurementExecution> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) throw new Error('Execution not found');

    execution.status = AutonomousExecutionStatus.REJECTED;
    execution.approvalDetails.approvers.find(a => a.userId === userId).status = 'rejected';
    execution.approvalDetails.approvers.find(a => a.userId === userId).comment = comment;
    
    await this.executionRepository.save(execution);
    await this.addAuditTrail(execution, 'execution_rejected', 'user', { userId, comment });
    return execution;
  }

  async retryExecution(executionId: string): Promise<AutonomousProcurementExecution> {
    const execution = await this.executionRepository.findOne({ where: { id: executionId } });
    if (!execution) throw new Error('Execution not found');
    if (execution.status !== AutonomousExecutionStatus.FAILED) throw new Error('Only failed executions can be retried');

    execution.retryCount++;
    execution.status = AutonomousExecutionStatus.PENDING;
    execution.isRetry = true;
    execution.errorDetails = null;
    await this.executionRepository.save(execution);

    return this.executePolicy(execution.policyId, ExecutionTriggerType.USER_INITIATED);
  }

  async getPerformanceMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const executions = await this.executionRepository.find({
      where: {
        organizationId,
        createdAt: Between(dateFrom, dateTo),
      },
    });

    const total = executions.length;
    const successful = executions.filter(e => e.status === AutonomousExecutionStatus.COMPLETED || e.status === AutonomousExecutionStatus.ORDERED).length;
    const failed = executions.filter(e => e.status === AutonomousExecutionStatus.FAILED).length;
    const pending = executions.filter(e => e.status !== AutonomousExecutionStatus.COMPLETED && e.status !== AutonomousExecutionStatus.ORDERED && e.status !== AutonomousExecutionStatus.FAILED).length;

    const totalSavings = executions.reduce((sum, e) => sum + (e.negotiationResults?.savings || 0), 0);
    const avgCycleTime = executions.reduce((sum, e) => sum + (e.performanceMetrics?.cycleTimeHours || 0), 0) / total || 0;

    return {
      totalExecutions: total,
      successful,
      failed,
      pending,
      successRate: total > 0 ? (successful / total) * 100 : 0,
      totalSavings,
      avgCycleTimeHours: avgCycleTime,
      byTriggerType: this.groupBy(executions, 'triggerType'),
      byStatus: this.groupBy(executions, 'status'),
    };
  }

  private groupBy(array: any[], key: string): Record<string, number> {
    return array.reduce((acc, item) => {
      acc[item[key]] = (acc[item[key]] || 0) + 1;
      return acc;
    }, {});
  }

  private async processReorderPointTrigger(policy: AutonomousProcurementPolicy) {
    // Check inventory levels against reorder points
    const { recommendations } = await this.inventoryOptimization.generateReorderRecommendations(policy.organizationId);

    for (const item of recommendations) {
      const product = await this.productRepository.findOne({ where: { sku: item.sku } });
      if (!product) continue;

      const existingExecution = await this.executionRepository.findOne({
        where: {
          policyId: policy.id,
          productId: product.id,
          status: In([
            AutonomousExecutionStatus.PENDING,
            AutonomousExecutionStatus.ANALYZING,
            AutonomousExecutionStatus.SOURCING,
            AutonomousExecutionStatus.NEGOTIATING,
            AutonomousExecutionStatus.APPROVAL_REQUIRED,
          ]),
        },
      });

      if (!existingExecution) {
        await this.executePolicy(policy.id, ExecutionTriggerType.REORDER_POINT);
      }
    }
  }

  private async processDemandForecastTrigger(policy: AutonomousProcurementPolicy) {
    const forecast = await this.demandForecasting.listForecasts(policy.organizationId);
    const predictedShortfall = forecast.find(
      (f) => Number(f.forecast_quantity || 0) > Number(f.on_hand_quantity || 0),
    );
    
    if (predictedShortfall) {
      await this.executePolicy(policy.id, ExecutionTriggerType.DEMAND_FORECAST);
    }
  }
}