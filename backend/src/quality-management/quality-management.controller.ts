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
import { QualityManagementService, CreateInspectionDto, CreateNonConformanceDto, CreateChecklistDto, CreateGageDto, RecordCalibrationDto, CreateCapabilityStudyDto } from './quality-management.service';
import * as __decoratedTypes0 from './quality-management.service';
import { InspectionType, InspectionStatus, InspectionResult, SamplingMethod } from './entities/quality-inspection.entity';
import { NonConformanceStatus, NonConformanceSeverity, NonConformanceSource } from './entities/quality-inspection.entity';
import { GageType, GageStatus } from './entities/quality-standard.entity';
import { CapabilityStudyStatus } from './entities/quality-standard.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Quality Management')
@ApiBearerAuth()
@Controller(['api/v1/quality-management', 'api/v1/quality'])
@UseGuards(JwtAuthGuard, RolesGuard)
export class QualityManagementController {
  constructor(private readonly qualityService: QualityManagementService) {}

  // ==================== INSPECTION ENDPOINTS ====================

  @Post('inspections')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager')
  @ApiOperation({ summary: 'Create a new quality inspection' })
  @ApiResponse({ status: 201, description: 'Inspection created successfully' })
  async createInspection(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateInspectionDto,
  ) {
    return this.qualityService.createInspection(user.organization_id, user.id, dto);
  }

