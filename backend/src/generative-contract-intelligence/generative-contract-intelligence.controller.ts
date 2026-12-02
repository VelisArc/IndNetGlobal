import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { GenerativeContractIntelligenceService } from './generative-contract-intelligence.service';
import {
  ContractType,
  ContractStatus,
  ContractRiskLevel,
  ClauseType,
  NegotiationStatus,
  ApprovalStatus,
  SignatureStatus,
  GCIContractEntity,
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
} from './entities/generative-contract-intelligence.entity';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Generative Contract Intelligence')
@ApiBearerAuth()
@Controller('api/v1/private/generative-contract-intelligence')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class GenerativeContractIntelligenceController {
  constructor(private readonly service: GenerativeContractIntelligenceService) {}

  // ==================== CONTRACTS ====================

  @Post('contracts')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new contract' })
  @ApiResponse({ status: 201, type: GCIContractEntity })
  async createContract(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createContract(user.organization_id, user.id, data);
  }

  @Post('contracts/generate')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Generate contract from natural language prompt using AI' })
  @ApiResponse({ status: 201, type: GCIContractEntity })
  async generateContract(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.generateContractFromPrompt(user.organization_id, user.id, data);
  }

  @Get('contracts')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List contracts with filters' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: ContractStatus })
  @ApiQuery({ name: 'contractType', required: false, enum: ContractType })
  @ApiQuery({ name: 'counterpartyId', required: false })
  @ApiQuery({ name: 'riskLevel', required: false, enum: ContractRiskLevel })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async getContracts(
    @CurrentUser() user: User,
    @Query('status') status?: ContractStatus,
    @Query('contractType') contractType?: ContractType,
    @Query('counterpartyId') counterpartyId?: string,
    @Query('riskLevel') riskLevel?: ContractRiskLevel,
    @Query('search') search?: string,
    @Query('startDate') startDate?: Date,
    @Query('endDate') endDate?: Date,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ): Promise<{ contracts: GCIContractEntity[]; total: number }> {
    return this.service.getContracts(user.organization_id, { status, contractType, counterpartyId, riskLevel, search, startDate, endDate, limit, offset });
  }

  @Get('contracts/:id')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get contract details with all relations' })
  @ApiResponse({ status: 200, type: GCIContractEntity })
  async getContract(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIContractEntity> {
    return this.service.getContract(user.organization_id, contractId);
  }

  @Patch('contracts/:id')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Update contract' })
  @ApiResponse({ status: 200, type: GCIContractEntity })
  async updateContract(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
    @Body() data: Partial<GCIContractEntity>,
  ): Promise<GCIContractEntity> {
    return this.service.updateContract(user.organization_id, contractId, user.id, data);
  }

  @Delete('contracts/:id')
  @Roles('admin', 'contract_manager')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Archive contract' })
  @ApiResponse({ status: 204 })
  async deleteContract(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<void> {
    return this.service.deleteContract(user.organization_id, contractId, user.id);
  }

  @Post('contracts/:id/analyze')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Run AI analysis on contract' })
  @ApiResponse({ status: 201, type: GCIAIAnalysisJobEntity })
  async analyzeContract(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
    @Body() data: { analysisType?: 'full' | 'risk' | 'compliance' | 'benchmark' | 'negotiation_prep' },
  ): Promise<GCIAIAnalysisJobEntity> {
    return this.service.analyzeContract(user.organization_id, user.id, contractId, data.analysisType || 'full');
  }

  @Get('contracts/:id/analysis/:jobId')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'viewer')
  @ApiOperation({ summary: 'Get AI analysis job status and results' })
  @ApiResponse({ status: 200, type: GCIAIAnalysisJobEntity })
  async getAnalysisJob(
    @CurrentUser() user: User,
    @Param('jobId') jobId: string,
  ): Promise<GCIAIAnalysisJobEntity | null> {
    // Implementation would query job
    return null;
  }

  // ==================== VERSIONS ====================

  @Get('contracts/:id/versions')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'viewer')
  @ApiOperation({ summary: 'Get contract version history' })
  @ApiResponse({ status: 200, type: [GCIContractVersionEntity] })
  async getVersions(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIContractVersionEntity[]> {
    // Implementation
    return [];
  }

  // ==================== CLAUSES ====================

  @Get('contracts/:id/clauses')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'viewer')
  @ApiOperation({ summary: 'Get contract clauses' })
  @ApiResponse({ status: 200, type: [GCIContractClauseEntity] })
  async getClauses(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIContractClauseEntity[]> {
    // Implementation
    return [];
  }

  // ==================== NEGOTIATIONS ====================

  @Post('negotiations')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Create a negotiation' })
  @ApiResponse({ status: 201, type: GCINegotiationEntity })
  async createNegotiation(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createNegotiation(user.organization_id, user.id, data);
  }

  @Get('negotiations')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List negotiations' })
  @ApiResponse({ status: 200, type: [GCINegotiationEntity] })
  @ApiQuery({ name: 'contractId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: NegotiationStatus })
  async getNegotiations(
    @CurrentUser() user: User,
    @Query('contractId') contractId?: string,
    @Query('status') status?: NegotiationStatus,
  ): Promise<GCINegotiationEntity[]> {
    // Implementation
    return [];
  }

  @Post('negotiations/:id/messages')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Add message to negotiation' })
  @ApiResponse({ status: 201, type: GCINegotiationMessageEntity })
  async addNegotiationMessage(
    @CurrentUser() user: User,
    @Param('id') negotiationId: string,
    @Body() data: {
      message: string;
      senderType: 'internal' | 'counterparty' | 'ai';
      attachments?: Array<{ name: string; url: string; type: string }>;
    },
  ): Promise<GCINegotiationMessageEntity> {
    return this.service.addNegotiationMessage(user.organization_id, user.id, negotiationId, data);
  }

  @Patch('negotiations/:id/status')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Update negotiation status' })
  @ApiResponse({ status: 200, type: GCINegotiationEntity })
  async updateNegotiationStatus(
    @CurrentUser() user: User,
    @Param('id') negotiationId: string,
    @Body() data: { status: NegotiationStatus; resolutionSummary?: string },
  ): Promise<GCINegotiationEntity> {
    return this.service.updateNegotiationStatus(user.organization_id, user.id, negotiationId, data.status, data.resolutionSummary);
  }

  // ==================== APPROVALS ====================

  @Post('contracts/:id/submit-approval')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Submit contract for approval workflow' })
  @ApiResponse({ status: 200, type: GCIContractEntity })
  async submitForApproval(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIContractEntity> {
    return this.service.submitForApproval(user.organization_id, user.id, contractId);
  }

  @Get('contracts/:id/approvals')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get contract approvals' })
  @ApiResponse({ status: 200, type: [GCIApprovalEntity] })
  async getApprovals(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIApprovalEntity[]> {
    // Implementation
    return [];
  }

  @Patch('approvals/:id')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'finance_director', 'executive')
  @ApiOperation({ summary: 'Process approval decision' })
  @ApiResponse({ status: 200, type: GCIApprovalEntity })
  async processApproval(
    @CurrentUser() user: User,
    @Param('id') approvalId: string,
    @Body() data: { status: ApprovalStatus; comments?: string; delegateTo?: string },
  ): Promise<GCIApprovalEntity> {
    return this.service.processApproval(user.organization_id, user.id, approvalId, data);
  }

  // ==================== SIGNATURES ====================

  @Get('contracts/:id/signatures')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'viewer')
  @ApiOperation({ summary: 'Get contract signatures' })
  @ApiResponse({ status: 200, type: [GCISignatureEntity] })
  async getSignatures(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCISignatureEntity[]> {
    // Implementation
    return [];
  }

  // ==================== OBLIGATIONS ====================

  @Get('obligations')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get obligations with filters' })
  @ApiResponse({ status: 200, type: [GCIObligationEntity] })
  @ApiQuery({ name: 'contractId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'partyResponsible', required: false })
  @ApiQuery({ name: 'dueDateFrom', required: false })
  @ApiQuery({ name: 'dueDateTo', required: false })
  async getObligations(
    @CurrentUser() user: User,
    @Query('contractId') contractId?: string,
    @Query('status') status?: string,
    @Query('partyResponsible') partyResponsible?: string,
    @Query('dueDateFrom') dueDateFrom?: Date,
    @Query('dueDateTo') dueDateTo?: Date,
  ): Promise<GCIObligationEntity[]> {
    return this.service.getObligations(user.organization_id, { contractId, status, partyResponsible, dueDateFrom, dueDateTo });
  }

  @Patch('obligations/:id/complete')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager')
  @ApiOperation({ summary: 'Mark obligation as completed' })
  @ApiResponse({ status: 200, type: GCIObligationEntity })
  async completeObligation(
    @CurrentUser() user: User,
    @Param('id') obligationId: string,
    @Body() data: { evidence?: Record<string, any> },
  ): Promise<GCIObligationEntity> {
    return this.service.completeObligation(user.organization_id, user.id, obligationId, data.evidence);
  }

  // ==================== AMENDMENTS ====================

  @Post('amendments')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Create contract amendment' })
  @ApiResponse({ status: 201, type: GCIAmendmentEntity })
  async createAmendment(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createAmendment(user.organization_id, user.id, data);
  }

  @Get('contracts/:id/amendments')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'viewer')
  @ApiOperation({ summary: 'Get contract amendments' })
  @ApiResponse({ status: 200, type: [GCIAmendmentEntity] })
  async getAmendments(
    @CurrentUser() user: User,
    @Param('id') contractId: string,
  ): Promise<GCIAmendmentEntity[]> {
    // Implementation
    return [];
  }

  // ==================== TEMPLATES ====================

  @Post('templates')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Create contract template' })
  @ApiResponse({ status: 201, type: GCIContractTemplateEntity })
  async createTemplate(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createTemplate(user.organization_id, user.id, data);
  }

  @Get('templates')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'List contract templates' })
  @ApiResponse({ status: 200, type: [GCIContractTemplateEntity] })
  @ApiQuery({ name: 'contractType', required: false, enum: ContractType })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async getTemplates(
    @CurrentUser() user: User,
    @Query('contractType') contractType?: ContractType,
    @Query('isActive') isActive?: boolean,
  ): Promise<GCIContractTemplateEntity[]> {
    return this.service.getTemplates(user.organization_id, { contractType, isActive });
  }

  // ==================== CLAUSE LIBRARY ====================

  @Post('clause-library')
  @Roles('admin', 'contract_manager', 'legal_counsel')
  @ApiOperation({ summary: 'Add clause to library' })
  @ApiResponse({ status: 201, type: GCIClauseLibraryEntity })
  async createClauseLibraryEntry(
    @CurrentUser() user: User,
    @Body() data: {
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
    return this.service.createClauseLibraryEntry(user.organization_id, user.id, data);
  }

  @Get('clause-library')
  @Roles('admin', 'contract_manager', 'legal_counsel', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get clause library' })
  @ApiResponse({ status: 200, type: [GCIClauseLibraryEntity] })
  @ApiQuery({ name: 'clauseType', required: false, enum: ClauseType })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  async getClauseLibrary(
    @CurrentUser() user: User,
    @Query('clauseType') clauseType?: ClauseType,
    @Query('category') category?: string,
    @Query('isActive') isActive?: boolean,
  ): Promise<GCIClauseLibraryEntity[]> {
    return this.service.getClauseLibrary(user.organization_id, { clauseType, category, isActive });
  }
}
