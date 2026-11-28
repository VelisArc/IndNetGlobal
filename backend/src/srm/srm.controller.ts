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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { SrmService } from './srm.service';
import { CurrentOrganization } from '../auth/decorators/current-organization.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../auth/guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  Supplier,
  SupplierTier,
  SupplierStatus,
  SupplierCategory,
  SupplierCreateRequest,
  SupplierUpdateRequest,
  SupplierSearchRequest,
} from './entities/supplier.entity';
import * as __decoratedTypes0 from './entities/supplier.entity';
import {
  SupplierScorecard,
  ScorecardType,
  ScorecardStatus,
  MetricCategory,
  ScorecardCreateRequest,
} from './entities/scorecard.entity';
import * as __decoratedTypes1 from './entities/scorecard.entity';
import {
  SupplierContract,
  ContractType,
  ContractStatus,
  ContractCurrency,
  ContractCreateRequest,
  ContractRenewalRequest,
} from './entities/contract.entity';
import * as __decoratedTypes2 from './entities/contract.entity';
import {
  SupplierRisk,
  RiskCategory,
  RiskSeverity,
  RiskStatus,
  RiskLikelihood,
  RiskImpact,
  RiskCreateRequest,
} from './entities/risk.entity';
import * as __decoratedTypes3 from './entities/risk.entity';
import {
  SupplierQualification,
  QualificationType,
  QualificationStatus,
  QualificationResult,
  QualificationCreateRequest,
  QualificationAssessmentRequest,
} from './entities/qualification.entity';
import * as __decoratedTypes4 from './entities/qualification.entity';
import {
  SupplierOnboarding,
  OnboardingStage,
  OnboardingTaskStatus,
  OnboardingTaskType,
  OnboardingCreateRequest,
  OnboardingTaskUpdateRequest,
  OnboardingStageTransitionRequest,
} from './entities/onboarding.entity';
import * as __decoratedTypes5 from './entities/onboarding.entity';

