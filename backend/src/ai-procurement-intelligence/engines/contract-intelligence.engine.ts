import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';

import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { User } from '../../iam/entities/user.entity';

import {
  ContractAnalysis,
  ContractClause,
  ContractRisk,
  ContractAnalysisStatus,
  ContractType,
  ContractRiskLevel,
  ClauseCategory,
  ClauseRiskLevel,
  ClauseStandardness,
  RiskCategory,
  RiskLikelihood,
  RiskImpact,
  RiskStatus,
} from '../entities';

interface ClauseAnalysis {
  clause_number: string;
  title: string;
  category: ClauseCategory;
  text: string;
  risk_level: ClauseRiskLevel;
  risk_score: number;
  standardness: ClauseStandardness;
  is_favorable: boolean;
  favorability_score: number;
  key_obligations: any[];
  key_rights: any[];
  recommendations: any[];
}

interface RiskAnalysis {
  title: string;
  description: string;
  category: RiskCategory;
  likelihood: RiskLikelihood;
  impact: RiskImpact;
  risk_score: number;
  risk_level: string;
  financial_exposure: number;
  mitigation_strategy: string;
  mitigation_actions: any[];
}

@Injectable()
export class ContractIntelligenceEngine {
  private readonly logger = new Logger(ContractIntelligenceEngine.name);

  // Clause patterns for extraction
  private readonly clausePatterns = {
    [ClauseCategory.PAYMENT]: [/payment terms?/i, /net \d+/i, /invoice/i, /billing/i, /price/i, /fee/i],
    [ClauseCategory.DELIVERY]: [/delivery/i, /shipment/i, /lead time/i, /delivery date/i, /ship date/i, /logistics/i],
    [ClauseCategory.PERFORMANCE]: [/performance/i, /service level/i, /sla/i, /uptime/i, /availability/i, /quality/i],
    [ClauseCategory.WARRANTY]: [/warranty/i, /guarantee/i, /defect/i, /warranty period/i],
    [ClauseCategory.INDEMNIFICATION]: [/indemnif/i, /hold harmless/i, /indemnity/i],
    [ClauseCategory.LIMITATION_OF_LIABILITY]: [/limitation of liability/i, /liability cap/i, /consequential damages/i, /limitation on liability/i],
    [ClauseCategory.TERMINATION]: [/terminat/i, /termination/i, /cancel/i, /exit/i, /notice period/i],
    [ClauseCategory.CONFIDENTIALITY]: [/confidential/i, /non-disclosure/i, /nda/i, /proprietary information/i],
    [ClauseCategory.INTELLECTUAL_PROPERTY]: [/intellectual property/i, /ip rights/i, /copyright/i, /patent/i, /trade secret/i, /ownership/i],
    [ClauseCategory.FORCE_MAJEURE]: [/force majeure/i, /act of god/i, /unforeseeable/i],
    [ClauseCategory.DISPUTE_RESOLUTION]: [/dispute/i, /arbitrat/i, /mediat/i, /jurisdiction/i, /governing law/i],
    [ClauseCategory.GOVERNING_LAW]: [/governing law/i, /applicable law/i, /jurisdiction/i],
    [ClauseCategory.INSURANCE]: [/insurance/i, /coverage/i, /policy/i, /certificate of insurance/i],
    [ClauseCategory.COMPLIANCE]: [/compliance/i, /regulatory/i, /law/i, /regulation/i, /standard/i],
    [ClauseCategory.DATA_PROTECTION]: [/data protect/i, /privacy/i, /gdpr/i, /personal data/i, /data security/i],
    [ClauseCategory.AUDIT_RIGHTS]: [/audit/i, /inspect/i, /right to audit/i, /records/i],
    [ClauseCategory.CHANGE_CONTROL]: [/change control/i, /change order/i, /amendment/i, /modification/i],
    [ClauseCategory.SLA]: [/service level/i, /sla/i, /performance metric/i, /kpi/i],
    [ClauseCategory.PENALTIES]: [/penalt/i, /liquidated damages/i, /fine/i, /charge/i],
  };

  constructor(
    @InjectRepository(ContractAnalysis)
    private readonly contractRepo: Repository<ContractAnalysis>,
    @InjectRepository(ContractClause)
    private readonly clauseRepo: Repository<ContractClause>,
    @InjectRepository(ContractRisk)
    private readonly riskRepo: Repository<ContractRisk>,
  ) {}