  @Get('inspections')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get inspections with filters' })
  @ApiQuery({ name: 'status', enum: InspectionStatus, required: false })
  @ApiQuery({ name: 'inspection_type', enum: InspectionType, required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'work_order_id', required: false })
  @ApiQuery({ name: 'purchase_order_id', required: false })
  @ApiQuery({ name: 'inspector_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getInspections(
    @CurrentUser() user: User,
    @Query('status') status?: InspectionStatus,
    @Query('inspection_type') inspection_type?: InspectionType,
    @Query('product_id') product_id?: string,
    @Query('work_order_id') work_order_id?: string,
    @Query('purchase_order_id') purchase_order_id?: string,
    @Query('inspector_id') inspector_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.qualityService.getInspections(user.organization_id, {
      status,
      inspection_type,
      product_id,
      work_order_id,
      purchase_order_id,
      inspector_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('inspections/:id')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get inspection by ID' })
  async getInspection(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.getInspection(user.organization_id, id);
  }

  @Put('inspections/:id/start')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Start an inspection' })
  async startInspection(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.startInspection(user.organization_id, id, user.id);
  }

  @Post('inspections/:inspectionId/checks/:checkId/result')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Record check result' })
  async recordCheckResult(
    @CurrentUser() user: User,
    @Param('inspectionId') inspectionId: string,
    @Param('checkId') checkId: string,
    @Body() dto: {
      result: InspectionResult;
      measured_value?: number;
      actual_value?: string;
      captured_images?: string[];
      notes?: string;
    },
  ) {
    return this.qualityService.recordCheckResult(user.organization_id, inspectionId, checkId, user.id, dto);
  }

  @Put('inspections/:id/complete')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Complete an inspection' })
  async completeInspection(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      result: InspectionResult;
      notes?: string;
      failure_analysis?: string;
      corrective_action?: string;
      accepted_quantity?: number;
      rejected_quantity?: number;
      rework_quantity?: number;
    },
  ) {
    return this.qualityService.completeInspection(user.organization_id, id, user.id, dto);
  }

  // ==================== NON-CONFORMANCE ENDPOINTS ====================

  @Post('non-conformances')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager')
  @ApiOperation({ summary: 'Create a new non-conformance' })
  async createNonConformance(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateNonConformanceDto,
  ) {
    return this.qualityService.createNonConformance(user.organization_id, user.id, dto);
  }

  @Get('non-conformances')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get non-conformances with filters' })
  @ApiQuery({ name: 'status', enum: NonConformanceStatus, required: false })
  @ApiQuery({ name: 'severity', enum: NonConformanceSeverity, required: false })
  @ApiQuery({ name: 'source', enum: NonConformanceSource, required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'assigned_to_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getNonConformances(
    @CurrentUser() user: User,
    @Query('status') status?: NonConformanceStatus,
    @Query('severity') severity?: NonConformanceSeverity,
    @Query('source') source?: NonConformanceSource,
    @Query('product_id') product_id?: string,
    @Query('assigned_to_id') assigned_to_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.qualityService.getNonConformances(user.organization_id, {
      status,
      severity,
      source,
      product_id,
      assigned_to_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('non-conformances/:id')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get non-conformance by ID' })
  async getNonConformance(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.getNonConformance(user.organization_id, id);
  }

  @Put('non-conformances/:id/status')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Update non-conformance status' })
  async updateNCStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: NonConformanceStatus; notes?: string },
  ) {
    return this.qualityService.updateNCStatus(user.organization_id, id, dto.status, user.id, dto.notes);
  }

  @Post('non-conformances/:id/actions')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Add action to non-conformance' })
  async addNCAction(
    @CurrentUser() user: User,
    @Param('id') ncId: string,
    @Body() dto: {
      action_type: string;
      title: string;
      description?: string;
      assigned_to_id?: string;
      due_date?: string;
      estimated_cost?: number;
    },
  ) {
    return this.qualityService.addNCAction(user.organization_id, ncId, user.id, {
      ...dto,
      due_date: dto.due_date ? new Date(dto.due_date) : undefined,
    });
  }

  @Put('nc-actions/:actionId/complete')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Complete an NC action' })
  async completeNCAction(
    @CurrentUser() user: User,
    @Param('actionId') actionId: string,
    @Body() dto: {
      completion_notes?: string;
      actual_cost?: number;
    },
  ) {
    return this.qualityService.completeNCAction(user.organization_id, actionId, user.id, dto);
  }

  // ==================== CHECKLIST ENDPOINTS ====================

  @Post('checklists')
  @Roles('admin', 'quality_manager')
  @ApiOperation({ summary: 'Create a new checklist' })
  async createChecklist(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateChecklistDto,
  ) {
    return this.qualityService.createChecklist(user.organization_id, user.id, dto);
  }

  @Get('checklists')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get checklists' })
  @ApiQuery({ name: 'inspection_type', enum: InspectionType, required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'is_active', required: false, type: Boolean })
  async getChecklists(
    @CurrentUser() user: User,
    @Query('inspection_type') inspection_type?: InspectionType,
    @Query('product_id') product_id?: string,
    @Query('is_active') is_active?: boolean,
  ) {
    return this.qualityService.getChecklists(user.organization_id, {
      inspection_type,
      product_id,
      is_active,
    });
  }

  @Get('checklists/:id')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'production_manager', 'viewer')
  @ApiOperation({ summary: 'Get checklist by ID' })
  async getChecklist(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.getChecklist(user.organization_id, id);
  }

  // ==================== GAGE ENDPOINTS ====================

  @Post('gages')
  @Roles('admin', 'quality_manager')
  @ApiOperation({ summary: 'Create a new gage' })
  async createGage(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateGageDto,
  ) {
    return this.qualityService.createGage(user.organization_id, user.id, dto);
  }

  @Get('gages')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'viewer')
  @ApiOperation({ summary: 'Get gages with filters' })
  @ApiQuery({ name: 'status', enum: GageStatus, required: false })
  @ApiQuery({ name: 'gage_type', enum: GageType, required: false })
  @ApiQuery({ name: 'overdue_only', required: false, type: Boolean })
  async getGages(
    @CurrentUser() user: User,
    @Query('status') status?: GageStatus,
    @Query('gage_type') gage_type?: GageType,
    @Query('overdue_only') overdue_only?: boolean,
  ) {
    return this.qualityService.getGages(user.organization_id, {
      status,
      gage_type,
      overdue_only,
    });
  }

  @Get('gages/:id')
  @Roles('admin', 'quality_manager', 'quality_inspector', 'viewer')
  @ApiOperation({ summary: 'Get gage by ID' })
  async getGage(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.getGage(user.organization_id, id);
  }

  @Post('gages/calibration')
  @Roles('admin', 'quality_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Record gage calibration' })
  async recordCalibration(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.RecordCalibrationDto,
  ) {
    return this.qualityService.recordCalibration(user.organization_id, user.id, dto);
  }

  // ==================== CAPABILITY STUDY ENDPOINTS ====================

  @Post('capability-studies')
  @Roles('admin', 'quality_manager', 'quality_engineer')
  @ApiOperation({ summary: 'Create a new capability study' })
  async createCapabilityStudy(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateCapabilityStudyDto,
  ) {
    return this.qualityService.createCapabilityStudy(user.organization_id, user.id, dto);
  }

  @Get('capability-studies')
  @Roles('admin', 'quality_manager', 'quality_engineer', 'viewer')
  @ApiOperation({ summary: 'Get capability studies' })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'status', enum: CapabilityStudyStatus, required: false })
  async getCapabilityStudies(
    @CurrentUser() user: User,
    @Query('product_id') product_id?: string,
    @Query('status') status?: CapabilityStudyStatus,
  ) {
    return this.qualityService.getCapabilityStudies(user.organization_id, {
      product_id,
      status,
    });
  }

  @Get('capability-studies/:id')
  @Roles('admin', 'quality_manager', 'quality_engineer', 'viewer')
  @ApiOperation({ summary: 'Get capability study by ID' })
  async getCapabilityStudy(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.qualityService.getCapabilityStudy(user.organization_id, id);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics/inspection-metrics')
  @Roles('admin', 'quality_manager', 'quality_engineer')
  @ApiOperation({ summary: 'Get inspection metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getInspectionMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.qualityService.getInspectionMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/nc-metrics')
  @Roles('admin', 'quality_manager', 'quality_engineer')
  @ApiOperation({ summary: 'Get non-conformance metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getNCMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.qualityService.getNCMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/gage-calibration-status')
  @Roles('admin', 'quality_manager', 'quality_engineer')
  @ApiOperation({ summary: 'Get gage calibration status' })
  async getGageCalibrationStatus(
    @CurrentUser() user: User,
  ) {
    return this.qualityService.getGageCalibrationStatus(user.organization_id);
  }
}
