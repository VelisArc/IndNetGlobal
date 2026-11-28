import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { ContractLifecycleService } from './contract-lifecycle.service';
import {
  ContractEntity,
  ContractType,
  ContractStatus,
  ContractCategory,
} from './entities/contract.entity';
import {
  ContractTemplateEntity,
  TemplateCategory,
} from './entities/contract-template.entity';
import {
  ContractClauseEntity,
  ClauseType,
  ClauseStatus,
} from './entities/contract-clause.entity';
import {
  ContractWorkflowEntity,
  WorkflowType,
  WorkflowStatus,
} from './entities/contract-workflow.entity';
import {
  ContractObligationEntity,
  ObligationType,
  ObligationStatus,
} from './entities/contract-obligation.entity';

@ApiTags('Contract Lifecycle')
@Controller('api/v1/private/contract-lifecycle')
export class ContractLifecycleController {
  constructor(private readonly service: ContractLifecycleService) {}

  // ============================================================
  // Template Management
  // ============================================================

  @Post('templates')
  @ApiOperation({ summary: 'Create contract template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(
    @Body() body: {
      organization_id?: string;
      name: string;
      contract_type: string;
      category: TemplateCategory;
      description?: string;
      structure: {
        sections: any[];
        variables: any[];
        conditional_logic: any[];
      };
      metadata?: any;
      default_values?: any;
      is_system?: boolean;
      created_by: string;
    },
  ): Promise<ContractTemplateEntity> {
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.contract_type) throw new BadRequestException('contract_type is required');
    if (!body.category) throw new BadRequestException('category is required');
    if (!body.structure) throw new BadRequestException('structure is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createTemplate(body);
  }

  @Get('templates')
  @ApiOperation({ summary: 'List contract templates' })
  @ApiQuery({ name: 'organization_id', required: false })
  @ApiQuery({ name: 'contract_type', required: false })
  @ApiQuery({ name: 'category', required: false, enum: TemplateCategory })
  @ApiQuery({ name: 'is_active', required: false, type: Boolean })
  @ApiQuery({ name: 'is_system', required: false, type: Boolean })
  async listTemplates(
    @Query('organization_id') organizationId?: string,
    @Query('contract_type') contractType?: string,
    @Query('category') category?: TemplateCategory,
    @Query('is_active') isActive?: boolean,
    @Query('is_system') isSystem?: boolean,
  ): Promise<ContractTemplateEntity[]> {
    return this.service.listTemplates({ organizationId, contractType, category, isActive, isSystem });
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get contract template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  async getTemplate(@Param('id') templateId: string): Promise<ContractTemplateEntity> {
    return this.service.getTemplate(templateId);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update contract template' })
  @ApiParam({ name: 'id', description: 'Template ID' })
  async updateTemplate(
    @Param('id') templateId: string,
    @Body() body: {
      updates: any;
      updated_by: string;
    },
  ): Promise<ContractTemplateEntity> {
    if (!body.updated_by) throw new BadRequestException('updated_by is required');
    return this.service.updateTemplate(templateId, body.updates, body.updated_by);
  }

  // ============================================================
  // Contract Creation from Template
  // ============================================================

  @Post('contracts/from-template')
  @ApiOperation({ summary: 'Create contract from template' })
  @ApiResponse({ status: 201, description: 'Contract created' })
  async createContractFromTemplate(
    @Body() body: {
      organization_id: string;
      template_id: string;
      contract_number: string;
      title: string;
      type: ContractType;
      category?: ContractCategory;
      counterparty_id: string;
      parties: {
        counterparty: {
          id: string;
          name: string;
          legal_name: string;
          registration_number: string;
          address: string;
          contact_person: string;
          contact_email: string;
          contact_phone: string;
        };
        our_entity: {
          id: string;
          name: string;
          legal_name: string;
          registration_number: string;
          address: string;
          signatory: string;
          signatory_title: string;
        };
      };
      terms: {
        effective_date: string;
        expiration_date?: string;
        auto_renewal: boolean;
        renewal_notice_days: number;
        termination_notice_days: number;
        governing_law: string;
        jurisdiction: string;
        dispute_resolution: 'arbitration' | 'mediation' | 'litigation' | 'negotiation';
        currency: string;
        payment_terms: string;
        invoicing_frequency: 'monthly' | 'quarterly' | 'annually' | 'milestone';
      };
      financials: {
        total_value: number;
        annual_value: number;
        currency: string;
        billing_schedule: any[];
      };
      variable_values: Record<string, any>;
      created_by: string;
    },
  ): Promise<ContractEntity> {
    if (!body.organization_id) throw new BadRequestException('organization_id is required');
    if (!body.template_id) throw new BadRequestException('template_id is required');
    if (!body.contract_number) throw new BadRequestException('contract_number is required');
    if (!body.title) throw new BadRequestException('title is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.counterparty_id) throw new BadRequestException('counterparty_id is required');
    if (!body.parties) throw new BadRequestException('parties is required');
    if (!body.terms) throw new BadRequestException('terms is required');
    if (!body.financials) throw new BadRequestException('financials is required');
    if (!body.variable_values) throw new BadRequestException('variable_values is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createContractFromTemplate(body);
  }

  // ============================================================
  // Clause Library
  // ============================================================

  @Get('clauses/library')
  @ApiOperation({ summary: 'Search clause library' })
  @ApiQuery({ name: 'clause_type', required: false, enum: ClauseType })
  @ApiQuery({ name: 'contract_type', required: false })
  @ApiQuery({ name: 'jurisdiction', required: false })
  @ApiQuery({ name: 'risk_level', required: false, enum: ['low', 'medium', 'high', 'critical'] })
  @ApiQuery({ name: 'negotiability', required: false, enum: ['non_negotiable', 'limited', 'flexible'] })
  @ApiQuery({ name: 'keywords', required: false, type: [String] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async searchClauseLibrary(
    @Query('clause_type') clauseType?: ClauseType,
    @Query('contract_type') contractType?: string,
    @Query('jurisdiction') jurisdiction?: string,
    @Query('risk_level') riskLevel?: 'low' | 'medium' | 'high' | 'critical',
    @Query('negotiability') negotiability?: 'non_negotiable' | 'limited' | 'flexible',
    @Query('keywords') keywords?: string[],
    @Query('limit') limit?: number,
  ): Promise<ContractClauseEntity[]> {
    return this.service.searchClauseLibrary({ clauseType, contractType, jurisdiction, riskLevel, negotiability, keywords, limit });
  }

  @Get('clauses/:id')
  @ApiOperation({ summary: 'Get clause by ID' })
  @ApiParam({ name: 'id', description: 'Clause ID' })
  async getClause(@Param('id') clauseId: string): Promise<ContractClauseEntity> {
    return this.service.getClauseById(clauseId);
  }

  @Post('clauses/standard')
  @ApiOperation({ summary: 'Create standard clause' })
  @ApiResponse({ status: 201, description: 'Standard clause created' })
  async createStandardClause(
    @Body() body: {
      title: string;
      clause_type: ClauseType;
      content: {
        text: string;
        variables: any[];
        alternative_versions: any[];
        redlines: any[];
      };
      metadata?: any;
      is_required?: boolean;
      created_by: string;
    },
  ): Promise<ContractClauseEntity> {
    if (!body.title) throw new BadRequestException('title is required');
    if (!body.clause_type) throw new BadRequestException('clause_type is required');
    if (!body.content) throw new BadRequestException('content is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createStandardClause(body);
  }

  // ============================================================
  // Contract Document Generation
  // ============================================================

  @Get('contracts/:id/document')
  @ApiOperation({ summary: 'Generate contract document' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async generateContractDocument(@Param('id') contractId: string) {
    return this.service.generateContractDocument(contractId);
  }

  // ============================================================
  // Contract Amendments
  // ============================================================

  @Post('contracts/:id/amendments')
  @ApiOperation({ summary: 'Create contract amendment' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async createAmendment(
    @Param('id') contractId: string,
    @Body() body: {
      title: string;
      description: string;
      changes: Array<{
        type: 'add_clause' | 'modify_clause' | 'remove_clause' | 'modify_term' | 'modify_financial';
        target_id: string;
        new_value?: any;
        reason: string;
      }>;
      created_by: string;
    },
  ): Promise<ContractEntity> {
    if (!body.title) throw new BadRequestException('title is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createAmendment(contractId, body);
  }

  // ============================================================
  // Negotiation
  // ============================================================

  @Post('contracts/:id/negotiations')
  @ApiOperation({ summary: 'Start negotiation' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async startNegotiation(
    @Param('id') contractId: string,
    @Body() body: {
      max_rounds?: number;
      participants: Array<{
        party: 'internal' | 'counterparty' | 'mediator';
        user_id: string;
        name: string;
        role: string;
      }>;
      initial_issues?: Array<{
        title: string;
        description: string;
        clause_id?: string;
        clause_type?: string;
        priority: 'critical' | 'high' | 'medium' | 'low';
        internal_position: string;
        estimated_value: number;
        assigned_to: string;
        fallback_position?: string;
      }>;
      started_by: string;
    },
  ) {
    if (!body.participants?.length) throw new BadRequestException('participants is required');
    if (!body.started_by) throw new BadRequestException('started_by is required');
    return this.service.startNegotiation(contractId, body);
  }

  @Get('negotiations/:sessionId')
  @ApiOperation({ summary: 'Get negotiation session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  async getSession(@Param('sessionId') sessionId: string) {
    return this.service.getSession(sessionId);
  }

  @Get('contracts/:id/negotiations')
  @ApiOperation({ summary: 'Get negotiation session for contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async getSessionByContract(@Param('id') contractId: string) {
    return this.service.getSessionByContract(contractId);
  }

  @Post('negotiations/:sessionId/issues')
  @ApiOperation({ summary: 'Add negotiation issue' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  async addIssue(
    @Param('sessionId') sessionId: string,
    @Body() body: {
      title: string;
      description: string;
      clause_id?: string;
      clause_type?: string;
      priority: 'critical' | 'high' | 'medium' | 'low';
      internal_position: string;
      estimated_value: number;
      assigned_to: string;
      fallback_position?: string;
    },
    @Query('added_by') addedBy: string,
  ) {
    if (!addedBy) throw new BadRequestException('added_by is required');
    return this.service.addIssue(sessionId, body, addedBy);
  }

  @Post('negotiations/:sessionId/issues/:issueId/position')
  @ApiOperation({ summary: 'State position on issue' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'issueId', description: 'Issue ID' })
  async statePosition(
    @Param('sessionId') sessionId: string,
    @Param('issueId') issueId: string,
    @Body() body: {
      party: 'internal' | 'counterparty' | 'mediator';
      position: string;
      user_id: string;
    },
  ) {
    if (!body.party) throw new BadRequestException('party is required');
    if (!body.position) throw new BadRequestException('position is required');
    if (!body.user_id) throw new BadRequestException('user_id is required');
    return this.service.statePosition(sessionId, issueId, body.party, body.position, body.user_id);
  }

  @Post('negotiations/:sessionId/issues/:issueId/counter-offer')
  @ApiOperation({ summary: 'Make counter-offer' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'issueId', description: 'Issue ID' })
  async makeCounterOffer(
    @Param('sessionId') sessionId: string,
    @Param('issueId') issueId: string,
    @Body() body: {
      proposed_resolution: string;
      party: 'internal' | 'counterparty' | 'mediator';
      user_id: string;
    },
  ) {
    if (!body.proposed_resolution) throw new BadRequestException('proposed_resolution is required');
    if (!body.party) throw new BadRequestException('party is required');
    if (!body.user_id) throw new BadRequestException('user_id is required');
    return this.service.makeCounterOffer(sessionId, issueId, body.proposed_resolution, body.party, body.user_id);
  }

  @Post('negotiations/:sessionId/issues/:issueId/concession')
  @ApiOperation({ summary: 'Make concession' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'issueId', description: 'Issue ID' })
  async makeConcession(
    @Param('sessionId') sessionId: string,
    @Param('issueId') issueId: string,
    @Body() body: {
      description: string;
      value: number;
      conditions?: string[];
    },
    @Query('from_party') fromParty: 'internal' | 'counterparty' | 'mediator',
    @Query('user_id') userId: string,
  ) {
    if (!fromParty) throw new BadRequestException('from_party is required');
    if (!userId) throw new BadRequestException('user_id is required');
    return this.service.makeConcession(sessionId, issueId, body, fromParty, userId);
  }

  @Post('negotiations/:sessionId/issues/:issueId/agree')
  @ApiOperation({ summary: 'Reach agreement on issue' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiParam({ name: 'issueId', description: 'Issue ID' })
  async reachAgreement(
    @Param('sessionId') sessionId: string,
    @Param('issueId') issueId: string,
    @Body() body: {
      agreed_text: string;
      agreed_by: Array<{
        party: 'internal' | 'counterparty' | 'mediator';
        user_id: string;
      }>;
    },
  ) {
    if (!body.agreed_text) throw new BadRequestException('agreed_text is required');
    if (!body.agreed_by?.length) throw new BadRequestException('agreed_by is required');
    return this.service.reachAgreement(sessionId, issueId, body.agreed_text, body.agreed_by);
  }

  @Post('negotiations/:sessionId/complete')
  @ApiOperation({ summary: 'Complete negotiation' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  @ApiQuery({ name: 'completed_by', required: true })
  async completeNegotiation(
    @Param('sessionId') sessionId: string,
    @Query('completed_by') completedBy: string,
  ) {
    if (!completedBy) throw new BadRequestException('completed_by is required');
    return this.service.completeNegotiation(sessionId, completedBy);
  }

  @Post('negotiations/:sessionId/walk-away')
  @ApiOperation({ summary: 'Walk away from negotiation' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  async walkAway(
    @Param('sessionId') sessionId: string,
    @Body() body: { reason: string },
    @Query('walked_by') walkedBy: string,
  ) {
    if (!body.reason) throw new BadRequestException('reason is required');
    if (!walkedBy) throw new BadRequestException('walked_by is required');
    return this.service.walkAway(sessionId, body.reason, walkedBy);
  }

  @Get('negotiations/strategies')
  @ApiOperation({ summary: 'Get negotiation strategies' })
  async getStrategies() {
    return this.service.getNegotiationStrategies();
  }

  @Get('negotiations/:sessionId/analysis')
  @ApiOperation({ summary: 'Analyze negotiation progress' })
  @ApiParam({ name: 'sessionId', description: 'Session ID' })
  async analyzeNegotiation(@Param('sessionId') sessionId: string) {
    return this.service.analyzeNegotiation(sessionId);
  }

  // ============================================================
  // Execution
  // ============================================================

  @Post('contracts/:id/activate')
  @ApiOperation({ summary: 'Activate contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiQuery({ name: 'activated_by', required: true })
  async activateContract(
    @Param('id') contractId: string,
    @Query('activated_by') activatedBy: string,
  ) {
    if (!activatedBy) throw new BadRequestException('activated_by is required');
    return this.service.activateContract(contractId, activatedBy);
  }

  @Post('contracts/:id/performance')
  @ApiOperation({ summary: 'Record performance data' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async recordPerformanceData(
    @Param('id') contractId: string,
    @Body() body: {
      kpis?: Array<{ id: string; actual: number; timestamp: string }>;
      slas?: Array<{ id: string; actual: number; timestamp: string }>;
      milestones?: Array<{ id: string; status: 'completed' | 'delayed'; completion_date?: string }>;
      deliverables?: Array<{ id: string; status: 'delivered' | 'accepted' | 'rejected'; quality_score?: number }>;
    },
  ) {
    // Convert timestamps
    const data = {
      kpis: body.kpis?.map(k => ({ ...k, timestamp: new Date(k.timestamp) })),
      slas: body.slas?.map(s => ({ ...s, timestamp: new Date(s.timestamp) })),
      milestones: body.milestones?.map(m => ({ ...m, completionDate: m.completion_date ? new Date(m.completion_date) : undefined })),
      deliverables: body.deliverables,
    };
    return this.service.recordPerformanceData(contractId, data);
  }

  @Get('contracts/:id/performance')
  @ApiOperation({ summary: 'Get performance snapshot' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async getPerformanceSnapshot(@Param('id') contractId: string) {
    return this.service.getPerformanceSnapshot(contractId);
  }

  @Post('obligations/:id/complete')
  @ApiOperation({ summary: 'Complete obligation' })
  @ApiParam({ name: 'id', description: 'Obligation ID' })
  async completeObligation(
    @Param('id') obligationId: string,
    @Body() body: {
      completed_by: string;
      deliverables?: any[];
    },
  ) {
    if (!body.completed_by) throw new BadRequestException('completed_by is required');
    return this.service.completeObligation(obligationId, body.completed_by, body.deliverables);
  }

  // ============================================================
  // Compliance
  // ============================================================

  @Post('compliance/requirements')
  @ApiOperation({ summary: 'Register compliance requirement' })
  async registerRequirement(
    @Body() body: {
      id: string;
      type: 'regulatory' | 'contractual' | 'esg' | 'data_protection' | 'anti_corruption' | 'sanctions' | 'export_control' | 'labor' | 'environmental' | 'financial' | 'quality' | 'security';
      regulation: string;
      description: string;
      applicability: {
        contract_types: string[];
        jurisdictions: string[];
        industries: string[];
        value_threshold?: number;
      };
      requirements: Array<{
        id: string;
        description: string;
        evidence_required: string[];
        frequency: 'one_time' | 'annual' | 'biannual' | 'quarterly' | 'monthly' | 'continuous';
        responsible_party: string;
      }>;
      penalties: Array<{ violation: string; penalty: string; jurisdiction: string }>;
      references: string[];
    },
  ) {
    if (!body.id) throw new BadRequestException('id is required');
    if (!body.type) throw new BadRequestException('type is required');
    if (!body.regulation) throw new BadRequestException('regulation is required');
    if (!body.description) throw new BadRequestException('description is required');
    if (!body.applicability) throw new BadRequestException('applicability is required');
    if (!body.requirements?.length) throw new BadRequestException('requirements is required');
    this.service.registerRequirement(body);
    return { success: true };
  }

  @Get('compliance/requirements')
  @ApiOperation({ summary: 'List compliance requirements' })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'jurisdiction', required: false })
  async listRequirements(
    @Query('type') type?: string,
    @Query('jurisdiction') jurisdiction?: string,
  ) {
    return this.service.listRequirements({ type, jurisdiction });
  }

  @Get('compliance/requirements/:id')
  @ApiOperation({ summary: 'Get compliance requirement' })
  @ApiParam({ name: 'id', description: 'Requirement ID' })
  async getRequirement(@Param('id') requirementId: string) {
    return this.service.getRequirement(requirementId);
  }

  @Post('contracts/:id/compliance/assess')
  @ApiOperation({ summary: 'Assess contract compliance' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async assessCompliance(
    @Param('id') contractId: string,
    @Body() body: { requirement_ids?: string[] } = {},
  ) {
    return this.service.assessContractCompliance(contractId, body.requirement_ids);
  }

  @Post('compliance/programs')
  @ApiOperation({ summary: 'Create compliance program' })
  async createComplianceProgram(
    @Body() body: {
      name: string;
      description: string;
      scope: {
        contract_types: string[];
        regions: string[];
        business_units: string[];
      };
      requirements: string[];
      schedule: {
        frequency: 'continuous' | 'monthly' | 'quarterly' | 'annual';
        next_run: string;
      };
      responsible_team: string[];
      escalation_path: Array<{ level: number; role: string; timeline: string }>;
      reporting: {
        frequency: 'monthly' | 'quarterly' | 'annual';
        recipients: string[];
        format: 'dashboard' | 'report' | 'both';
      };
    },
  ) {
    if (!body.name) throw new BadRequestException('name is required');
    if (!body.requirements?.length) throw new BadRequestException('requirements is required');
    return this.service.createComplianceProgram(body);
  }

  @Post('compliance/programs/:id/run')
  @ApiOperation({ summary: 'Run compliance program' })
  @ApiParam({ name: 'id', description: 'Program ID' })
  async runComplianceProgram(@Param('id') programId: string) {
    return this.service.runComplianceProgram(programId);
  }

  @Get('compliance/dashboard')
  @ApiOperation({ summary: 'Get compliance dashboard' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getComplianceDashboard(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getComplianceDashboard(organizationId);
  }

  // ============================================================
  // Analytics
  // ============================================================

  @Get('analytics/portfolio')
  @ApiOperation({ summary: 'Get portfolio analytics' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  async getPortfolioAnalytics(
    @Query('organization_id') organizationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getPortfolioAnalytics(organizationId, {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    });
  }

  @Get('contracts/:id/risk')
  @ApiOperation({ summary: 'Get contract risk analytics' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  async getContractRisk(@Param('id') contractId: string) {
    return this.service.getContractRiskAnalytics(contractId);
  }

  @Get('counterparties/:id/analytics')
  @ApiOperation({ summary: 'Get counterparty analytics' })
  @ApiParam({ name: 'id', description: 'Counterparty ID' })
  async getCounterpartyAnalytics(@Param('id') counterpartyId: string) {
    return this.service.getCounterpartyAnalytics(counterpartyId);
  }

  @Get('analytics/clauses')
  @ApiOperation({ summary: 'Get clause analytics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getClauseAnalytics(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.service.getClauseAnalytics(organizationId);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return this.service.healthCheck();
  }
}