@ApiTags('SRM (Supplier Relationship Management)')
@Controller('api/v1/private/srm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SrmController {
  constructor(private readonly srmService: SrmService) {}

  // ============================================================
  // Supplier Management
  // ============================================================

  @Post('suppliers')
  @ApiOperation({ summary: 'Create a new supplier' })
  @ApiResponse({ status: 201, description: 'Supplier created' })
  async createSupplier(@Body() request: __decoratedTypes0.SupplierCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.name) throw new BadRequestException('name is required');
    if (!request.category) throw new BadRequestException('category is required');
    return this.srmService.createSupplier(request);
  }

  @Get('suppliers')
  @ApiOperation({ summary: 'Search suppliers' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'query', required: false })
  @ApiQuery({ name: 'tier', required: false, enum: SupplierTier })
  @ApiQuery({ name: 'status', required: false, enum: SupplierStatus })
  @ApiQuery({ name: 'category', required: false, enum: SupplierCategory })
  @ApiQuery({ name: 'country', required: false })
  @ApiQuery({ name: 'tags', required: false, type: [String] })
  @ApiQuery({ name: 'min_spend', required: false, type: Number })
  @ApiQuery({ name: 'max_spend', required: false, type: Number })
  @ApiQuery({ name: 'has_active_contracts', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sort_by', required: false })
  @ApiQuery({ name: 'sort_order', required: false, enum: ['ASC', 'DESC'] })
  async searchSuppliers(@Query() query: __decoratedTypes0.SupplierSearchRequest) {
    if (!query.organization_id) throw new BadRequestException('organization_id is required');
    return this.srmService.searchSuppliers(query);
  }

  @Get('suppliers/stats')
  @ApiOperation({ summary: 'Get supplier statistics' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSupplierStats(@Query('organization_id') organizationId: string) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getSupplierStats(organizationId);
  }

  @Get('suppliers/:id')
  @ApiOperation({ summary: 'Get supplier details' })
  @ApiParam({ name: 'id', description: 'Supplier ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async getSupplier(
    @Param('id') supplierId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getSupplier(organizationId, supplierId);
  }

  @Put('suppliers/:id')
  @ApiOperation({ summary: 'Update supplier' })
  @ApiParam({ name: 'id', description: 'Supplier ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async updateSupplier(
    @Param('id') supplierId: string,
    @Query('organization_id') organizationId: string,
    @Body() data: __decoratedTypes0.SupplierUpdateRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.updateSupplier(organizationId, supplierId, data);
  }

  @Delete('suppliers/:id')
  @ApiOperation({ summary: 'Delete supplier' })
  @ApiParam({ name: 'id', description: 'Supplier ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteSupplier(
    @Param('id') supplierId: string,
    @Query('organization_id') organizationId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    await this.srmService.deleteSupplier(organizationId, supplierId);
  }

  // ============================================================
  // Scorecards
  // ============================================================

  @Post('scorecards')
  @ApiOperation({ summary: 'Create a supplier scorecard' })
  @ApiResponse({ status: 201, description: 'Scorecard created' })
  async createScorecard(@Body() request: __decoratedTypes1.ScorecardCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.supplier_id) throw new BadRequestException('supplier_id is required');
    if (!request.period_start) throw new BadRequestException('period_start is required');
    if (!request.period_end) throw new BadRequestException('period_end is required');
    if (!request.metrics || request.metrics.length === 0) throw new BadRequestException('metrics is required');
    return this.srmService.createScorecard(request);
  }

  @Get('scorecards')
  @ApiOperation({ summary: 'List scorecards' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ScorecardStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listScorecards(
    @Query('organization_id') organizationId: string,
    @Query('supplier_id') supplierId: string,
    @Query('status') status?: ScorecardStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getScorecards(organizationId, supplierId, { status, page, limit });
  }

  @Post('scorecards/:id/publish')
  @ApiOperation({ summary: 'Publish scorecard' })
  @ApiParam({ name: 'id', description: 'Scorecard ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'approved_by', required: true })
  async publishScorecard(
    @Param('id') scorecardId: string,
    @Query('organization_id') organizationId: string,
    @Query('approved_by') approvedBy: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!approvedBy) throw new BadRequestException('approved_by is required');
    return this.srmService.publishScorecard(organizationId, scorecardId, approvedBy);
  }

  // ============================================================
  // Contracts
  // ============================================================

  @Post('contracts')
  @ApiOperation({ summary: 'Create a supplier contract' })
  @ApiResponse({ status: 201, description: 'Contract created' })
  async createContract(@Body() request: __decoratedTypes2.ContractCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.supplier_id) throw new BadRequestException('supplier_id is required');
    if (!request.contract_number) throw new BadRequestException('contract_number is required');
    if (!request.title) throw new BadRequestException('title is required');
    if (!request.type) throw new BadRequestException('type is required');
    if (!request.effective_date) throw new BadRequestException('effective_date is required');
    return this.srmService.createContract(request);
  }

  @Get('contracts')
  @ApiOperation({ summary: 'List contracts' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ContractStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listContracts(
    @Query('organization_id') organizationId: string,
    @Query('supplier_id') supplierId: string,
    @Query('status') status?: ContractStatus,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getContracts(organizationId, supplierId, { status, page, limit });
  }

  @Get('contracts/expiring')
  @ApiOperation({ summary: 'Get expiring contracts' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getExpiringContracts(
    @Query('organization_id') organizationId: string,
    @Query('days') days: number = 30,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getExpiringContracts(organizationId, days);
  }

  @Post('contracts/:id/renew')
  @ApiOperation({ summary: 'Renew contract' })
  @ApiParam({ name: 'id', description: 'Contract ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async renewContract(
    @Param('id') contractId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: __decoratedTypes2.ContractRenewalRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.new_expiration_date) throw new BadRequestException('new_expiration_date is required');
    body.contract_id = contractId;
    return this.srmService.renewContract(organizationId, body);
  }

  // ============================================================
  // Risk Management
  // ============================================================

  @Post('risks')
  @ApiOperation({ summary: 'Create a supplier risk' })
  @ApiResponse({ status: 201, description: 'Risk created' })
  async createRisk(@Body() request: __decoratedTypes3.RiskCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.supplier_id) throw new BadRequestException('supplier_id is required');
    if (!request.title) throw new BadRequestException('title is required');
    if (!request.category) throw new BadRequestException('category is required');
    if (!request.likelihood) throw new BadRequestException('likelihood is required');
    if (!request.impact) throw new BadRequestException('impact is required');
    return this.srmService.createRisk(request);
  }

  @Get('risks')
  @ApiOperation({ summary: 'List risks' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: RiskStatus })
  @ApiQuery({ name: 'category', required: false, enum: RiskCategory })
  @ApiQuery({ name: 'severity', required: false, enum: RiskSeverity })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listRisks(
    @Query('organization_id') organizationId: string,
    @Query('supplier_id') supplierId: string,
    @Query('status') status?: RiskStatus,
    @Query('category') category?: RiskCategory,
    @Query('severity') severity?: RiskSeverity,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getRisks(organizationId, supplierId, { status, category, severity, page, limit });
  }

  @Put('risks/:id/status')
  @ApiOperation({ summary: 'Update risk status' })
  @ApiParam({ name: 'id', description: 'Risk ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: Object.values(RiskStatus) },
      },
      required: ['status'],
    },
  })
  async updateRiskStatus(
    @Param('id') riskId: string,
    @Query('organization_id') organizationId: string,
    @Body() body: { status: RiskStatus },
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!body.status) throw new BadRequestException('status is required');
    // Note: userId would come from auth context
    return this.srmService.updateRiskStatus(organizationId, riskId, body.status, 'current_user');
  }

  @Post('risks/:id/mitigations')
  @ApiOperation({ summary: 'Add mitigation action to risk' })
  @ApiParam({ name: 'id', description: 'Risk ID' })
  @ApiQuery({ name: 'organization_id', required: true })
  async addMitigationAction(
    @Param('id') riskId: string,
    @Query('organization_id') organizationId: string,
    @Body() action: SupplierRisk['mitigation_plan'][0],
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    if (!action.action) throw new BadRequestException('action is required');
    if (!action.owner) throw new BadRequestException('owner is required');
    if (!action.due_date) throw new BadRequestException('due_date is required');
    return this.srmService.addMitigationAction(organizationId, riskId, action);
  }

  // ============================================================
  // Qualifications
  // ============================================================

  @Post('qualifications')
  @ApiOperation({ summary: 'Create a supplier qualification' })
  @ApiResponse({ status: 201, description: 'Qualification created' })
  async createQualification(@Body() request: __decoratedTypes4.QualificationCreateRequest) {
    if (!request.organization_id) throw new BadRequestException('organization_id is required');
    if (!request.supplier_id) throw new BadRequestException('supplier_id is required');
    if (!request.type) throw new BadRequestException('type is required');
    if (!request.name) throw new BadRequestException('name is required');
    if (!request.criteria || request.criteria.length === 0) throw new BadRequestException('criteria is required');
    return this.srmService.createQualification(request);
  }

  @Post('qualifications/:id/assess')
  @ApiOperation({ summary: 'Assess a qualification' })
  @ApiParam({ name: 'id', description: 'Qualification ID' })
  async assessQualification(
    @Param('id') qualificationId: string,
    @Body() body: __decoratedTypes4.QualificationAssessmentRequest,
  ) {
    if (!body.assessments || body.assessments.length === 0) throw new BadRequestException('assessments is required');
    if (!body.assessed_by) throw new BadRequestException('assessed_by is required');
    body.qualification_id = qualificationId;
    return this.srmService.assessQualification(body);
  }

  @Get('qualifications')
  @ApiOperation({ summary: 'List qualifications' })
  @ApiQuery({ name: 'organization_id', required: true })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: QualificationStatus })
  @ApiQuery({ name: 'type', required: false, enum: QualificationType })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listQualifications(
    @Query('organization_id') organizationId: string,
    @Query('supplier_id') supplierId: string,
    @Query('status') status?: QualificationStatus,
    @Query('type') type?: QualificationType,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getQualifications(organizationId, supplierId, { status, type, page, limit });
  }

  // ============================================================
  // Onboarding
  // ============================================================

  @Post('onboarding')
  @ApiOperation({ summary: 'Create supplier onboarding' })
  @ApiResponse({ status: 201, description: 'Onboarding created' })
  async createOnboarding(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes5.OnboardingCreateRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization context is required');
    if (!request.supplier_id) throw new BadRequestException('supplier_id is required');
    return this.srmService.createOnboarding({ ...request, organization_id: organizationId });
  }

  @Get('onboarding')
  @ApiOperation({ summary: 'List supplier onboarding records' })
  @ApiQuery({ name: 'stage', required: false, enum: OnboardingStage })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listOnboardings(
    @CurrentOrganization() organizationId: string,
    @Query('stage') stage?: OnboardingStage,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    if (!organizationId) throw new BadRequestException('organization_id is required');
    return this.srmService.getOnboardings(organizationId, { stage, limit, offset });
  }

  @Get('onboarding/:supplierId')
  @ApiOperation({ summary: 'Get onboarding for supplier' })
  @ApiParam({ name: 'supplierId', description: 'Supplier ID' })
  async getOnboarding(
    @CurrentOrganization() organizationId: string,
    @Param('supplierId') supplierId: string,
  ) {
    if (!organizationId) throw new BadRequestException('organization context is required');
    return this.srmService.getOnboarding(organizationId, supplierId);
  }

  @Put('onboarding/tasks')
  @ApiOperation({ summary: 'Update onboarding task' })
  async updateOnboardingTask(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes5.OnboardingTaskUpdateRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization context is required');
    if (!request.onboarding_id) throw new BadRequestException('onboarding_id is required');
    if (!request.task_id) throw new BadRequestException('task_id is required');
    if (!request.status) throw new BadRequestException('status is required');
    return this.srmService.updateTask(organizationId, request);
  }

  @Put('onboarding/stage')
  @ApiOperation({ summary: 'Transition onboarding stage' })
  async transitionOnboardingStage(
    @CurrentOrganization() organizationId: string,
    @Body() request: __decoratedTypes5.OnboardingStageTransitionRequest,
  ) {
    if (!organizationId) throw new BadRequestException('organization context is required');
    if (!request.onboarding_id) throw new BadRequestException('onboarding_id is required');
    if (!request.new_stage) throw new BadRequestException('new_stage is required');
    return this.srmService.transitionStage(organizationId, request);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return {
      status: 'ok',
      module: 'srm',
      timestamp: new Date().toISOString(),
      services: {
        suppliers: 'available',
        scorecards: 'available',
        contracts: 'available',
        risks: 'available',
        qualifications: 'available',
        onboarding: 'available',
      },
    };
  }
}
