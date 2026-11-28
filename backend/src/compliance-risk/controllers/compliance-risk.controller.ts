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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { ComplianceRiskService } from '../services/compliance-risk.service';
import {
  CreateFrameworkDto,
  UpdateFrameworkDto,
  FrameworkQueryDto,
} from '../dto/compliance-framework.dto';
import {
  CreateRequirementDto,
  UpdateRequirementDto,
  RequirementQueryDto,
} from '../dto/compliance-requirement.dto';
import {
  CreateControlDto,
  UpdateControlDto,
  ControlQueryDto,
} from '../dto/compliance-control.dto';
import {
  CreateAssessmentDto,
  UpdateAssessmentDto,
  AssessmentResultsDto,
  AssessmentSummaryDto,
  AssessmentQueryDto,
} from '../dto/compliance-assessment.dto';
import {
  CreateRiskDto,
  UpdateRiskDto,
  RiskQueryDto,
} from '../dto/risk.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../../auth/guards/org-scope.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CurrentOrganization } from '../../auth/decorators/current-organization.decorator';

@ApiTags('Compliance & Risk')
@ApiBearerAuth()
@Controller('api/v1/compliance-risk')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ComplianceRiskController {
  constructor(private readonly complianceRiskService: ComplianceRiskService) {}

  // ==================== FRAMEWORK ENDPOINTS ====================

  @Post('frameworks')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'risk')
  @ApiOperation({ summary: 'Create a new compliance framework' })
  @ApiResponse({ status: 201, description: 'Framework created successfully' })
  async createFramework(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateFrameworkDto,
  ) {
    return this.complianceRiskService.createFramework(organizationId, userId, dto);
  }

  @Get('frameworks')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'compliance', 'risk', 'auditor', 'viewer')
  @ApiOperation({ summary: 'Get all frameworks with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Frameworks retrieved successfully' })
  async getFrameworks(
    @CurrentOrganization() organizationId: string,
    @Query() query: FrameworkQueryDto,
  ) {
    return this.complianceRiskService.getFrameworks(organizationId, query);
  }

  // ==================== REQUIREMENT ENDPOINTS ====================

  @Post('requirements')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'risk')
  @ApiOperation({ summary: 'Create a new compliance requirement' })
  @ApiResponse({ status: 201, description: 'Requirement created successfully' })
  async createRequirement(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateRequirementDto,
  ) {
    return this.complianceRiskService.createRequirement(organizationId, userId, dto);
  }

  @Get('requirements')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'compliance', 'risk', 'auditor', 'viewer')
  @ApiOperation({ summary: 'Get all requirements with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Requirements retrieved successfully' })
  async getRequirements(
    @CurrentOrganization() organizationId: string,
    @Query() query: RequirementQueryDto,
  ) {
    return this.complianceRiskService.getRequirements(organizationId, query);
  }

  // ==================== CONTROL ENDPOINTS ====================

  @Post('controls')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'risk')
  @ApiOperation({ summary: 'Create a new compliance control' })
  @ApiResponse({ status: 201, description: 'Control created successfully' })
  async createControl(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateControlDto,
  ) {
    return this.complianceRiskService.createControl(organizationId, userId, dto);
  }

  @Get('controls')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'compliance', 'risk', 'auditor', 'viewer')
  @ApiOperation({ summary: 'Get all controls with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Controls retrieved successfully' })
  async getControls(
    @CurrentOrganization() organizationId: string,
    @Query() query: ControlQueryDto,
  ) {
    return this.complianceRiskService.getControls(organizationId, query);
  }

  // ==================== ASSESSMENT ENDPOINTS ====================

  @Post('assessments')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'auditor')
  @ApiOperation({ summary: 'Create a new compliance assessment' })
  @ApiResponse({ status: 201, description: 'Assessment created successfully' })
  async createAssessment(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateAssessmentDto,
  ) {
    return this.complianceRiskService.createAssessment(organizationId, userId, dto);
  }

  @Get('assessments')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'compliance', 'auditor', 'risk', 'viewer')
  @ApiOperation({ summary: 'Get all assessments with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Assessments retrieved successfully' })
  async getAssessments(
    @CurrentOrganization() organizationId: string,
    @Query() query: AssessmentQueryDto,
  ) {
    return this.complianceRiskService.getAssessments(organizationId, query);
  }

  @Post('assessments/:id/complete')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'auditor')
  @ApiOperation({ summary: 'Complete an assessment with results and summary' })
  @ApiResponse({ status: 200, description: 'Assessment completed successfully' })
  async completeAssessment(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() body: { results: AssessmentResultsDto; summary: AssessmentSummaryDto },
  ) {
    return this.complianceRiskService.completeAssessment(organizationId, userId, id, body.results, body.summary);
  }

  // ==================== FINDING ENDPOINTS ====================

  @Post('assessments/:assessmentId/findings')
  @Roles('admin', 'org_admin', 'procurement_manager', 'compliance', 'auditor')
  @ApiOperation({ summary: 'Create a finding for an assessment' })
  @ApiResponse({ status: 201, description: 'Finding created successfully' })
  async createFinding(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('assessmentId') assessmentId: string,
    @Body() findingData: any,
  ) {
    return this.complianceRiskService.createFinding(organizationId, userId, assessmentId, findingData);
  }

  // ==================== RISK ENDPOINTS ====================

  @Post('risks')
  @Roles('admin', 'org_admin', 'procurement_manager', 'risk', 'compliance')
  @ApiOperation({ summary: 'Create a new risk' })
  @ApiResponse({ status: 201, description: 'Risk created successfully' })
  async createRisk(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() dto: CreateRiskDto,
  ) {
    return this.complianceRiskService.createRisk(organizationId, userId, dto);
  }

  @Get('risks')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'risk', 'compliance', 'auditor', 'viewer')
  @ApiOperation({ summary: 'Get all risks with filtering and pagination' })
  @ApiResponse({ status: 200, description: 'Risks retrieved successfully' })
  async getRisks(
    @CurrentOrganization() organizationId: string,
    @Query() query: RiskQueryDto,
  ) {
    return this.complianceRiskService.getRisks(organizationId, query);
  }

  @Post('risks/:id/assess')
  @Roles('admin', 'org_admin', 'procurement_manager', 'risk', 'compliance')
  @ApiOperation({ summary: 'Start a risk assessment' })
  @ApiResponse({ status: 201, description: 'Risk assessment started successfully' })
  async assessRisk(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() assessmentData: any,
  ) {
    return this.complianceRiskService.assessRisk(organizationId, userId, id, assessmentData);
  }

  // ==================== RISK TREATMENT ENDPOINTS ====================

  @Post('risks/:riskId/treatments')
  @Roles('admin', 'org_admin', 'procurement_manager', 'risk', 'compliance')
  @ApiOperation({ summary: 'Create a risk treatment' })
  @ApiResponse({ status: 201, description: 'Risk treatment created successfully' })
  async createTreatment(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Param('riskId') riskId: string,
    @Body() treatmentData: any,
  ) {
    return this.complianceRiskService.createTreatment(organizationId, userId, riskId, treatmentData);
  }

  // ==================== INDICATOR ENDPOINTS ====================

  @Post('indicators')
  @Roles('admin', 'org_admin', 'procurement_manager', 'risk', 'compliance')
  @ApiOperation({ summary: 'Create a risk indicator' })
  @ApiResponse({ status: 201, description: 'Indicator created successfully' })
  async createIndicator(
    @CurrentOrganization() organizationId: string,
    @CurrentUser() userId: string,
    @Body() indicatorData: any,
  ) {
    return this.complianceRiskService.createIndicator(organizationId, userId, indicatorData);
  }

  @Post('indicators/:id/calculate')
  @Roles('admin', 'org_admin', 'procurement_manager', 'risk', 'compliance', 'system')
  @ApiOperation({ summary: 'Calculate an indicator value' })
  @ApiResponse({ status: 200, description: 'Indicator calculated successfully' })
  async calculateIndicator(
    @CurrentOrganization() organizationId: string,
    @Param('id') id: string,
  ) {
    return this.complianceRiskService.calculateIndicator(organizationId, id);
  }

  // ==================== STATS & DASHBOARD ====================

  @Get('stats')
  @Roles('admin', 'org_admin', 'procurement_manager', 'approver', 'finance_viewer', 'risk', 'compliance', 'auditor', 'viewer')
  @ApiOperation({ summary: 'Get compliance and risk statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved successfully' })
  async getStats(@CurrentOrganization() organizationId: string) {
    return this.complianceRiskService.getComplianceStats(organizationId);
  }
}
