import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { AdvancedQualityService } from './advanced-quality.service';
import {
  FMEAAnalysis,
  FMEAType,
  FMEAStatus,
  FMEAFunction,
  FMEAFailureMode,
  SeverityClassification,
  OccurrenceClassification,
  DetectionClassification,
  APQPProject,
  APQPPhase,
  APQPStatus,
  PPAPSubmission,
  PPAPLevel,
  PPAPStatus,
  ControlPlan,
  ControlPlanType,
  MSAStudy,
  MSAStudyType,
  ProcessCapabilityStudy,
  CapabilityIndexType,
  AdvancedQualityKPI,
} from './entities/advanced-quality.entity';

@ApiTags('Advanced Quality (FMEA/APQP/PPAP)')
@ApiBearerAuth()
@Controller('api/v1/private/advanced-quality')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdvancedQualityController {
  constructor(private readonly service: AdvancedQualityService) {}

  // ==================== FMEA ====================

  @Post('fmea')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Create a new FMEA Analysis' })
  @ApiResponse({ status: 201, type: FMEAAnalysis })
  async createFMEA(
    @Request() req: any,
    @Body() data: {
      name: string;
      version: string;
      description?: string;
      type: FMEAType;
      productId?: string;
      supplierId?: string;
      scope?: FMEAAnalysis['scope'];
      team: FMEAAnalysis['team'];
      header?: FMEAAnalysis['header'];
    },
  ): Promise<FMEAAnalysis> {
    return this.service.createFMEA(req.user.organization_id, req.user.sub, data);
  }

  @Get('fmea')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all FMEA Analyses' })
  @ApiQuery({ name: 'type', required: false, enum: FMEAType })
  @ApiQuery({ name: 'status', required: false, enum: FMEAStatus })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiResponse({ status: 200, type: [FMEAAnalysis] })
  async getFMEAs(
    @Request() req: any,
    @Query('type') type?: FMEAType,
    @Query('status') status?: FMEAStatus,
    @Query('productId') productId?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<FMEAAnalysis[]> {
    return this.service.getFMEAs(req.user.organization_id, { type, status, productId, supplierId });
  }

  @Get('fmea/:id')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get FMEA by ID' })
  @ApiResponse({ status: 200, type: FMEAAnalysis })
  async getFMEAById(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FMEAAnalysis> {
    return this.service.getFMEAById(req.user.organization_id, id);
  }

  @Patch('fmea/:id/status')
  @Roles('admin', 'quality_manager')
  @ApiOperation({ summary: 'Update FMEA status' })
  @ApiResponse({ status: 200, type: FMEAAnalysis })
  async updateFMEAStatus(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: FMEAStatus },
  ): Promise<FMEAAnalysis> {
    return this.service.updateFMEAStatus(req.user.organization_id, req.user.sub, id, data.status);
  }

  @Post('fmea/:id/functions')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Add a function to FMEA' })
  @ApiResponse({ status: 201, type: FMEAFunction })
  async addFunction(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      function_number: string;
      functionName: string;
      functionDescription?: string;
      requirements?: string;
      characteristics?: FMEAFunction['characteristics'];
      parentFunctionId?: string;
    },
  ): Promise<FMEAFunction> {
    return this.service.addFunction(req.user.organization_id, req.user.sub, id, data);
  }

  @Get('fmea/:id/functions')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all functions for an FMEA' })
  @ApiResponse({ status: 200, type: [FMEAFunction] })
  async getFMEAFunctions(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FMEAFunction[]> {
    return this.service.getFMEAFunctions(req.user.organization_id, id);
  }

  @Post('fmea/:id/failure-modes')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Add a failure mode to FMEA' })
  @ApiResponse({ status: 201, type: FMEAFailureMode })
  async addFailureMode(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      function_id: string;
      failure_mode_number: string;
      failureModeName: string;
      failureModeDescription: string;
      failureEffectLocal?: string;
      failureEffectNextLevel?: string;
      failureEffectEndUser?: string;
      severity: SeverityClassification;
      severityJustification?: string;
      failureCause?: string;
      occurrence: OccurrenceClassification;
      occurrenceJustification?: string;
      currentPreventionControls?: string;
      currentDetectionControls?: string;
      detection: DetectionClassification;
      detectionJustification?: string;
      isCritical?: boolean;
      isKeyCharacteristic?: boolean;
      recommendedActions?: FMEAFailureMode['recommended_actions'];
    },
  ): Promise<FMEAFailureMode> {
    return this.service.addFailureMode(req.user.organization_id, req.user.sub, id, data.function_id, data);
  }

  @Get('fmea/:id/failure-modes')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all failure modes for an FMEA' })
  @ApiQuery({ name: 'functionId', required: false })
  @ApiQuery({ name: 'isCritical', required: false, type: Boolean })
  @ApiQuery({ name: 'minRPN', required: false, type: Number })
  @ApiResponse({ status: 200, type: [FMEAFailureMode] })
  async getFMEAFailureModes(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('functionId') functionId?: string,
    @Query('isCritical') isCritical?: boolean,
    @Query('minRPN') minRPN?: number,
  ): Promise<FMEAFailureMode[]> {
    return this.service.getFMEAFailureModes(req.user.organization_id, id, { functionId, isCritical, minRPN });
  }

  @Patch('failure-modes/:failureModeId/actions/:actionId')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Update a failure mode action' })
  @ApiResponse({ status: 200, type: FMEAFailureMode })
  async updateFailureModeAction(
    @Request() req: any,
    @Param('failureModeId', ParseUUIDPipe) failureModeId: string,
    @Param('actionId') actionId: string,
    @Body() data: {
      status?: 'open' | 'in_progress' | 'completed' | 'cancelled';
      severityAfter?: SeverityClassification;
      occurrenceAfter?: OccurrenceClassification;
      detectionAfter?: DetectionClassification;
      completionDate?: Date;
      verificationMethod?: string;
      evidence?: string[];
    },
  ): Promise<FMEAFailureMode> {
    return this.service.updateFailureModeAction(req.user.organization_id, req.user.sub, failureModeId, actionId, data);
  }

  @Post('failure-modes/:failureModeId/actions/:actionId/complete')
  @Roles('admin', 'quality_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Complete a failure mode action with results' })
  @ApiResponse({ status: 200, type: FMEAFailureMode })
  async completeFailureModeAction(
    @Request() req: any,
    @Param('failureModeId', ParseUUIDPipe) failureModeId: string,
    @Param('actionId') actionId: string,
    @Body() data: {
      implemented: boolean;
      implementationDate?: Date;
      severityNew?: SeverityClassification;
      occurrenceNew?: OccurrenceClassification;
      detectionNew?: DetectionClassification;
      verificationEvidence?: string[];
    },
  ): Promise<FMEAFailureMode> {
    return this.service.completeFailureModeAction(req.user.organization_id, req.user.sub, failureModeId, actionId, data);
  }

  // ==================== APQP ====================

  @Post('apqp')
  @Roles('admin', 'quality_manager', 'program_manager', 'project_manager')
  @ApiOperation({ summary: 'Create a new APQP Project' })
  @ApiResponse({ status: 201, type: APQPProject })
  async createAPQPProject(
    @Request() req: any,
    @Body() data: {
      name: string;
      description?: string;
      productId?: string;
      supplierId?: string;
      fmeaDesignId?: string;
      fmeaProcessId?: string;
      customerRequirements: APQPProject['customer_requirements'];
      team?: APQPProject['team'];
      targetProductionDate?: Date;
    },
  ): Promise<APQPProject> {
    return this.service.createAPQPProject(req.user.organization_id, req.user.sub, data);
  }

  @Get('apqp')
  @Roles('admin', 'quality_manager', 'program_manager', 'project_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all APQP Projects' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiResponse({ status: 200, type: [APQPProject] })
  async getAPQPProjects(
    @Request() req: any,
    @Query('status') status?: string,
    @Query('productId') productId?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<APQPProject[]> {
    return this.service.getAPQPProjects(req.user.organization_id, { status, productId, supplierId });
  }

  @Get('apqp/:id')
  @Roles('admin', 'quality_manager', 'program_manager', 'project_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get APQP Project by ID' })
  @ApiResponse({ status: 200, type: APQPProject })
  async getAPQPProjectById(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<APQPProject> {
    return this.service.getAPQPProjectById(req.user.organization_id, id);
  }

  @Patch('apqp/:id/phases/:phase/deliverables/:deliverableId')
  @Roles('admin', 'quality_manager', 'program_manager', 'project_manager', 'design_engineer', 'process_engineer')
  @ApiOperation({ summary: 'Update APQP deliverable status' })
  @ApiResponse({ status: 200, type: APQPProject })
  async updateAPQPDeliverable(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('phase') phase: APQPPhase,
    @Param('deliverableId') deliverableId: string,
    @Body() data: {
      status?: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'na';
      completionDate?: Date;
      evidence?: string[];
      reviewer?: string;
      reviewDate?: Date;
      reviewStatus?: 'approved' | 'rejected' | 'conditional';
      reviewComments?: string;
    },
  ): Promise<APQPProject> {
    return this.service.updateAPQPDeliverable(req.user.organization_id, req.user.sub, id, phase, deliverableId, data);
  }

  @Patch('apqp/:id/phases/:phase/gate-review')
  @Roles('admin', 'quality_manager', 'program_manager')
  @ApiOperation({ summary: 'Update APQP gate review' })
  @ApiResponse({ status: 200, type: APQPProject })
  async updateAPQPGateReview(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('phase') phase: APQPPhase,
    @Body() data: {
      scheduledDate?: Date;
      actualDate?: Date;
      status: 'pending' | 'passed' | 'failed' | 'conditional';
      attendees: string[];
      minutes?: string;
      actionItems?: Array<{ description: string; responsible: string; due_date: Date; status: string }>;
    },
  ): Promise<APQPProject> {
    return this.service.updateAPQPGateReview(req.user.organization_id, req.user.sub, id, phase, data);
  }

  // ==================== PPAP ====================

  @Post('ppap')
  @Roles('admin', 'quality_manager')
  @ApiOperation({ summary: 'Create a new PPAP Submission' })
  @ApiResponse({ status: 201, type: PPAPSubmission })
  async createPPAPSubmission(
    @Request() req: any,
    @Body() data: {
      apqp_project_id: string;
      submissionNumber: string;
      version: string;
      ppapLevel: PPAPLevel;
      elements: PPAPSubmission['elements'];
      psw?: PPAPSubmission['psw'];
    },
  ): Promise<PPAPSubmission> {
    return this.service.createPPAPSubmission(req.user.organization_id, req.user.sub, data);
  }

  @Post('ppap/:id/submit')
  @Roles('admin', 'quality_manager')
  @ApiOperation({ summary: 'Submit PPAP for review' })
  @ApiResponse({ status: 200, type: PPAPSubmission })
  async submitPPAP(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PPAPSubmission> {
    return this.service.submitPPAP(req.user.organization_id, req.user.sub, id);
  }

  @Patch('ppap/:id/review')
  @Roles('admin', 'quality_manager', 'customer_rep')
  @ApiOperation({ summary: 'Review PPAP submission' })
  @ApiResponse({ status: 200, type: PPAPSubmission })
  async reviewPPAP(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      status: PPAPStatus;
      elementReviews?: Record<string, { reviewStatus: 'approved' | 'rejected' | 'conditional'; reviewComments?: string }>;
      reviewerComments?: string;
    },
  ): Promise<PPAPSubmission> {
    return this.service.reviewPPAP(req.user.organization_id, req.user.sub, id, data);
  }

  @Get('ppap')
  @Roles('admin', 'quality_manager', 'program_manager', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get all PPAP Submissions' })
  @ApiQuery({ name: 'apqpProjectId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: PPAPStatus })
  @ApiQuery({ name: 'ppapLevel', required: false, enum: PPAPLevel })
  @ApiResponse({ status: 200, type: [PPAPSubmission] })
  async getPPAPSubmissions(
    @Request() req: any,
    @Query('apqpProjectId') apqpProjectId?: string,
    @Query('status') status?: PPAPStatus,
    @Query('ppapLevel') ppapLevel?: PPAPLevel,
  ): Promise<PPAPSubmission[]> {
    return this.service.getPPAPSubmissions(req.user.organization_id, { apqpProjectId, status, ppapLevel });
  }

  // ==================== CONTROL PLANS ====================

  @Post('control-plans')
  @Roles('admin', 'quality_manager', 'process_engineer')
  @ApiOperation({ summary: 'Create a new Control Plan' })
  @ApiResponse({ status: 201, type: ControlPlan })
  async createControlPlan(
    @Request() req: any,
    @Body() data: {
      productId?: string;
      fmeaProcessId?: string;
      controlPlanNumber: string;
      version: string;
      type: ControlPlanType;
      header: ControlPlan['header'];
      characteristics: ControlPlan['characteristics'];
      specialCharacteristics?: ControlPlan['special_characteristics'];
    },
  ): Promise<ControlPlan> {
    return this.service.createControlPlan(req.user.organization_id, req.user.sub, data);
  }

  @Get('control-plans')
  @Roles('admin', 'quality_manager', 'process_engineer', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Control Plans' })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'type', required: false, enum: ControlPlanType })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [ControlPlan] })
  async getControlPlans(
    @Request() req: any,
    @Query('productId') productId?: string,
    @Query('type') type?: ControlPlanType,
    @Query('status') status?: string,
  ): Promise<ControlPlan[]> {
    return this.service.getControlPlans(req.user.organization_id, { productId, type, status });
  }

  // ==================== MSA STUDIES ====================

  @Post('msa')
  @Roles('admin', 'quality_manager', 'process_engineer')
  @ApiOperation({ summary: 'Create a new MSA Study' })
  @ApiResponse({ status: 201, type: MSAStudy })
  async createMSAStudy(
    @Request() req: any,
    @Body() data: {
      controlPlanId?: string;
      studyNumber: string;
      studyType: MSAStudyType;
      characteristicName: string;
      characteristicDescription?: string;
      gageInformation: MSAStudy['gage_information'];
      studyDesign: MSAStudy['study_design'];
    },
  ): Promise<MSAStudy> {
    return this.service.createMSAStudy(req.user.organization_id, req.user.sub, data);
  }

  @Post('msa/:id/calculate')
  @Roles('admin', 'quality_manager', 'process_engineer')
  @ApiOperation({ summary: 'Calculate MSA results from raw data' })
  @ApiResponse({ status: 200, type: MSAStudy })
  async calculateMSAResults(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() rawData: Record<string, number[]>,
  ): Promise<MSAStudy> {
    return this.service.calculateMSAResults(req.user.organization_id, id, rawData);
  }

  @Get('msa')
  @Roles('admin', 'quality_manager', 'process_engineer', 'viewer')
  @ApiOperation({ summary: 'Get all MSA Studies' })
  @ApiQuery({ name: 'controlPlanId', required: false })
  @ApiQuery({ name: 'studyType', required: false, enum: MSAStudyType })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [MSAStudy] })
  async getMSAStudies(
    @Request() req: any,
    @Query('controlPlanId') controlPlanId?: string,
    @Query('studyType') studyType?: MSAStudyType,
    @Query('status') status?: string,
  ): Promise<MSAStudy[]> {
    return this.service.getMSAStudies(req.user.organization_id, { controlPlanId, studyType, status });
  }

  // ==================== PROCESS CAPABILITY ====================

  @Post('capability')
  @Roles('admin', 'quality_manager', 'process_engineer')
  @ApiOperation({ summary: 'Create a new Process Capability Study' })
  @ApiResponse({ status: 201, type: ProcessCapabilityStudy })
  async createCapabilityStudy(
    @Request() req: any,
    @Body() data: {
      controlPlanId?: string;
      studyNumber: string;
      characteristicName: string;
      characteristicDescription?: string;
      specification: ProcessCapabilityStudy['specification'];
      sampleData: ProcessCapabilityStudy['sample_data'];
    },
  ): Promise<ProcessCapabilityStudy> {
    return this.service.createCapabilityStudy(req.user.organization_id, req.user.sub, data);
  }

  @Post('capability/:id/calculate')
  @Roles('admin', 'quality_manager', 'process_engineer')
  @ApiOperation({ summary: 'Calculate capability results from sample data' })
  @ApiResponse({ status: 200, type: ProcessCapabilityStudy })
  async calculateCapabilityResults(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProcessCapabilityStudy> {
    return this.service.calculateCapabilityResults(req.user.organization_id, id);
  }

  @Get('capability')
  @Roles('admin', 'quality_manager', 'process_engineer', 'viewer')
  @ApiOperation({ summary: 'Get all Process Capability Studies' })
  @ApiQuery({ name: 'controlPlanId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiResponse({ status: 200, type: [ProcessCapabilityStudy] })
  async getCapabilityStudies(
    @Request() req: any,
    @Query('controlPlanId') controlPlanId?: string,
    @Query('status') status?: string,
  ): Promise<ProcessCapabilityStudy[]> {
    return this.service.getCapabilityStudies(req.user.organization_id, { controlPlanId, status });
  }

  // ==================== KPIs ====================

  @Post('kpis')
  @Roles('admin', 'quality_manager', 'program_manager', 'finance_manager')
  @ApiOperation({ summary: 'Record an Advanced Quality KPI' })
  @ApiResponse({ status: 201, type: AdvancedQualityKPI })
  async recordKPI(
    @Request() req: any,
    @Body() data: {
      kpi_type: AdvancedQualityKPI['kpi_type'];
      kpiName: string;
      value: number;
      unit: string;
      periodStart: Date;
      periodEnd: Date;
      breakdown?: AdvancedQualityKPI['breakdown'];
      targets?: AdvancedQualityKPI['targets'];
    },
  ): Promise<AdvancedQualityKPI> {
    return this.service.recordKPI(req.user.organization_id, req.user.sub, data);
  }

  @Get('kpis')
  @Roles('admin', 'quality_manager', 'program_manager', 'finance_manager', 'viewer')
  @ApiOperation({ summary: 'Get all Advanced Quality KPIs' })
  @ApiQuery({ name: 'kpiType', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiResponse({ status: 200, type: [AdvancedQualityKPI] })
  async getKPIs(
    @Request() req: any,
    @Query('kpiType') kpiType?: string,
    @Query('fromDate') fromDate?: Date,
    @Query('toDate') toDate?: Date,
  ): Promise<AdvancedQualityKPI[]> {
    return this.service.getKPIs(req.user.organization_id, { kpiType, fromDate, toDate });
  }

  @Get('indicators')
  @Roles('admin', 'quality_manager', 'program_manager', 'finance_manager', 'viewer')
  @ApiOperation({ summary: 'Calculate Quality Indicators for a period' })
  @ApiQuery({ name: 'periodStart', required: true })
  @ApiQuery({ name: 'periodEnd', required: true })
  @ApiResponse({ status: 200 })
  async calculateIndicators(
    @Request() req: any,
    @Query('periodStart') periodStart: Date,
    @Query('periodEnd') periodEnd: Date,
  ): Promise<{
    fmeaCoverage: number;
    apqpOnTimeRate: number;
    ppapFirstTimeApprovalRate: number;
    msaAcceptableRate: number;
    avgCpk: number;
    scrapRate: number;
    reworkRate: number;
  }> {
    return this.service.calculateQualityIndicators(req.user.organization_id, periodStart, periodEnd);
  }
}
