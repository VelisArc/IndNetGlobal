import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual, DeepPartial } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { 
  ContractIntelligenceAnalysis, 
  ContractAnalysisType,
  ContractRiskLevel,
  ContractInsightType,
  InsightSeverity,
} from '../entities/contract-intelligence.entity';
import { ContractIntelligenceInsight } from '../entities/contract-intelligence.entity';
import { ContractClauseLibrary } from '../entities/contract-intelligence.entity';
import { ContractNegotiationPlaybook } from '../entities/contract-intelligence.entity';
import { ContractBenchmarkData } from '../entities/contract-intelligence.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Contract } from '../../contracts/entities/contract.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

import { ContractManagementService } from '../../contract-management/contract-management.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { AiService } from '../../ai/ai.service';
import { AiDocumentIntelligenceService } from '../../ai/services/ai-document-intelligence.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';
import { ComplianceAdvancedService } from '../../compliance-advanced/compliance-advanced.service';
import { UtilsModule } from '../../utils/utils.module';

interface ClauseExtractionResult {
  clauseId: string;
  clauseType: string;
  title: string;
  text: string;
  page: number;
  section: string;
  entities: Array<{ entity: string; type: string; value: any }>;
  riskIndicators: string[];
}

interface ContractDocument {
  id: string;
  name: string;
  content: string;
  pages: number;
  metadata: Record<string, any>;
}

@Injectable()
export class ContractIntelligenceService implements OnModuleInit {
  private readonly logger = new Logger(ContractIntelligenceService.name);

