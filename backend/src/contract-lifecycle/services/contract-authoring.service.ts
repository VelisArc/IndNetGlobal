import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ContractEntity,
  ContractType,
  ContractStatus,
  ContractCategory,
  ContractParties,
  ContractTerms,
  ContractFinancials,
} from '../entities/contract.entity';
import {
  ContractTemplateEntity,
  TemplateCategory,
  TemplateStructure,
} from '../entities/contract-template.entity';
import {
  ContractClauseEntity,
  ClauseType,
  ClauseStatus,
  ClauseContent,
} from '../entities/contract-clause.entity';

interface CreateContractFromTemplateInput {
  organizationId: string;
  templateId: string;
  contractNumber: string;
  title: string;
  type: ContractType;
  category?: ContractCategory;
  counterpartyId: string;
  parties: ContractParties;
  terms: ContractTerms;
  financials: ContractFinancials;
  variableValues: Record<string, any>;
  createdBy: string;
}

interface CreateTemplateInput {
  organizationId?: string;
  name: string;
  contractType: string;
  category: TemplateCategory;
  description?: string;
  structure: TemplateStructure;
  metadata?: any;
  defaultValues?: Record<string, any>;
  isSystem?: boolean;
  createdBy: string;
}

interface ClauseLibrarySearch {
  clauseType?: ClauseType;
  contractType?: string;
  jurisdiction?: string;
  riskLevel?: 'low' | 'medium' | 'high' | 'critical';
  negotiability?: 'non_negotiable' | 'limited' | 'flexible';
  keywords?: string[];
  limit?: number;
}

@Injectable()
export class ContractAuthoringService {
  private readonly logger = new Logger(ContractAuthoringService.name);

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(ContractTemplateEntity)
    private readonly templateRepo: Repository<ContractTemplateEntity>,
    @InjectRepository(ContractClauseEntity)
    private readonly clauseRepo: Repository<ContractClauseEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ============================================================
  // Template Management
  // ============================================================

  async createTemplate(input: CreateTemplateInput): Promise<ContractTemplateEntity> {
    const template = this.templateRepo.create({
      organizationId: input.organizationId,
      name: input.name,
      contractType: input.contractType,
      category: input.category,
      description: input.description,
      structure: input.structure,
      metadata: input.metadata,
      defaultValues: input.defaultValues,
      isSystem: input.isSystem || false,
      createdBy: input.createdBy,
    });

    const saved = await this.templateRepo.save(template);
    this.eventEmitter.emit('contract.template_created', { template: saved });
    return saved;
  }

  async getTemplate(templateId: string): Promise<ContractTemplateEntity> {
    const template = await this.templateRepo.findOne({ where: { id: templateId } });
    if (!template) throw new NotFoundException('Template not found');
    return template;
  }

  async listTemplates(filters: {
    organizationId?: string;
    contractType?: string;
    category?: TemplateCategory;
    isActive?: boolean;
    isSystem?: boolean;
  } = {}): Promise<ContractTemplateEntity[]> {
    const qb = this.templateRepo.createQueryBuilder('t');

    if (filters.organizationId) qb.andWhere('t.organization_id = :orgId', { orgId: filters.organizationId });
    if (filters.contractType) qb.andWhere('t.contract_type = :type', { type: filters.contractType });
    if (filters.category) qb.andWhere('t.category = :category', { category: filters.category });
    if (filters.isActive !== undefined) qb.andWhere('t.is_active = :isActive', { isActive: filters.isActive });
    if (filters.isSystem !== undefined) qb.andWhere('t.is_system = :isSystem', { isSystem: filters.isSystem });

    return qb.orderBy('t.created_at', 'DESC').getMany();
  }

  async updateTemplate(
    templateId: string,
    updates: Partial<ContractTemplateEntity>,
    updatedBy: string,
  ): Promise<ContractTemplateEntity> {
    const template = await this.getTemplate(templateId);
    Object.assign(template, updates, { updatedBy });
    const saved = await this.templateRepo.save(template);
    this.eventEmitter.emit('contract.template_updated', { template: saved });
    return saved;
  }

  // ============================================================
  // Contract Creation from Template
  // ============================================================

