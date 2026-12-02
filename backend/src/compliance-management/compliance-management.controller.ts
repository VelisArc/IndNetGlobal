import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { ComplianceRequirementService } from './services/compliance-requirement.service';
import { ComplianceAssessmentService } from './services/compliance-assessment.service';
import { ComplianceViolationService } from './services/compliance-violation.service';
import { CompliancePolicyService } from './services/compliance-policy.service';
import {
  CreateComplianceRequirementDto,
  CreateComplianceAssessmentDto,
  CreateComplianceViolationDto,
  CreateCompliancePolicyDto,
} from './dto';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@ApiTags('Compliance Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
@Controller('api/v1/private/compliance')
export class ComplianceManagementController {
  constructor(
    private readonly requirementService: ComplianceRequirementService,
    private readonly assessmentService: ComplianceAssessmentService,
    private readonly violationService: ComplianceViolationService,
    private readonly policyService: CompliancePolicyService,
  ) {}

  // ==================== Requirements ====================

  @Get('requirements')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List compliance requirements' })
  getRequirements(@Req() req: any, @Query('status') status?: string) {
    return this.requirementService.findAll(req.user.organization_id, status);
  }

  @Post('requirements')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create compliance requirement' })
  createRequirement(@Req() req: any, @Body() dto: CreateComplianceRequirementDto) {
    return this.requirementService.create(req.user.organization_id, req.user, dto);
  }

  @Get('requirements/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get requirement by ID' })
  getRequirement(@Req() req: any, @Param('id') id: string) {
    return this.requirementService.findOne(req.user.organization_id, id);
  }

  @Put('requirements/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update requirement' })
  updateRequirement(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateComplianceRequirementDto>) {
    return this.requirementService.update(req.user.organization_id, req.user, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('requirements/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete requirement' })
  deleteRequirement(@Req() req: any, @Param('id') id: string) {
    return this.requirementService.delete(req.user.organization_id, id);
  }

  // ==================== Assessments ====================

  @Get('assessments')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List compliance assessments' })
  getAssessments(@Req() req: any, @Query('status') status?: string) {
    return this.assessmentService.findAll(req.user.organization_id, status);
  }

  @Post('assessments')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create compliance assessment' })
  createAssessment(@Req() req: any, @Body() dto: CreateComplianceAssessmentDto) {
    return this.assessmentService.create(req.user.organization_id, req.user, dto);
  }

  @Get('assessments/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get assessment by ID' })
  getAssessment(@Req() req: any, @Param('id') id: string) {
    return this.assessmentService.findOne(req.user.organization_id, id);
  }

  @Put('assessments/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update assessment' })
  updateAssessment(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateComplianceAssessmentDto>) {
    return this.assessmentService.update(req.user.organization_id, req.user, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('assessments/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete assessment' })
  deleteAssessment(@Req() req: any, @Param('id') id: string) {
    return this.assessmentService.delete(req.user.organization_id, id);
  }

  // ==================== Violations ====================

  @Get('violations')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List compliance violations' })
  getViolations(@Req() req: any, @Query('status') status?: string, @Query('severity') severity?: string) {
    return this.violationService.findAll(req.user.organization_id, { status, severity });
  }

  @Post('violations')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create compliance violation' })
  createViolation(@Req() req: any, @Body() dto: CreateComplianceViolationDto) {
    return this.violationService.create(req.user.organization_id, req.user, dto);
  }

  @Get('violations/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get violation by ID' })
  getViolation(@Req() req: any, @Param('id') id: string) {
    return this.violationService.findOne(req.user.organization_id, id);
  }

  @Put('violations/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update violation' })
  updateViolation(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateComplianceViolationDto>) {
    return this.violationService.update(req.user.organization_id, req.user, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('violations/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete violation' })
  deleteViolation(@Req() req: any, @Param('id') id: string) {
    return this.violationService.delete(req.user.organization_id, id);
  }

  // ==================== Policies ====================

  @Get('policies')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List compliance policies' })
  getPolicies(@Req() req: any, @Query('category') category?: string) {
    return this.policyService.findAll(req.user.organization_id, category);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create compliance policy' })
  createPolicy(@Req() req: any, @Body() dto: CreateCompliancePolicyDto) {
    return this.policyService.create(req.user.organization_id, req.user, dto);
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get policy by ID' })
  getPolicy(@Req() req: any, @Param('id') id: string) {
    return this.policyService.findOne(req.user.organization_id, id);
  }

  @Put('policies/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update policy' })
  updatePolicy(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateCompliancePolicyDto>) {
    return this.policyService.update(req.user.organization_id, req.user, id, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('policies/:id')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Delete policy' })
  deletePolicy(@Req() req: any, @Param('id') id: string) {
    return this.policyService.delete(req.user.organization_id, id);
  }
}