import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  ContractEntity,
  ContractStatus,
} from '../entities/contract.entity';
import {
  ContractWorkflowEntity,
  WorkflowType,
  WorkflowStatus,
} from '../entities/contract-workflow.entity';

export enum ComplianceCheckType {
  REGULATORY = 'regulatory',
  CONTRACTUAL = 'contractual',
  ESG = 'esg',
  DATA_PROTECTION = 'data_protection',
  ANTI_CORRUPTION = 'anti_corruption',
  SANCTIONS = 'sanctions',
  EXPORT_CONTROL = 'export_control',
  LABOR = 'labor',
  ENVIRONMENTAL = 'environmental',
  FINANCIAL = 'financial',
  QUALITY = 'quality',
  SECURITY = 'security',
}

export enum ComplianceStatus {
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PARTIAL = 'partial',
  UNDER_REVIEW = 'under_review',
  EXEMPT = 'exempt',
  UNKNOWN = 'unknown',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export interface ComplianceRequirement {
  id: string;
  type: ComplianceCheckType;
  regulation: string;
  description: string;
  applicability: {
    contractTypes: string[];
    jurisdictions: string[];
    industries: string[];
    valueThreshold?: number;
  };
  requirements: Array<{
    id: string;
    description: string;
    evidenceRequired: string[];
    frequency: 'one_time' | 'annual' | 'biannual' | 'quarterly' | 'monthly' | 'continuous';
    responsibleParty: string;
  }>;
  penalties: Array<{
    violation: string;
    penalty: string;
    jurisdiction: string;
  }>;
  references: string[];
}

export interface ComplianceAssessment {
  id: string;
  contractId: string;
  requirementId: string;
  status: ComplianceStatus;
  assessedAt: Date;
  assessedBy: string;
  evidence: Array<{
    requirementId: string;
    documentId: string;
    documentName: string;
    status: 'provided' | 'missing' | 'expired' | 'insufficient';
    reviewedAt?: Date;
    reviewer?: string;
    notes?: string;
  }>;
  findings: Array<{
    severity: RiskLevel;
    description: string;
    recommendation: string;
    dueDate: Date;
    assignedTo: string;
    status: 'open' | 'in_progress' | 'resolved' | 'accepted_risk';
  }>;
  overallScore: number; // 0-100
  nextAssessmentDue: Date;
}

export interface ComplianceProgram {
  id: string;
  name: string;
  description: string;
  scope: {
    contractTypes: string[];
    regions: string[];
    businessUnits: string[];
  };
  requirements: string[]; // Requirement IDs
  schedule: {
    frequency: 'continuous' | 'monthly' | 'quarterly' | 'annual';
    nextRun: Date;
  };
  responsibleTeam: string[];
  escalationPath: Array<{
    level: number;
    role: string;
    timeline: string;
  }>;
  reporting: {
    frequency: 'monthly' | 'quarterly' | 'annual';
    recipients: string[];
    format: 'dashboard' | 'report' | 'both';
  };
  status: 'active' | 'paused' | 'archived';
}

@Injectable()
export class ContractComplianceService {
  private readonly logger = new Logger(ContractComplianceService.name);

  // In-memory registry of compliance requirements
  private requirementsRegistry: Map<string, ComplianceRequirement> = new Map();
  private assessments: Map<string, ComplianceAssessment> = new Map();
  private programs: Map<string, ComplianceProgram> = new Map();

  constructor(
    @InjectRepository(ContractEntity)
    private readonly contractRepo: Repository<ContractEntity>,
    @InjectRepository(ContractWorkflowEntity)
    private readonly workflowRepo: Repository<ContractWorkflowEntity>,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeDefaultRequirements();
  }