  async analyze(
    organizationId: string,
    userId: string,
    data: {
      contractReference: string;
      contractName: string;
      contractType: string;
      supplierId?: string;
      documentContent: string;
    },
  ): Promise<ContractAnalysis> {
    const { contractReference, contractName, contractType, supplierId, documentContent } = data;

    // Create analysis record
    const analysis = this.contractRepo.create({
      organization_id: organizationId,
      supplier_id: supplierId,
      contract_reference: contractReference,
      contract_name: contractName,
      contract_type: contractType as any,
      status: ContractAnalysisStatus.IN_PROGRESS,
      extracted_text: documentContent,
      document_hash: this.hashContent(documentContent),
      page_count: this.estimatePages(documentContent),
      created_by: userId,
      started_at: new Date(),
    });

    const saved = await this.contractRepo.save(analysis);

    try {
      // Extract and analyze clauses
      const clauses = this.extractClauses(documentContent);
      const analyzedClauses = await this.analyzeClauses(clauses, contractType);

      // Identify risks
      const risks = this.identifyRisks(analyzedClauses, contractType, supplierId);

      // Calculate scores
      const scores = this.calculateScores(analyzedClauses, risks);

      // Extract key terms
      const keyTerms = this.extractKeyTerms(documentContent, analyzedClauses);

      // Update analysis
      saved.status = ContractAnalysisStatus.COMPLETED;
      saved.overall_risk_score = scores.overallRisk;
      saved.overall_risk_level = scores.overallRiskLevel;
      saved.compliance_score = scores.compliance;
      saved.completeness_score = scores.completeness;
      saved.clarity_score = scores.clarity;
      saved.favorability_score = scores.favorability;
      saved.total_clauses = analyzedClauses.length;
      saved.risky_clauses = analyzedClauses.filter(c => c.risk_level !== ClauseRiskLevel.LOW).length;
      saved.missing_clauses = this.countMissingClauses(contractType, analyzedClauses);
      saved.non_standard_clauses = analyzedClauses.filter(c => c.standardness !== ClauseStandardness.STANDARD).length;
      saved.key_terms = keyTerms;
      saved.financial_terms = this.extractFinancialTerms(analyzedClauses);
      saved.performance_obligations = this.extractPerformanceObligations(analyzedClauses);
      saved.sla_commitments = this.extractSLACommitments(analyzedClauses);
      saved.termination_clauses = this.extractTerminationClauses(analyzedClauses);
      saved.liability_limits = this.extractLiabilityLimits(analyzedClauses);
      saved.intellectual_property = this.extractIPTerms(analyzedClauses);
      saved.confidentiality = this.extractConfidentialityTerms(analyzedClauses);
      saved.dispute_resolution = this.extractDisputeResolution(analyzedClauses);
      saved.completed_at = new Date();
      saved.processing_duration_ms = Date.now() - saved.started_at.getTime();

      await this.contractRepo.save(saved);

      // Save clauses
      for (const clause of analyzedClauses) {
        await this.clauseRepo.save(
          this.clauseRepo.create({
            ...clause,
            organization_id: organizationId,
            analysis_id: saved.id,
          }),
        );
      }

      // Save risks
      for (const risk of risks) {
        await this.riskRepo.save(
          this.riskRepo.create({
            ...risk,
            organization_id: organizationId,
            analysis_id: saved.id,
          }),
        );
      }

      return saved;
    } catch (error) {
      saved.status = ContractAnalysisStatus.FAILED;
      saved.error_message = error.message;
      await this.contractRepo.save(saved);
      throw error;
    }
  }

