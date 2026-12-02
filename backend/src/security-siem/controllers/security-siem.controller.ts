import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

import { SecuritySiemService } from '../services/security-siem.service';
import {
  SecurityEventEntity,
  AlertEntity,
  AlertNoteEntity,
  RuleEntity,
  RuleExecutionEntity,
  CaseEntity,
  CaseActivityEntity,
  CaseEvidenceEntity,
  ThreatIntelEntity,
  AssetEntity,
  VulnerabilityEntity,
  ComplianceFrameworkEntity,
  ComplianceControlEntity,
  IncidentEntity,
  IncidentTimelineEntity,
  SecurityEventType,
  EventSeverity,
  EventStatus,
  AlertType,
  AlertStatus,
  RuleType,
  RuleStatus,
  CaseStatus,
  CasePriority,
  ThreatIntelType,
  ThreatIntelSource,
  AssetType,
  AssetCriticality,
  VulnerabilitySeverity,
  VulnerabilityStatus,
  ControlStatus,
  IncidentStatus,
  EvidenceType,
} from '../entities/security-siem.entity';

@ApiTags('Security SIEM')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/siem')
export class SecuritySiemController {
  constructor(private readonly service: SecuritySiemService) {}

  // ==================== EVENT INGESTION ====================

  @Post('events')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Ingest a security event' })
  @ApiResponse({ status: 201, type: SecurityEventEntity })
  async ingestEvent(
    @Body() data: {
      eventType: SecurityEventType;
      severity?: EventSeverity;
      timestamp: Date;
      userId?: string;
      sessionId?: string;
      sourceIp?: string;
      destinationIp?: string;
      userAgent?: string;
      resourceId?: string;
      resourceType?: string;
      action?: string;
      metadata?: Record<string, any>;
      rawEvent?: Record<string, any>;
    },
    @Request() req?: any,
  ): Promise<SecurityEventEntity> {
    return this.service.ingestEvent(req.user.organizationId, data);
  }

  @Post('events/batch')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Ingest security events in batch' })
  @ApiResponse({ status: 200 })
  async ingestEventsBatch(
    @Body() data: { events: any[] },
    @Request() req?: any,
  ) {
    return this.service.ingestEventsBatch(req.user.organizationId, data.events);
  }

  @Get('events')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List security events' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'eventType', required: false, enum: SecurityEventType })
  @ApiQuery({ name: 'severity', required: false, enum: EventSeverity })
  @ApiQuery({ name: 'status', required: false, enum: EventStatus })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'sourceIp', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'minRiskScore', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getEvents(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getEvents(req.user.organizationId, query);
  }