  async createContractFromTemplate(input: CreateContractFromTemplateInput): Promise<ContractEntity> {
    const template = await this.getTemplate(input.templateId);

    // Validate required variables
    const requiredVars = template.structure.variables.filter(v => v.required);
    for (const variable of requiredVars) {
      if (!(variable.name in input.variableValues)) {
        throw new BadRequestException(`Required variable ${variable.name} not provided`);
      }
    }

    // Generate contract content by applying variables
    const clauses = await this.generateClausesFromTemplate(template, input.variableValues);

    const contract = this.contractRepo.create({
      organizationId: input.organizationId,
      contractNumber: input.contractNumber,
      templateId: input.templateId,
      title: input.title,
      type: input.type,
      category: input.category || ContractCategory.BUY_SIDE,
      counterpartyId: input.counterpartyId,
      parties: input.parties,
      terms: input.terms,
      financials: input.financials,
      status: ContractStatus.DRAFT,
      currentVersion: 1,
      createdBy: input.createdBy,
    });

    const saved = await this.contractRepo.save(contract);

    // Create clause instances
    for (const clauseData of clauses) {
      const clause = this.clauseRepo.create({
        contractId: saved.id,
        templateId: template.id,
        title: clauseData.title,
        clauseType: clauseData.clauseType,
        sectionNumber: clauseData.sectionNumber,
        displayOrder: clauseData.displayOrder,
        content: clauseData.content,
        status: ClauseStatus.STANDARD,
        isRequired: clauseData.isRequired,
        isStandard: true,
        createdBy: input.createdBy,
      });
      await this.clauseRepo.save(clause);
    }

    // Update template usage count
    template.usageCount += 1;
    await this.templateRepo.save(template);

    this.eventEmitter.emit('contract.created_from_template', { contract: saved, templateId: input.templateId });
    return saved;
  }

  private async generateClausesFromTemplate(
    template: ContractTemplateEntity,
    variableValues: Record<string, any>,
  ): Promise<Array<{
    title: string;
    clauseType: ClauseType;
    sectionNumber: string;
    displayOrder: number;
    content: ClauseContent;
    isRequired: boolean;
  }>> {
    const clauses = [];

    for (const section of template.structure.sections) {
      for (const clauseId of section.clauses) {
        const templateClause = await this.clauseRepo.findOne({ where: { id: clauseId } });
        if (!templateClause) continue;

        // Apply variable substitution
        const content = this.applyVariables(templateClause.content, variableValues);

        clauses.push({
          title: templateClause.title,
          clauseType: templateClause.clauseType,
          sectionNumber: section.id,
          displayOrder: templateClause.displayOrder,
          content,
          isRequired: templateClause.isRequired,
        });
      }
    }

    return clauses;
  }

  private applyVariables(content: ClauseContent, variables: Record<string, any>): ClauseContent {
    let text = content.text;
    const appliedVariables = [];

    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      if (text.includes(placeholder)) {
        text = text.replace(new RegExp(placeholder, 'g'), String(value));
        appliedVariables.push({ name: key, value, type: typeof value });
      }
    }

    // Also apply to alternative versions
    const alternativeVersions = content.alternativeVersions?.map(v => ({
      ...v,
      text: this.applyVariablesToText(v.text, variables),
    }));