  private hashContent(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  private estimatePages(content: string): number {
    return Math.ceil(content.length / 3000); // ~3000 chars per page
  }

  private extractClauses(text: string): { text: string; index: number }[] {
    const clauses: { text: string; index: number }[] = [];
    
    // Split by common clause delimiters
    const sections = text.split(/(?:\n\s*(?:\d+\.?\d*\s+|[A-Z]\.\s+|Article\s+\d+|Section\s+\d+|Clause\s+\d+))/i);
    
    let charIndex = 0;
    for (const section of sections) {
      const trimmed = section.trim();
      if (trimmed.length > 100) { // Minimum clause size
        clauses.push({ text: trimmed, index: charIndex });
      }
      charIndex += section.length + 1;
    }

    // If no clear clauses found, split by paragraphs
    if (clauses.length < 3) {
      const paragraphs = text.split(/\n\s*\n/);
      for (const para of paragraphs) {
        if (para.trim().length > 100) {
          clauses.push({ text: para.trim(), index: charIndex });
        }
        charIndex += para.length + 2;
      }
    }

    return clauses;
  }

  private async analyzeClauses(
    clauses: { text: string; index: number }[],
    contractType: string,
  ): Promise<ClauseAnalysis[]> {
    return clauses.map((clause, index) => {
      const category = this.classifyClause(clause.text);
      const riskLevel = this.assessClauseRisk(clause.text, category);
      const standardness = this.assessStandardness(clause.text, category);
      const favorability = this.assessFavorability(clause.text, category);

      return {
        clause_number: `${index + 1}`,
        title: this.generateClauseTitle(clause.text, category),
        category,
        text: clause.text,
        summary: this.generateSummary(clause.text),
        risk_level: riskLevel,
        risk_score: this.riskLevelToScore(riskLevel),
        standardness,
        is_favorable: favorability > 50,
        favorability_score: favorability,
        key_obligations: this.extractObligations(clause.text),
        key_rights: this.extractRights(clause.text),
        recommendations: this.generateClauseRecommendations(category, riskLevel, standardness, favorability),
      };
    });
  }

  private classifyClause(text: string): ClauseCategory {
    const scores: Record<ClauseCategory, number> = {} as Record<ClauseCategory, number>;
    
    for (const [category, patterns] of Object.entries(this.clausePatterns)) {
      let score = 0;
      for (const pattern of patterns) {
        const matches = text.match(pattern);
        if (matches) score += matches.length;
      }
      scores[category as ClauseCategory] = score;
    }

    // Find category with highest score
    let maxCategory: ClauseCategory = ClauseCategory.OTHER;
    let maxScore = 0;
    for (const [category, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        maxCategory = category as ClauseCategory;
      }
    }

    return maxCategory;
  }

  private assessClauseRisk(text: string, category: ClauseCategory): ClauseRiskLevel {
    let riskScore = 0;

    // Category-based base risk
    const highRiskCategories = [
      ClauseCategory.LIMITATION_OF_LIABILITY,
      ClauseCategory.INDEMNIFICATION,
      ClauseCategory.TERMINATION,
      ClauseCategory.INTELLECTUAL_PROPERTY,
      ClauseCategory.DATA_PROTECTION,
    ];
    if (highRiskCategories.includes(category)) riskScore += 30;

    // Keyword-based risk indicators
    const highRiskKeywords = [
      { pattern: /unlimited/i, score: 30 },
      { pattern: /unconditional/i, score: 25 },
      { pattern: /sole discretion/i, score: 20 },
      { pattern: /without notice/i, score: 20 },
      { pattern: /immediate/i, score: 15 },
      { pattern: /broad/i, score: 10 },
      { pattern: /all claims/i, score: 20 },
      { pattern: /consequential/i, score: 15 },
      { pattern: /indirect/i, score: 10 },
    ];

    for (const { pattern, score } of highRiskKeywords) {
      if (pattern.test(text)) riskScore += score;
    }

    // Favorable terms reduce risk
    const favorableKeywords = [
      { pattern: /mutual/i, score: -10 },
      { pattern: /reasonable/i, score: -5 },
      { pattern: /good faith/i, score: -5 },
      { pattern: /capped at/i, score: -15 },
      { pattern: /not exceed/i, score: -15 },
    ];

    for (const { pattern, score } of favorableKeywords) {
      if (pattern.test(text)) riskScore += score;
    }

    if (riskScore >= 60) return ClauseRiskLevel.CRITICAL;
    if (riskScore >= 40) return ClauseRiskLevel.HIGH;
    if (riskScore >= 20) return ClauseRiskLevel.MEDIUM;
    return ClauseRiskLevel.LOW;
  }

  private assessStandardness(text: string, category: ClauseCategory): ClauseStandardness {
    // Simplified - would compare against standard clause library
    const standardIndicators = [
      /standard/i,
      /typical/i,
      /usual/i,
      /market/i,
      /industry standard/i,
    ];

    const nonStandardIndicators = [
      /unique/i,
      /custom/i,
      /special/i,
      /bespoke/i,
      /unprecedented/i,
    ];

    let standardScore = 0;
    for (const pattern of standardIndicators) {
      if (pattern.test(text)) standardScore += 5;
    }
    for (const pattern of nonStandardIndicators) {
      if (pattern.test(text)) standardScore -= 10;
    }

    if (standardScore > 10) return ClauseStandardness.STANDARD;
    if (standardScore < -10) return ClauseStandardness.NON_STANDARD;
    return ClauseStandardness.NON_STANDARD;
  }

  private assessFavorability(text: string, category: ClauseCategory): number {
    let score = 50; // Neutral

    // Buyer-favorable terms
    const buyerFavorable = [
      { pattern: /buyer may/i, score: 10 },
      { pattern: /seller shall/i, score: 10 },
      { pattern: /supplier shall/i, score: 10 },
      { pattern: /at buyer's option/i, score: 15 },
      { pattern: /without liability/i, score: 10 },
      { pattern: /capped at/i, score: 15 },
      { pattern: /mutual/i, score: 5 },
      { pattern: /reasonable notice/i, score: 5 },
      { pattern: /good faith/i, score: 5 },
    ];

    // Seller-favorable terms
    const sellerFavorable = [
      { pattern: /seller may/i, score: -10 },
      { pattern: /buyer shall/i, score: -10 },
      { pattern: /at seller's option/i, score: -15 },
      { pattern: /unlimited/i, score: -20 },
      { pattern: /sole discretion/i, score: -15 },
      { pattern: /without notice/i, score: -15 },
      { pattern: /immediate termination/i, score: -20 },
      { pattern: /consequential damages/i, score: -10 },
      { pattern: /waive/i, score: -10 },
    ];

    for (const { pattern, score } of buyerFavorable) {
      if (pattern.test(text)) score += score;
    }
    for (const { pattern, score } of sellerFavorable) {
      if (pattern.test(text)) score += score;
    }

    return Math.max(0, Math.min(100, score));
  }

  private riskLevelToScore(level: ClauseRiskLevel): number {
    const scores: Record<ClauseRiskLevel, number> = {
      [ClauseRiskLevel.LOW]: 10,
      [ClauseRiskLevel.MEDIUM]: 40,
      [ClauseRiskLevel.HIGH]: 70,
      [ClauseRiskLevel.CRITICAL]: 95,
    };
    return scores[level];
  }

  private generateClauseTitle(text: string, category: ClauseCategory): string {
    const firstSentence = text.split('.')[0].trim();
    if (firstSentence.length < 80) return firstSentence;
    return `${category.replace(/_/g, ' ')} Clause`;
  }

  private generateSummary(text: string): string {
    // Extract first 2-3 sentences as summary
    const sentences = text.split('.').filter(s => s.trim().length > 20);
    return sentences.slice(0, 3).join('. ') + '.';
  }

  private extractObligations(text: string): any[] {
    const obligations = [];
    const patterns = [
      /(?:shall|must|will|agrees to|undertakes to)\s+([^.]+)/gi,
      /(?:is required to|is obligated to)\s+([^.]+)/gi,
    ];
    
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        obligations.push({ obligation: match[1].trim(), type: 'mandatory' });
      }
    }
    return obligations.slice(0, 10);
  }

  private extractRights(text: string): any[] {
    const rights = [];
    const patterns = [
      /(?:may|has the right to|is entitled to|can)\s+([^.]+)/gi,
      /(?:reserves the right to)\s+([^.]+)/gi,
    ];
    
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        rights.push({ right: match[1].trim(), type: 'optional' });
      }
    }
    return rights.slice(0, 10);
  }

  private generateClauseRecommendations(
    category: ClauseCategory,
    riskLevel: ClauseRiskLevel,
    standardness: ClauseStandardness,
    favorability: number,
  ): any[] {
    const recommendations = [];

    if (riskLevel === ClauseRiskLevel.HIGH || riskLevel === ClauseRiskLevel.CRITICAL) {
      recommendations.push({
        priority: 'high',
        action: 'Negotiate risk mitigation',
        description: `High-risk ${category} clause requires negotiation`,
      });
    }

    if (standardness === ClauseStandardness.NON_STANDARD) {
      recommendations.push({
        priority: 'medium',
        action: 'Review non-standard terms',
        description: 'Clause deviates from market standard',
      });
    }

    if (favorability < 40) {
      recommendations.push({
        priority: 'high',
        action: 'Improve favorability',
        description: 'Clause heavily favors counterparty',
      });
    }

    // Category-specific recommendations
    const categoryRecs: Record<ClauseCategory, any[]> = {
      [ClauseCategory.LIMITATION_OF_LIABILITY]: [
        { priority: 'critical', action: 'Cap liability at contract value', description: 'Unlimited liability exposure' },
        { priority: 'high', action: 'Exclude consequential damages', description: 'Standard market protection' },
      ],
      [ClauseCategory.INDEMNIFICATION]: [
        { priority: 'high', action: 'Mutual indemnification', description: 'Ensure balanced protection' },
        { priority: 'medium', action: 'Cap indemnification', description: 'Limit financial exposure' },
      ],
      [ClauseCategory.TERMINATION]: [
        { priority: 'high', action: 'Add cure period', description: 'Allow 30-day cure for breaches' },
        { priority: 'medium', action: 'Termination for convenience', description: 'Flexibility for business changes' },
      ],
      [ClauseCategory.PAYMENT]: [
        { priority: 'medium', action: 'Extend payment terms', description: 'Improve cash flow' },
        { priority: 'low', action: 'Early payment discounts', description: 'Capture 1-2% savings' },
      ],
      [ClauseCategory.INTELLECTUAL_PROPERTY]: [
        { priority: 'high', action: 'Clarify IP ownership', description: 'Prevent disputes over deliverables' },
        { priority: 'medium', action: 'License grant clarity', description: 'Define scope of use rights' },
      ],
      [ClauseCategory.DATA_PROTECTION]: [
        { priority: 'critical', action: 'GDPR/privacy compliance', description: 'Regulatory requirement' },
        { priority: 'high', action: 'Data processing agreement', description: 'Required for processors' },
      ],
      [ClauseCategory.CONFIDENTIALITY]: [
        { priority: 'medium', action: 'Define confidential information scope', description: 'Avoid over-broad definitions' },
        { priority: 'low', action: 'Set retention period', description: 'Typical 3-5 years post-termination' },
      ],
    };

    recommendations.push(...(categoryRecs[category] || []));
    return recommendations;
  }

  private identifyRisks(
    clauses: ClauseAnalysis[],
    contractType: string,
    supplierId?: string,
  ): RiskAnalysis[] {
    const risks: RiskAnalysis[] = [];

    // Clause-level risks
    for (const clause of clauses) {
      if (clause.risk_level === ClauseRiskLevel.HIGH || clause.risk_level === ClauseRiskLevel.CRITICAL) {
        risks.push({
          title: `High-risk clause: ${clause.title}`,
          description: `Clause in ${clause.category} category has ${clause.risk_level} risk (score: ${clause.risk_score}). ${clause.summary}`,
          category: this.mapClauseCategoryToRisk(clause.category),
          likelihood: clause.risk_level === ClauseRiskLevel.CRITICAL ? RiskLikelihood.LIKELY : RiskLikelihood.POSSIBLE,
          impact: clause.risk_level === ClauseRiskLevel.CRITICAL ? RiskImpact.SEVERE : RiskImpact.MAJOR,
          risk_score: clause.risk_score,
          risk_level: clause.risk_level,
          financial_exposure: this.estimateFinancialExposure(clause),
          mitigation_strategy: this.generateMitigationStrategy(clause),
          mitigation_actions: clause.recommendations.map(r => ({
            action: r.action,
            priority: r.priority,
            description: r.description,
          })),
        });
      }
    }

    // Contract-level risks
    const missingClauses = this.identifyMissingClauses(contractType, clauses);
    for (const missing of missingClauses) {
      risks.push({
        title: `Missing clause: ${missing}`,
        description: `Standard ${missing} clause not found in ${contractType} contract`,
        category: RiskCategory.LEGAL,
        likelihood: RiskLikelihood.POSSIBLE,
        impact: RiskImpact.MODERATE,
        risk_score: 45,
        risk_level: 'medium',
        financial_exposure: 0,
        mitigation_strategy: `Add standard ${missing} clause during negotiation`,
        mitigation_actions: [
          { action: `Draft and propose ${missing} clause`, priority: 'high', description: 'Standard protection' },
        ],
      });
    }

    // Supplier-specific risks
    if (supplierId) {
      risks.push({
        title: 'Supplier concentration risk',
        description: 'Single supplier for critical category',
        category: RiskCategory.OPERATIONAL,
        likelihood: RiskLikelihood.POSSIBLE,
        impact: RiskImpact.MAJOR,
        risk_score: 55,
        risk_level: 'medium',
        financial_exposure: 0,
        mitigation_strategy: 'Qualify alternative suppliers',
        mitigation_actions: [
          { action: 'Initiate supplier qualification', priority: 'high', description: 'Reduce single-source risk' },
        ],
      });
    }

    return risks;
  }

  private mapClauseCategoryToRisk(category: ClauseCategory): RiskCategory {
    const mapping: Record<ClauseCategory, RiskCategory> = {
      [ClauseCategory.PAYMENT]: RiskCategory.FINANCIAL,
      [ClauseCategory.DELIVERY]: RiskCategory.OPERATIONAL,
      [ClauseCategory.PERFORMANCE]: RiskCategory.OPERATIONAL,
      [ClauseCategory.WARRANTY]: RiskCategory.LEGAL,
      [ClauseCategory.INDEMNIFICATION]: RiskCategory.LEGAL,
      [ClauseCategory.LIMITATION_OF_LIABILITY]: RiskCategory.LEGAL,
      [ClauseCategory.TERMINATION]: RiskCategory.OPERATIONAL,
      [ClauseCategory.CONFIDENTIALITY]: RiskCategory.CYBERSECURITY,
      [ClauseCategory.INTELLECTUAL_PROPERTY]: RiskCategory.LEGAL,
      [ClauseCategory.FORCE_MAJEURE]: RiskCategory.BUSINESS_CONTINUITY,
      [ClauseCategory.DISPUTE_RESOLUTION]: RiskCategory.LEGAL,
      [ClauseCategory.GOVERNING_LAW]: RiskCategory.LEGAL,
      [ClauseCategory.INSURANCE]: RiskCategory.FINANCIAL,
      [ClauseCategory.COMPLIANCE]: RiskCategory.COMPLIANCE,
      [ClauseCategory.DATA_PROTECTION]: RiskCategory.CYBERSECURITY,
      [ClauseCategory.AUDIT_RIGHTS]: RiskCategory.COMPLIANCE,
      [ClauseCategory.CHANGE_CONTROL]: RiskCategory.OPERATIONAL,
      [ClauseCategory.SLA]: RiskCategory.OPERATIONAL,
      [ClauseCategory.PENALTIES]: RiskCategory.FINANCIAL,
      [ClauseCategory.OTHER]: RiskCategory.OPERATIONAL,
    };
    return mapping[category] || RiskCategory.OPERATIONAL;
  }

  private estimateFinancialExposure(clause: ClauseAnalysis): number {
    // Simplified estimation
    const baseExposure: Record<ClauseRiskLevel, number> = {
      [ClauseRiskLevel.LOW]: 0,
      [ClauseRiskLevel.MEDIUM]: 50000,
      [ClauseRiskLevel.HIGH]: 250000,
      [ClauseRiskLevel.CRITICAL]: 1000000,
    };
    return baseExposure[clause.risk_level];
  }

  private generateMitigationStrategy(clause: ClauseAnalysis): string {
    return `Negotiate ${clause.category} clause to reduce risk from ${clause.risk_level} to MEDIUM. Key focus: ${clause.recommendations[0]?.description || 'Standardize terms'}`;
  }

  private identifyMissingClauses(contractType: string, clauses: ClauseAnalysis[]): string[] {
    const requiredByType: Record<string, ClauseCategory[]> = {
      [ContractType.MSA]: [
        ClauseCategory.PAYMENT, ClauseCategory.TERMINATION, ClauseCategory.CONFIDENTIALITY,
        ClauseCategory.INTELLECTUAL_PROPERTY, ClauseCategory.LIMITATION_OF_LIABILITY,
        ClauseCategory.INDEMNIFICATION, ClauseCategory.DISPUTE_RESOLUTION, ClauseCategory.GOVERNING_LAW,
        ClauseCategory.FORCE_MAJEURE, ClauseCategory.INSURANCE,
      ],
      [ContractType.SOW]: [
        ClauseCategory.PERFORMANCE, ClauseCategory.DELIVERY, ClauseCategory.PAYMENT,
        ClauseCategory.CHANGE_CONTROL, ClauseCategory.TERMINATION, ClauseCategory.SLA,
      ],
      [ContractType.PURCHASE_AGREEMENT]: [
        ClauseCategory.DELIVERY, ClauseCategory.PAYMENT, ClauseCategory.WARRANTY,
        ClauseCategory.TERMINATION, ClauseCategory.LIMITATION_OF_LIABILITY,
      ],
      [ContractType.SERVICE_AGREEMENT]: [
        ClauseCategory.PERFORMANCE, ClauseCategory.SLA, ClauseCategory.PAYMENT,
        ClauseCategory.TERMINATION, ClauseCategory.CONFIDENTIALITY, ClauseCategory.DATA_PROTECTION,
      ],
    };

    const required = requiredByType[contractType] || requiredByType[ContractType.MSA];
    const presentCategories = new Set(clauses.map(c => c.category));

    return required
      .filter(c => !presentCategories.has(c))
      .map(c => c.replace(/_/g, ' '));
  }

  private countMissingClauses(contractType: string, clauses: ClauseAnalysis[]): number {
    return this.identifyMissingClauses(contractType, clauses).length;
  }

  private calculateScores(
    clauses: ClauseAnalysis[],
    risks: RiskAnalysis[],
  ): { overallRisk: number; overallRiskLevel: ContractRiskLevel; compliance: number; completeness: number; clarity: number; favorability: number } {
    // Overall risk
    const riskScores = clauses.map(c => c.risk_score);
    const overallRisk = riskScores.length > 0 
      ? riskScores.reduce((a, b) => a + b, 0) / riskScores.length 
      : 0;

    let overallRiskLevel: ContractRiskLevel = ContractRiskLevel.LOW;
    if (overallRisk >= 70) overallRiskLevel = ContractRiskLevel.CRITICAL;
    else if (overallRisk >= 50) overallRiskLevel = ContractRiskLevel.HIGH;
    else if (overallRisk >= 30) overallRiskLevel = ContractRiskLevel.MEDIUM;

    // Compliance - based on required clauses present
    const requiredClauses = [ClauseCategory.TERMINATION, ClauseCategory.LIMITATION_OF_LIABILITY, ClauseCategory.INDEMNIFICATION, ClauseCategory.GOVERNING_LAW];
    const presentRequired = requiredClauses.filter(c => clauses.some(cl => cl.category === c)).length;
    const compliance = (presentRequired / requiredClauses.length) * 100;

    // Completeness - based on standard clauses
    const standardClauses = clauses.filter(c => c.standardness === ClauseStandardness.STANDARD).length;
    const completeness = clauses.length > 0 ? (standardClauses / clauses.length) * 100 : 0;

    // Clarity - based on clause structure
    const clearClauses = clauses.filter(c => c.text.length > 200 && c.text.split('.').length > 3).length;
    const clarity = clauses.length > 0 ? (clearClauses / clauses.length) * 100 : 0;

    // Favorability
    const favorabilityScores = clauses.map(c => c.favorability_score);
    const favorability = favorabilityScores.length > 0
      ? favorabilityScores.reduce((a, b) => a + b, 0) / favorabilityScores.length
      : 50;

    return { overallRisk, overallRiskLevel, compliance, completeness, clarity, favorability };
  }

  private extractKeyTerms(text: string, clauses: ClauseAnalysis[]): Record<string, any> {
    return {
      contract_value: this.extractContractValue(text),
      payment_terms: this.extractPaymentTerms(text),
      delivery_terms: this.extractDeliveryTerms(text),
      term_length: this.extractTermLength(text),
      renewal_terms: this.extractRenewalTerms(text),
      termination_notice: this.extractTerminationNotice(clauses),
      liability_cap: this.extractLiabilityCap(clauses),
      governing_law: this.extractGoverningLaw(text),
      jurisdiction: this.extractJurisdiction(text),
    };
  }

  private extractContractValue(text: string): string {
    const patterns = [
      /\$[\d,]+(?:\.\d{2})?/g,
      /USD\s*[\d,]+/g,
      /value\s*(?:of|:)\s*\$?[\d,]+/gi,
      /amount\s*(?:of|:)\s*\$?[\d,]+/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[0];
    }
    return 'Not specified';
  }

  private extractPaymentTerms(text: string): string {
    const patterns = [
      /net\s+\d+/gi,
      /payment\s+terms?\s*:?\s*([^.]+)/gi,
      /payable\s+(?:within|in)\s+\d+/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[0];
    }
    return 'Not specified';
  }

  private extractDeliveryTerms(text: string): string {
    const patterns = [
      /delivery\s+(?:terms?|date)\s*:?\s*([^.]+)/gi,
      /ship\s+(?:terms?|date)\s*:?\s*([^.]+)/gi,
      /lead\s+time\s*:?\s*([^.]+)/gi,
      /incoterms?\s*:?\s*([^.]+)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[0];
    }
    return 'Not specified';
  }

  private extractTermLength(text: string): string {
    const patterns = [
      /term\s*(?:of|:)\s*(\d+\s*(?:year|month|day)s?)/gi,
      /duration\s*(?:of|:)\s*(\d+\s*(?:year|month|day)s?)/gi,
      /(\d+\s*(?:year|month|day)s?)\s*(?:term|agreement|contract)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[1];
    }
    return 'Not specified';
  }

  private extractRenewalTerms(text: string): string {
    const patterns = [
      /auto(?:matic)?\s*renew/gi,
      /renew(?:al)?\s*(?:terms?|period)\s*:?\s*([^.]+)/gi,
      /renew\s*(?:automatically|for)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[0];
    }
    return 'Not specified';
  }

  private extractTerminationNotice(clauses: ClauseAnalysis[]): string {
    const termClause = clauses.find(c => c.category === ClauseCategory.TERMINATION);
    if (!termClause) return 'Not specified';
    
    const patterns = [
      /(\d+)\s*(?:day|month)s?\s*(?:notice|written notice)/gi,
      /notice\s*(?:period|of)\s*(\d+)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = termClause.text.match(pattern);
      if (matches) return matches[1];
    }
    return 'Not specified';
  }

  private extractLiabilityCap(clauses: ClauseAnalysis[]): string {
    const liabilityClause = clauses.find(c => c.category === ClauseCategory.LIMITATION_OF_LIABILITY);
    if (!liabilityClause) return 'Not specified';
    
    const patterns = [
      /cap(?:ped)?\s*at\s*\$?[\d,]+/gi,
      /not\s+exceed\s*\$?[\d,]+/gi,
      /limit(?:ed)?\s*(?:to|liability)\s*\$?[\d,]+/gi,
      /maximum\s*liability\s*\$?[\d,]+/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = liabilityClause.text.match(pattern);
      if (matches) return matches[0];
    }
    return 'Unlimited / Not specified';
  }

  private extractGoverningLaw(text: string): string {
    const patterns = [
      /governing\s+law\s*(?:of|:)\s*([^.]+)/gi,
      /governed\s+by\s+(?:the\s+)?(?:laws?\s+of\s+)?([^.]+)/gi,
      /jurisdiction\s*(?:of|:)\s*([^.]+)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[1].trim();
    }
    return 'Not specified';
  }

  private extractJurisdiction(text: string): string {
    const patterns = [
      /jurisdiction\s*(?:of|:)\s*([^.]+)/gi,
      /venue\s*(?:of|:)\s*([^.]+)/gi,
      /courts?\s+(?:of|in)\s+([^.]+)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[1].trim();
    }
    return 'Not specified';
  }

  private extractFinancialTerms(clauses: ClauseAnalysis[]): Record<string, any> {
    const paymentClauses = clauses.filter(c => c.category === ClauseCategory.PAYMENT);
    return {
      payment_terms: paymentClauses.map(c => c.text).join(' | '),
      pricing_model: 'To be extracted',
      invoicing: 'To be extracted',
      penalties: clauses.filter(c => c.category === ClauseCategory.PENALTIES).map(c => c.text),
    };
  }

  private extractPerformanceObligations(clauses: ClauseAnalysis[]): any[] {
    return clauses
      .filter(c => [ClauseCategory.PERFORMANCE, ClauseCategory.SLA, ClauseCategory.DELIVERY].includes(c.category))
      .map(c => ({
        category: c.category,
        title: c.title,
        obligations: c.key_obligations,
        summary: c.summary,
      }));
  }

  private extractSLACommitments(clauses: ClauseAnalysis[]): any[] {
    return clauses
      .filter(c => c.category === ClauseCategory.SLA)
      .map(c => ({
        metric: c.title,
        commitment: c.summary,
        details: c.text,
      }));
  }

  private extractTerminationClauses(clauses: ClauseAnalysis[]): any[] {
    return clauses
      .filter(c => c.category === ClauseCategory.TERMINATION)
      .map(c => ({
        type: 'termination',
        grounds: c.key_obligations.map(o => o.obligation),
        notice_period: this.extractTerminationNotice([c]),
        cure_period: this.extractCurePeriod(c.text),
      }));
  }

  private extractCurePeriod(text: string): string {
    const patterns = [
      /cure\s*(?:period|of)\s*(\d+)/gi,
      /(\d+)\s*days?\s*to\s*cure/gi,
      /remedy\s*(?:period|within)\s*(\d+)/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) return matches[1];
    }
    return 'Not specified';
  }

  private extractLiabilityLimits(clauses: ClauseAnalysis[]): Record<string, any> {
    const liabilityClauses = clauses.filter(c => c.category === ClauseCategory.LIMITATION_OF_LIABILITY);
    return {
      cap: this.extractLiabilityCap(liabilityClauses),
      exclusions: liabilityClauses.flatMap(c => c.key_obligations.filter(o => o.obligation.includes('exclud'))),
      consequential_damages: liabilityClauses.some(c => c.text.includes('consequential')),
      indirect_damages: liabilityClauses.some(c => c.text.includes('indirect')),
    };
  }

  private extractIPTerms(clauses: ClauseAnalysis[]): Record<string, any> {
    const ipClauses = clauses.filter(c => c.category === ClauseCategory.INTELLECTUAL_PROPERTY);
    return {
      ownership: ipClauses.flatMap(c => c.key_obligations.filter(o => o.obligation.includes('own'))),
      license_grant: ipClauses.flatMap(c => c.key_rights.filter(r => r.right.includes('licens'))),
      background_ip: ipClauses.some(c => c.text.includes('background')),
      foreground_ip: ipClauses.some(c => c.text.includes('foreground')),
    };
  }

  private extractConfidentialityTerms(clauses: ClauseAnalysis[]): Record<string, any> {
    const confClauses = clauses.filter(c => c.category === ClauseCategory.CONFIDENTIALITY);
    return {
      scope: confClauses.flatMap(c => c.key_obligations),
      duration: this.extractConfidentialityDuration(confClauses),
      exceptions: confClauses.flatMap(c => c.key_obligations.filter(o => o.obligation.includes('except'))),
      return_destroy: confClauses.some(c => c.text.includes('return') || c.text.includes('destroy')),
    };
  }

  private extractConfidentialityDuration(clauses: ClauseAnalysis[]): string {
    for (const clause of clauses) {
      const patterns = [
        /(\d+)\s*(?:year|month)s?\s*(?:after|following|post)/gi,
        /survive\s*(?:for|period)\s*(\d+)/gi,
        /confidential(?:ity)?\s*(?:period|for)\s*(\d+)/gi,
      ];
      
      for (const pattern of patterns) {
        const matches = clause.text.match(pattern);
        if (matches) return matches[1];
      }
    }
    return 'Not specified';
  }

  private extractDisputeResolution(clauses: ClauseAnalysis[]): Record<string, any> {
    const disputeClauses = clauses.filter(c => c.category === ClauseCategory.DISPUTE_RESOLUTION);
    return {
      method: disputeClauses.some(c => c.text.includes('arbitrat')) ? 'Arbitration' : 
              disputeClauses.some(c => c.text.includes('mediat')) ? 'Mediation' : 'Litigation',
      rules: disputeClauses.flatMap(c => c.key_obligations),
      location: this.extractJurisdiction(disputeClauses.map(c => c.text).join(' ')),
      governing_law: this.extractGoverningLaw(disputeClauses.map(c => c.text).join(' ')),
    };
  }
}