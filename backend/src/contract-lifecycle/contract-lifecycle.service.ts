import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { ContractAuthoringService } from './services/contract-authoring.service';
import { ContractNegotiationService } from './services/contract-negotiation.service';
import { ContractExecutionService } from './services/contract-execution.service';
import { ContractComplianceService } from './services/contract-compliance.service';
import { ContractAnalyticsService } from './services/contract-analytics.service';

@Injectable()
export class ContractLifecycleService {
  private readonly logger = new Logger(ContractLifecycleService.name);

  constructor(
    private readonly authoringService: ContractAuthoringService,
    private readonly negotiationService: ContractNegotiationService,
    private readonly executionService: ContractExecutionService,
    private readonly complianceService: ContractComplianceService,
    private readonly analyticsService: ContractAnalyticsService,
  ) {}

  // ============================================================
  // Authoring Delegation
  // ============================================================

  async createTemplate(input: any) {
    return this.authoringService.createTemplate(input);
  }

  async getTemplate(templateId: string) {
    return this.authoringService.getTemplate(templateId);
  }

  async listTemplates(filters: any) {
    return this.authoringService.listTemplates(filters);
  }

  async updateTemplate(templateId: string, updates: any, updatedBy: string) {
    return this.authoringService.updateTemplate(templateId, updates, updatedBy);
  }

  async createContractFromTemplate(input: any) {
    return this.authoringService.createContractFromTemplate(input);
  }

  async searchClauseLibrary(search: any) {
    return this.authoringService.searchClauseLibrary(search);
  }

  async getClauseById(clauseId: string) {
    return this.authoringService.getClauseById(clauseId);
  }

  async createStandardClause(clause: any) {
    return this.authoringService.createStandardClause(clause);
  }

  async generateContractDocument(contractId: string) {
    return this.authoringService.generateContractDocument(contractId);
  }

  async createAmendment(contractId: string, amendment: any) {
    return this.authoringService.createAmendment(contractId, amendment);
  }

  // ============================================================
  // Negotiation Delegation
  // ============================================================

  async startNegotiation(contractId: string, input: any) {
    return this.negotiationService.startNegotiation(contractId, input);
  }

  async getSession(sessionId: string) {
    return this.negotiationService.getSession(sessionId);
  }

  async getSessionByContract(contractId: string) {
    return this.negotiationService.getSessionByContract(contractId);
  }

  async addIssue(sessionId: string, issue: any, addedBy: string) {
    return this.negotiationService.addIssue(sessionId, issue, addedBy);
  }

  async statePosition(sessionId: string, issueId: string, party: any, position: string, userId: string) {
    return this.negotiationService.statePosition(sessionId, issueId, party, position, userId);
  }

  async makeCounterOffer(sessionId: string, issueId: string, proposedResolution: string, party: any, userId: string) {
    return this.negotiationService.makeCounterOffer(sessionId, issueId, proposedResolution, party, userId);
  }

  async makeConcession(sessionId: string, issueId: string, concession: any, fromParty: any, userId: string) {
    return this.negotiationService.makeConcession(sessionId, issueId, concession, fromParty, userId);
  }

  async reachAgreement(sessionId: string, issueId: string, agreedText: string, agreedBy: any) {
    return this.negotiationService.reachAgreement(sessionId, issueId, agreedText, agreedBy);
  }

  async completeNegotiation(sessionId: string, completedBy: string) {
    return this.negotiationService.completeNegotiation(sessionId, completedBy);
  }

  async walkAway(sessionId: string, reason: string, walkedBy: string) {
    return this.negotiationService.walkAway(sessionId, reason, walkedBy);
  }

  async getNegotiationStrategies() {
    return this.negotiationService.getNegotiationStrategies();
  }

  async analyzeNegotiation(sessionId: string) {
    return this.negotiationService.analyzeNegotiation(sessionId);
  }

  // ============================================================
  // Execution Delegation
  // ============================================================

  async activateContract(contractId: string, activatedBy: string) {
    return this.executionService.activateContract(contractId, activatedBy);
  }

  async recordPerformanceData(contractId: string, data: any) {
    return this.executionService.recordPerformanceData(contractId, data);
  }

  async getPerformanceSnapshot(contractId: string) {
    return this.executionService.getPerformanceSnapshot(contractId);
  }

  async completeObligation(obligationId: string, completedBy: string, deliverables?: any[]) {
    return this.executionService.completeObligation(obligationId, completedBy, deliverables);
  }

  // ============================================================
  // Compliance Delegation
  // ============================================================

  registerRequirement(requirement: any) {
    return this.complianceService.registerRequirement(requirement);
  }

  getRequirement(requirementId: string) {
    return this.complianceService.getRequirement(requirementId);
  }

  listRequirements(filters: any) {
    return this.complianceService.listRequirements(filters);
  }

  async assessContractCompliance(contractId: string, requirementIds?: string[]) {
    return this.complianceService.assessContractCompliance(contractId, requirementIds);
  }

  async createComplianceProgram(program: any) {
    return this.complianceService.createComplianceProgram(program);
  }

  async runComplianceProgram(programId: string) {
    return this.complianceService.runComplianceProgram(programId);
  }

  async getComplianceDashboard(organizationId: string) {
    return this.complianceService.getComplianceDashboard(organizationId);
  }

  // ============================================================
  // Analytics Delegation
  // ============================================================

  async getPortfolioAnalytics(organizationId: string, period?: any) {
    return this.analyticsService.getPortfolioAnalytics(organizationId, period);
  }

  async getContractRiskAnalytics(contractId: string) {
    return this.analyticsService.getContractRiskAnalytics(contractId);
  }

  async getCounterpartyAnalytics(counterpartyId: string) {
    return this.analyticsService.getCounterpartyAnalytics(counterpartyId);
  }

  async getClauseAnalytics(organizationId: string) {
    return this.analyticsService.getClauseAnalytics(organizationId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  async healthCheck() {
    return {
      status: 'ok',
      module: 'contract-lifecycle',
      timestamp: new Date().toISOString(),
      services: {
        authoring: 'available',
        negotiation: 'available',
        execution: 'available',
        compliance: 'available',
        analytics: 'available',
      },
    };
  }
}