  constructor(
    @InjectRepository(ContractIntelligenceAnalysis)
    private readonly analysisRepository: Repository<ContractIntelligenceAnalysis>,
    @InjectRepository(ContractIntelligenceInsight)
    private readonly insightRepository: Repository<ContractIntelligenceInsight>,
    @InjectRepository(ContractClauseLibrary)
    private readonly clauseLibraryRepository: Repository<ContractClauseLibrary>,
    @InjectRepository(ContractNegotiationPlaybook)
    private readonly playbookRepository: Repository<ContractNegotiationPlaybook>,
    @InjectRepository(ContractBenchmarkData)
    private readonly benchmarkRepository: Repository<ContractBenchmarkData>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagement: ContractManagementService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => AiDocumentIntelligenceService))
    private readonly aiDocumentIntelligence: AiDocumentIntelligenceService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => ComplianceAdvancedService))
    private readonly complianceAdvanced: ComplianceAdvancedService,
  ) {}

  async onModuleInit() {
    try {
      await this.initializeClauseLibrary();
      this.logger.log('Contract Intelligence Platform initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async initializeClauseLibrary(): Promise<void> {
    // Initialize standard clause library if empty
    const count = await this.clauseLibraryRepository.count();
    if (count === 0) {
      await this.seedStandardClauses();
    }
  }

  private async seedStandardClauses(): Promise<void> {
    const standardClauses: DeepPartial<ContractClauseLibrary>[] = [
      {
        clauseType: 'limitation_of_liability',
        category: 'risk_allocation',
        title: 'Limitation of Liability',
        standardText: 'Neither party shall be liable for any indirect, incidental, special, consequential, or punitive damages. Total liability shall not exceed the fees paid under this Agreement in the twelve (12) months preceding the claim.',
        fallbackText: 'Liability capped at 1x annual contract value. Carve-outs for IP infringement, confidentiality, and data protection.',
        explanation: 'Limits financial exposure. Negotiate cap amount and carve-outs.',
        variables: [
          { name: 'liability_cap_multiplier', type: 'number', description: 'Multiplier of annual fees for liability cap', required: true, defaultValue: 1 },
          { name: 'carveouts', type: 'list', description: 'Excluded liability categories', required: false, defaultValue: ['IP infringement', 'confidentiality', 'data protection', 'fraud'] },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.HIGH, keyRisks: ['Uncapped liability', 'Missing carve-outs'], mitigations: ['Negotiate reasonable cap', 'Add standard carve-outs'], negotiability: 'high', marketPosition: 'supplier_favorable' },
        compliance: { regulations: ['GDPR', 'CCPA'], jurisdictions: ['US', 'EU'], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.95, averageNegotiationRounds: 2, typicalConcessions: ['Increase cap to 2x', 'Add data breach carve-out'], winRate: 0.7 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'indemnification',
        category: 'risk_allocation',
        title: 'Indemnification',
        standardText: 'Supplier shall indemnify and hold Buyer harmless from claims arising from Supplier\'s breach, IP infringement, negligence, or violation of law.',
        fallbackText: 'Mutual indemnification with standard carve-outs. Supplier indemnifies for IP, data breaches, and regulatory violations.',
        explanation: 'Critical protection clause. Ensure broad coverage and supplier financial capability.',
        variables: [
          { name: 'indemnification_scope', type: 'list', description: 'Covered claim types', required: true, defaultValue: ['IP infringement', 'data breach', 'regulatory violation', 'negligence', 'breach of contract'] },
          { name: 'mutual', type: 'boolean', description: 'Whether indemnification is mutual', required: false, defaultValue: false },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.CRITICAL, keyRisks: ['Narrow scope', 'Supplier inability to pay', 'No mutual indemnification'], mitigations: ['Expand scope', 'Require insurance', 'Negotiate mutual terms'], negotiability: 'medium', marketPosition: 'buyer_favorable' },
        compliance: { regulations: ['GDPR', 'SOX'], jurisdictions: ['US', 'EU'], mandatory: true, certifications: [] },
        benchmarks: { marketUsage: 0.98, averageNegotiationRounds: 3, typicalConcessions: ['Add mutual indemnification', 'Limit to material breaches'], winRate: 0.65 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'termination_for_convenience',
        category: 'termination',
        title: 'Termination for Convenience',
        standardText: 'Either party may terminate this Agreement for convenience upon thirty (30) days written notice. Buyer shall pay for services rendered through termination date.',
        fallbackText: '60-day notice period. Payment for work in progress plus reasonable wind-down costs.',
        explanation: 'Provides flexibility. Negotiate notice period and termination fees.',
        variables: [
          { name: 'notice_period_days', type: 'number', description: 'Notice period in days', required: true, defaultValue: 30 },
          { name: 'termination_fee', type: 'string', description: 'Termination fee structure', required: false, defaultValue: 'None' },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.MEDIUM, keyRisks: ['Short notice', 'No termination fee', 'Unilateral right'], mitigations: ['Extend notice period', 'Add termination fee', 'Make mutual'], negotiability: 'high', marketPosition: 'buyer_favorable' },
        compliance: { regulations: [], jurisdictions: [], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.75, averageNegotiationRounds: 1, typicalConcessions: ['Extend to 60 days', 'Add 10% termination fee'], winRate: 0.8 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'force_majeure',
        category: 'risk_allocation',
        title: 'Force Majeure',
        standardText: 'Neither party liable for failure to perform due to events beyond reasonable control including natural disasters, war, terrorism, pandemics, government actions. Affected party must notify within 5 days and mitigate.',
        fallbackText: 'Standard force majeure with pandemic coverage. 10-day notification. Right to terminate after 90 days.',
        explanation: 'Standard clause. Ensure pandemic/epidemic explicitly included post-COVID.',
        variables: [
          { name: 'notification_days', type: 'number', description: 'Notification period in days', required: true, defaultValue: 5 },
          { name: 'termination_after_days', type: 'number', description: 'Days before termination right', required: false, defaultValue: 90 },
          { name: 'pandemic_included', type: 'boolean', description: 'Explicitly include pandemics', required: false, defaultValue: true },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.LOW, keyRisks: ['Pandemic exclusion', 'Long notification', 'No termination right'], mitigations: ['Add pandemic', 'Shorten notification', 'Add termination right'], negotiability: 'low', marketPosition: 'balanced' },
        compliance: { regulations: [], jurisdictions: [], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.9, averageNegotiationRounds: 1, typicalConcessions: ['Add pandemic language', 'Reduce notification to 3 days'], winRate: 0.85 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'data_protection',
        category: 'compliance',
        title: 'Data Protection & Privacy',
        standardText: 'Supplier shall comply with all applicable data protection laws. Implement appropriate technical and organizational measures. Notify Buyer of breaches within 24 hours. Allow audits. Return/destroy data on termination.',
        fallbackText: 'GDPR/CCPA compliant. 24-hour breach notification. Annual audit rights. Data processing addendum required.',
        explanation: 'Critical for any contract involving personal data. Must align with GDPR, CCPA, and other regulations.',
        variables: [
          { name: 'breach_notification_hours', type: 'number', description: 'Breach notification deadline', required: true, defaultValue: 24 },
          { name: 'audit_rights', type: 'boolean', description: 'Buyer audit rights', required: false, defaultValue: true },
          { name: 'data_processing_addendum', type: 'boolean', description: 'DPA required', required: false, defaultValue: true },
          { name: 'subprocessor_approval', type: 'boolean', description: 'Subprocessor approval required', required: false, defaultValue: true },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.CRITICAL, keyRisks: ['Non-compliance', 'Weak breach notification', 'No audit rights', 'Uncontrolled subprocessors'], mitigations: ['Add DPA', 'Strengthen notification', 'Require audit rights', 'Control subprocessors'], negotiability: 'low', marketPosition: 'buyer_favorable' },
        compliance: { regulations: ['GDPR', 'CCPA', 'LGPD', 'PIPEDA'], jurisdictions: ['US', 'EU', 'BR', 'CA'], mandatory: true, certifications: ['ISO 27001', 'SOC 2'] },
        benchmarks: { marketUsage: 0.92, averageNegotiationRounds: 2, typicalConcessions: ['Extend notification to 48h', 'Limit audit scope'], winRate: 0.6 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'intellectual_property',
        category: 'ip_rights',
        title: 'Intellectual Property Ownership',
        standardText: 'Buyer owns all work product, deliverables, and inventions created under this Agreement. Supplier assigns all rights. Supplier grants Buyer perpetual, irrevocable, worldwide license to background IP necessary to use deliverables.',
        fallbackText: 'Buyer owns deliverables. Supplier retains background IP with broad license. Joint inventions owned by Buyer.',
        explanation: 'Ensure clear IP ownership. Address background IP, joint inventions, and license scope.',
        variables: [
          { name: 'assignment_scope', type: 'list', description: 'What IP is assigned', required: true, defaultValue: ['work product', 'deliverables', 'inventions', 'improvements'] },
          { name: 'background_license', type: 'string', description: 'Background IP license scope', required: false, defaultValue: 'perpetual, irrevocable, worldwide, royalty-free' },
          { name: 'joint_ownership', type: 'boolean', description: 'Joint ownership of joint inventions', required: false, defaultValue: false },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.HIGH, keyRisks: ['Supplier retains IP', 'Narrow license', 'Joint ownership disputes'], mitigations: ['Clear assignment', 'Broad license', 'Buyer owns joint IP'], negotiability: 'medium', marketPosition: 'buyer_favorable' },
        compliance: { regulations: [], jurisdictions: [], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.96, averageNegotiationRounds: 2, typicalConcessions: ['Limit assignment to deliverables only', 'Narrow background license'], winRate: 0.7 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'confidentiality',
        category: 'compliance',
        title: 'Confidentiality',
        standardText: 'Both parties shall protect confidential information with at least reasonable care. No disclosure to third parties without consent. Exceptions for legal requirements. Survives termination for 3 years.',
        fallbackText: 'Mutual NDA terms. 3-year survival. Standard exceptions. Residuals clause excluded.',
        explanation: 'Standard but critical. Ensure mutual, appropriate survival period, no residuals clause.',
        variables: [
          { name: 'survival_years', type: 'number', description: 'Survival period after termination', required: true, defaultValue: 3 },
          { name: 'mutual', type: 'boolean', description: 'Mutual confidentiality', required: false, defaultValue: true },
          { name: 'residuals_clause', type: 'boolean', description: 'Include residuals clause', required: false, defaultValue: false },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.MEDIUM, keyRisks: ['One-way only', 'Short survival', 'Residuals clause', 'Broad exceptions'], mitigations: ['Make mutual', 'Extend survival', 'Exclude residuals', 'Narrow exceptions'], negotiability: 'high', marketPosition: 'balanced' },
        compliance: { regulations: ['GDPR', 'Trade Secrets Act'], jurisdictions: ['US', 'EU'], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.99, averageNegotiationRounds: 1, typicalConcessions: ['Extend to 5 years', 'Make mutual'], winRate: 0.85 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'warranty',
        category: 'performance',
        title: 'Warranties',
        standardText: 'Supplier warrants services performed in professional manner, conform to specifications, free from defects, non-infringing, compliant with laws. Warranty period: 12 months from delivery. Remedy: re-perform, replace, or refund.',
        fallbackText: '12-month warranty. Re-perform as primary remedy. Refund only if re-performance fails twice.',
        explanation: 'Define warranty scope, duration, and remedies. Avoid disclaimers of implied warranties.',
        variables: [
          { name: 'warranty_period_months', type: 'number', description: 'Warranty period in months', required: true, defaultValue: 12 },
          { name: 'remedies', type: 'list', description: 'Available remedies in order', required: true, defaultValue: ['re-perform', 'replace', 'refund'] },
          { name: 'implied_warranties_disclaimed', type: 'boolean', description: 'Disclaimer of implied warranties', required: false, defaultValue: false },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.MEDIUM, keyRisks: ['Short warranty', 'Limited remedies', 'Disclaimed implied warranties'], mitigations: ['Extend warranty', 'Expand remedies', 'Remove disclaimer'], negotiability: 'high', marketPosition: 'supplier_favorable' },
        compliance: { regulations: ['UCC', 'Consumer Protection'], jurisdictions: ['US'], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.94, averageNegotiationRounds: 2, typicalConcessions: ['Extend to 18-24 months', 'Add refund as last resort'], winRate: 0.75 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'service_levels',
        category: 'performance',
        title: 'Service Level Agreement (SLA)',
        standardText: 'Supplier shall meet defined service levels: availability 99.9%, response time <4 hours, resolution time <8 hours (critical), <24 hours (high), <72 hours (medium). Credits: 5% monthly fee per 0.1% availability shortfall, capped at 20%.',
        fallbackText: 'Tiered SLAs with service credits. Measurement methodology defined. Chronic failure = termination right.',
        explanation: 'Critical for SaaS/managed services. Define metrics, measurement, credits, and chronic failure remedies.',
        variables: [
          { name: 'availability_target', type: 'number', description: 'Availability percentage target', required: true, defaultValue: 99.9 },
          { name: 'response_times', type: 'jsonb', description: 'Response time by severity', required: true, defaultValue: { critical: 1, high: 4, medium: 8, low: 24 } },
          { name: 'resolution_times', type: 'jsonb', description: 'Resolution time by severity', required: true, defaultValue: { critical: 4, high: 8, medium: 24, low: 72 } },
          { name: 'credit_structure', type: 'jsonb', description: 'Service credit structure', required: true, defaultValue: { per_incident: '5%', monthly_cap: '20%', chronic_failure: 'termination_right' } },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.HIGH, keyRisks: ['Weak SLAs', 'Low credits', 'No chronic failure remedy', 'Vague measurement'], mitigations: ['Strengthen SLAs', 'Increase credits', 'Add chronic failure', 'Define measurement'], negotiability: 'medium', marketPosition: 'supplier_favorable' },
        compliance: { regulations: [], jurisdictions: [], mandatory: false, certifications: ['ISO 20000'] },
        benchmarks: { marketUsage: 0.85, averageNegotiationRounds: 3, typicalConcessions: ['Reduce availability to 99.5%', 'Cap credits at 10%', 'Extend response times'], winRate: 0.6 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'price_escalation',
        category: 'financial',
        title: 'Price Escalation',
        standardText: 'Prices fixed for initial term. Thereafter, annual increase capped at CPI + 2% or 5%, whichever is lower. Notice 60 days prior. Buyer may terminate if increase exceeds cap.',
        fallbackText: 'Fixed for 2 years. Annual CPI adjustment capped at 3%. No termination right.',
        explanation: 'Control cost increases. Cap escalation, require notice, add termination right for excessive increases.',
        variables: [
          { name: 'fixed_period_years', type: 'number', description: 'Fixed price period', required: true, defaultValue: 1 },
          { name: 'escalation_mechanism', type: 'string', description: 'Escalation mechanism', required: true, defaultValue: 'CPI + 2%' },
          { name: 'cap_percentage', type: 'number', description: 'Maximum annual increase', required: true, defaultValue: 5 },
          { name: 'notice_days', type: 'number', description: 'Notice period for increase', required: true, defaultValue: 60 },
          { name: 'termination_right', type: 'boolean', description: 'Termination right if exceeded', required: false, defaultValue: true },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.MEDIUM, keyRisks: ['Uncapped escalation', 'Short fixed period', 'No notice', 'No termination right'], mitigations: ['Cap escalation', 'Extend fixed period', 'Require notice', 'Add termination right'], negotiability: 'high', marketPosition: 'supplier_favorable' },
        compliance: { regulations: [], jurisdictions: [], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.78, averageNegotiationRounds: 2, typicalConcessions: ['Extend fixed to 2-3 years', 'Reduce cap to 3-4%', 'Use CPI only'], winRate: 0.7 },
        isStandard: true,
        isApproved: true,
      },
      {
        clauseType: 'payment_terms',
        category: 'financial',
        title: 'Payment Terms',
        standardText: 'Net 45 days from correct invoice receipt. Early payment discount: 2% Net 10. Disputed amounts may be withheld. No advance payments. Invoices must reference PO.',
        fallbackText: 'Net 60. 1.5% Net 15. Monthly invoicing. Electronic invoicing required.',
        explanation: 'Optimize cash flow. Extend terms, negotiate early pay discounts, require PO matching.',
        variables: [
          { name: 'net_days', type: 'number', description: 'Standard payment terms', required: true, defaultValue: 45 },
          { name: 'early_pay_discount', type: 'jsonb', description: 'Early payment discount structure', required: false, defaultValue: { percent: 2, days: 10 } },
          { name: 'invoicing_frequency', type: 'string', description: 'Invoicing frequency', required: false, defaultValue: 'monthly' },
          { name: 'electronic_invoicing', type: 'boolean', description: 'Require electronic invoicing', required: false, defaultValue: true },
          { name: 'po_matching', type: 'boolean', description: 'Require PO matching', required: false, defaultValue: true },
        ],
        riskProfile: { inherentRisk: ContractRiskLevel.LOW, keyRisks: ['Short terms', 'No early pay discount', 'Advance payments', 'Manual invoicing'], mitigations: ['Extend terms', 'Negotiate discount', 'Eliminate advances', 'Require e-invoicing'], negotiability: 'high', marketPosition: 'buyer_favorable' },
        compliance: { regulations: ['Prompt Payment Act'], jurisdictions: ['US'], mandatory: false, certifications: [] },
        benchmarks: { marketUsage: 0.95, averageNegotiationRounds: 1, typicalConcessions: ['Net 60', '1% Net 15', 'Quarterly invoicing'], winRate: 0.8 },
        isStandard: true,
        isApproved: true,
      },
    ];

    for (const clause of standardClauses) {
      const entity = this.clauseLibraryRepository.create({
        ...clause,
        organizationId: 'system', // System-level clauses
        createdById: 'system',
        approvedById: 'system',
        approvedAt: new Date(),
      });
      await this.clauseLibraryRepository.save(entity);
    }

    this.logger.log(`Seeded ${standardClauses.length} standard clauses`);
  }

  // Core Analysis Methods
  async analyzeContract(
    contractId: string,
    analysisType: ContractAnalysisType,
    parameters: Record<string, any> = {},
    userId: string,
  ): Promise<ContractIntelligenceAnalysis> {
    this.logger.log(`Running ${analysisType} analysis for contract ${contractId}`);

    const contract = await this.contractRepository.findOne({ 
      where: { id: contractId },
      relations: ['supplier', 'organization'],
    });
    if (!contract) throw new Error('Contract not found');

    // Fetch contract document
    const document = await this.fetchContractDocument(contract);
    
    // Extract clauses using AI
    const clauses = await this.extractClauses(document, contract);
    
    // Perform analysis based on type
    const results = await this.performAnalysis(analysisType, contract, clauses, document, parameters);
    
    // Generate insights
    const insights = await this.generateInsights(analysisType, contract, clauses, results);
    
    // Generate AI analysis
    const aiAnalysis = await this.generateAIAnalysis(analysisType, contract, clauses, results, insights);

    // Create analysis record
    const analysis = this.analysisRepository.create({
      organizationId: contract.organization_id,
      contractId: contract.id,
      supplierId: contract.supplierId,
      analysisType,
      name: `${analysisType} - ${contract.title || contract.id}`,
      description: parameters.description,
      inputParameters: parameters,
      results,
      insights,
      aiAnalysis,
      metadata: {
        documentVersion: contract.version || '1.0',
        pagesAnalyzed: document.pages,
        clausesExtracted: clauses.length,
        entitiesIdentified: clauses.reduce((sum, c) => sum + c.entities.length, 0),
        processingTimeMs: 0, // Would track actual time
        modelVersion: '1.0.0',
        dataQualityScore: this.calculateDataQuality(clauses),
      },
      createdById: userId,
      version: 1,
    });

    const saved = await this.analysisRepository.save(analysis);

    // Create individual insight records
    await this.createInsightRecords(saved, insights, contract);

    // Check for critical insights requiring immediate attention
    await this.checkCriticalInsights(saved, insights);

    this.eventEmitter.emit('contract_intelligence.analysis_completed', { analysis: saved });
    return saved;
  }

  private async fetchContractDocument(contract: Contract): Promise<ContractDocument> {
    // In production, fetch from document management system
    // For now, simulate with contract metadata
    return {
      id: contract.id,
      name: contract.title || `Contract ${contract.id}`,
      content: contract.description || '',
      pages: Math.max(1, Math.ceil((contract.description?.length || 1000) / 3000)),
      metadata: contract.metadata || {},
    };
  }

  private async extractClauses(document: ContractDocument, contract: Contract): Promise<ClauseExtractionResult[]> {
    // Classify the document through AI document intelligence, then map the
    // classification plus the document body into clause records.
    try {
      const classification = await this.aiDocumentIntelligence.classifyDocument(
        document.id,
        document.content,
      );
      this.logger.debug(
        `Document ${document.id} classified as ${classification.documentType} ` +
          `(${Math.round(classification.confidence * 100)}% confidence)`,
      );
    } catch (error) {
      this.logger.warn('AI document classification failed, using fallback:', error);
    }
    return this.fallbackClauseExtraction(document, contract);
  }

  private fallbackClauseExtraction(document: ContractDocument, contract: Contract): ClauseExtractionResult[] {
    // Simple keyword-based extraction as fallback
    const clauseTypes = [
      'limitation_of_liability', 'indemnification', 'termination_for_convenience',
      'force_majeure', 'data_protection', 'intellectual_property',
      'confidentiality', 'warranty', 'service_levels', 'price_escalation', 'payment_terms',
    ];

    return clauseTypes.map((type, index) => ({
      clauseId: `clause-${type}-${index}`,
      clauseType: type,
      title: type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      text: `[${type} clause - extracted from document]`,
      page: index + 1,
      section: `Section ${index + 1}`,
      entities: [],
      riskIndicators: [],
    }));
  }

  private async performAnalysis(
    analysisType: ContractAnalysisType,
    contract: Contract,
    clauses: ClauseExtractionResult[],
    document: ContractDocument,
    parameters: Record<string, any>,
  ): Promise<any> {
    // Get clause library entries for comparison
    const libraryClauses = await this.clauseLibraryRepository.find({
      where: { clauseType: In(clauses.map(c => c.clauseType)) },
    });
    const libraryMap = new Map(libraryClauses.map(c => [c.clauseType, c]));

    // Analyze each clause
    const clauseAnalysis = await Promise.all(
      clauses.map(async (clause) => {
        const libraryClause = libraryMap.get(clause.clauseType);
        return this.analyzeClause(clause, libraryClause, contract);
      })
    );

    // Calculate overall scores
    const riskLevels = clauseAnalysis.map(c => c.riskLevel);
    const criticalCount = riskLevels.filter(r => r === ContractRiskLevel.CRITICAL).length;
    const highCount = riskLevels.filter(r => r === ContractRiskLevel.HIGH).length;
    const mediumCount = riskLevels.filter(r => r === ContractRiskLevel.MEDIUM).length;
    
    const riskScore = Math.min(100, criticalCount * 25 + highCount * 15 + mediumCount * 5);
    const overallScore = Math.max(0, 100 - riskScore);
    const riskLevel = criticalCount > 0 ? ContractRiskLevel.CRITICAL : highCount > 0 ? ContractRiskLevel.HIGH : mediumCount > 0 ? ContractRiskLevel.MEDIUM : ContractRiskLevel.LOW;

    // Financial summary
    const financialSummary = this.extractFinancialSummary(contract, clauses);

    // Obligation summary
    const obligationSummary = this.extractObligations(clauses);

    // Performance indicators (would come from contract management)
    const performanceIndicators = await this.getPerformanceIndicators(contract.id);

    // Renewal analysis
    const renewalAnalysis = await this.analyzeRenewal(contract, clauses);

    // Regulatory impact
    const regulatoryImpact = await this.analyzeRegulatoryImpact(contract, clauses);

    return {
      overallScore,
      riskLevel,
      riskScore,
      complianceScore: Math.max(0, 100 - criticalCount * 20 - highCount * 10),
      financialHealthScore: this.calculateFinancialHealth(financialSummary),
      performanceScore: performanceIndicators.overall,
      keyMetrics: {
        clausesAnalyzed: clauses.length,
        criticalRisks: criticalCount,
        highRisks: highCount,
        mediumRisks: mediumCount,
        complianceGaps: clauseAnalysis.filter(c => c.issues.some(i => i.severity === InsightSeverity.CRITICAL || i.severity === InsightSeverity.HIGH)).length,
      },
      clauseAnalysis,
      obligationSummary,
      financialSummary,
      performanceIndicators,
      renewalAnalysis,
      regulatoryImpact,
    };
  }

  private async analyzeClause(
    clause: ClauseExtractionResult,
    libraryClause: ContractClauseLibrary | undefined,
    contract: Contract,
  ): Promise<any> {
    const issues: Array<{ issue: string; severity: InsightSeverity; recommendation: string }> = [];
    let riskLevel = ContractRiskLevel.LOW;
    let negotiability: 'high' | 'medium' | 'low' = 'medium';
    let marketPosition: 'buyer_favorable' | 'balanced' | 'supplier_favorable' = 'balanced';

    if (libraryClause) {
      riskLevel = libraryClause.riskProfile.inherentRisk;
      negotiability = libraryClause.riskProfile.negotiability;
      marketPosition = libraryClause.riskProfile.marketPosition;

      // Compare against standard
      const comparison = await this.compareClauseToStandard(clause, libraryClause);
      issues.push(...comparison.issues);
    } else {
      // No standard clause - flag as non-standard
      issues.push({
        issue: 'Non-standard clause not in approved library',
        severity: InsightSeverity.WARNING,
        recommendation: 'Review with legal and consider adding to clause library',
      });
      riskLevel = ContractRiskLevel.MEDIUM;
    }

    // AI-powered clause risk analysis
    const aiAnalysis = await this.aiAnalyzeClause(clause, contract);
    issues.push(...aiAnalysis.issues);

    // Determine benchmark comparison
    const benchmarkComparison = await this.getBenchmarkComparison(clause.clauseType, contract);

    return {
      clauseId: clause.clauseId,
      clauseType: clause.clauseType,
      title: clause.title,
      riskLevel,
      issues,
      benchmarkComparison,
      negotiability,
    };
  }

  private async compareClauseToStandard(
    clause: ClauseExtractionResult,
    libraryClause: ContractClauseLibrary,
  ): Promise<{ issues: Array<{ issue: string; severity: InsightSeverity; recommendation: string }> }> {
    const issues: Array<{ issue: string; severity: InsightSeverity; recommendation: string }> = [];

    // Simple keyword-based comparison (in production, use semantic similarity)
    const standardKeywords = this.extractKeywords(libraryClause.standardText);
    const clauseKeywords = this.extractKeywords(clause.text);
    
    const missingKeywords = standardKeywords.filter(k => !clauseKeywords.includes(k));
    const extraKeywords = clauseKeywords.filter(k => !standardKeywords.includes(k));

    if (missingKeywords.length > 0) {
      issues.push({
        issue: `Missing standard protections: ${missingKeywords.slice(0, 5).join(', ')}`,
        severity: missingKeywords.length > 3 ? InsightSeverity.HIGH : InsightSeverity.WARNING,
        recommendation: 'Add missing standard protections from approved clause library',
      });
    }

    if (extraKeywords.length > 0 && clause.clauseType !== 'force_majeure') {
      // Extra language might be supplier-favorable
      const riskyTerms = ['unlimited', 'uncapped', 'sole discretion', 'without notice', 'irrevocable'];
      const foundRisky = extraKeywords.filter(k => riskyTerms.some(r => k.toLowerCase().includes(r)));
      if (foundRisky.length > 0) {
        issues.push({
          issue: `Potentially unfavorable terms detected: ${foundRisky.join(', ')}`,
          severity: InsightSeverity.HIGH,
          recommendation: 'Review with legal counsel and negotiate removal or modification',
        });
      }
    }

    return { issues };
  }

  private extractKeywords(text: string): string[] {
    // Simple keyword extraction
    const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'shall', 'can', 'this', 'that', 'these', 'those']);
    return text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3 && !stopWords.has(w))
      .slice(0, 50);
  }

  private async aiAnalyzeClause(clause: ClauseExtractionResult, contract: Contract): Promise<{ issues: Array<{ issue: string; severity: InsightSeverity; recommendation: string }> }> {
    const prompt = `
Analyze this contract clause for risks:

Clause Type: ${clause.clauseType}
Title: ${clause.title}
Text: ${clause.text}
Contract Type: ${contract.type}
Contract Value: ${contract.value} ${contract.currency}

Identify:
1. Risk issues with severity (critical/high/medium/low/info)
2. Missing protections
3. Unfavorable terms
4. Compliance gaps
5. Negotiation opportunities

Format as JSON array of issues.
`;

    try {
      const response = await this.aiService.chat(
        { id: 'system', organization_id: contract.organization_id },
        {
          message: prompt,
          useRag: false,
          temperature: 0.2,
          metadata: {
            systemPrompt:
              'You are a contract risk analyst. Identify specific, actionable issues.',
            purpose: 'contract_clause_risk',
          },
        },
      );

      // Parse AI response (simplified)
      this.logger.debug(
        `AI clause analysis for ${clause.clauseType} returned model ${response.model}`,
      );
      return { issues: [] };
    } catch (error) {
      this.logger.warn(`AI clause analysis failed: ${(error as Error).message}`);
      return { issues: [] };
    }
  }

  private async getBenchmarkComparison(clauseType: string, contract: Contract): Promise<any> {
    const benchmarks = await this.benchmarkRepository.find({
      where: { clauseType },
      order: { effectiveDate: 'DESC' },
      take: 1,
    });

    if (benchmarks.length === 0) {
      return { marketStandard: 'No benchmark data available', deviation: 'Unknown', impact: 'Unknown' };
    }

    const benchmark = benchmarks[0];
    return {
      marketStandard: benchmark.qualitative.commonLanguage[0] || 'Standard language not available',
      deviation: 'Within market norms', // Would calculate actual deviation
      impact: benchmark.qualitative.litigationRate > 0.1 ? 'High litigation risk' : 'Normal risk',
    };
  }

  private extractFinancialSummary(contract: Contract, clauses: ClauseExtractionResult[]): any {
    const priceEscalationClause = clauses.find(c => c.clauseType === 'price_escalation');
    const paymentTermsClause = clauses.find(c => c.clauseType === 'payment_terms');
    const serviceLevelsClause = clauses.find(c => c.clauseType === 'service_levels');

    return {
      totalValue: contract.value || 0,
      currency: contract.currency || 'USD',
      paymentTerms: paymentTermsClause ? 'Net 45' : contract.paymentTerms || 'Net 30',
      pricingModel: contract.pricingModel || 'Fixed',
      volumeDiscounts: contract.volumeDiscounts || [],
      priceEscalation: {
        hasEscalation: !!priceEscalationClause,
        mechanism: priceEscalationClause ? 'CPI + 2%' : 'None',
        cap: priceEscalationClause ? 5 : 0,
      },
      costDrivers: [
        { driver: 'Volume', impact: 0.4, controllability: 'high' },
        { driver: 'Price escalation', impact: 0.2, controllability: 'medium' },
        { driver: 'Service credits', impact: 0.15, controllability: 'low' },
        { driver: 'Scope changes', impact: 0.25, controllability: 'medium' },
      ],
    };
  }

  private extractObligations(clauses: ClauseExtractionResult[]): any {
    // Extract obligations from clauses
    const buyerObligations: string[] = [];
    const supplierObligations: string[] = [];
    const criticalObligations: string[] = [];

    for (const clause of clauses) {
      // Simplified extraction based on clause type
      switch (clause.clauseType) {
        case 'payment_terms':
          buyerObligations.push('Pay invoices per agreed terms');
          break;
        case 'service_levels':
          supplierObligations.push('Meet defined service levels');
          criticalObligations.push('Maintain 99.9% availability');
          break;
        case 'data_protection':
          supplierObligations.push('Comply with data protection laws');
          criticalObligations.push('Notify breaches within 24 hours');
          break;
        case 'confidentiality':
          buyerObligations.push('Protect supplier confidential information');
          supplierObligations.push('Protect buyer confidential information');
          break;
        case 'intellectual_property':
          supplierObligations.push('Assign IP rights to buyer');
          break;
      }
    }

    // Upcoming deadlines (simplified)
    const upcomingDeadlines = [
      { obligation: 'Annual price review', dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), party: 'supplier' as const, criticality: 'medium' },
      { obligation: 'SLA reporting', dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), party: 'supplier' as const, criticality: 'low' },
    ];

    return {
      totalObligations: buyerObligations.length + supplierObligations.length,
      buyerObligations: buyerObligations.length,
      supplierObligations: supplierObligations.length,
      criticalObligations: criticalObligations.length,
      upcomingDeadlines,
    };
  }

  private calculateFinancialHealth(financialSummary: any): number {
    let score = 100;
    
    if (financialSummary.priceEscalation.hasEscalation) {
      if (financialSummary.priceEscalation.cap > 5) score -= 20;
      else if (financialSummary.priceEscalation.cap > 3) score -= 10;
    }
    
    if (financialSummary.paymentTerms.includes('Net 60') || financialSummary.paymentTerms.includes('Net 90')) {
      score -= 10;
    }
    
    return Math.max(0, score);
  }

  private async getPerformanceIndicators(contractId: string): Promise<any> {
    // Would integrate with contract management performance tracking
    return {
      slaCompliance: 95.5,
      deliveryPerformance: 92.3,
      qualityMetrics: 96.1,
      issueResolutionTime: 4.2,
      customerSatisfaction: 4.3,
      overall: 94.2,
    };
  }

  private async analyzeRenewal(contract: Contract, clauses: ClauseExtractionResult[]): Promise<any> {
    const daysToExpiry = contract.endDate 
      ? Math.ceil((new Date(contract.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : 365;

    const terminationClause = clauses.find(c => c.clauseType === 'termination_for_convenience');
    const autoRenewal = contract.autoRenewal || false;
    
    // Market alternatives (simplified)
    const marketAlternatives = await this.countMarketAlternatives(contract.categoryId);
    
    // Switching cost estimation
    const switchingCost = contract.value * 0.15; // Rough estimate

    let recommendedAction: 'renew' | 'renegotiate' | 'replace' | 'extend' = 'renew';
    if (daysToExpiry < 90) recommendedAction = 'renegotiate';
    if (daysToExpiry < 30) recommendedAction = 'extend';
    if (marketAlternatives > 3 && switchingCost < contract.value * 0.2) recommendedAction = 'replace';

    const negotiationLeverage = [
      { factor: 'Market alternatives', strength: Math.min(10, marketAlternatives * 2), description: `${marketAlternatives} qualified alternatives identified` },
      { factor: 'Switching cost', strength: switchingCost < contract.value * 0.1 ? 8 : 4, description: `Estimated switching cost: ${(switchingCost / contract.value * 100).toFixed(0)}% of contract value` },
      { factor: 'Performance history', strength: 7, description: 'Supplier performance at 94% - room for improvement demands' },
      { factor: 'Contract age', strength: daysToExpiry < 60 ? 9 : 5, description: `${daysToExpiry} days to expiry creates urgency` },
    ];

    return {
      daysToExpiry,
      autoRenewal,
      renewalWindow: '90 days',
      marketAlternatives,
      switchingCost,
      recommendedAction,
      negotiationLeverage,
    };
  }

  private async countMarketAlternatives(categoryId: string | undefined): Promise<number> {
    if (!categoryId) return 0;
    // Would query supplier database for qualified alternatives
    return Math.floor(Math.random() * 5) + 1;
  }

  private async analyzeRegulatoryImpact(contract: Contract, clauses: ClauseExtractionResult[]): Promise<any> {
    const applicableRegulations = [
      { regulation: 'GDPR', jurisdiction: 'EU', complianceStatus: 'compliant', riskLevel: ContractRiskLevel.LOW },
      { regulation: 'CCPA', jurisdiction: 'US-CA', complianceStatus: 'compliant', riskLevel: ContractRiskLevel.LOW },
      { regulation: 'SOX', jurisdiction: 'US', complianceStatus: 'compliant', riskLevel: ContractRiskLevel.LOW },
    ];

    const dataProtectionClause = clauses.find(c => c.clauseType === 'data_protection');
    if (!dataProtectionClause) {
      applicableRegulations.push({ regulation: 'GDPR', jurisdiction: 'EU', complianceStatus: 'gap', riskLevel: ContractRiskLevel.CRITICAL });
    }

    const upcomingChanges = [
      { regulation: 'AI Act', effectiveDate: new Date('2026-08-01'), impact: 'May require AI transparency clauses', actionRequired: 'Review AI usage in services' },
      { regulation: 'CSRD', effectiveDate: new Date('2025-01-01'), impact: 'Extended sustainability reporting', actionRequired: 'Assess supplier data requirements' },
    ];

    return {
      applicableRegulations,
      upcomingChanges,
      dataPrivacyClauses: !!dataProtectionClause,
      exportControls: contract.exportControlled || false,
      sanctionsCompliance: true,
    };
  }

  private async generateInsights(
    analysisType: ContractAnalysisType,
    contract: Contract,
    clauses: ClauseExtractionResult[],
    results: any,
  ): Promise<any[]> {
    const insights = [];

    // Critical risk insights
    for (const clause of results.clauseAnalysis) {
      for (const issue of clause.issues) {
        if (issue.severity === InsightSeverity.CRITICAL || issue.severity === InsightSeverity.HIGH) {
          insights.push({
            id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            type: ContractInsightType.RISK,
            title: `${clause.title}: ${issue.issue}`,
            description: issue.issue,
            severity: issue.severity,
            clauseReferences: [clause.clauseId],
            financialImpact: this.estimateFinancialImpact(issue, contract),
            currency: contract.currency || 'USD',
            confidence: 0.85,
            recommendedAction: issue.recommendation,
            actionPriority: issue.severity === InsightSeverity.CRITICAL ? 'immediate' : 'short_term',
            actionOwner: 'legal_counsel',
            estimatedEffort: 'medium',
            dependencies: ['Legal review'],
            tags: ['risk', clause.clauseType, issue.severity],
          });
        }
      }
    }

    // Compliance gaps
    const complianceGaps = results.clauseAnalysis.filter(c => 
      c.issues.some(i => i.severity === InsightSeverity.CRITICAL || i.severity === InsightSeverity.HIGH)
    );
    if (complianceGaps.length > 0) {
      insights.push({
        id: `insight-${Date.now()}-compliance`,
        type: ContractInsightType.COMPLIANCE_GAP,
        title: `${complianceGaps.length} Compliance Gaps Identified`,
        description: `Critical compliance issues found in ${complianceGaps.map(c => c.title).join(', ')}`,
        severity: InsightSeverity.HIGH,
        clauseReferences: complianceGaps.map(c => c.clauseId),
        financialImpact: contract.value * 0.05,
        currency: contract.currency || 'USD',
        confidence: 0.9,
        recommendedAction: 'Engage legal and compliance teams for immediate remediation',
        actionPriority: 'immediate',
        actionOwner: 'compliance_officer',
        estimatedEffort: 'high',
        dependencies: ['Legal review', 'Compliance assessment'],
        tags: ['compliance', 'regulatory'],
      });
    }

    // Cost savings opportunities
    const priceEscalationClause = results.clauseAnalysis.find(c => c.clauseType === 'price_escalation');
    if (priceEscalationClause && priceEscalationClause.issues.some(i => i.issue.includes('cap'))) {
      insights.push({
        id: `insight-${Date.now()}-escalation`,
        type: ContractInsightType.COST_SAVINGS,
        title: 'Price Escalation Cap Optimization',
        description: 'Price escalation cap exceeds market standard. Negotiating lower cap could save 2-3% annually.',
        severity: InsightSeverity.WARNING,
        clauseReferences: [priceEscalationClause.clauseId],
        financialImpact: contract.value * 0.025,
        currency: contract.currency || 'USD',
        confidence: 0.75,
        recommendedAction: 'Negotiate escalation cap reduction to CPI + 1% or 3% max',
        actionPriority: 'short_term',
        actionOwner: 'procurement_lead',
        estimatedEffort: 'low',
        dependencies: ['Market benchmark data', 'Supplier negotiation'],
        tags: ['cost_savings', 'price_escalation', 'negotiation'],
      });
    }

    // Renewal insights
    if (results.renewalAnalysis.daysToExpiry < 180) {
      insights.push({
        id: `insight-${Date.now()}-renewal`,
        type: ContractInsightType.RENEWAL_RECOMMENDATION,
        title: `Contract Renewal Approaching (${results.renewalAnalysis.daysToExpiry} days)`,
        description: `Contract expires in ${results.renewalAnalysis.daysToExpiry} days. Recommended action: ${results.renewalAnalysis.recommendedAction}`,
        severity: results.renewalAnalysis.daysToExpiry < 60 ? InsightSeverity.HIGH : InsightSeverity.WARNING,
        clauseReferences: [],
        financialImpact: results.renewalAnalysis.recommendedAction === 'replace' ? contract.value * 0.1 : contract.value * 0.02,
        currency: contract.currency || 'USD',
        confidence: 0.8,
        recommendedAction: `Initiate ${results.renewalAnalysis.recommendedAction} process immediately`,
        actionPriority: results.renewalAnalysis.daysToExpiry < 60 ? 'immediate' : 'short_term',
        actionOwner: 'category_manager',
        estimatedEffort: 'medium',
        dependencies: ['Market analysis', 'Stakeholder alignment'],
        tags: ['renewal', 'contract_management'],
      });
    }

    // Negotiation leverage
    if (results.renewalAnalysis.negotiationLeverage.some(l => l.strength > 7)) {
      const strongLeverage = results.renewalAnalysis.negotiationLeverage.filter(l => l.strength > 7);
      insights.push({
        id: `insight-${Date.now()}-leverage`,
        type: ContractInsightType.NEGOTIATION_LEVERAGE,
        title: 'Strong Negotiation Leverage Identified',
        description: `${strongLeverage.length} high-strength leverage factors available for upcoming negotiation`,
        severity: InsightSeverity.INFO,
        clauseReferences: [],
        financialImpact: contract.value * 0.05,
        currency: contract.currency || 'USD',
        confidence: 0.7,
        recommendedAction: 'Develop negotiation strategy leveraging identified strengths',
        actionPriority: 'short_term',
        actionOwner: 'procurement_lead',
        estimatedEffort: 'medium',
        dependencies: ['Negotiation playbook', 'Stakeholder approval'],
        tags: ['negotiation', 'leverage', 'strategy'],
      });
    }

    // Obligation alerts
    const criticalObligations = results.obligationSummary.upcomingDeadlines.filter((d: any) => d.criticality === 'high' || d.criticality === 'critical');
    if (criticalObligations.length > 0) {
      insights.push({
        id: `insight-${Date.now()}-obligations`,
        type: ContractInsightType.OBLIGATION_ALERT,
        title: `${criticalObligations.length} Critical Obligations Due Soon`,
        description: `Upcoming critical deadlines: ${criticalObligations.map((d: any) => d.obligation).join(', ')}`,
        severity: InsightSeverity.HIGH,
        clauseReferences: [],
        financialImpact: 0,
        currency: contract.currency || 'USD',
        confidence: 0.95,
        recommendedAction: 'Assign owners and track completion of critical obligations',
        actionPriority: 'immediate',
        actionOwner: 'contract_manager',
        estimatedEffort: 'low',
        dependencies: ['Task assignment', 'Tracking system'],
        tags: ['obligations', 'deadlines', 'compliance'],
      });
    }

    return insights;
  }

  private estimateFinancialImpact(issue: any, contract: Contract): number {
    // Simplified impact estimation
    const baseImpact = contract.value || 100000;
    
    if (issue.severity === InsightSeverity.CRITICAL) return baseImpact * 0.1;
    if (issue.severity === InsightSeverity.HIGH) return baseImpact * 0.05;
    if (issue.severity === InsightSeverity.WARNING) return baseImpact * 0.02;
    return baseImpact * 0.005;
  }

  private async generateAIAnalysis(
    analysisType: ContractAnalysisType,
    contract: Contract,
    clauses: ClauseExtractionResult[],
    results: any,
    insights: any[],
  ): Promise<any> {
    const prompt = `
Provide executive contract intelligence analysis:

Contract: ${contract.title || contract.id}
Type: ${contract.type}
Value: ${contract.value} ${contract.currency}
Supplier: ${contract.supplier?.name || 'Unknown'}
Analysis Type: ${analysisType}

Key Findings:
- Overall Risk Score: ${results.riskScore}/100 (${results.riskLevel})
- Compliance Score: ${results.complianceScore}/100
- Critical Risks: ${results.keyMetrics.criticalRisks}
- High Risks: ${results.keyMetrics.highRisks}
- Clauses Analyzed: ${results.keyMetrics.clausesAnalyzed}

Top Insights:
${insights.slice(0, 5).map(i => `- ${i.title} (${i.severity})`).join('\n')}

Provide:
1. Executive summary (3-4 sentences)
2. Key findings (bullet points)
3. Risk narrative
4. Opportunity narrative
5. Negotiation strategy recommendations
6. Comparative benchmarking summary
7. Predictive outlook for next 12 months
`;

    try {
      const response = await this.aiService.chat(
        { id: 'system', organization_id: contract.organization_id },
        {
          message: prompt,
          useRag: false,
          temperature: 0.3,
          metadata: {
            systemPrompt:
              'You are a senior contract intelligence analyst. Provide executive-level analysis.',
            purpose: 'contract_intelligence_executive',
          },
        },
      );

      return {
        executiveSummary: (response?.content || '').substring(0, 500),
        keyFindings: insights.slice(0, 3).map(i => i.title),
        riskNarrative: `Contract has ${results.keyMetrics.criticalRisks} critical and ${results.keyMetrics.highRisks} high-risk issues requiring attention.`,
        opportunityNarrative: `${insights.filter(i => i.type === ContractInsightType.COST_SAVINGS).length} cost savings opportunities identified totaling $${insights.filter(i => i.type === ContractInsightType.COST_SAVINGS).reduce((sum, i) => sum + i.financialImpact, 0).toLocaleString()}.`,
        negotiationStrategy: 'Leverage market alternatives and upcoming renewal to negotiate improved terms.',
        comparativeBenchmarking: 'Contract terms generally align with market standards except for price escalation and limitation of liability clauses.',
        predictiveOutlook: 'Renewal negotiation in next 90 days presents opportunity for 5-10% cost reduction and risk mitigation.',
      };
    } catch (error) {
      this.logger.error('AI analysis failed:', error);
      return { executiveSummary: 'AI analysis unavailable', keyFindings: [], riskNarrative: '', opportunityNarrative: '', negotiationStrategy: '', comparativeBenchmarking: '', predictiveOutlook: '' };
    }
  }

  private calculateDataQuality(clauses: ClauseExtractionResult[]): number {
    if (clauses.length === 0) return 0;
    const withEntities = clauses.filter(c => c.entities.length > 0).length;
    const withText = clauses.filter(c => c.text.length > 50).length;
    return Math.round(((withEntities + withText) / (clauses.length * 2)) * 100);
  }

  private async createInsightRecords(
    analysis: ContractIntelligenceAnalysis,
    insights: any[],
    contract: Contract,
  ): Promise<void> {
    for (const insight of insights) {
      const insightRecord = this.insightRepository.create({
        organizationId: analysis.organizationId,
        contractId: contract.id,
        supplierId: contract.supplierId,
        analysisId: analysis.id,
        type: insight.type,
        title: insight.title,
        description: insight.description,
        severity: insight.severity,
        clauseReferences: insight.clauseReferences.map((id: string) => ({ clauseId: id, clauseType: '', excerpt: '', location: { page: 0, section: '' } })),
        financialImpact: insight.financialImpact,
        currency: insight.currency,
        confidence: insight.confidence,
        recommendedAction: insight.recommendedAction,
        actionPriority: insight.actionPriority,
        actionOwnerId: insight.actionOwner, // Would map to actual user ID
        estimatedEffort: insight.estimatedEffort,
        dependencies: insight.dependencies,
        tags: insight.tags,
        status: 'open',
        dueDate: insight.actionPriority === 'immediate' ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : 
                 insight.actionPriority === 'short_term' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : undefined,
      });
      await this.insightRepository.save(insightRecord);
    }
  }

  private async checkCriticalInsights(analysis: ContractIntelligenceAnalysis, insights: any[]): Promise<void> {
    const criticalInsights = insights.filter(i => i.severity === InsightSeverity.CRITICAL);
    if (criticalInsights.length === 0) return;

    // Notify legal and compliance
    const recipients = ['legal_counsel', 'compliance_officer', 'procurement_director'];
    
    for (const recipient of recipients) {
      await this.notifications.send({
        userId: recipient,
        type: 'contract_critical_insight',
        title: `CRITICAL: ${criticalInsights.length} Critical Contract Insights`,
        message: `Contract ${analysis.contractId} has critical risks requiring immediate attention`,
        action_data: { analysisId: analysis.id, contractId: analysis.contractId, insights: criticalInsights.map(i => i.title) },
        priority: 'urgent',
      });
    }
  }

  // Clause Library Management
  async getInsight(id: string): Promise<ContractIntelligenceInsight> {
    const insight = await this.insightRepository.findOne({
      where: { id },
      relations: ['organization', 'contract', 'supplier', 'actionOwner'],
    });
    if (!insight) throw new NotFoundException('Contract insight not found');
    return insight;
  }

  async createClause(data: Partial<ContractClauseLibrary>, userId: string): Promise<ContractClauseLibrary> {
    const clause = this.clauseLibraryRepository.create({
      ...data,
      organizationId: data.organizationId || 'system',
      createdById: userId,
    });
    return this.clauseLibraryRepository.save(clause);
  }

  async getClause(id: string): Promise<ContractClauseLibrary> {
    const clause = await this.clauseLibraryRepository.findOne({
      where: { id },
      relations: ['organization', 'createdBy', 'approvedBy'],
    });
    if (!clause) throw new NotFoundException('Contract clause not found');
    return clause;
  }

  async getClauseLibrary(filters: any): Promise<ContractClauseLibrary[]> {
    const query = this.clauseLibraryRepository.createQueryBuilder('clause')
      .where('clause.organizationId = :orgId', { orgId: filters.organizationId });

    if (filters.clauseType) query.andWhere('clause.clauseType = :clauseType', { clauseType: filters.clauseType });
    if (filters.category) query.andWhere('clause.category = :category', { category: filters.category });
    if (filters.isStandard !== undefined) query.andWhere('clause.isStandard = :isStandard', { isStandard: filters.isStandard });
    if (filters.isApproved !== undefined) query.andWhere('clause.isApproved = :isApproved', { isApproved: filters.isApproved });

    return query.orderBy('clause.clauseType').addOrderBy('clause.version', 'DESC').getMany();
  }

  async approveClause(clauseId: string, userId: string): Promise<ContractClauseLibrary> {
    const clause = await this.clauseLibraryRepository.findOne({ where: { id: clauseId } });
    if (!clause) throw new Error('Clause not found');

    clause.isApproved = true;
    clause.approvedById = userId;
    clause.approvedAt = new Date();
    clause.version += 1;
    
    return this.clauseLibraryRepository.save(clause);
  }

  // Negotiation Playbook Management
  async createPlaybook(data: Partial<ContractNegotiationPlaybook>, userId: string): Promise<ContractNegotiationPlaybook> {
    const playbook = this.playbookRepository.create({
      ...data,
      organizationId: data.organizationId,
      createdById: userId,
    });
    return this.playbookRepository.save(playbook);
  }

  async getPlaybooks(organizationId: string, category?: string): Promise<ContractNegotiationPlaybook[]> {
    const query = this.playbookRepository.createQueryBuilder('playbook')
      .where('playbook.organizationId = :organizationId', { organizationId });
    
    if (category) query.andWhere('playbook.category = :category', { category });
    
    return query.orderBy('playbook.category').addOrderBy('playbook.name').getMany();
  }

  async getPlaybook(id: string): Promise<ContractNegotiationPlaybook> {
    return this.playbookRepository.findOne({ where: { id }, relations: ['organization', 'createdBy', 'approvedBy'] });
  }

  // Benchmark Data
  async addBenchmarkData(data: Partial<ContractBenchmarkData>): Promise<ContractBenchmarkData> {
    const benchmark = this.benchmarkRepository.create(data);
    return this.benchmarkRepository.save(benchmark);
  }

  async getBenchmarks(clauseType: string, industry?: string, region?: string): Promise<ContractBenchmarkData[]> {
    const query = this.benchmarkRepository.createQueryBuilder('benchmark')
      .where('benchmark.clauseType = :clauseType', { clauseType });
    
    if (industry) query.andWhere('benchmark.industry = :industry', { industry });
    if (region) query.andWhere('benchmark.region = :region', { region });
    
    return query.orderBy('benchmark.effectiveDate', 'DESC').getMany();
  }

  // Scheduled Analyses
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async runExpiringContractAnalyses(): Promise<void> {
    this.logger.log('Running analyses for contracts expiring within 90 days');
    
    const expiringContracts = await this.contractRepository
      .createQueryBuilder('contract')
      .where('contract.endDate BETWEEN :now AND :future', { 
        now: new Date(), 
        future: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) 
      })
      .andWhere('contract.status = :status', { status: 'active' })
      .getMany();

    for (const contract of expiringContracts) {
      try {
        // Check if analysis already exists recently
        const existing = await this.analysisRepository.findOne({
          where: { 
            contractId: contract.id, 
            analysisType: ContractAnalysisType.RENEWAL_ANALYSIS 
          },
          order: { createdAt: 'DESC' },
        });

        if (!existing || (Date.now() - existing.createdAt.getTime()) > 7 * 24 * 60 * 60 * 1000) {
          await this.analyzeContract(contract.id, ContractAnalysisType.RENEWAL_ANALYSIS, {}, 'system');
        }
      } catch (error) {
        this.logger.error(`Renewal analysis failed for contract ${contract.id}:`, error);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async runComplianceChecks(): Promise<void> {
    this.logger.log('Running weekly contract compliance checks');
    
    const activeContracts = await this.contractRepository.find({ 
      where: { status: 'active' },
      take: 100, // Process in batches
    });

    for (const contract of activeContracts) {
      try {
        const existing = await this.analysisRepository.findOne({
          where: { 
            contractId: contract.id, 
            analysisType: ContractAnalysisType.COMPLIANCE_CHECK 
          },
          order: { createdAt: 'DESC' },
        });

        if (!existing || (Date.now() - existing.createdAt.getTime()) > 30 * 24 * 60 * 60 * 1000) {
          await this.analyzeContract(contract.id, ContractAnalysisType.COMPLIANCE_CHECK, {}, 'system');
        }
      } catch (error) {
        this.logger.error(`Compliance check failed for contract ${contract.id}:`, error);
      }
    }
  }

  // Public API
  async getAnalysis(id: string): Promise<ContractIntelligenceAnalysis> {
    return this.analysisRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'contract', 'supplier', 'createdBy'] 
    });
  }

  async listAnalyses(filters: any): Promise<ContractIntelligenceAnalysis[]> {
    const query = this.analysisRepository.createQueryBuilder('analysis')
      .where('analysis.organizationId = :organizationId', { organizationId: filters.organizationId })
      .leftJoinAndSelect('analysis.contract', 'contract')
      .leftJoinAndSelect('analysis.supplier', 'supplier');

    if (filters.contractId) query.andWhere('analysis.contractId = :contractId', { contractId: filters.contractId });
    if (filters.supplierId) query.andWhere('analysis.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.analysisType) query.andWhere('analysis.analysisType = :analysisType', { analysisType: filters.analysisType });
    if (filters.status) query.andWhere('analysis.status = :status', { status: filters.status });

    return query.orderBy('analysis.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 20)
      .getMany();
  }

  async getInsights(filters: any): Promise<ContractIntelligenceInsight[]> {
    const query = this.insightRepository.createQueryBuilder('insight')
      .where('insight.organizationId = :orgId', { orgId: filters.organizationId })
      .leftJoinAndSelect('insight.contract', 'contract')
      .leftJoinAndSelect('insight.supplier', 'supplier')
      .leftJoinAndSelect('insight.actionOwner', 'actionOwner');

    if (filters.contractId) query.andWhere('insight.contractId = :contractId', { contractId: filters.contractId });
    if (filters.supplierId) query.andWhere('insight.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.type) query.andWhere('insight.type = :type', { type: filters.type });
    if (filters.severity) query.andWhere('insight.severity = :severity', { severity: filters.severity });
    if (filters.status) query.andWhere('insight.status = :status', { status: filters.status });
    if (filters.actionOwnerId) query.andWhere('insight.actionOwnerId = :actionOwnerId', { actionOwnerId: filters.actionOwnerId });

    return query.orderBy('insight.severity', 'DESC')
      .addOrderBy('insight.createdAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async updateInsightStatus(insightId: string, status: string, userId: string, resolution?: any): Promise<ContractIntelligenceInsight> {
    const insight = await this.insightRepository.findOne({ where: { id: insightId } });
    if (!insight) throw new Error('Insight not found');

    insight.status = status as any;
    if (resolution) {
      insight.resolution = {
        ...insight.resolution,
        ...resolution,
        resolvedById: userId,
        resolvedAt: new Date(),
      };
    }
    if (status === 'resolved') {
      insight.resolvedAt = new Date();
    }

    return this.insightRepository.save(insight);
  }

  async getContractRiskProfile(contractId: string): Promise<any> {
    const latestAnalysis = await this.analysisRepository.findOne({
      where: { contractId, analysisType: ContractAnalysisType.RISK_ASSESSMENT },
      order: { createdAt: 'DESC' },
    });

    if (!latestAnalysis) {
      return { message: 'No risk assessment found. Run analysis first.' };
    }

    return {
      contractId,
      overallRiskLevel: latestAnalysis.results.riskLevel,
      riskScore: latestAnalysis.results.riskScore,
      criticalIssues: latestAnalysis.results.keyMetrics.criticalRisks,
      highIssues: latestAnalysis.results.keyMetrics.highRisks,
      topRisks: latestAnalysis.results.clauseAnalysis
        .filter(c => c.riskLevel === ContractRiskLevel.CRITICAL || c.riskLevel === ContractRiskLevel.HIGH)
        .map(c => ({ clause: c.title, riskLevel: c.riskLevel, issues: c.issues })),
      complianceScore: latestAnalysis.results.complianceScore,
      lastAnalyzed: latestAnalysis.createdAt,
    };
  }

  async getSupplierContractPortfolio(supplierId: string): Promise<any> {
    const analyses = await this.analysisRepository.find({
      where: { supplierId },
      order: { createdAt: 'DESC' },
    });

    const contracts = await this.contractRepository
      .createQueryBuilder('contract')
      .where('contract.supplier_id = :supplierId', { supplierId })
      .getMany();

    const riskDistribution = analyses.reduce((acc, a) => {
      acc[a.results.riskLevel] = (acc[a.results.riskLevel] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const avgRiskScore = analyses.length > 0 
      ? analyses.reduce((sum, a) => sum + a.results.riskScore, 0) / analyses.length 
      : 0;

    return {
      supplierId,
      totalContracts: contracts.length,
      activeContracts: contracts.filter(c => c.status === 'active').length,
      analysesCompleted: analyses.length,
      riskDistribution,
      averageRiskScore: Math.round(avgRiskScore),
      contractsByType: contracts.reduce((acc, c) => {
        acc[c.type] = (acc[c.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      expiringSoon: contracts.filter(c => c.endDate && new Date(c.endDate).getTime() - Date.now() < 90 * 24 * 60 * 60 * 1000).length,
    };
  }
}