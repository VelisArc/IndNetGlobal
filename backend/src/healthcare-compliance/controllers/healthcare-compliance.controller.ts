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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { HealthcareComplianceService } from '../services/healthcare-compliance.service';
import { CreateComplianceProgramDto, CreateControlDto, CreateEvidenceDto, CreateRiskAssessmentDto, CreateIncidentDto, CreateDataInventoryDto, CreateBAADto, CreateTrainingRecordDto, UpdateIncidentStatusDto, AssessProgramDto, TestControlDto, ReviewEvidenceDto } from '../dto/create-healthcare-compliance.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Healthcare Compliance')
@ApiBearerAuth()
@Controller(['api/v1/healthcare-compliance', 'api/v1/private/healthcare-compliance', 'healthcare-compliance'])
@UseGuards(JwtAuthGuard)
export class HealthcareComplianceController {
  constructor(private readonly healthcareComplianceService: HealthcareComplianceService) {}

  // ==================== Compliance Programs ====================

  @Post('programs')
  @ApiOperation({ summary: 'Create a new compliance program' })
  @ApiResponse({ status: 201, description: 'Compliance program created successfully' })
  async createProgram(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() createProgramDto: CreateComplianceProgramDto,
  ) {
    return this.healthcareComplianceService.createProgram(organizationId, user.id, createProgramDto);
  }