  @Get('events/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a security event by ID' })
  @ApiResponse({ status: 200, type: SecurityEventEntity })
  async getEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<SecurityEventEntity> {
    return this.service.getEvent(id, req.user.organizationId);
  }

  @Put('events/:id/status')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Update event status' })
  @ApiResponse({ status: 200, type: SecurityEventEntity })
  async updateEventStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: EventStatus; notes?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<SecurityEventEntity> {
    return this.service.updateEventStatus(id, req.user.organizationId, data.status, user.id, data.notes);
  }

  // ==================== ALERT MANAGEMENT ====================

  @Get('alerts')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List alerts' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'alertType', required: false, enum: AlertType })
  @ApiQuery({ name: 'status', required: false, enum: AlertStatus })
  @ApiQuery({ name: 'severity', required: false, enum: EventSeverity })
  @ApiQuery({ name: 'ruleId', required: false })
  @ApiQuery({ name: 'assignedToId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'minRiskScore', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlerts(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getAlerts(req.user.organizationId, query);
  }

  @Get('alerts/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an alert by ID' })
  @ApiResponse({ status: 200, type: AlertEntity })
  async getAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<AlertEntity> {
    return this.service.getAlert(id, req.user.organizationId);
  }

  @Put('alerts/:id/status')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Update alert status' })
  @ApiResponse({ status: 200, type: AlertEntity })
  async updateAlertStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: AlertStatus; notes?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<AlertEntity> {
    return this.service.updateAlertStatus(id, req.user.organizationId, data.status, user.id, data.notes);
  }

  @Post('alerts/:id/notes')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Add a note to an alert' })
  @ApiResponse({ status: 201, type: AlertNoteEntity })
  async addAlertNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { note: string; isInternal?: boolean },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<AlertNoteEntity> {
    return this.service.addAlertNote(id, req.user.organizationId, user.id, data.note, data.isInternal);
  }

  // ==================== RULE MANAGEMENT ====================

  @Post('rules')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a detection rule' })
  @ApiResponse({ status: 201, type: RuleEntity })
  async createRule(
    @Body() data: {
      name: string;
      description?: string;
      ruleType: RuleType;
      severity: EventSeverity;
      condition: Record<string, any>;
      actions?: Record<string, any>;
      thresholds?: Record<string, any>;
      schedule?: Record<string, any>;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<RuleEntity> {
    return this.service.createRule(req.user.organizationId, data, user.id);
  }

  @Get('rules')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List detection rules' })
  @ApiResponse({ status: 200, type: [RuleEntity] })
  @ApiQuery({ name: 'status', required: false, enum: RuleStatus })
  @ApiQuery({ name: 'ruleType', required: false, enum: RuleType })
  async getRules(
    @Request() req?: any,
    @Query('status') status?: RuleStatus,
    @Query('ruleType') ruleType?: RuleType,
  ): Promise<RuleEntity[]> {
    return this.service.getRules(req.user.organizationId, status, ruleType);
  }

  @Get('rules/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a detection rule by ID' })
  @ApiResponse({ status: 200, type: RuleEntity })
  async getRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<RuleEntity> {
    return this.service.getRule(id, req.user.organizationId);
  }

  @Put('rules/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a detection rule' })
  @ApiResponse({ status: 200, type: RuleEntity })
  async updateRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<RuleEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<RuleEntity> {
    return this.service.updateRule(id, req.user.organizationId, data, user.id);
  }

  @Delete('rules/:id')
  @Roles('admin', 'owner')
  @ApiOperation({ summary: 'Delete a detection rule' })
  @ApiResponse({ status: 204 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRule(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<void> {
    return this.service.deleteRule(req.user.organizationId, id, user.id);
  }

  // ==================== THREAT INTELLIGENCE ====================

  @Post('threat-intel')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Add threat intelligence' })
  @ApiResponse({ status: 201, type: ThreatIntelEntity })
  async addThreatIntel(
    @Body() data: {
      type: ThreatIntelType;
      source: ThreatIntelSource;
      value: string;
      context?: Record<string, any>;
      tags?: string[];
      severity?: EventSeverity;
      confidence?: number;
      expiresAt?: Date;
      sourceUrl?: string;
      referenceId?: string;
    },
    @Request() req?: any,
  ): Promise<ThreatIntelEntity> {
    return this.service.addThreatIntel(req.user.organizationId, data);
  }

  @Get('threat-intel')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List threat intelligence' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'type', required: false, enum: ThreatIntelType })
  @ApiQuery({ name: 'source', required: false, enum: ThreatIntelSource })
  @ApiQuery({ name: 'value', required: false })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getThreatIntel(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getThreatIntel(req.user.organizationId, query);
  }

  // ==================== ASSET MANAGEMENT ====================

  @Post('assets')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create an asset' })
  @ApiResponse({ status: 201, type: AssetEntity })
  async createAsset(
    @Body() data: {
      assetType: AssetType;
      criticality: AssetCriticality;
      identifier: string;
      name?: string;
      description?: string;
      ipAddress?: string;
      hostname?: string;
      macAddress?: string;
      metadata?: Record<string, any>;
      ownerId?: string;
      department?: string;
      location?: string;
    },
    @Request() req?: any,
  ): Promise<AssetEntity> {
    return this.service.createAsset(req.user.organizationId, data);
  }

  @Get('assets')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List assets' })
  @ApiResponse({ status: 200, type: [AssetEntity] })
  @ApiQuery({ name: 'assetType', required: false, enum: AssetType })
  @ApiQuery({ name: 'criticality', required: false, enum: AssetCriticality })
  async getAssets(
    @Request() req?: any,
    @Query('assetType') assetType?: AssetType,
    @Query('criticality') criticality?: AssetCriticality,
  ): Promise<AssetEntity[]> {
    return this.service.getAssets(req.user.organizationId, assetType, criticality);
  }

  @Get('assets/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an asset by ID' })
  @ApiResponse({ status: 200, type: AssetEntity })
  async getAsset(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<AssetEntity> {
    return this.service.getAsset(id, req.user.organizationId);
  }

  // ==================== VULNERABILITY MANAGEMENT ====================

  @Post('vulnerabilities')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a vulnerability' })
  @ApiResponse({ status: 201, type: VulnerabilityEntity })
  async createVulnerability(
    @Body() data: {
      assetId: string;
      cveId?: string;
      title: string;
      description?: string;
      severity: VulnerabilitySeverity;
      cvssScore?: number;
      cvssVector?: Record<string, any>;
      affectedSoftware?: Record<string, any>;
    },
    @Request() req?: any,
  ): Promise<VulnerabilityEntity> {
    return this.service.createVulnerability(req.user.organizationId, data);
  }

  @Get('vulnerabilities')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List vulnerabilities' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'assetId', required: false })
  @ApiQuery({ name: 'severity', required: false, enum: VulnerabilitySeverity })
  @ApiQuery({ name: 'status', required: false, enum: VulnerabilityStatus })
  @ApiQuery({ name: 'cveId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getVulnerabilities(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getVulnerabilities(req.user.organizationId, query);
  }

  @Put('vulnerabilities/:id/status')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update vulnerability status' })
  @ApiResponse({ status: 200, type: VulnerabilityEntity })
  async updateVulnerabilityStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: VulnerabilityStatus; notes?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<VulnerabilityEntity> {
    return this.service.updateVulnerabilityStatus(id, req.user.organizationId, data.status, user.id, data.notes);
  }

  // ==================== CASE MANAGEMENT ====================

  @Post('cases')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Create a case' })
  @ApiResponse({ status: 201, type: CaseEntity })
  async createCase(
    @Body() data: {
      title: string;
      description?: string;
      priority?: CasePriority;
      assigneeId?: string;
      relatedAlertIds?: string[];
      relatedEventIds?: string[];
      tags?: string[];
      reporterId?: string;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CaseEntity> {
    return this.service.createCase(req.user.organizationId, data, user.id);
  }

  @Get('cases')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List cases' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: CaseStatus })
  @ApiQuery({ name: 'priority', required: false, enum: CasePriority })
  @ApiQuery({ name: 'assigneeId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getCases(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getCases(req.user.organizationId, query);
  }

  @Get('cases/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get a case by ID' })
  @ApiResponse({ status: 200, type: CaseEntity })
  async getCase(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<CaseEntity> {
    return this.service.getCase(id, req.user.organizationId);
  }

  @Put('cases/:id')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update a case' })
  @ApiResponse({ status: 200, type: CaseEntity })
  async updateCase(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: Partial<CaseEntity>,
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CaseEntity> {
    return this.service.updateCase(id, req.user.organizationId, data, user.id);
  }

  @Post('cases/:id/activities')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Add case activity' })
  @ApiResponse({ status: 201, type: CaseActivityEntity })
  async addCaseActivity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { action: string; details: string; metadata?: Record<string, any> },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CaseActivityEntity> {
    return this.service.addCaseActivity(id, req.user.organizationId, user.id, data.action, data.details, data.metadata);
  }

  @Post('cases/:id/evidence')
  @Roles('admin', 'owner', 'manager', 'member')
  @ApiOperation({ summary: 'Add case evidence' })
  @ApiResponse({ status: 201, type: CaseEvidenceEntity })
  async addCaseEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: {
      name: string;
      type: EvidenceType;
      content?: Record<string, any>;
      fileUrl?: string;
      fileSize?: number;
      fileHash?: string;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<CaseEvidenceEntity> {
    return this.service.addCaseEvidence(id, req.user.organizationId, data, user.id);
  }

  // ==================== INCIDENT MANAGEMENT ====================

  @Post('incidents')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create an incident' })
  @ApiResponse({ status: 201, type: IncidentEntity })
  async createIncident(
    @Body() data: {
      title: string;
      description?: string;
      severity: EventSeverity;
      affectedAssets?: string[];
      affectedUsers?: string[];
      attackVector?: Record<string, any>;
      indicators?: Record<string, any>;
      assigneeId?: string;
      reporterId?: string;
      detectedAt?: Date;
    },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IncidentEntity> {
    return this.service.createIncident(req.user.organizationId, data, user.id);
  }

  @Get('incidents')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List incidents' })
  @ApiResponse({ status: 200 })
  @ApiQuery({ name: 'status', required: false, enum: IncidentStatus })
  @ApiQuery({ name: 'severity', required: false, enum: EventSeverity })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getIncidents(
    @Query() query: any,
    @Request() req?: any,
  ) {
    return this.service.getIncidents(req.user.organizationId, query);
  }

  @Get('incidents/:id')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get an incident by ID' })
  @ApiResponse({ status: 200, type: IncidentEntity })
  async getIncident(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req?: any,
  ): Promise<IncidentEntity> {
    return this.service.getIncident(id, req.user.organizationId);
  }

  @Put('incidents/:id/status')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Update incident status' })
  @ApiResponse({ status: 200, type: IncidentEntity })
  async updateIncidentStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: { status: IncidentStatus; details?: string },
    @Request() req?: any,
    @CurrentUser() user?: any,
  ): Promise<IncidentEntity> {
    return this.service.updateIncidentStatus(id, req.user.organizationId, data.status, user.id, data.details);
  }

  // ==================== COMPLIANCE ====================

  @Get('compliance/frameworks')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'List compliance frameworks for the organization' })
  @ApiResponse({ status: 200, type: [ComplianceFrameworkEntity] })
  async listComplianceFrameworks(@Request() req?: any): Promise<ComplianceFrameworkEntity[]> {
    return this.service.listComplianceFrameworks(req.user.organizationId);
  }

  @Post('compliance/frameworks')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a compliance framework' })
  @ApiResponse({ status: 201, type: ComplianceFrameworkEntity })
  async createComplianceFramework(
    @Body() data: {
      name: string;
      description?: string;
      requirements?: Record<string, any>;
    },
    @Request() req?: any,
  ): Promise<ComplianceFrameworkEntity> {
    return this.service.createComplianceFramework(req.user.organizationId, data);
  }

  @Post('compliance/frameworks/:frameworkId/controls')
  @Roles('admin', 'owner', 'manager')
  @ApiOperation({ summary: 'Create a compliance control' })
  @ApiResponse({ status: 201, type: ComplianceControlEntity })
  async createComplianceControl(
    @Param('frameworkId', ParseUUIDPipe) frameworkId: string,
    @Body() data: {
      controlId: string;
      name: string;
      description?: string;
      implementationGuidance?: Record<string, any>;
      responsiblePartyId?: string;
      nextAssessmentAt?: Date;
    },
    @Request() req?: any,
  ): Promise<ComplianceControlEntity> {
    return this.service.createComplianceControl(frameworkId, req.user.organizationId, data);
  }

  // ==================== DASHBOARD ====================

  @Get('dashboard')
  @Roles('admin', 'owner', 'manager', 'member', 'viewer')
  @ApiOperation({ summary: 'Get security dashboard' })
  @ApiResponse({ status: 200 })
  async getDashboard(
    @Request() req?: any,
  ) {
    return this.service.getSecurityDashboard(req.user.organizationId);
  }
}
