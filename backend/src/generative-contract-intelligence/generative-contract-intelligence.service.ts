import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, Between, MoreThanOrEqual, Like } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  GCIContractEntity,
  ContractType,
  ContractStatus,
  ContractRiskLevel,
  ClauseType,
  NegotiationStatus,
  ApprovalStatus,
  SignatureStatus,
  GCIContractVersionEntity,
  GCIContractClauseEntity,
  GCINegotiationEntity,
  GCINegotiationMessageEntity,
  GCIApprovalEntity,
  GCISignatureEntity,
  GCIObligationEntity,
  GCIAmendmentEntity,
  GCIContractTemplateEntity,
  GCIClauseLibraryEntity,
  GCIAIAnalysisJobEntity,
  GCIEntities,
} from './entities/generative-contract-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/services/notification.service';
import { ActivityService } from '../activity/activity.service';
import { LLMOrchestrationService } from '../llm-orchestration/llm-orchestration.service';
import { ModelPurpose } from '../llm-orchestration/entities/llm-orchestration.entity';

@Injectable()
export class GenerativeContractIntelligenceService {
  private readonly logger = new Logger(GenerativeContractIntelligenceService.name);
  private readonly runningJobs: Map<string, AbortController> = new Map();

  constructor(
    @InjectRepository(GCIContractEntity)
    private readonly contractRepo: Repository<GCIContractEntity>,
    @InjectRepository(GCIContractVersionEntity)
    private readonly versionRepo: Repository<GCIContractVersionEntity>,
    @InjectRepository(GCIContractClauseEntity)
    private readonly clauseRepo: Repository<GCIContractClauseEntity>,
    @InjectRepository(GCINegotiationEntity)
    private readonly negotiationRepo: Repository<GCINegotiationEntity>,
    @InjectRepository(GCINegotiationMessageEntity)
    private readonly negotiationMessageRepo: Repository<GCINegotiationMessageEntity>,
    @InjectRepository(GCIApprovalEntity)
    private readonly approvalRepo: Repository<GCIApprovalEntity>,
    @InjectRepository(GCISignatureEntity)
    private readonly signatureRepo: Repository<GCISignatureEntity>,
    @InjectRepository(GCIObligationEntity)
    private readonly obligationRepo: Repository<GCIObligationEntity>,
    @InjectRepository(GCIAmendmentEntity)
    private readonly amendmentRepo: Repository<GCIAmendmentEntity>,
    @InjectRepository(GCIContractTemplateEntity)
    private readonly templateRepo: Repository<GCIContractTemplateEntity>,
    @InjectRepository(GCIClauseLibraryEntity)
    private readonly clauseLibraryRepo: Repository<GCIClauseLibraryEntity>,
    @InjectRepository(GCIAIAnalysisJobEntity)
    private readonly aiJobRepo: Repository<GCIAIAnalysisJobEntity>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => LLMOrchestrationService))
    private readonly llmService: LLMOrchestrationService,
  ) {}

  // ==================== CONTRACT MANAGEMENT ====================

  async createContract(
    organizationId: string,
    userId: string,
    data: {
      title: string;
      contractType: ContractType;
      counterpartyId?: string;
      counterpartyName: string;
      counterpartyContact?: Record<string, any>;
      ourEntityId?: string;
      ourEntityName: string;
      description?: string;
      effectiveDate?: Date;
      expirationDate?: Date;
      autoRenewal?: boolean;
      renewalNoticeDays?: number;
      governingLaw?: string;
      jurisdiction?: string;
      currency?: string;
      totalValue?: number;
      paymentTerms?: string;
      templateId?: string;
      templateVariables?: Record<string, any>;
      tags?: string[];
    },
  ): Promise<GCIContractEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    // Generate contract number
    const contractNumber = await this.generateContractNumber(organizationId, data.contractType);

    let content = '';
    let aiGenerated = false;
    let generationPrompt = '';
    let modelUsed = '';

    if (data.templateId) {
      const template = await this.templateRepo.findOneByOrFail({ id: data.templateId, organizationId });
      content = this.renderTemplate(template.content, data.templateVariables || {});
      
      // Create initial version
      const version = this.versionRepo.create({
        contractId: '', // Will set after contract creation
        versionNumber: 1,
        content,
        contentHash: this.hashContent(content),
        changeSummary: 'Initial version from template',
        changedBy: userId,
        isCurrent: true,
      });

      // Use template's approval workflow
      const approvalWorkflow = template.approvalWorkflow || [];
    }

    const contract = this.contractRepo.create({
      organizationId,
      contractNumber,
      title: data.title,
      contractType: data.contractType,
      status: ContractStatus.DRAFT,
      counterpartyId: data.counterpartyId,
      counterpartyName: data.counterpartyName,
      counterpartyContact: data.counterpartyContact,
      ourEntityId: data.ourEntityId,
      ourEntityName: data.ourEntityName,
      description: data.description,
      effectiveDate: data.effectiveDate,
      expirationDate: data.expirationDate,
      autoRenewal: data.autoRenewal || false,
      renewalNoticeDays: data.renewalNoticeDays || 30,
      governingLaw: data.governingLaw,
      jurisdiction: data.jurisdiction,
      currency: data.currency || 'USD',
      totalValue: data.totalValue,
      paymentTerms: data.paymentTerms,
      riskLevel: ContractRiskLevel.LOW,
      riskScore: 0,
      tags: data.tags || [],
      createdBy: userId,
      ownedBy: userId,
    });

    const saved = await this.contractRepo.save(contract);

    // Create version
    if (content) {
      const version = this.versionRepo.create({
        contractId: saved.id,
        versionNumber: 1,
        content,
        contentHash: this.hashContent(content),
        changeSummary: data.templateId ? 'Initial version from template' : 'Initial draft',
        changedBy: userId,
        isCurrent: true,
        aiGenerated,
        generationPrompt,
        modelUsed,
      });
      await this.versionRepo.save(version);
    }

    // Create clauses from template if applicable
    if (data.templateId) {
      const template = await this.templateRepo.findOneByOrFail({ id: data.templateId, organizationId });
      if (template.standardClauses) {
        await this.createClausesFromTemplate(saved.id, template.standardClauses, userId);
      }
    }

    // Create approval workflow
    await this.createApprovalWorkflow(saved.id, userId);

    // Extract obligations
    await this.extractObligations(saved.id, userId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.contract.create',
      entityType: 'gci_contract',
      entityId: saved.id,
      metadata: { contractNumber, contractType: data.contractType },
    });

    this.eventEmitter.emit('gci.contract.created', { contractId: saved.id, organizationId });

    return saved;
  }

  private async generateContractNumber(organizationId: string, contractType: ContractType): Promise<string> {
    const prefix = contractType.toUpperCase().substring(0, 3);
    const year = new Date().getFullYear();
    const count = await this.contractRepo.count({
      where: { organizationId },
    });
    return `${prefix}-${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private hashContent(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  private renderTemplate(template: string, variables: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return variables[key] !== undefined ? String(variables[key]) : match;
    });
  }

  private async createClausesFromTemplate(
    contractId: string,
    standardClauses: any[],
    userId: string,
  ): Promise<void> {
    for (let i = 0; i < standardClauses.length; i++) {
      const clause = standardClauses[i];
      const clauseEntity = this.clauseRepo.create({
        contractId,
        clauseType: clause.clauseType,
        title: clause.title,
        content: clause.content,
        orderIndex: i,
        isStandard: clause.isRequired,
        riskLevel: ContractRiskLevel.LOW,
      });
      await this.clauseRepo.save(clauseEntity);
    }
  }

  private async createApprovalWorkflow(contractId: string, userId: string): Promise<void> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId });
    // Default approval workflow - would be customized based on contract type/value
    const steps = [
      { step: 1, role: 'legal_counsel', required: true },
      { step: 2, role: 'procurement_manager', required: contract.totalValue && contract.totalValue > 100000 },
      { step: 3, role: 'finance_director', required: contract.totalValue && contract.totalValue > 500000 },
      { step: 4, role: 'executive', required: contract.totalValue && contract.totalValue > 1000000 },
    ];

    for (const step of steps) {
      if (step.required) {
        const approval = this.approvalRepo.create({
          organizationId: contract.organizationId,
          contractId,
          approverId: userId, // Would be resolved to actual user with role
          approverRole: step.role,
          stepNumber: step.step,
          status: ApprovalStatus.PENDING,
        });
        await this.approvalRepo.save(approval);
      }
    }
  }

  private async extractObligations(contractId: string, userId: string): Promise<void> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId });
    const clauses = await this.clauseRepo.find({ where: { contractId } });

    // Use AI to extract obligations from clauses
    // This would call the LLM orchestration service
    // For now, create placeholder obligations
    for (const clause of clauses) {
      if (clause.clauseType === ClauseType.DELIVERY || 
          clause.clauseType === ClauseType.PAYMENT_TERMS ||
          clause.clauseType === ClauseType.RENEWAL ||
          clause.clauseType === ClauseType.TERMINATION) {
        const obligation = this.obligationRepo.create({
          organizationId: contract.organizationId,
          contractId,
          clauseId: clause.id,
          title: `${clause.title} Obligation`,
          description: `Obligation derived from ${clause.title} clause`,
          obligationType: clause.clauseType.toLowerCase(),
          partyResponsible: 'both',
          frequency: 'one_time',
          dueDate: contract.expirationDate,
          status: 'pending',
          reminderDaysBefore: 7,
        });
        await this.obligationRepo.save(obligation);
      }
    }
  }

  async getContracts(
    organizationId: string,
    filters?: {
      status?: ContractStatus;
      contractType?: ContractType;
      counterpartyId?: string;
      riskLevel?: ContractRiskLevel;
      search?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ contracts: GCIContractEntity[]; total: number }> {
    const query = this.contractRepo.createQueryBuilder('contract')
      .where('contract.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('contract.creator', 'creator')
      .leftJoinAndSelect('contract.owner', 'owner');

    if (filters?.status) {
      query.andWhere('contract.status = :status', { status: filters.status });
    }
    if (filters?.contractType) {
      query.andWhere('contract.contractType = :contractType', { contractType: filters.contractType });
    }
    if (filters?.counterpartyId) {
      query.andWhere('contract.counterpartyId = :counterpartyId', { counterpartyId: filters.counterpartyId });
    }
    if (filters?.riskLevel) {
      query.andWhere('contract.riskLevel = :riskLevel', { riskLevel: filters.riskLevel });
    }
    if (filters?.search) {
      query.andWhere(
        '(contract.title ILIKE :search OR contract.contractNumber ILIKE :search OR contract.counterpartyName ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters?.startDate) {
      query.andWhere('contract.createdAt >= :startDate', { startDate: filters.startDate });
    }
    if (filters?.endDate) {
      query.andWhere('contract.createdAt <= :endDate', { endDate: filters.endDate });
    }

    const total = await query.getCount();
    const contracts = await query
      .orderBy('contract.createdAt', 'DESC')
      .skip(filters?.offset || 0)
      .take(filters?.limit || 50)
      .getMany();

    return { contracts, total };
  }

  async getContract(organizationId: string, contractId: string): Promise<GCIContractEntity> {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organizationId },
      relations: ['versions', 'clauses', 'negotiations', 'approvals', 'signatures', 'obligations', 'amendments'],
    });
    if (!contract) throw new NotFoundException('Contract not found');
    return contract;
  }

  async updateContract(
    organizationId: string,
    contractId: string,
    userId: string,
    data: Partial<GCIContractEntity>,
  ): Promise<GCIContractEntity> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId, organizationId });
    
    // Create new version if content changed
    if (data.title || data.description || data.paymentTerms || data.totalValue) {
      const currentVersion = await this.versionRepo.findOne({
        where: { contractId, isCurrent: true },
        order: { versionNumber: 'DESC' },
      });
      
      const newVersionNumber = (currentVersion?.versionNumber || 0) + 1;
      currentVersion.isCurrent = false;
      await this.versionRepo.save(currentVersion);

      const newVersion = this.versionRepo.create({
        contractId,
        versionNumber: newVersionNumber,
        content: JSON.stringify(data), // Simplified - would be full contract content
        contentHash: this.hashContent(JSON.stringify(data)),
        changeSummary: 'Contract updated',
        changedBy: userId,
        isCurrent: true,
      });
      await this.versionRepo.save(newVersion);
    }

    Object.assign(contract, data);
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.contract.update',
      entityType: 'gci_contract',
      entityId: contractId,
      metadata: data,
    });

    return saved;
  }

  async deleteContract(organizationId: string, contractId: string, userId: string): Promise<void> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId, organizationId });
    contract.status = ContractStatus.ARCHIVED;
    await this.contractRepo.save(contract);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.contract.archive',
      entityType: 'gci_contract',
      entityId: contractId,
    });
  }

  // ==================== AI-POWERED CONTRACT GENERATION ====================

  async generateContractFromPrompt(
    organizationId: string,
    userId: string,
    data: {
      contractType: ContractType;
      prompt: string;
      counterpartyName: string;
      ourEntityName: string;
      keyTerms?: Record<string, any>;
      jurisdiction?: string;
      governingLaw?: string;
      templateId?: string;
    },
  ): Promise<GCIContractEntity> {
    // Get best model for contract drafting
    const model = await this.llmService.getBestModelForTask(organizationId, ModelPurpose.CONTRACT_DRAFTING, {
      minContextWindow: 8192,
      requireFunctions: false,
    });

    if (!model) {
      throw new BadRequestException('No suitable model configured for contract drafting');
    }

    // Build generation prompt
    const systemPrompt = `You are an expert contract attorney. Generate a comprehensive ${data.contractType} contract.
    
Key requirements:
- Party 1: ${data.ourEntityName}
- Party 2: ${data.counterpartyName}
- Jurisdiction: ${data.jurisdiction || 'Not specified'}
- Governing Law: ${data.governingLaw || 'Not specified'}
- Key Terms: ${JSON.stringify(data.keyTerms || {})}

Generate a complete, legally sound contract with all standard clauses.`;

    const userPrompt = data.prompt;

    // Execute LLM call
    const execution = await this.llmService.executeChain(organizationId, userId, '', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }, { overrideModel: model.id });

    // Wait for completion (simplified)
    const result = await this.waitForExecution(execution.id);

    const content = result.output?.content || '';

    // Create contract
    const contract = await this.createContract(organizationId, userId, {
      title: `${data.contractType} - ${data.counterpartyName}`,
      contractType: data.contractType,
      counterpartyName: data.counterpartyName,
      ourEntityName: data.ourEntityName,
      description: data.prompt,
      jurisdiction: data.jurisdiction,
      governingLaw: data.governingLaw,
      templateId: data.templateId,
    });

    // Update with generated content
    const version = this.versionRepo.create({
      contractId: contract.id,
      versionNumber: 1,
      content,
      contentHash: this.hashContent(content),
      changeSummary: 'AI-generated from prompt',
      changedBy: userId,
      isCurrent: true,
      aiGenerated: true,
      generationPrompt: data.prompt,
      modelUsed: model.modelId,
    });
    await this.versionRepo.save(version);

    // Parse clauses from generated content
    await this.parseClausesFromContent(contract.id, content, userId);

    return contract;
  }

  private async waitForExecution(executionId: string): Promise<any> {
    // Poll for completion
    for (let i = 0; i < 60; i++) {
      const execution = await this.llmService['executionRepo'].findOneBy({ id: executionId });
      if (execution && execution.status !== 'running' && execution.status !== 'pending') {
        return execution;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Execution timeout');
  }

  private async parseClausesFromContent(contractId: string, content: string, userId: string): Promise<void> {
    // Use AI to parse clauses from contract content
    // This would call a specialized chain for clause extraction
    // For now, create basic clauses based on common patterns
    const clausePatterns = [
      { type: ClauseType.PARTIES, pattern: /parties|between/i },
      { type: ClauseType.DEFINITIONS, pattern: /definitions|defined terms/i },
      { type: ClauseType.SCOPE, pattern: /scope|services|deliverables/i },
      { type: ClauseType.TERM, pattern: /term|duration|period/i },
      { type: ClauseType.TERMINATION, pattern: /termination|terminate/i },
      { type: ClauseType.PAYMENT_TERMS, pattern: /payment|fees|pricing|compensation/i },
      { type: ClauseType.CONFIDENTIALITY, pattern: /confidential|non-disclosure/i },
      { type: ClauseType.INTELLECTUAL_PROPERTY, pattern: /intellectual property|ip rights|ownership/i },
      { type: ClauseType.INDEMNIFICATION, pattern: /indemnif|hold harmless/i },
      { type: ClauseType.LIMITATION_OF_LIABILITY, pattern: /limitation of liability|liability cap/i },
      { type: ClauseType.GOVERNING_LAW, pattern: /governing law|jurisdiction/i },
      { type: ClauseType.DISPUTE_RESOLUTION, pattern: /dispute|arbitration|mediation/i },
      { type: ClauseType.FORCE_MAJEURE, pattern: /force majeure/i },
    ];

    let orderIndex = 0;
    for (const { type, pattern } of clausePatterns) {
      if (pattern.test(content)) {
        const clause = this.clauseRepo.create({
          contractId,
          clauseType: type,
          title: type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          content: `Clause content for ${type} - extracted from contract`,
          orderIndex: orderIndex++,
          isStandard: true,
        });
        await this.clauseRepo.save(clause);
      }
    }
  }

  // ==================== AI CONTRACT ANALYSIS ====================

  async analyzeContract(
    organizationId: string,
    userId: string,
    contractId: string,
    analysisType: 'full' | 'risk' | 'compliance' | 'benchmark' | 'negotiation_prep' = 'full',
  ): Promise<GCIAIAnalysisJobEntity> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId, organizationId });
    
    const job = this.aiJobRepo.create({
      organizationId,
      contractId,
      analysisType,
      status: 'pending',
      input: { contractId, analysisType },
      createdBy: userId,
    });

    const saved = await this.aiJobRepo.save(job);

    // Run analysis asynchronously
    this.runContractAnalysis(saved.id).catch(err => this.logger.error(`Analysis failed:`, err));

    return saved;
  }

  private async runContractAnalysis(jobId: string): Promise<void> {
    const job = await this.aiJobRepo.findOneByOrFail({ id: jobId });
    const contract = await this.contractRepo.findOneByOrFail({ id: job.contractId });

    job.status = 'running';
    job.startedAt = new Date();
    await this.aiJobRepo.save(job);

    try {
      const model = await this.llmService.getBestModelForTask(
        job.organizationId,
        ModelPurpose.CONTRACT_ANALYSIS,
        { minContextWindow: 16384 },
      );

      if (!model) throw new Error('No suitable model for contract analysis');

      const contractContent = await this.getContractFullText(contract.id);
      const clauses = await this.clauseRepo.find({ where: { contractId: contract.id } });

      // Build analysis prompt based on type
      const prompts = this.buildAnalysisPrompts(job.analysisType, contract, contractContent, clauses);

      let totalTokens = 0;
      let totalCost = 0;
      const results: Record<string, any> = {};

      for (const [key, prompt] of Object.entries(prompts)) {
        const execution = await this.llmService.executeChain(job.organizationId, job.createdBy, '', {
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user },
          ],
        }, { overrideModel: model.id });

        const result = await this.waitForExecution(execution.id);
        
        try {
          results[key] = JSON.parse(result.output?.content || '{}');
        } catch {
          results[key] = { raw: result.output?.content };
        }

        totalTokens += execution.totalTokensUsed || 0;
        totalCost += Number(execution.estimatedCostUsd || 0);
      }

      // Update contract with analysis results
      await this.updateContractWithAnalysis(contract.id, results, job.analysisType);

      job.status = 'completed';
      job.result = results;
      job.tokensUsed = totalTokens;
      job.costUsd = totalCost;
      job.modelUsed = model.modelId;
      job.completedAt = new Date();

      await this.aiJobRepo.save(job);

      this.eventEmitter.emit('gci.analysis.completed', { jobId, contractId: contract.id, results });
    } catch (error) {
      job.status = 'failed';
      job.errorMessage = error.message;
      job.completedAt = new Date();
      await this.aiJobRepo.save(job);
      throw error;
    }
  }

  private buildAnalysisPrompts(
    analysisType: string,
    contract: GCIContractEntity,
    content: string,
    clauses: GCIContractClauseEntity[],
  ): Record<string, { system: string; user: string }> {
    const clauseSummaries = clauses.map(c => `${c.clauseType}: ${c.title}`).join('\n');

    const baseSystem = `You are an expert contract attorney analyzing a ${contract.contractType} contract.`;

    const prompts: Record<string, { system: string; user: string }> = {};

    if (analysisType === 'full' || analysisType === 'risk') {
      prompts.risk = {
        system: baseSystem + ` Identify all risks, unusual terms, and potential issues. Rate each risk as critical/high/medium/low.`,
        user: `Contract: ${contract.title}\nType: ${contract.contractType}\nCounterparty: ${contract.counterpartyName}\n\nClauses:\n${clauseSummaries}\n\nFull Content:\n${content.substring(0, 15000)}`,
      };
    }

    if (analysisType === 'full' || analysisType === 'compliance') {
      prompts.compliance = {
        system: baseSystem + ` Check for compliance with GDPR, SOX, ISO27001, SOC2, and industry regulations. Identify gaps.`,
        user: `Contract: ${contract.title}\nJurisdiction: ${contract.governingLaw}\n\nContent:\n${content.substring(0, 15000)}`,
      };
    }

    if (analysisType === 'full' || analysisType === 'benchmark') {
      prompts.benchmark = {
        system: baseSystem + ` Compare this contract against market standards. Identify deviations from typical terms.`,
        user: `Contract Type: ${contract.contractType}\nValue: ${contract.totalValue} ${contract.currency}\n\nKey Terms:\n${clauseSummaries}`,
      };
    }

    if (analysisType === 'full' || analysisType === 'negotiation_prep') {
      prompts.negotiation = {
        system: baseSystem + ` Prepare negotiation strategy. Identify leverage points, fallback positions, and walk-away terms.`,
        user: `Contract: ${contract.title}\nOur Entity: ${contract.ourEntityName}\nCounterparty: ${contract.counterpartyName}\n\nContent:\n${content.substring(0, 15000)}`,
      };
    }

    return prompts;
  }

  private async getContractFullText(contractId: string): Promise<string> {
    const version = await this.versionRepo.findOne({
      where: { contractId, isCurrent: true },
      order: { versionNumber: 'DESC' },
    });
    return version?.content || '';
  }

  private async updateContractWithAnalysis(
    contractId: string,
    results: Record<string, any>,
    analysisType: string,
  ): Promise<void> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId });

    const aiAnalysis = contract.aiAnalysis || {};

    if (results.risk) {
      aiAnalysis.summary = results.risk.summary;
      aiAnalysis.keyTerms = results.risk.keyTerms;
      aiAnalysis.missingClauses = results.risk.missingClauses;
      aiAnalysis.unusualClauses = results.risk.unusualClauses;
      
      // Calculate risk score
      const riskScores = { critical: 100, high: 75, medium: 50, low: 25, negligible: 10 };
      let totalScore = 0;
      let count = 0;
      for (const term of (results.risk.keyTerms || [])) {
        totalScore += riskScores[term.risk as keyof typeof riskScores] || 0;
        count++;
      }
      contract.riskScore = count > 0 ? totalScore / count : 0;
      
      if (contract.riskScore >= 75) contract.riskLevel = ContractRiskLevel.CRITICAL;
      else if (contract.riskScore >= 50) contract.riskLevel = ContractRiskLevel.HIGH;
      else if (contract.riskScore >= 25) contract.riskLevel = ContractRiskLevel.MEDIUM;
      else contract.riskLevel = ContractRiskLevel.LOW;
    }

    if (results.compliance) {
      aiAnalysis.complianceGaps = results.compliance.gaps;
    }

    if (results.benchmark) {
      aiAnalysis.benchmarkComparison = results.benchmark;
    }

    if (results.negotiation) {
      aiAnalysis.negotiationPoints = results.negotiation.points;
    }

    contract.aiAnalysis = aiAnalysis;
    await this.contractRepo.save(contract);
  }

  // ==================== NEGOTIATION ====================

  async createNegotiation(
    organizationId: string,
    userId: string,
    data: {
      contractId: string;
      counterpartyId: string;
      counterpartyName: string;
      subject: string;
      description?: string;
      clauseId?: string;
      ourPosition?: string;
      theirPosition?: string;
      assignedTo?: string;
      dueDate?: Date;
    },
  ): Promise<GCINegotiationEntity> {
    const contract = await this.contractRepo.findOneByOrFail({ id: data.contractId, organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const negotiation = this.negotiationRepo.create({
      organizationId,
      contractId: data.contractId,
      counterpartyId: data.counterpartyId,
      counterpartyName: data.counterpartyName,
      subject: data.subject,
      description: data.description,
      status: NegotiationStatus.PENDING,
      clauseId: data.clauseId,
      ourPosition: data.ourPosition,
      theirPosition: data.theirPosition,
      roundNumber: 1,
      initiatedBy: userId,
      assignedTo: data.assignedTo,
      dueDate: data.dueDate,
    });

    const saved = await this.negotiationRepo.save(negotiation);

    // Generate AI negotiation strategy
    await this.generateNegotiationStrategy(saved.id, userId);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.negotiation.create',
      entityType: 'gci_negotiation',
      entityId: saved.id,
    });

    this.eventEmitter.emit('gci.negotiation.created', { negotiationId: saved.id, organizationId });

    return saved;
  }

  private async generateNegotiationStrategy(negotiationId: string, userId: string): Promise<void> {
    const negotiation = await this.negotiationRepo.findOneByOrFail({ id: negotiationId });
    const contract = await this.contractRepo.findOneByOrFail({ id: negotiation.contractId });

    const model = await this.llmService.getBestModelForTask(
      negotiation.organizationId,
      ModelPurpose.NEGOTIATION,
      { minContextWindow: 8192 },
    );

    if (!model) return;

    const prompt = `You are an expert negotiator. Generate a negotiation strategy for:
    
contract: ${contract.title} (${contract.contractType})
Our Entity: ${contract.ourEntityName}
Counterparty: ${negotiation.counterpartyName}
subject: ${negotiation.subject}
Our Position: ${negotiation.ourPosition || 'Not specified'}
Their Position: ${negotiation.theirPosition || 'Not specified'}

Provide:
1. Approach (collaborative/competitive/compromise/principled)
2. Key arguments
3. Fallback positions
4. Walk-away points
4. Potential concessions`;

    const execution = await this.llmService.executeChain(negotiation.organizationId, userId, '', {
      messages: [{ role: 'user', content: prompt }],
    }, { overrideModel: model.id });

    const result = await this.waitForExecution(execution.id);
    
    try {
      const strategy = JSON.parse(result.output?.content || '{}');
      negotiation.aiNegotiationStrategy = strategy;
      await this.negotiationRepo.save(negotiation);
    } catch {
      // Ignore parsing errors
    }
  }

  async addNegotiationMessage(
    organizationId: string,
    userId: string,
    negotiationId: string,
    data: {
      message: string;
      senderType: 'internal' | 'counterparty' | 'ai';
      attachments?: Array<{ name: string; url: string; type: string }>;
    },
  ): Promise<GCINegotiationMessageEntity> {
    const negotiation = await this.negotiationRepo.findOneByOrFail({ id: negotiationId, organizationId });

    const message = this.negotiationMessageRepo.create({
      negotiationId,
      senderId: userId,
      senderType: data.senderType,
      message: data.message,
      attachments: data.attachments,
      isAiGenerated: data.senderType === 'ai',
    });

    const saved = await this.negotiationMessageRepo.save(message);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.negotiation.message',
      entityType: 'gci_negotiation_message',
      entityId: saved.id,
    });

    return saved;
  }

  async updateNegotiationStatus(
    organizationId: string,
    userId: string,
    negotiationId: string,
    status: NegotiationStatus,
    resolutionSummary?: string,
  ): Promise<GCINegotiationEntity> {
    const negotiation = await this.negotiationRepo.findOneByOrFail({ id: negotiationId, organizationId });

    negotiation.status = status;
    if (resolutionSummary) negotiation.resolutionSummary = resolutionSummary;
    if (status === NegotiationStatus.ACCEPTED || status === NegotiationStatus.REJECTED) {
      negotiation.resolvedAt = new Date();
    }

    const saved = await this.negotiationRepo.save(negotiation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.negotiation.status_update',
      entityType: 'gci_negotiation',
      entityId: negotiationId,
      metadata: { status, resolutionSummary },
    });

    return saved;
  }

  // ==================== APPROVAL WORKFLOW ====================

  async submitForApproval(
    organizationId: string,
    userId: string,
    contractId: string,
  ): Promise<GCIContractEntity> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId, organizationId });

    if (contract.status !== ContractStatus.DRAFT && contract.status !== ContractStatus.UNDER_REVIEW) {
      throw new BadRequestException('Contract must be in draft or under review status');
    }

    contract.status = ContractStatus.UNDER_REVIEW;
    await this.contractRepo.save(contract);

    // Notify first approver
    const firstApproval = await this.approvalRepo.findOne({
      where: { contractId, stepNumber: 1, status: ApprovalStatus.PENDING },
      order: { stepNumber: 'ASC' },
    });

    if (firstApproval) {
      await this.notificationService.sendInApp(firstApproval.approverId, {
        type: 'contract_approval_required',
        title: `Contract Approval Required: ${contract.contractNumber}`,
        body: `Contract ${contract.title} requires your approval`,
        priority: 'high',
        metadata: { entityType: 'gci_contract', entityId: contractId },
      });
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.contract.submit_approval',
      entityType: 'gci_contract',
      entityId: contractId,
    });

    return contract;
  }

  async processApproval(
    organizationId: string,
    userId: string,
    approvalId: string,
    data: {
      status: ApprovalStatus;
      comments?: string;
      delegateTo?: string;
    },
  ): Promise<GCIApprovalEntity> {
    const approval = await this.approvalRepo.findOneByOrFail({ id: approvalId, organizationId });
    const contract = await this.contractRepo.findOneByOrFail({ id: approval.contractId });

    // Verify user is the approver or delegate
    if (approval.approverId !== userId && approval.delegatedTo !== userId) {
      throw new ForbiddenException('Not authorized to approve');
    }

    approval.status = data.status;
    approval.comments = data.comments;
    approval.approvedAt = new Date();

    if (data.delegateTo) {
      approval.delegatedTo = data.delegateTo;
      approval.status = ApprovalStatus.PENDING;
      approval.approvedAt = null;
    }

    await this.approvalRepo.save(approval);

    if (data.status === ApprovalStatus.APPROVED) {
      // Check if all required approvals are done
      const pendingApprovals = await this.approvalRepo.count({
        where: { contractId: contract.id, status: ApprovalStatus.PENDING },
      });

      if (pendingApprovals === 0) {
        contract.status = ContractStatus.APPROVED;
        await this.contractRepo.save(contract);

        // Notify for signature
        await this.initiateSigning(contract.id, userId);
      } else {
        // Notify next approver
        const nextApproval = await this.approvalRepo.findOne({
          where: { contractId: contract.id, stepNumber: approval.stepNumber + 1, status: ApprovalStatus.PENDING },
          order: { stepNumber: 'ASC' },
        });

        if (nextApproval) {
          await this.notificationService.sendInApp(nextApproval.approverId, {
            type: 'contract_approval_required',
            title: `Contract Approval Required: ${contract.contractNumber}`,
            body: `Contract ${contract.title} requires your approval`,
            priority: 'high',
            metadata: { entityType: 'gci_contract', entityId: contract.id },
          });
        }
      }
    } else if (data.status === ApprovalStatus.REJECTED) {
      contract.status = ContractStatus.REJECTED;
      await this.contractRepo.save(contract);
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.approval.process',
      entityType: 'gci_approval',
      entityId: approvalId,
      metadata: { status: data.status, comments: data.comments },
    });

    return approval;
  }

  private async initiateSigning(contractId: string, userId: string): Promise<void> {
    const contract = await this.contractRepo.findOneByOrFail({ id: contractId });

    // Create signature requests for both parties
    const signers = [
      { name: contract.ourEntityName, email: 'legal@ourcompany.com', role: 'Authorized Signatory', party: 'us' },
      { name: contract.counterpartyName, email: 'legal@counterparty.com', role: 'Authorized Signatory', party: 'counterparty' },
    ];

    for (const signer of signers) {
      const signature = this.signatureRepo.create({
        organizationId: contract.organizationId,
        contractId,
        signerId: userId, // Would be actual user
        signerName: signer.name,
        signerEmail: signer.email,
        signerRole: signer.role,
        signatureType: 'electronic',
        status: SignatureStatus.PENDING,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      });
      await this.signatureRepo.save(signature);
    }

    contract.status = ContractStatus.SIGNED; // Would be PENDING_SIGNATURE in reality
    await this.contractRepo.save(contract);
  }

  // ==================== TEMPLATE MANAGEMENT ====================

  async createTemplate(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      contractType: ContractType;
      content: string;
      variables?: Record<string, any>;
      standardClauses?: Array<{
        clauseType: ClauseType;
        title: string;
        content: string;
        isRequired: boolean;
        alternatives?: Array<{ title: string; content: string; condition?: string }>;
      }>;
      aiGenerationPrompt?: string;
      approvalWorkflow?: Array<{ step: number; role: string; required: boolean; conditions?: string }>;
      tags?: string[];
      isSystem?: boolean;
    },
  ): Promise<GCIContractTemplateEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const existing = await this.templateRepo.findOne({
      where: { organizationId, name: data.name, isActive: true },
    });

    let version = 1;
    if (existing) {
      version = existing.version + 1;
      existing.isActive = false;
      await this.templateRepo.save(existing);
    }

    const template = this.templateRepo.create({
      organizationId,
      name: data.name,
      version,
      description: data.description,
      contractType: data.contractType,
      content: data.content,
      variables: data.variables,
      standardClauses: data.standardClauses,
      aiGenerationPrompt: data.aiGenerationPrompt,
      approvalWorkflow: data.approvalWorkflow,
      tags: data.tags || [],
      isActive: true,
      isSystem: data.isSystem || false,
      createdBy: userId,
    });

    const saved = await this.templateRepo.save(template);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.template.create',
      entityType: 'gci_contract_template',
      entityId: saved.id,
    });

    return saved;
  }

  async getTemplates(
    organizationId: string,
    filters?: { contractType?: ContractType; isActive?: boolean },
  ): Promise<GCIContractTemplateEntity[]> {
    const query = this.templateRepo.createQueryBuilder('template')
      .where('template.organizationId = :organizationId', { organizationId });

    if (filters?.contractType) {
      query.andWhere('template.contractType = :contractType', { contractType: filters.contractType });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('template.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.orderBy('template.usageCount', 'DESC').addOrderBy('template.createdAt', 'DESC').getMany();
  }

  // ==================== CLAUSE LIBRARY ====================

  async createClauseLibraryEntry(
    organizationId: string,
    userId: string,
    data: {
      clauseType: ClauseType;
      title: string;
      content: string;
      description?: string;
      riskLevel?: ContractRiskLevel;
      category?: string;
      tags?: string[];
      isStandard?: boolean;
      isFallback?: boolean;
      jurisdiction?: string;
      governingLaw?: string;
    },
  ): Promise<GCIClauseLibraryEntity> {
    const org = await this.orgRepo.findOneByOrFail({ id: organizationId });
    const user = await this.userRepo.findOneByOrFail({ id: userId });

    const clause = this.clauseLibraryRepo.create({
      organizationId,
      clauseType: data.clauseType,
      title: data.title,
      content: data.content,
      description: data.description,
      riskLevel: data.riskLevel || ContractRiskLevel.LOW,
      category: data.category,
      tags: data.tags || [],
      isStandard: data.isStandard !== false,
      isFallback: data.isFallback || false,
      jurisdiction: data.jurisdiction,
      governingLaw: data.governingLaw,
      createdBy: userId,
    });

    const saved = await this.clauseLibraryRepo.save(clause);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.clause_library.create',
      entityType: 'gci_clause_library',
      entityId: saved.id,
    });

    return saved;
  }

  async getClauseLibrary(
    organizationId: string,
    filters?: { clauseType?: ClauseType; category?: string; isActive?: boolean },
  ): Promise<GCIClauseLibraryEntity[]> {
    const query = this.clauseLibraryRepo.createQueryBuilder('clause')
      .where('clause.organizationId = :organizationId', { organizationId });

    if (filters?.clauseType) {
      query.andWhere('clause.clauseType = :clauseType', { clauseType: filters.clauseType });
    }
    if (filters?.category) {
      query.andWhere('clause.category = :category', { category: filters.category });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('clause.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.orderBy('clause.usageCount', 'DESC').addOrderBy('clause.createdAt', 'DESC').getMany();
  }

  // ==================== OBLIGATIONS MANAGEMENT ====================

  async getObligations(
    organizationId: string,
    filters?: {
      contractId?: string;
      status?: string;
      partyResponsible?: string;
      dueDateFrom?: Date;
      dueDateTo?: Date;
      assigneeId?: string;
    },
  ): Promise<GCIObligationEntity[]> {
    const query = this.obligationRepo.createQueryBuilder('obligation')
      .where('obligation.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('obligation.contract', 'contract')
      .leftJoinAndSelect('obligation.clause', 'clause')
      .leftJoinAndSelect('obligation.completer', 'completer');

    if (filters?.contractId) {
      query.andWhere('obligation.contractId = :contractId', { contractId: filters.contractId });
    }
    if (filters?.status) {
      query.andWhere('obligation.status = :status', { status: filters.status });
    }
    if (filters?.partyResponsible) {
      query.andWhere('obligation.partyResponsible = :partyResponsible', { partyResponsible: filters.partyResponsible });
    }
    if (filters?.dueDateFrom) {
      query.andWhere('obligation.dueDate >= :dueDateFrom', { dueDateFrom: filters.dueDateFrom });
    }
    if (filters?.dueDateTo) {
      query.andWhere('obligation.dueDate <= :dueDateTo', { dueDateTo: filters.dueDateTo });
    }
    if (filters?.assigneeId) {
      query.andWhere('obligation.escalationContact = :assigneeId', { assigneeId: filters.assigneeId });
    }

    return query.orderBy('obligation.dueDate', 'ASC').getMany();
  }

  async completeObligation(
    organizationId: string,
    userId: string,
    obligationId: string,
    evidence?: Record<string, any>,
  ): Promise<GCIObligationEntity> {
    const obligation = await this.obligationRepo.findOneByOrFail({ id: obligationId, organizationId });

    obligation.status = 'completed';
    obligation.completedAt = new Date();
    obligation.completedBy = userId;
    obligation.evidence = evidence;

    const saved = await this.obligationRepo.save(obligation);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.obligation.complete',
      entityType: 'gci_obligation',
      entityId: obligationId,
    });

    return saved;
  }

  // ==================== AMENDMENTS ====================

  async createAmendment(
    organizationId: string,
    userId: string,
    data: {
      contractId: string;
      title: string;
      description: string;
      changes: Array<{
        clauseId: string;
        clauseTitle: string;
        changeType: 'add' | 'modify' | 'remove';
        oldText?: string;
        newText: string;
        reason: string;
      }>;
      effectiveDate?: Date;
    },
  ): Promise<GCIAmendmentEntity> {
    const contract = await this.contractRepo.findOneByOrFail({ id: data.contractId, organizationId });

    const lastAmendment = await this.amendmentRepo.findOne({
      where: { contractId: data.contractId },
      order: { amendmentNumber: 'DESC' },
    });

    const amendmentNumber = (lastAmendment?.amendmentNumber || 0) + 1;

    const amendment = this.amendmentRepo.create({
      organizationId,
      contractId: data.contractId,
      amendmentNumber,
      title: data.title,
      description: data.description,
      changes: data.changes,
      status: 'draft',
      effectiveDate: data.effectiveDate,
      createdBy: userId,
    });

    const saved = await this.amendmentRepo.save(amendment);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'gci.amendment.create',
      entityType: 'gci_amendment',
      entityId: saved.id,
    });

    return saved;
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkObligationReminders(): Promise<void> {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const dayAfterTomorrow = new Date(tomorrow);
    dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 1);

    const obligations = await this.obligationRepo.find({
      where: {
        status: 'pending',
        dueDate: Between(tomorrow, dayAfterTomorrow),
        reminderSent: false,
      },
      relations: ['contract'],
    });

    for (const obligation of obligations) {
      if (obligation.escalationContact) {
        await this.notificationService.sendInApp(obligation.escalationContact, {
          type: 'obligation_due_soon',
          title: `Obligation Due Soon: ${obligation.title}`,
          body: `Obligation "${obligation.title}" from contract ${obligation.contract.contractNumber} is due tomorrow`,
          priority: 'high',
          metadata: { entityType: 'gci_obligation', entityId: obligation.id },
        });
      }
      obligation.reminderSent = true;
      await this.obligationRepo.save(obligation);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkContractExpirations(): Promise<void> {
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const contracts = await this.contractRepo.find({
      where: {
        status: In([ContractStatus.ACTIVE, ContractStatus.SIGNED]),
        expirationDate: LessThan(thirtyDaysFromNow),
        autoRenewal: true,
      },
    });

    for (const contract of contracts) {
      // Notify contract owner
      await this.notificationService.sendInApp(contract.ownedBy, {
        type: 'contract_renewal_approaching',
        title: `Contract Renewal Approaching: ${contract.contractNumber}`,
        body: `Contract "${contract.title}" with ${contract.counterpartyName} expires in ${contract.renewalNoticeDays} days. Auto-renewal is enabled.`,
        priority: 'medium',
        metadata: { entityType: 'gci_contract', entityId: contract.id },
      });
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async processPendingAIJobs(): Promise<void> {
    const pendingJobs = await this.aiJobRepo.find({
      where: { status: 'pending' },
      take: 10,
      order: { createdAt: 'ASC' },
    });

    for (const job of pendingJobs) {
      if (!this.runningJobs.has(job.id)) {
        this.runContractAnalysis(job.id).catch(err => this.logger.error(`Job ${job.id} failed:`, err));
      }
    }
  }
}