  @Get('programs')
  @ApiOperation({ summary: 'List compliance programs' })
  @ApiResponse({ status: 200, description: 'List of compliance programs' })
  async findPrograms(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('regulation') regulation?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findPrograms(organizationId, {
      status: status as any,
      regulation: regulation as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('programs/:programId')
  @ApiOperation({ summary: 'Get compliance program by ID' })
  @ApiResponse({ status: 200, description: 'Compliance program details' })
  async findProgramById(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
  ) {
    return this.healthcareComplianceService.findProgramById(organizationId, programId);
  }

  @Put('programs/:programId')
  @ApiOperation({ summary: 'Update compliance program' })
  @ApiResponse({ status: 200, description: 'Compliance program updated successfully' })
  async updateProgram(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Body() updateData: Partial<any>,
  ) {
    return this.healthcareComplianceService.updateProgram(organizationId, programId, updateData);
  }

  @Post('programs/:programId/assess')
  @ApiOperation({ summary: 'Assess compliance program' })
  @ApiResponse({ status: 200, description: 'Program assessed successfully' })
  async assessProgram(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @CurrentUser() user: User,
    @Body() assessDto: AssessProgramDto,
  ) {
    return this.healthcareComplianceService.assessProgram(
      organizationId,
      programId,
      user.id,
      assessDto.assessmentResults,
      assessDto.overallScore,
      assessDto.status,
    );
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get compliance dashboard' })
  @ApiResponse({ status: 200, description: 'Compliance dashboard data' })
  async getDashboard(
    @OrganizationContext() organizationId: string,
  ) {
    return this.healthcareComplianceService.getComplianceDashboard(organizationId);
  }

  // ==================== Controls ====================

  @Post('programs/:programId/controls')
  @ApiOperation({ summary: 'Create a new control' })
  @ApiResponse({ status: 201, description: 'Control created successfully' })
  async createControl(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Body() createControlDto: CreateControlDto,
  ) {
    return this.healthcareComplianceService.createControl(organizationId, programId, createControlDto);
  }

  @Get('programs/:programId/controls')
  @ApiOperation({ summary: 'List controls for a program' })
  @ApiResponse({ status: 200, description: 'List of controls' })
  async findControls(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Query('status') status?: string,
    @Query('regulation') regulation?: string,
    @Query('riskLevel') riskLevel?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findControls(organizationId, programId, {
      status: status as any,
      regulation: regulation as any,
      riskLevel: riskLevel as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('controls/:controlId/test')
  @ApiOperation({ summary: 'Test a control' })
  @ApiResponse({ status: 200, description: 'Control tested successfully' })
  async testControl(
    @Param('controlId') controlId: string,
    @CurrentUser() user: User,
    @Body() testDto: TestControlDto,
  ) {
    return this.healthcareComplianceService.testControl(controlId, user.id, testDto.testResults, testDto.status);
  }

  // ==================== Evidence ====================

  @Post('controls/:controlId/evidence')
  @ApiOperation({ summary: 'Create evidence for a control' })
  @ApiResponse({ status: 201, description: 'Evidence created successfully' })
  async createEvidence(
    @Param('controlId') controlId: string,
    @CurrentUser() user: User,
    @Body() createEvidenceDto: CreateEvidenceDto,
  ) {
    return this.healthcareComplianceService.createEvidence(controlId, user.id, createEvidenceDto);
  }

  @Get('controls/:controlId/evidence')
  @ApiOperation({ summary: 'List evidence for a control' })
  @ApiResponse({ status: 200, description: 'List of evidence' })
  async findEvidence(
    @Param('controlId') controlId: string,
  ) {
    return this.healthcareComplianceService.findEvidence(controlId);
  }

  @Post('evidence/:evidenceId/review')
  @ApiOperation({ summary: 'Review evidence' })
  @ApiResponse({ status: 200, description: 'Evidence reviewed successfully' })
  async reviewEvidence(
    @Param('evidenceId') evidenceId: string,
    @CurrentUser() user: User,
    @Body() reviewDto: ReviewEvidenceDto,
  ) {
    return this.healthcareComplianceService.reviewEvidence(evidenceId, user.id, reviewDto.status, reviewDto.reviewNotes);
  }

  // ==================== Risk Assessments ====================

  @Post('programs/:programId/risk-assessments')
  @ApiOperation({ summary: 'Create a risk assessment' })
  @ApiResponse({ status: 201, description: 'Risk assessment created successfully' })
  async createRiskAssessment(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Body() createRiskAssessmentDto: CreateRiskAssessmentDto,
  ) {
    return this.healthcareComplianceService.createRiskAssessment(organizationId, programId, createRiskAssessmentDto);
  }

  @Get('programs/:programId/risk-assessments')
  @ApiOperation({ summary: 'List risk assessments for a program' })
  @ApiResponse({ status: 200, description: 'List of risk assessments' })
  async findRiskAssessments(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Query('status') status?: string,
    @Query('riskLevel') riskLevel?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findRiskAssessments(organizationId, programId, {
      status,
      riskLevel: riskLevel as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('risk-assessments/:riskId/status')
  @ApiOperation({ summary: 'Update risk assessment status' })
  @ApiResponse({ status: 200, description: 'Risk assessment status updated' })
  async updateRiskAssessmentStatus(
    @Param('riskId') riskId: string,
    @Body() body: { status: string; treatmentPlan?: Record<string, any> },
  ) {
    return this.healthcareComplianceService.updateRiskAssessmentStatus(riskId, body.status, body.treatmentPlan);
  }

  // ==================== Incidents ====================

  @Post('programs/:programId/incidents')
  @ApiOperation({ summary: 'Create an incident' })
  @ApiResponse({ status: 201, description: 'Incident created successfully' })
  async createIncident(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @CurrentUser() user: User,
    @Body() createIncidentDto: CreateIncidentDto,
  ) {
    return this.healthcareComplianceService.createIncident(organizationId, programId, user.id, createIncidentDto);
  }

  @Get('programs/:programId/incidents')
  @ApiOperation({ summary: 'List incidents for a program' })
  @ApiResponse({ status: 200, description: 'List of incidents' })
  async findIncidents(
    @OrganizationContext() organizationId: string,
    @Param('programId') programId: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('incidentType') incidentType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findIncidents(organizationId, programId, {
      status,
      severity,
      incidentType,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Put('incidents/:incidentId/status')
  @ApiOperation({ summary: 'Update incident status' })
  @ApiResponse({ status: 200, description: 'Incident status updated' })
  async updateIncidentStatus(
    @Param('incidentId') incidentId: string,
    @Body() updateDto: UpdateIncidentStatusDto,
  ) {
    return this.healthcareComplianceService.updateIncidentStatus(incidentId, updateDto.status, updateDto);
  }

  // ==================== Data Inventory ====================

  @Post('data-inventory')
  @ApiOperation({ summary: 'Create data inventory entry' })
  @ApiResponse({ status: 201, description: 'Data inventory entry created successfully' })
  async createDataInventory(
    @OrganizationContext() organizationId: string,
    @Body() createDataInventoryDto: CreateDataInventoryDto,
  ) {
    return this.healthcareComplianceService.createDataInventory(organizationId, createDataInventoryDto);
  }

  @Get('data-inventory')
  @ApiOperation({ summary: 'List data inventory' })
  @ApiResponse({ status: 200, description: 'List of data inventory entries' })
  async findDataInventory(
    @OrganizationContext() organizationId: string,
    @Query('dataClassification') dataClassification?: string,
    @Query('systemName') systemName?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findDataInventory(organizationId, {
      dataClassification: dataClassification as any,
      systemName,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('data-inventory/phi')
  @ApiOperation({ summary: 'Get PHI/PII data inventory' })
  @ApiResponse({ status: 200, description: 'PHI/PII data inventory' })
  async findPHIData(
    @OrganizationContext() organizationId: string,
  ) {
    return this.healthcareComplianceService.findPHIData(organizationId);
  }

  // ==================== Business Associate Agreements ====================

  @Post('baas')
  @ApiOperation({ summary: 'Create a BAA' })
  @ApiResponse({ status: 201, description: 'BAA created successfully' })
  async createBAA(
    @OrganizationContext() organizationId: string,
    @Body() createBAADto: CreateBAADto,
  ) {
    return this.healthcareComplianceService.createBAA(organizationId, createBAADto);
  }

  @Get('baas')
  @ApiOperation({ summary: 'List BAAs' })
  @ApiResponse({ status: 200, description: 'List of BAAs' })
  async findBAAs(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('baaType') baaType?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findBAAs(organizationId, {
      status,
      baaType,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('baas/expiring')
  @ApiOperation({ summary: 'Get expiring BAAs' })
  @ApiResponse({ status: 200, description: 'Expiring BAAs' })
  async getExpiringBAAs(
    @OrganizationContext() organizationId: string,
    @Query('days') days?: number,
  ) {
    return this.healthcareComplianceService.getExpiringBAAs(organizationId, days || 90);
  }

  // ==================== Training Records ====================

  @Post('training-records')
  @ApiOperation({ summary: 'Create a training record' })
  @ApiResponse({ status: 201, description: 'Training record created successfully' })
  async createTrainingRecord(
    @OrganizationContext() organizationId: string,
    @Body() createTrainingRecordDto: CreateTrainingRecordDto,
  ) {
    return this.healthcareComplianceService.createTrainingRecord(organizationId, createTrainingRecordDto);
  }

  @Get('training-records')
  @ApiOperation({ summary: 'List training records' })
  @ApiResponse({ status: 200, description: 'List of training records' })
  async findTrainingRecords(
    @OrganizationContext() organizationId: string,
    @Query('userId') userId?: string,
    @Query('trainingType') trainingType?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findTrainingRecords(organizationId, {
      userId,
      trainingType,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('training-records/:trainingId/complete')
  @ApiOperation({ summary: 'Complete training' })
  @ApiResponse({ status: 200, description: 'Training completed successfully' })
  async completeTraining(
    @Param('trainingId') trainingId: string,
    @Body('score') score?: number,
  ) {
    return this.healthcareComplianceService.completeTraining(trainingId, score);
  }

  @Get('training-records/overdue')
  @ApiOperation({ summary: 'Get overdue training' })
  @ApiResponse({ status: 200, description: 'Overdue training records' })
  async getOverdueTraining(
    @OrganizationContext() organizationId: string,
  ) {
    return this.healthcareComplianceService.getOverdueTraining(organizationId);
  }

  // ==================== Audit Logs ====================

  @Get('audit-logs')
  @ApiOperation({ summary: 'List audit logs' })
  @ApiResponse({ status: 200, description: 'List of audit logs' })
  async findAuditLogs(
    @OrganizationContext() organizationId: string,
    @Query('userId') userId?: string,
    @Query('eventType') eventType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('phiAccessed') phiAccessed?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.healthcareComplianceService.findAuditLogs(organizationId, {
      userId,
      eventType,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      phiAccessed,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}