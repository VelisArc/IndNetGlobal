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
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';

import { ComplianceAutomationService } from '../services/compliance-automation.service';
import { ControlStatus } from '../entities/compliance-automation.entity';
import {
  CreateComplianceProgramDto,
  UpdateComplianceProgramDto,
  CreateControlDto,
  UpdateControlDto,
  CreateAssessmentDto,
  CreateEvidenceDto,
  CreateFindingDto,
  CreateAutomatedCheckDto,
} from '../dto/compliance-automation.dto';

@ApiTags('Compliance Automation Engine')
@ApiBearerAuth()
@Controller('compliance-automation')
export class ComplianceAutomationController {
  constructor(private readonly caeService: ComplianceAutomationService) {}

  // ==================== PROGRAM ENDPOINTS ====================

  @Post('programs')
  @ApiOperation({ summary: 'Create a new compliance program' })
  @ApiResponse({ status: 201, description: 'Program created successfully' })
  async createProgram(@Body() dto: CreateComplianceProgramDto) {
    return this.caeService.createProgram(dto);
  }

  @Get('programs')
  @ApiOperation({ summary: 'List compliance programs' })
  @ApiQuery({ name: 'framework', required: false, enum: ['iso_27001', 'iso_9001', 'soc_2', 'gdpr', 'hipaa', 'pci_dss', 'sox', 'nist_csf', 'cis_controls', 'custom'] })
  @ApiQuery({ name: 'status', required: false, enum: ['compliant', 'non_compliant', 'partial', 'not_assessed', 'in_progress', 'exempt'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of programs' })
  async listPrograms(
    @Query('framework') framework?: string,
    @Query('status') status?: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.caeService.listPrograms({ framework: framework as any, status: status as any, limit, offset });
  }

  @Get('programs/:id')
  @ApiOperation({ summary: 'Get a compliance program by ID' })
  @ApiParam({ name: 'id', description: 'Program ID' })
  @ApiResponse({ status: 200, description: 'Program details with controls, assessments, evidence, findings' })
  async getProgram(@Param('id', ParseUUIDPipe) id: string) {
    return this.caeService.getProgram(id);
  }

  @Put('programs/:id')
  @ApiOperation({ summary: 'Update a compliance program' })
  @ApiParam({ name: 'id', description: 'Program ID' })
  @ApiResponse({ status: 200, description: 'Program updated successfully' })
  async updateProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateComplianceProgramDto
  ) {
    return this.caeService.updateProgram(id, dto);
  }

  // ==================== CONTROL ENDPOINTS ====================

  @Post('programs/:programId/controls')
  @ApiOperation({ summary: 'Create a new control' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiResponse({ status: 201, description: 'Control created successfully' })
  async createControl(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Body() dto: CreateControlDto
  ) {
    return this.caeService.createControl({ ...dto, programId });
  }

  @Get('programs/:programId/controls')
  @ApiOperation({ summary: 'List controls for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiQuery({ name: 'status', required: false, enum: ['implemented', 'partially_implemented', 'not_implemented', 'not_applicable', 'planned'] })
  @ApiQuery({ name: 'category', required: false })
  @ApiResponse({ status: 200, description: 'List of controls' })
  async listControls(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
  ) {
    return this.caeService.listControls(programId, { status: status as any, category });
  }

  @Get('controls/:id')
  @ApiOperation({ summary: 'Get a control by ID' })
  @ApiParam({ name: 'id', description: 'Control ID' })
  @ApiResponse({ status: 200, description: 'Control details with evidence and findings' })
  async getControl(@Param('id', ParseUUIDPipe) id: string) {
    return this.caeService.getControl(id);
  }

  @Put('controls/:id')
  @ApiOperation({ summary: 'Update a control' })
  @ApiParam({ name: 'id', description: 'Control ID' })
  @ApiResponse({ status: 200, description: 'Control updated successfully' })
  async updateControl(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateControlDto
  ) {
    return this.caeService.updateControl(id, dto);
  }

  // ==================== ASSESSMENT ENDPOINTS ====================

  @Post('programs/:programId/assessments')
  @ApiOperation({ summary: 'Create a new assessment' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiResponse({ status: 201, description: 'Assessment created successfully' })
  async createAssessment(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Body() dto: CreateAssessmentDto
  ) {
    return this.caeService.createAssessment({ ...dto, programId });
  }

  @Post('assessments/:id/start')
  @ApiOperation({ summary: 'Start an assessment' })
  @ApiParam({ name: 'id', description: 'Assessment ID' })
  @ApiResponse({ status: 200, description: 'Assessment started' })
  async startAssessment(@Param('id', ParseUUIDPipe) id: string) {
    return this.caeService.startAssessment(id);
  }

  @Post('assessments/:id/complete')
  @ApiOperation({ summary: 'Complete an assessment' })
  @ApiParam({ name: 'id', description: 'Assessment ID' })
  @ApiResponse({ status: 200, description: 'Assessment completed with results' })
  async completeAssessment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { results: any }
  ) {
    return this.caeService.completeAssessment(id, body.results);
  }

  @Get('programs/:programId/assessments')
  @ApiOperation({ summary: 'List assessments for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiResponse({ status: 200, description: 'List of assessments' })
  async listAssessments(@Param('programId', ParseUUIDPipe) programId: string) {
    const program = await this.caeService.getProgram(programId);
    return program.assessments;
  }

  // ==================== EVIDENCE ENDPOINTS ====================

  @Post('evidence')
  @ApiOperation({ summary: 'Create evidence' })
  @ApiResponse({ status: 201, description: 'Evidence created successfully' })
  async createEvidence(@Body() dto: CreateEvidenceDto) {
    return this.caeService.createEvidence(dto);
  }

  @Get('programs/:programId/evidence')
  @ApiOperation({ summary: 'List evidence for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiQuery({ name: 'controlId', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ['document', 'screenshot', 'log', 'configuration', 'test_result', 'interview', 'observation', 'automated'] })
  @ApiResponse({ status: 200, description: 'List of evidence' })
  async listEvidence(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Query('controlId') controlId?: string,
    @Query('type') type?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== FINDING ENDPOINTS ====================

  @Post('findings')
  @ApiOperation({ summary: 'Create a finding' })
  @ApiResponse({ status: 201, description: 'Finding created successfully' })
  async createFinding(@Body() dto: CreateFindingDto) {
    return this.caeService.createFinding(dto);
  }

  @Post('findings/:id/resolve')
  @ApiOperation({ summary: 'Resolve a finding' })
  @ApiParam({ name: 'id', description: 'Finding ID' })
  @ApiResponse({ status: 200, description: 'Finding resolved' })
  async resolveFinding(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { userId: string; verificationEvidence?: string[] }
  ) {
    return this.caeService.resolveFinding(id, body.userId, body.verificationEvidence);
  }

  @Get('programs/:programId/findings')
  @ApiOperation({ summary: 'List findings for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiQuery({ name: 'severity', required: false, enum: ['critical', 'high', 'medium', 'low', 'informational'] })
  @ApiQuery({ name: 'status', required: false, enum: ['open', 'in_progress', 'resolved', 'closed', 'risk_accepted', 'false_positive'] })
  @ApiResponse({ status: 200, description: 'List of findings' })
  async listFindings(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
  ) {
    // Would need repository method
    return [];
  }

  // ==================== AUTOMATED CHECKS ENDPOINTS ====================

  @Post('checks')
  @ApiOperation({ summary: 'Create an automated check' })
  @ApiResponse({ status: 201, description: 'Check created successfully' })
  async createCheck(@Body() dto: CreateAutomatedCheckDto) {
    return this.caeService.createAutomatedCheck(dto);
  }

  @Post('programs/:programId/checks/run')
  @ApiOperation({ summary: 'Run automated checks for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiQuery({ name: 'controlIds', required: false })
  @ApiResponse({ status: 200, description: 'Check results' })
  async runChecks(
    @Param('programId', ParseUUIDPipe) programId: string,
    @Query('controlIds') controlIds?: string,
  ) {
    return this.caeService.runAutomatedChecks(programId, controlIds?.split(','));
  }

  @Get('programs/:programId/checks')
  @ApiOperation({ summary: 'List automated checks for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiResponse({ status: 200, description: 'List of checks' })
  async listChecks(@Param('programId', ParseUUIDPipe) programId: string) {
    // Would need repository method
    return [];
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard/:programId')
  @ApiOperation({ summary: 'Get compliance dashboard for a program' })
  @ApiParam({ name: 'programId', description: 'Program ID' })
  @ApiResponse({ status: 200, description: 'Dashboard data with statistics, trends, and alerts' })
  async getDashboard(@Param('programId', ParseUUIDPipe) programId: string) {
    const program = await this.caeService.getProgram(programId);

    const controlsByStatus = await Promise.all([
      this.caeService.listControls(programId, { status: ControlStatus.IMPLEMENTED }),
      this.caeService.listControls(programId, { status: ControlStatus.PARTIALLY_IMPLEMENTED }),
      this.caeService.listControls(programId, { status: ControlStatus.NOT_IMPLEMENTED }),
      this.caeService.listControls(programId, { status: ControlStatus.PLANNED }),
    ]);

    const findingsBySeverity = ['critical', 'high', 'medium', 'low', 'informational'].map(severity => ({
      severity,
      // Would query findings
    }));

    return {
      program: {
        id: program.id,
        name: program.name,
        framework: program.framework,
        status: program.status,
        score: program.statistics?.complianceScore,
      },
      controls: {
        total: program.statistics?.totalControls || 0,
        implemented: controlsByStatus[0].length,
        partiallyImplemented: controlsByStatus[1].length,
        notImplemented: controlsByStatus[2].length,
        planned: controlsByStatus[3].length,
      },
      findings: {
        open: program.statistics?.openFindings || 0,
        critical: program.statistics?.criticalFindings || 0,
      },
      assessments: {
        lastDate: program.lastAssessmentAt,
        nextDate: program.nextAssessmentAt,
      },
      trends: {
        // Would include historical data
      },
    };
  }
}