    return {
      ...content,
      text,
      variables: appliedVariables,
      alternativeVersions,
    };
  }

  private applyVariablesToText(text: string, variables: Record<string, any>): string {
    let result = text;
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      result = result.replace(new RegExp(placeholder, 'g'), String(value));
    }
    return result;
  }

  // ============================================================
  // Clause Library
  // ============================================================

  async searchClauseLibrary(search: ClauseLibrarySearch): Promise<ContractClauseEntity[]> {
    const qb = this.clauseRepo.createQueryBuilder('c')
      .where('c.is_standard = true')
      .andWhere('c.status IN (:...statuses)', { statuses: [ClauseStatus.STANDARD, ClauseStatus.APPROVED] });

    if (search.clauseType) qb.andWhere('c.clause_type = :clauseType', { clauseType: search.clauseType });
    if (search.riskLevel) qb.andWhere('c.metadata->>\'riskLevel\' = :riskLevel', { riskLevel: search.riskLevel });
    if (search.negotiability) qb.andWhere('c.metadata->>\'negotiability\' = :negotiability', { negotiability: search.negotiability });
    if (search.keywords?.length) {
      qb.andWhere(
        '(c.title ILIKE ANY(:keywords) OR c.content->>\'text\' ILIKE ANY(:keywords))',
        { keywords: search.keywords.map(k => `%${k}%`) },
      );
    }

    qb.orderBy('c.clause_type', 'ASC').addOrderBy('c.title', 'ASC');

    if (search.limit) qb.take(search.limit);

    return qb.getMany();
  }

  async getClauseById(clauseId: string): Promise<ContractClauseEntity> {
    const clause = await this.clauseRepo.findOne({ where: { id: clauseId } });
    if (!clause) throw new NotFoundException('Clause not found');
    return clause;
  }

  async createStandardClause(clause: {
    title: string;
    clauseType: ClauseType;
    content: ClauseContent;
    metadata?: any;
    isRequired?: boolean;
    createdBy: string;
  }): Promise<ContractClauseEntity> {
    const standardClause = this.clauseRepo.create({
      title: clause.title,
      clauseType: clause.clauseType,
      content: clause.content,
      metadata: clause.metadata,
      status: ClauseStatus.STANDARD,
      isRequired: clause.isRequired || false,
      isStandard: true,
      createdBy: clause.createdBy,
    });

    const saved = await this.clauseRepo.save(standardClause);
    this.eventEmitter.emit('contract.standard_clause_created', { clause: saved });
    return saved;
  }

  // ============================================================
  // Contract Document Generation
  // ============================================================

  async generateContractDocument(contractId: string): Promise<{
    documentId: string;
    content: string;
    format: 'html' | 'pdf' | 'docx';
  }> {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId },
      relations: ['clauses'],
    });
    if (!contract) throw new NotFoundException('Contract not found');

    // Build document content
    let content = this.buildDocumentContent(contract);

    // In production, would convert to PDF/DOCX using document module
    // For now, return HTML
    return {
      documentId: `doc_${contractId}_${Date.now()}`,
      content,
      format: 'html',
    };
  }

  private buildDocumentContent(contract: ContractEntity): string {
    let html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${contract.title}</title>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; margin: 40px; }
          h1 { color: #1a1a2e; border-bottom: 2px solid #1a1a2e; padding-bottom: 10px; }
          h2 { color: #16213e; margin-top: 30px; }
          h3 { color: #0f3460; }
          .clause { margin: 20px 0; padding: 15px; border-left: 3px solid #e94560; background: #f8f9fa; }
          .clause-title { font-weight: bold; font-size: 1.1em; margin-bottom: 10px; }
          .parties { display: flex; justify-content: space-between; margin: 20px 0; }
          .party { width: 48%; padding: 15px; background: #f8f9fa; border-radius: 5px; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
          th { background: #1a1a2e; color: white; }
          .signature-block { margin-top: 50px; display: flex; justify-content: space-between; }
          .signature-line { border-top: 1px solid #333; width: 200px; text-align: center; padding-top: 5px; }
        </style>
      </head>
      <body>
        <h1>${contract.title}</h1>
        <p><strong>Contract Number:</strong> ${contract.contractNumber}</p>
        <p><strong>Version:</strong> ${contract.currentVersion}</p>
        <p><strong>Status:</strong> ${contract.status}</p>
    `;

    // Parties
    html += `
      <h2>Parties</h2>
      <div class="parties">
        <div class="party">
          <h3>Counterparty</h3>
          <p><strong>${contract.parties.counterparty.legalName}</strong></p>
          <p>${contract.parties.counterparty.address}</p>
          <p>Contact: ${contract.parties.counterparty.contactPerson}</p>
          <p>Email: ${contract.parties.counterparty.contactEmail}</p>
        </div>
        <div class="party">
          <h3>Our Entity</h3>
          <p><strong>${contract.parties.ourEntity.legalName}</strong></p>
          <p>${contract.parties.ourEntity.address}</p>
          <p>Signatory: ${contract.parties.ourEntity.signatory} (${contract.parties.ourEntity.signatoryTitle})</p>
        </div>
      </div>
    `;

    // Key Terms
    html += `
      <h2>Key Terms</h2>
      <table>
        <tr><th>Term</th><th>Value</th></tr>
        <tr><td>Effective Date</td><td>${contract.terms.effectiveDate}</td></tr>
        <tr><td>Expiration Date</td><td>${contract.terms.expirationDate || 'Perpetual'}</td></tr>
        <tr><td>Auto Renewal</td><td>${contract.terms.autoRenewal ? 'Yes' : 'No'}</td></tr>
        <tr><td>Governing Law</td><td>${contract.terms.governingLaw}</td></tr>
        <tr><td>Jurisdiction</td><td>${contract.terms.jurisdiction}</td></tr>
        <tr><td>Dispute Resolution</td><td>${contract.terms.disputeResolution}</td></tr>
        <tr><td>Currency</td><td>${contract.terms.currency}</td></tr>
        <tr><td>Payment Terms</td><td>${contract.terms.paymentTerms}</td></tr>
      </table>
    `;

    // Financials
    html += `
      <h2>Financial Terms</h2>
      <table>
        <tr><th>Item</th><th>Value</th></tr>
        <tr><td>Total Contract Value</td><td>${contract.financials.currency} ${contract.financials.totalValue.toLocaleString()}</td></tr>
        <tr><td>Annual Value</td><td>${contract.financials.currency} ${contract.financials.annualValue.toLocaleString()}</td></tr>
      </table>
    `;

    // Clauses
    if (contract.clauses?.length) {
      html += '<h2>Clauses</h2>';

      // Group by section
      const sections = new Map<string, ContractClauseEntity[]>();
      for (const clause of contract.clauses) {
        const section = clause.sectionNumber || 'General';
        if (!sections.has(section)) sections.set(section, []);
        sections.get(section)!.push(clause);
      }

      for (const [section, clauses] of sections) {
        html += `<h3>Section ${section}</h3>`;
        for (const clause of clauses) {
          html += `
            <div class="clause">
              <div class="clause-title">${clause.sectionNumber || ''} ${clause.title}</div>
              <div>${clause.content.text.replace(/\n/g, '<br>')}</div>
            </div>
          `;
        }
      }
    }

    // Signatures
    html += `
      <h2>Signatures</h2>
      <div class="signature-block">
        <div>
          <div class="signature-line">${contract.parties.counterparty.signatory}</div>
          <div>${contract.parties.counterparty.signatoryTitle}</div>
          <div>${contract.parties.counterparty.legalName}</div>
          <div>Date: _______________</div>
        </div>
        <div>
          <div class="signature-line">${contract.parties.ourEntity.signatory}</div>
          <div>${contract.parties.ourEntity.signatoryTitle}</div>
          <div>${contract.parties.ourEntity.legalName}</div>
          <div>Date: _______________</div>
        </div>
      </div>
    </body>
    </html>
    `;

    return html;
  }

  // ============================================================
  // Contract Versioning
  // ============================================================

  async createAmendment(
    contractId: string,
    amendment: {
      title: string;
      description: string;
      changes: Array<{
        type: 'add_clause' | 'modify_clause' | 'remove_clause' | 'modify_term' | 'modify_financial';
        targetId: string;
        newValue?: any;
        reason: string;
      }>;
      createdBy: string;
    },
  ): Promise<ContractEntity> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    const amendmentNumber = contract.amendmentNumber + 1;

    // Create new version
    const newContract = this.contractRepo.create({
      organizationId: contract.organizationId,
      contractNumber: `${contract.contractNumber}-A${amendmentNumber}`,
      templateId: contract.templateId,
      title: amendment.title,
      type: contract.type,
      category: contract.category,
      counterpartyId: contract.counterpartyId,
      parties: contract.parties,
      terms: contract.terms,
      financials: contract.financials,
      status: ContractStatus.IN_NEGOTIATION,
      currentVersion: contract.currentVersion + 1,
      parentContractId: contract.id,
      amendmentNumber,
      createdBy: amendment.createdBy,
    });

    const saved = await this.contractRepo.save(newContract);
    this.eventEmitter.emit('contract.amendment_created', { originalContract: contract, amendment: saved });
    return saved;
  }
}