  private initializeDefaultRequirements(): void {
    // GDPR
    this.registerRequirement({
      id: 'req_gdpr',
      type: ComplianceCheckType.DATA_PROTECTION,
      regulation: 'GDPR (EU 2016/679)',
      description: 'General Data Protection Regulation compliance for personal data processing',
      applicability: {
        contractTypes: ['service_agreement', 'data_processing_agreement', 'msa'],
        jurisdictions: ['EU', 'EEA', 'UK'],
        industries: ['all'],
      },
      requirements: [
        {
          id: 'gdpr_1',
          description: 'Data Processing Agreement (DPA) in place',
          evidenceRequired: ['Signed DPA', 'Data processing records'],
          frequency: 'one_time',
          responsibleParty: 'legal',
        },
        {
          id: 'gdpr_2',
          description: 'Lawful basis for processing documented',
          evidenceRequired: ['Legitimate interest assessment', 'Consent records'],
          frequency: 'annual',
          responsibleParty: 'privacy_officer',
        },
        {
          id: 'gdpr_3',
          description: 'Data subject rights process implemented',
          evidenceRequired: ['Process documentation', 'Response time records'],
          frequency: 'continuous',
          responsibleParty: 'dpo',
        },
        {
          id: 'gdpr_4',
          description: 'Data breach notification process',
          evidenceRequired: ['Incident response plan', 'Breach register'],
          frequency: 'continuous',
          responsibleParty: 'security',
        },
        {
          id: 'gdpr_5',
          description: 'International transfer safeguards',
          evidenceRequired: ['SCCs', 'Adequacy decisions', 'BCRs'],
          frequency: 'annual',
          responsibleParty: 'legal',
        },
      ],
      penalties: [
        { violation: 'GDPR violations', penalty: 'Up to €20M or 4% global turnover', jurisdiction: 'EU' },
      ],
      references: ['https://gdpr.eu/', 'https://ec.europa.eu/commission/law/law-topic/data-protection_en'],
    });

    // Anti-Bribery (FCPA/UK Bribery Act)
    this.registerRequirement({
      id: 'req_anti_bribery',
      type: ComplianceCheckType.ANTI_CORRUPTION,
      regulation: 'FCPA / UK Bribery Act 2010',
      description: 'Anti-bribery and corruption compliance',
      applicability: {
        contractTypes: ['all'],
        jurisdictions: ['US', 'UK', 'Global'],
        industries: ['all'],
      },
      requirements: [
        {
          id: 'ab_1',
          description: 'Anti-bribery clause in contract',
          evidenceRequired: ['Contract with anti-bribery clause'],
          frequency: 'one_time',
          responsibleParty: 'legal',
        },
        {
          id: 'ab_2',
          description: 'Due diligence on counterparty',
          evidenceRequired: ['Due diligence report', 'Beneficial ownership'],
          frequency: 'annual',
          responsibleParty: 'compliance',
        },
        {
          id: 'ab_3',
          description: 'Gifts and hospitality policy communicated',
          evidenceRequired: ['Policy acknowledgment', 'Training records'],
          frequency: 'annual',
          responsibleParty: 'ethics',
        },
        {
          id: 'ab_4',
          description: 'Facilitation payments prohibited',
          evidenceRequired: ['Policy statement', 'Accounting controls'],
          frequency: 'continuous',
          responsibleParty: 'finance',
        },
      ],
      penalties: [
        { violation: 'FCPA violation', penalty: 'Up to $2M per violation (corporate)', jurisdiction: 'US' },
        { violation: 'UK Bribery Act', penalty: 'Unlimited fine, up to 10 years imprisonment', jurisdiction: 'UK' },
      ],
      references: ['https://www.justice.gov/criminal-fraud/foreign-corrupt-practices-act', 'https://www.legislation.gov.uk/ukpga/2010/23/contents'],
    });

    // Sanctions (OFAC/EU/UN)
    this.registerRequirement({
      id: 'req_sanctions',
      type: ComplianceCheckType.SANCTIONS,
      regulation: 'OFAC / EU Sanctions / UN Sanctions',
      description: 'Sanctions screening and compliance',
      applicability: {
        contractTypes: ['all'],
        jurisdictions: ['US', 'EU', 'UN', 'Global'],
        industries: ['all'],
      },
      requirements: [
        {
          id: 'san_1',
          description: 'Counterparty sanctions screening',
          evidenceRequired: ['Screening results', 'Ongoing monitoring setup'],
          frequency: 'continuous',
          responsibleParty: 'compliance',
        },
        {
          id: 'san_2',
          description: 'Beneficial ownership verification',
          evidenceRequired: ['UBO registry extract', 'Ownership chain'],
          frequency: 'annual',
          responsibleParty: 'compliance',
        },
        {
          id: 'san_3',
          description: 'Transaction monitoring for sanctioned entities',
          evidenceRequired: ['Monitoring rules', 'Alert handling process'],
          frequency: 'continuous',
          responsibleParty: 'finance',
        },
      ],
      penalties: [
        { violation: 'OFAC violation', penalty: 'Up to $1M+ per violation', jurisdiction: 'US' },
        { violation: 'EU Sanctions violation', penalty: 'Significant fines', jurisdiction: 'EU' },
      ],
      references: ['https://home.treasury.gov/policy-issues/financial-sanctions', 'https://ec.europa.eu/eu-sanctions-map/'],
    });

    // ESG Requirements
    this.registerRequirement({
      id: 'req_esg',
      type: ComplianceCheckType.ESG,
      regulation: 'CSRD / SFDR / TCFD / Local ESG Regulations',
      description: 'Environmental, Social, and Governance compliance',
      applicability: {
        contractTypes: ['supply_agreement', 'service_agreement', 'msa'],
        jurisdictions: ['EU', 'Global'],
        industries: ['manufacturing', 'energy', 'transportation', 'all'],
      },
      requirements: [
        {
          id: 'esg_1',
          description: 'Supplier ESG assessment completed',
          evidenceRequired: ['ESG questionnaire', 'Assessment report'],
          frequency: 'annual',
          responsibleParty: 'procurement',
        },
        {
          id: 'esg_2',
          description: 'Carbon emissions reporting',
          evidenceRequired: ['GHG inventory', 'Reduction targets'],
          frequency: 'annual',
          responsibleParty: 'sustainability',
        },
        {
          id: 'esg_3',
          description: 'Human rights due diligence',
          evidenceRequired: ['HRDD report', 'Remediation plan'],
          frequency: 'annual',
          responsibleParty: 'ethics',
        },
        {
          id: 'esg_4',
          description: 'Diversity and inclusion metrics',
          evidenceRequired: ['D&I report', 'Targets and progress'],
          frequency: 'annual',
          responsibleParty: 'hr',
        },
      ],
      penalties: [
        { violation: 'CSRD non-compliance', penalty: 'Fines up to €10M or 5% turnover', jurisdiction: 'EU' },
      ],
      references: ['https://ec.europa.eu/info/business-economy-euro/company-reporting-and-auditing/company-reporting/corporate-sustainability-reporting_en'],
    });
  }

