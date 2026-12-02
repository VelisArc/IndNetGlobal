import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';

import { IncidentManagementService } from './incident-management.service';
import {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  IncidentSource,
} from './entities/incident.entity';
import { IncidentTimelineEvent } from './entities/incident-timeline-event.entity';
import { IncidentActionItem } from './entities/incident-action-item.entity';
import { IncidentCommunication } from './entities/incident-communication.entity';
import {
  ServiceLevelObjective,
  SLOStatus,
} from './entities/service-level-objective.entity';
import { ErrorBudgetSnapshot } from './entities/error-budget-snapshot.entity';

const WRITE_ROLES = [Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER];
const READ_ROLES = [...WRITE_ROLES, Role.VIEWER, Role.FINANCE_VIEWER, Role.APPROVER];

@ApiTags('Incident Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/incidents')
export class IncidentManagementController {
  constructor(private readonly service: IncidentManagementService) {}

  @Post()
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a new incident' })
  @ApiResponse({ status: 201, description: 'Incident created', type: Incident })
  create(@Req() req: any, @Body() body: any): Promise<Incident> {
    return this.service.createIncident(req.user.organizationId ?? req.user.organization_id, req.user.id, body);
  }

  @Get()
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List incidents' })
  @ApiQuery({ name: 'status', required: false, enum: IncidentStatus })
  @ApiQuery({ name: 'severity', required: false, enum: IncidentSeverity })
  @ApiQuery({ name: 'serviceId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  list(@Req() req: any, @Query() query: any): Promise<{ incidents: Incident[]; total: number }> {
    return this.service.listIncidents(req.user.organizationId ?? req.user.organization_id, {
      status: query.status,
      severity: query.severity,
      serviceId: query.serviceId,
      commanderId: query.commanderId,
      fromDate: query.fromDate,
      toDate: query.toDate,
      search: query.search,
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 20,
    });
  }

  @Get('metrics')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get incident metrics' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  metrics(@Req() req: any, @Query('days') days?: number): Promise<any> {
    return this.service.getIncidentMetrics(req.user.organizationId ?? req.user.organization_id, Number(days) || 30);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get incident by ID' })
  get(@Req() req: any, @Param('id') id: string): Promise<Incident> {
    return this.service.getIncident(id, req.user.organizationId ?? req.user.organization_id);
  }

  @Post(':id/acknowledge')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Acknowledge an incident' })
  acknowledge(@Req() req: any, @Param('id') id: string): Promise<Incident> {
    return this.service.acknowledgeIncident(id, req.user.organizationId ?? req.user.organization_id, req.user.id);
  }

  @Put(':id/status')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Transition incident status' })
  transition(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: IncidentStatus; note?: string },
  ): Promise<Incident> {
    return this.service.transitionStatus(
      id,
      req.user.organizationId ?? req.user.organization_id,
      req.user.id,
      body.status,
      body.note,
    );
  }

  @Put(':id/severity')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update incident severity' })
  updateSeverity(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { severity: IncidentSeverity; reason: string },
  ): Promise<Incident> {
    return this.service.updateSeverity(
      id,
      req.user.organizationId ?? req.user.organization_id,
      req.user.id,
      body.severity,
      body.reason,
    );
  }

  @Put(':id/commander')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Assign incident commander' })
  assign(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { commanderId: string },
  ): Promise<Incident> {
    return this.service.assignCommander(id, req.user.organizationId ?? req.user.organization_id, req.user.id, body.commanderId);
  }

  @Post(':id/root-cause')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record root cause' })
  rootCause(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { category: string; description: string; contributingFactors?: string[]; fiveWhys?: string[] },
  ): Promise<Incident> {
    return this.service.recordRootCause(id, req.user.organizationId ?? req.user.organization_id, req.user.id, body);
  }

  @Get(':id/timeline')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get incident timeline' })
  timeline(@Req() req: any, @Param('id') id: string): Promise<IncidentTimelineEvent[]> {
    return this.service.getTimeline(id, req.user.organizationId ?? req.user.organization_id);
  }

  @Get(':id/action-items')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List action items' })
  actionItems(@Req() req: any, @Param('id') id: string): Promise<IncidentActionItem[]> {
    return this.service.listActionItems(id, req.user.organizationId ?? req.user.organization_id);
  }

  @Post(':id/action-items')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create action item' })
  createActionItem(@Req() req: any, @Param('id') id: string, @Body() body: any): Promise<IncidentActionItem> {
    return this.service.createActionItem(id, req.user.organizationId ?? req.user.organization_id, req.user.id, body);
  }

  @Put(':id/action-items/:itemId')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Update action item status' })
  updateActionItem(
    @Req() req: any,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: { status: any; note?: string },
  ): Promise<IncidentActionItem> {
    return this.service.updateActionItem(itemId, req.user.organizationId ?? req.user.organization_id, body.status, body.note);
  }

  @Get(':id/communications')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List communications' })
  communications(@Req() req: any, @Param('id') id: string): Promise<IncidentCommunication[]> {
    return this.service.listCommunications(id, req.user.organizationId ?? req.user.organization_id);
  }

  @Post(':id/communications')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create communication' })
  createCommunication(@Req() req: any, @Param('id') id: string, @Body() body: any): Promise<IncidentCommunication> {
    return this.service.createCommunication(id, req.user.organizationId ?? req.user.organization_id, req.user.id, body);
  }

  // ==================== SLOs ====================

  @Post('slo')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Create a service level objective' })
  createSLO(@Req() req: any, @Body() body: any): Promise<ServiceLevelObjective> {
    return this.service.createSLO(req.user.organizationId ?? req.user.organization_id, req.user.id, body);
  }

  @Get('slo')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'List SLOs' })
  @ApiQuery({ name: 'status', required: false, enum: SLOStatus })
  listSLOs(@Req() req: any, @Query('status') status?: SLOStatus): Promise<ServiceLevelObjective[]> {
    return this.service.listSLOs(req.user.organizationId ?? req.user.organization_id, status);
  }

  @Get('slo/:id')
  @Roles(...READ_ROLES)
  @ApiOperation({ summary: 'Get SLO by ID' })
  getSLO(@Req() req: any, @Param('id') id: string): Promise<ServiceLevelObjective> {
    return this.service.getSLO(id, req.user.organizationId ?? req.user.organization_id);
  }

  @Post('slo/:id/budget')
  @Roles(...WRITE_ROLES)
  @ApiOperation({ summary: 'Record an error budget snapshot' })
  recordBudget(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { observedValue: number; goodEvents: number; totalEvents: number; latencyP50Ms?: number; latencyP95Ms?: number; latencyP99Ms?: number },
  ): Promise<ErrorBudgetSnapshot> {
    return this.service.recordErrorBudgetSnapshot(id, req.user.organizationId ?? req.user.organization_id, body);
  }
}