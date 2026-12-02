import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  ContractClause,
  ClauseCategory,
  ClauseRiskLevel,
  ClauseStatus,
  ExtractionMethod,
} from './entities/contract-clause-intelligence.entity';
import { ContractClauseTemplate } from './entities/contract-clause-intelligence.entity';
import { ContractClauseExtractionJob } from './entities/contract-clause-intelligence.entity';
import {
  requireFields,
  requireString,
  requireNumber,
  requireEnum,
  requireBoolean,
  parsePagination,
} from '../utils/validation.util';
import { AuditService } from '../audit/audit.service';

interface Actor {
  id: string;
  organization_id: string;
}

const DEFAULT_CONFIDENCE = 0.85;

@Injectable()
export class ContractClauseIntelligenceService {
  private readonly logger = new Logger(ContractClauseIntelligenceService.name);

  constructor(
    @InjectRepository(ContractClause)
    private readonly clauseRepo: Repository<ContractClause>,
    @InjectRepository(ContractClauseTemplate)
    private readonly templateRepo: Repository<ContractClauseTemplate>,
    @InjectRepository(ContractClauseExtractionJob)
    private readonly jobRepo: Repository<ContractClauseExtractionJob>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  // ========================================================================
  // Clauses
  // ========================================================================

  async listClauses(
    orgId: string,
    filters: {
      contract_id?: string;
      category?: string;
      risk_level?: string;
      status?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.contract_id) where.contract_id = filters.contract_id;
    if (filters.category) where.category = filters.category;
    if (filters.risk_level) where.risk_level = filters.risk_level;
    if (filters.status) where.status = filters.status;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );

    const [clauses, total] = await this.clauseRepo.findAndCount({
      where,
      order: { risk_score: 'DESC', created_at: 'DESC' },
      skip,
      take,
    });

    return {
      data: clauses.map((c) => this.serializeClause(c)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  async getClause(orgId: string, id: string) {
    const clause = await this.clauseRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!clause) throw new NotFoundException('Contract clause not found');
    return this.serializeClause(clause);
  }

  async reviewClause(
    actor: Actor,
    id: string,
    status: string,
    riskLevel?: string,
    riskScore?: number,
    reviewNotes?: string,
    suggestedRevision?: string,
  ) {
    const orgId = actor.organization_id;
    const newStatus = requireEnum(
      status,
      'status',
      Object.values(ClauseStatus),
    );
    const clause = await this.clauseRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!clause) throw new NotFoundException('Contract clause not found');

    clause.status = newStatus;
    if (riskLevel !== undefined) {
      clause.risk_level = requireEnum(
        riskLevel,
        'risk_level',
        Object.values(ClauseRiskLevel),
      );
    }
    if (riskScore !== undefined) {
      clause.risk_score = requireNumber(riskScore, 'risk_score', {
        min: 0,
        max: 100,
      });
    }
    if (reviewNotes !== undefined) clause.review_notes = reviewNotes;
    if (suggestedRevision !== undefined)
      clause.suggested_revision = suggestedRevision;
    clause.reviewed_by = actor.id || null;
    const saved = await this.clauseRepo.save(clause);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'contract.clause_reviewed',
      resource_type: 'contract_clause',
      resource_id: saved.id,
      metadata: {
        contract_id: saved.contract_id,
        category: saved.category,
        previous_status: clause.status,
        new_status: saved.status,
        risk_level: saved.risk_level,
      },
    });