  registerRequirement(requirement: ComplianceRequirement): void {
    this.requirementsRegistry.set(requirement.id, requirement);
    this.logger.log(`Registered compliance requirement: ${requirement.id} - ${requirement.regulation}`);
  }

  getRequirement(requirementId: string): ComplianceRequirement | undefined {
    return this.requirementsRegistry.get(requirementId);
  }

  listRequirements(filters: { type?: string; jurisdiction?: string } = {}): ComplianceRequirement[] {
    let requirements = Array.from(this.requirementsRegistry.values());

    if (filters.type) {
      requirements = requirements.filter(r => r.type === filters.type);
    }
    if (filters.jurisdiction) {
      requirements = requirements.filter(r =>
        r.applicability.jurisdictions.includes(filters.jurisdiction!) ||
        r.applicability.jurisdictions.includes('Global')
      );
    }

    return requirements;
  }

  async assessContractCompliance(
    contractId: string,
    requirementIds?: string[],
  ): Promise<ComplianceAssessment[]> {
    const contract = await this.contractRepo.findOne({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Contract not found');

    const applicableRequirements = requirementIds
      ? requirementIds.map(id => this.requirementsRegistry.get(id)).filter(Boolean)
      : this.getApplicableRequirements(contract);

    const assessments: ComplianceAssessment[] = [];

    for (const requirement of applicableRequirements) {
      const assessment = await this.performAssessment(contract, requirement);
      assessments.push(assessment);
      this.assessments.set(assessment.id, assessment);
    }

    // Update contract compliance status
    await this.updateContractComplianceStatus(contract, assessments);

    return assessments;
  }

  private getApplicableRequirements(contract: ContractEntity): ComplianceRequirement[] {
    const requirements: ComplianceRequirement[] = [];

    for (const req of this.requirementsRegistry.values()) {
      const applicable =
        req.applicability.contractTypes.includes('all') ||
        req.applicability.contractTypes.includes(contract.type) ||
        req.applicability.jurisdictions.includes('Global') ||
        (contract.parties.counterparty.address && req.applicability.jurisdictions.some(j =>
          contract.parties.counterparty.address.includes(j)
        ));

      if (applicable) {
        requirements.push(req);
      }
    }

    return requirements;
  }

  private async performAssessment(
    contract: ContractEntity,
    requirement: ComplianceRequirement,
  ): Promise<ComplianceAssessment> {
    const evidence: ComplianceAssessment['evidence'] = [];
    const findings: ComplianceAssessment['findings'] = [];

    // Check each requirement
    for (const req of requirement.requirements) {
      // In production, would check actual evidence in document management
      const hasEvidence = await this.checkEvidenceExists(contract.id, req);

      evidence.push({
        requirementId: req.id,
        documentId: hasEvidence ? `doc_${req.id}` : '',
        documentName: hasEvidence ? `${req.description} - Evidence` : '',
        status: hasEvidence ? 'provided' : 'missing',
      });

      if (!hasEvidence) {
        findings.push({
          severity: RiskLevel.HIGH,
          description: `Missing evidence for: ${req.description}`,
          recommendation: `Obtain and upload required evidence: ${req.evidenceRequired.join(', ')}`,
          dueDate: new Date(Date.now() + 30 * 86400000),
          assignedTo: req.responsibleParty,
          status: 'open',
        });
      }
    }

    // Calculate overall score
    const providedCount = evidence.filter(e => e.status === 'provided').length;
    const totalCount = evidence.length;
    const overallScore = totalCount > 0 ? (providedCount / totalCount) * 100 : 0;

    // Determine overall status
    let status: ComplianceStatus;
    if (overallScore === 100) status = ComplianceStatus.COMPLIANT;
    else if (overallScore >= 70) status = ComplianceStatus.PARTIAL;
    else if (overallScore > 0) status = ComplianceStatus.NON_COMPLIANT;
    else status = ComplianceStatus.UNKNOWN;

    // Determine next assessment due
    const maxFrequency = this.getMaxFrequency(requirement.requirements);
    const nextDue = this.calculateNextDue(maxFrequency);

    return {
      id: `assess_${contract.id}_${requirement.id}_${Date.now()}`,
      contractId: contract.id,
      requirementId: requirement.id,
      status,
      assessedAt: new Date(),
      assessedBy: 'system',
      evidence,
      findings,
      overallScore,
      nextAssessmentDue: nextDue,
    };
  }

  private async checkEvidenceExists(contractId: string, requirement: any): Promise<boolean> {
    // In production, would query document management system
    // For now, return mock based on requirement type
    const criticalRequirements = ['gdpr_1', 'ab_1', 'san_1', 'esg_1'];
    return criticalRequirements.includes(requirement.id);
  }

  private getMaxFrequency(requirements: any[]): string {
    const frequencies = ['continuous', 'monthly', 'quarterly', 'biannual', 'annual', 'one_time'];
    let maxIdx = frequencies.indexOf('one_time');

    for (const req of requirements) {
      const idx = frequencies.indexOf(req.frequency);
      if (idx > maxIdx) maxIdx = idx;
    }

    return frequencies[maxIdx];
  }

  private calculateNextDue(frequency: string): Date {
    const now = new Date();
    switch (frequency) {
      case 'continuous': return new Date(now.getTime() + 24 * 60 * 60 * 1000); // Tomorrow
      case 'monthly': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      case 'quarterly': return new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
      case 'biannual': return new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
      case 'annual': return new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      default: return new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    }
  }

  private async updateContractComplianceStatus(
    contract: ContractEntity,
    assessments: ComplianceAssessment[],
  ): Promise<void> {
    const nonCompliant = assessments.filter(a => a.status === ComplianceStatus.NON_COMPLIANT).length;
    const partial = assessments.filter(a => a.status === ComplianceStatus.PARTIAL).length;

    if (nonCompliant > 0) {
      contract.compliance = {
        ...contract.compliance,
        complianceStatus: ComplianceStatus.NON_COMPLIANT,
      };
    } else if (partial > 0) {
      contract.compliance = {
        ...contract.compliance,
        complianceStatus: ComplianceStatus.PARTIAL,
      };
    } else {
      contract.compliance = {
        ...contract.compliance,
        complianceStatus: ComplianceStatus.COMPLIANT,
      };
    }

    await this.contractRepo.save(contract);
  }

  async createComplianceProgram(program: Omit<ComplianceProgram, 'id'>): Promise<ComplianceProgram> {
    const newProgram: ComplianceProgram = {
      ...program,
      id: `prog_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    };

    this.programs.set(newProgram.id, newProgram);
    this.logger.log(`Created compliance program: ${newProgram.name}`);
    return newProgram;
  }

  async runComplianceProgram(programId: string): Promise<{
    programId: string;
    contractsAssessed: number;
    assessmentsCreated: number;
    issuesFound: number;
  }> {
    const program = this.programs.get(programId);
    if (!program) throw new BadRequestException('Program not found');

    // Find contracts in scope
    const contracts = await this.contractRepo.find({
      where: {
        type: program.scope.contractTypes.includes('all') ? undefined : program.scope.contractTypes[0] as any,
      },
    });

    let assessmentsCreated = 0;
    let issuesFound = 0;

    for (const contract of contracts) {
      const assessments = await this.assessContractCompliance(contract.id, program.requirements);
      assessmentsCreated += assessments.length;
      issuesFound += assessments.reduce((sum, a) => sum + a.findings.length, 0);
    }

    // Update program schedule
    program.schedule.nextRun = this.calculateNextDue(program.schedule.frequency);
    this.programs.set(programId, program);

    this.eventEmitter.emit('contract.compliance_program_completed', { programId, contractsAssessed: contracts.length });

    return {
      programId,
      contractsAssessed: contracts.length,
      assessmentsCreated,
      issuesFound,
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runScheduledComplianceChecks(): Promise<void> {
    for (const program of this.programs.values()) {
      if (program.status !== 'active') continue;
      if (program.schedule.nextRun > new Date()) continue;

      this.logger.log(`Running scheduled compliance program: ${program.name}`);
      await this.runComplianceProgram(program.id);
    }
  }

  async getComplianceDashboard(organizationId: string): Promise<{
    totalContracts: number;
    compliantContracts: number;
    partialContracts: number;
    nonCompliantContracts: number;
    overdueAssessments: number;
    openFindings: number;
    criticalFindings: number;
    byRegulation: Record<string, { compliant: number; nonCompliant: number; partial: number }>;
    byRegion: Record<string, { compliant: number; nonCompliant: number }>;
    upcomingDeadlines: Array<{
      contractId: string;
      contractTitle: string;
      requirement: string;
      dueDate: Date;
      severity: string;
    }>;
  }> {
    const contracts = await this.contractRepo.find({ where: { organizationId } });

    let compliant = 0;
    let partial = 0;
    let nonCompliant = 0;
    let overdueAssessments = 0;
    let openFindings = 0;
    let criticalFindings = 0;
    const byRegulation: Record<string, { compliant: number; nonCompliant: number; partial: number }> = {};
    const byRegion: Record<string, { compliant: number; nonCompliant: number }> = {};
    const upcomingDeadlines = [];

    for (const contract of contracts) {
      const status = contract.compliance?.complianceStatus || ComplianceStatus.UNKNOWN;

      if (status === ComplianceStatus.COMPLIANT) compliant++;
      else if (status === ComplianceStatus.PARTIAL) partial++;
      else if (status === ComplianceStatus.NON_COMPLIANT) nonCompliant++;
      else nonCompliant++; // Unknown treated as non-compliant for risk

      // Assessments would be queried from assessments map
    }

    return {
      totalContracts: contracts.length,
      compliantContracts: compliant,
      partialContracts: partial,
      nonCompliantContracts: nonCompliant,
      overdueAssessments,
      openFindings,
      criticalFindings,
      byRegulation,
      byRegion,
      upcomingDeadlines,
    };
  }
}