    return this.serializeClause(saved);
  }

  // ========================================================================
  // Extraction Engine
  // ========================================================================

  async extractClauses(actor: Actor, options: any) {
    const orgId = actor.organization_id;
    requireFields(options, ['contract_id', 'contract_text']);

    const contractId = requireString(options.contract_id, 'contract_id', {
      min: 1,
      max: 100,
    });
    const contractName = requireString(
      options.contract_name,
      'contract_name',
    ) || null;
    const contractText = requireString(options.contract_text, 'contract_text', {
      min: 10,
    });
    const method = requireEnum(
      options.method || ExtractionMethod.NLP_RULE_BASED,
      'method',
      Object.values(ExtractionMethod),
    );

    const job = this.jobRepo.create({
      organization_id: orgId,
      contract_id: contractId,
      status: 'running',
      clauses_found: 0,
      clauses_high_risk: 0,
      created_by: actor.id || null,
    });
    const savedJob = await this.jobRepo.save(job);

    try {
      const clauses = this.runClauseExtraction(
        contractText,
        contractId,
        contractName,
        method,
      );

      const created: ContractClause[] = [];
      let highRisk = 0;
      for (const c of clauses) {
        const entity = this.clauseRepo.create({
          organization_id: orgId,
          contract_id: c.contract_id,
          contract_name: contractName,
          category: c.category,
          clause_type: c.clause_type,
          clause_text: c.clause_text,
          start_position: c.start_position,
          end_position: c.end_position,
          risk_level: c.risk_level,
          risk_score: c.risk_score,
          risk_factors: c.risk_factors || null,
          status: ClauseStatus.DETECTED,
          extraction_method: method,
          confidence_score: c.confidence_score,
          extracted_entities: c.extracted_entities || null,
          suggested_revision: c.suggested_revision || null,
          created_by: actor.id || null,
        });
        const saved = await this.clauseRepo.save(entity);
        created.push(saved);
        if (c.risk_level === ClauseRiskLevel.HIGH || c.risk_level === ClauseRiskLevel.CRITICAL) {
          highRisk++;
        }
      }

      savedJob.status = 'completed';
      savedJob.clauses_found = created.length;
      savedJob.clauses_high_risk = highRisk;
      savedJob.completed_at = new Date();
      await this.jobRepo.save(savedJob);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'contract.clauses_extracted',
        resource_type: 'contract',
        resource_id: contractId,
        metadata: {
          contract_name: contractName,
          clauses_found: created.length,
          high_risk: highRisk,
          method,
        },
      });

      return {
        job_id: savedJob.id,
        contract_id: contractId,
        contract_name: contractName,
        status: savedJob.status,
        clauses_found: created.length,
        clauses_high_risk: highRisk,
        clauses: created.map((c) => this.serializeClause(c)),
        completed_at: savedJob.completed_at,
      };
    } catch (error: any) {
      savedJob.status = 'failed';
      savedJob.error_message = error?.message || String(error);
      savedJob.completed_at = new Date();
      await this.jobRepo.save(savedJob);
      throw new BadRequestException(
        `Clause extraction failed: ${savedJob.error_message}`,
      );
    }
  }

  private runClauseExtraction(
    text: string,
    contractId: string,
    contractName: string | null,
    method: ExtractionMethod,
  ) {
    const clauses: Array<{
      contract_id: string;
      category: ClauseCategory;
      clause_type: string;
      clause_text: string;
      start_position: number;
      end_position: number;
      risk_level: ClauseRiskLevel;
      risk_score: number;
      risk_factors: Record<string, any>;
      confidence_score: number;
      extracted_entities: Record<string, any>;
      suggested_revision: string | null;
    }> = [];

    const lower = text.toLowerCase();

    // Clause detection patterns: category -> [regex patterns, keywords]
    const patterns: Array<{
      category: ClauseCategory;
      clauseType: string;
      regex: RegExp;
      keywords: string[];
      baseRisk: ClauseRiskLevel;
      baseScore: number;
    }> = [
      {
        category: ClauseCategory.PAYMENT_TERMS,
        clauseType: 'Payment Terms',
        regex: /(payment terms|net\s*\d+|payment schedule|invoice|payable within|due within)/i,
        keywords: ['net 30', 'net 60', 'net 90', 'payment', 'invoice', 'due'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 45,
      },
      {
        category: ClauseCategory.TERMINATION,
        clauseType: 'Termination',
        regex: /(terminat|termination for cause|termination for convenience|end of this agreement)/i,
        keywords: ['terminate', 'termination', 'for cause', 'for convenience'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 65,
      },
      {
        category: ClauseCategory.CONFIDENTIALITY,
        clauseType: 'Confidentiality',
        regex: /(confidential|non-disclosure|nda|proprietary information)/i,
        keywords: ['confidential', 'non-disclosure', 'proprietary'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 40,
      },
      {
        category: ClauseCategory.LIABILITY,
        clauseType: 'Limitation of Liability',
        regex: /(liability|limitation of liability|liable for|damages|indirect|consequential)/i,
        keywords: ['liability', 'liable', 'damages', 'consequential'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 70,
      },
      {
        category: ClauseCategory.INDEMNIFICATION,
        clauseType: 'Indemnification',
        regex: /(indemnif|indemnify|hold harmless|defend)/i,
        keywords: ['indemnify', 'indemnification', 'hold harmless'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 68,
      },
      {
        category: ClauseCategory.WARRANTY,
        clauseType: 'Warranty',
        regex: /(warrant|warranty|as is|fitness|merchantability)/i,
        keywords: ['warranty', 'as is', 'fitness', 'merchantability'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 42,
      },
      {
        category: ClauseCategory.IP_OWNERSHIP,
        clauseType: 'Intellectual Property Ownership',
        regex: /(intellectual property|ip|copyright|patent|trademark|ownership|work product)/i,
        keywords: ['intellectual property', 'copyright', 'patent', 'trademark'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 60,
      },
      {
        category: ClauseCategory.SLA,
        clauseType: 'Service Level Agreement',
        regex: /(service level|sla|uptime|response time|availability|penalty|credit)/i,
        keywords: ['sla', 'uptime', 'response time', 'availability'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 50,
      },
      {
        category: ClauseCategory.NON_COMPETE,
        clauseType: 'Non-Compete',
        regex: /(non-compete|non compete|noncompetition|competing business)/i,
        keywords: ['non-compete', 'non compete', 'noncompetition'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 72,
      },
      {
        category: ClauseCategory.GOVERNING_LAW,
        clauseType: 'Governing Law',
        regex: /(governing law|jurisdiction|laws of|courts of|venue)/i,
        keywords: ['governing law', 'jurisdiction', 'venue'],
        baseRisk: ClauseRiskLevel.LOW,
        baseScore: 25,
      },
      {
        category: ClauseCategory.DISPUTE_RESOLUTION,
        clauseType: 'Dispute Resolution',
        regex: /(dispute|arbitration|mediation|litigation|resolution)/i,
        keywords: ['dispute', 'arbitration', 'mediation', 'litigation'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 48,
      },
      {
        category: ClauseCategory.FORCE_MAJEURE,
        clauseType: 'Force Majeure',
        regex: /(force majeure|act of god|unforeseeable|beyond reasonable control)/i,
        keywords: ['force majeure', 'act of god'],
        baseRisk: ClauseRiskLevel.LOW,
        baseScore: 30,
      },
      {
        category: ClauseCategory.ASSIGNMENT,
        clauseType: 'Assignment',
        regex: /(assign|assignment|transfer|delegate)/i,
        keywords: ['assignment', 'assign', 'transfer'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 38,
      },
      {
        category: ClauseCategory.PRICING,
        clauseType: 'Pricing',
        regex: /(price|pricing|fee|rate|cost|consideration|payment amount)/i,
        keywords: ['price', 'fee', 'rate', 'cost', 'consideration'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 44,
      },
      {
        category: ClauseCategory.DELIVERY,
        clauseType: 'Delivery',
        regex: /(deliver|delivery|lead time|shipping|fulfillment)/i,
        keywords: ['delivery', 'lead time', 'shipping', 'fulfillment'],
        baseRisk: ClauseRiskLevel.LOW,
        baseScore: 32,
      },
      {
        category: ClauseCategory.ACCEPTANCE,
        clauseType: 'Acceptance',
        regex: /(acceptance|accept|inspect|approval|accepted)/i,
        keywords: ['acceptance', 'accept', 'inspect', 'approval'],
        baseRisk: ClauseRiskLevel.LOW,
        baseScore: 30,
      },
      {
        category: ClauseCategory.AUDIT_RIGHTS,
        clauseType: 'Audit Rights',
        regex: /(audit|inspect|right to audit|examine records)/i,
        keywords: ['audit', 'inspect', 'examine'],
        baseRisk: ClauseRiskLevel.MEDIUM,
        baseScore: 46,
      },
      {
        category: ClauseCategory.DATA_PROTECTION,
        clauseType: 'Data Protection',
        regex: /(data protection|personal data|gdpr|privacy|data processing|pii)/i,
        keywords: ['data protection', 'gdpr', 'privacy', 'personal data', 'pii'],
        baseRisk: ClauseRiskLevel.HIGH,
        baseScore: 66,
      },
    ];

    for (const p of patterns) {
      if (!p.regex.test(text)) continue;

      // Find all matches
      const regex = new RegExp(p.regex.source, 'gi');
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const start = Math.max(0, match.index - 120);
        const end = Math.min(text.length, match.index + match[0].length + 200);
        const clauseText = text.slice(start, end).trim();

        // Risk adjustment: boost for absolute terms
        let riskScore = p.baseScore;
        const riskFactors: Record<string, any> = { base_category: p.category };
        const absTerms = ['unlimited', 'sole discretion', 'immediately', 'without notice', 'at any time'];
        for (const term of absTerms) {
          if (clauseText.toLowerCase().includes(term)) {
            riskScore += 10;
            (riskFactors.absolutes_terms || (riskFactors.absolutes_terms = [])).push(term);
          }
        }
        riskScore = Math.min(100, Math.max(0, riskScore));

        let riskLevel: ClauseRiskLevel;
        if (riskScore >= 75) riskLevel = ClauseRiskLevel.CRITICAL;
        else if (riskScore >= 60) riskLevel = ClauseRiskLevel.HIGH;
        else if (riskScore >= 40) riskLevel = ClauseRiskLevel.MEDIUM;
        else riskLevel = ClauseRiskLevel.LOW;

        // Extracted entities (simple keyword presence)
        const extractedEntities: Record<string, any> = {};
        for (const kw of p.keywords) {
          if (clauseText.toLowerCase().includes(kw.toLowerCase())) {
            extractedEntities[kw] = true;
          }
        }

        clauses.push({
          contract_id: contractId,
          category: p.category,
          clause_type: p.clauseType,
          clause_text: clauseText,
          start_position: start,
          end_position: end,
          risk_level: riskLevel,
          risk_score: riskScore,
          risk_factors: riskFactors,
          confidence_score: DEFAULT_CONFIDENCE,
          extracted_entities: extractedEntities,
          suggested_revision: null,
        });
      }
    }

    // Sort by risk score descending
    clauses.sort((a, b) => b.risk_score - a.risk_score);
    return clauses;
  }

  // ========================================================================
  // Extractions (jobs)
  // ========================================================================

  async listExtractions(
    orgId: string,
    filters: { contract_id?: string; status?: string } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.contract_id) where.contract_id = filters.contract_id;
    if (filters.status) where.status = filters.status;

    const jobs = await this.jobRepo.find({
      where,
      order: { created_at: 'DESC' },
    });
    return jobs.map((j) => ({
      id: j.id,
      contract_id: j.contract_id,
      status: j.status,
      clauses_found: j.clauses_found,
      clauses_high_risk: j.clauses_high_risk,
      error_message: j.error_message,
      created_by: j.created_by,
      created_at: j.created_at,
      completed_at: j.completed_at,
    }));
  }

  // ========================================================================
  // Templates
  // ========================================================================

  async listTemplates(
    orgId: string,
    filters: { category?: string; is_default?: boolean } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.category) where.category = filters.category;
    if (filters.is_default !== undefined) where.is_default = filters.is_default;
    where.is_active = true;

    const templates = await this.templateRepo.find({
      where,
      order: { category: 'ASC', template_name: 'ASC' },
    });
    return templates.map((t) => ({
      id: t.id,
      category: t.category,
      template_name: t.template_name,
      clause_text: t.clause_text,
      risk_level: t.risk_level,
      risk_score: t.risk_score,
      is_default: t.is_default,
      is_active: t.is_active,
      description: t.description,
      created_at: t.created_at,
    }));
  }

  async createTemplate(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['category', 'template_name', 'clause_text']);

    const category = requireEnum(
      body.category,
      'category',
      Object.values(ClauseCategory),
    );
    const templateName = requireString(body.template_name, 'template_name', {
      min: 3,
      max: 200,
    });
    const clauseText = requireString(body.clause_text, 'clause_text', {
      min: 10,
    });
    const riskLevel = requireEnum(
      body.risk_level || ClauseRiskLevel.MEDIUM,
      'risk_level',
      Object.values(ClauseRiskLevel),
    );
    const riskScore = requireNumber(body.risk_score, 'risk_score', {
      min: 0,
      max: 100,
    }) || 50;
    const isDefault = requireBoolean(body.is_default, false);
    const isActive = requireBoolean(body.is_active, true);

    // If setting as default, unset other defaults for this category+org
    if (isDefault) {
      await this.templateRepo.update(
        { organization_id: orgId, category },
        { is_default: false },
      );
    }

    const template = this.templateRepo.create({
      organization_id: orgId,
      category,
      template_name: templateName,
      clause_text: clauseText,
      risk_level: riskLevel,
      risk_score: riskScore,
      is_default: isDefault,
      is_active: isActive,
      description: requireString(body.description, 'description') || null,
      created_by: actor.id || null,
    });
    const saved = await this.templateRepo.save(template);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'contract.clause_template_created',
      resource_type: 'contract_clause_template',
      resource_id: saved.id,
      metadata: { category: saved.category, template_name: saved.template_name },
    });

    return {
      id: saved.id,
      category: saved.category,
      template_name: saved.template_name,
      risk_level: saved.risk_level,
      risk_score: saved.risk_score,
      is_default: saved.is_default,
      created_at: saved.created_at,
    };
  }

  // ========================================================================
  // Dashboard
  // ========================================================================

  async getDashboard(orgId: string) {
    const [total, highRisk, critical, byCategory, byRisk, byStatus, recent] =
      await Promise.all([
        this.clauseRepo.count({ where: { organization_id: orgId } }),
        this.clauseRepo.count({
          where: { organization_id: orgId, risk_level: ClauseRiskLevel.HIGH },
        }),
        this.clauseRepo.count({
          where: { organization_id: orgId, risk_level: ClauseRiskLevel.CRITICAL },
        }),
        this.categoryBreakdown(orgId),
        this.riskBreakdown(orgId),
        this.statusBreakdown(orgId),
        this.recentClauses(orgId),
      ]);

    return {
      total_clauses: total,
      high_risk_clauses: highRisk,
      critical_clauses: critical,
      by_category: byCategory,
      by_risk: byRisk,
      by_status: byStatus,
      recent_clauses: recent,
      generated_at: new Date(),
    };
  }

  async getContractSummary(orgId: string, contractId: string) {
    const clauses = await this.clauseRepo.find({
      where: { organization_id: orgId, contract_id: contractId },
      order: { risk_score: 'DESC' },
    });

    const total = clauses.length;
    const highRisk = clauses.filter(
      (c) => c.risk_level === ClauseRiskLevel.HIGH || c.risk_level === ClauseRiskLevel.CRITICAL,
    ).length;
    const avgScore =
      total > 0
        ? Math.round(
            (clauses.reduce((sum, c) => sum + c.risk_score, 0) / total) *
              100,
          ) / 100
        : 0;

    const byCategory: Record<string, number> = {};
    for (const c of clauses) {
      byCategory[c.category] = (byCategory[c.category] || 0) + 1;
    }

    const unreviewed = clauses.filter(
      (c) => c.status === ClauseStatus.DETECTED,
    ).length;

    return {
      contract_id: contractId,
      total_clauses: total,
      high_risk_clauses: highRisk,
      average_risk_score: avgScore,
      unreviewed_clauses: unreviewed,
      by_category: byCategory,
      clauses: clauses.map((c) => this.serializeClause(c)),
      generated_at: new Date(),
    };
  }

  private async categoryBreakdown(orgId: string) {
    const rows = await this.clauseRepo.find({
      where: { organization_id: orgId },
      select: ['category', 'id'],
    });
    const breakdown: Record<string, number> = {};
    for (const r of rows) breakdown[r.category] = (breakdown[r.category] || 0) + 1;
    return breakdown;
  }

  private async riskBreakdown(orgId: string) {
    const rows = await this.clauseRepo.find({
      where: { organization_id: orgId },
      select: ['risk_level', 'id'],
    });
    const breakdown: Record<string, number> = {};
    for (const r of rows) breakdown[r.risk_level] = (breakdown[r.risk_level] || 0) + 1;
    return breakdown;
  }

  private async statusBreakdown(orgId: string) {
    const rows = await this.clauseRepo.find({
      where: { organization_id: orgId },
      select: ['status', 'id'],
    });
    const breakdown: Record<string, number> = {};
    for (const r of rows) breakdown[r.status] = (breakdown[r.status] || 0) + 1;
    return breakdown;
  }

  private async recentClauses(orgId: string) {
    const rows = await this.clauseRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 10,
    });
    return rows.map((c) => ({
      id: c.id,
      contract_id: c.contract_id,
      contract_name: c.contract_name,
      category: c.category,
      clause_type: c.clause_type,
      risk_level: c.risk_level,
      risk_score: c.risk_score,
      status: c.status,
      created_at: c.created_at,
    }));
  }

  private serializeClause(c: ContractClause) {
    return {
      id: c.id,
      contract_id: c.contract_id,
      contract_name: c.contract_name,
      category: c.category,
      clause_type: c.clause_type,
      clause_text: c.clause_text,
      start_position: c.start_position,
      end_position: c.end_position,
      risk_level: c.risk_level,
      risk_score: c.risk_score,
      risk_factors: c.risk_factors,
      status: c.status,
      extraction_method: c.extraction_method,
      confidence_score: Number(c.confidence_score || 0),
      extracted_entities: c.extracted_entities,
      suggested_revision: c.suggested_revision,
      review_notes: c.review_notes,
      reviewed_by: c.reviewed_by,
      created_by: c.created_by,
      created_at: c.created_at,
      updated_at: c.updated_at,
    };
  }
}
