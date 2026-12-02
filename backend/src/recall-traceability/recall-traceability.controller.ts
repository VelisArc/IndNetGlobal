import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { DRILL_STATUSES } from './entities/mock-drill.entity';
import { LOT_SOURCE_TYPES } from './entities/lot-genealogy.entity';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
} from './entities/recall-notification.entity';
import {
  RECALL_DISPOSITIONS,
  RECALL_REASONS,
  RECALL_SEVERITIES,
  RECALL_STATUSES,
} from './entities/recall-case.entity';
import {
  RECALL_TASK_ACTIONS,
  RECALL_TASK_STATUSES,
} from './entities/recall-task.entity';
import { TRACE_DIRECTIONS } from './entities/trace-result.entity';
import { RecallTraceabilityService } from './recall-traceability.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
  Role.PRODUCT_DESIGNER,
  Role.VIEWER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
];

@Controller('api/v1/private/recall-trace')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class RecallTraceabilityController {
  constructor(private readonly service: RecallTraceabilityService) {}

  // ---- summary / cases -----------------------------------------------------

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get('cases')
  @Roles(...READ_ROLES)
  listCases(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('reason') reason?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listCases(req.user.organization_id, {
      status,
      severity,
      reason,
      q,
    });
  }

  /** Declared before `cases/:id` so the literal route is never eaten by ParseUUIDPipe. */
  @Get('cases/export')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="recall-cases.csv"')
  exportCases(@Req() req: any) {
    return this.service.exportCasesCsv(req.user.organization_id);
  }

  @Get('cases/:id')
  @Roles(...READ_ROLES)
  caseDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCaseDetail(req.user.organization_id, id);
  }

  @Post('cases')
  @Roles(...WRITE_ROLES)
  createCase(@Req() req: any, @Body() body: any) {
    requireFields(body, ['title', 'product_sku', 'product_name'], 'recall case');
    requireString(body.title, 'title', { min: 2, max: 240 });
    requireString(body.product_sku, 'product_sku', { min: 1, max: 120 });
    requireString(body.product_name, 'product_name', { min: 1, max: 300 });
    if (body.reason) requireEnum(body.reason, 'reason', RECALL_REASONS);
    if (body.severity) requireEnum(body.severity, 'severity', RECALL_SEVERITIES);
    optionalUuid(body.owner_user_id, 'owner_user_id');
    requireNumber(body.affected_quantity ?? 0, 'affected_quantity', { min: 0 });
    requireString(body.containment_summary, 'containment_summary', { max: 4000 });
    requireString(body.root_cause, 'root_cause', { max: 4000 });
    optionalDate(body.discovered_date, 'discovered_date');
    return this.service.createCase(req.user, body);
  }

  @Patch('cases/:id')
  @Roles(...WRITE_ROLES)
  updateCase(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    if (body?.title !== undefined) requireString(body.title, 'title', { min: 2, max: 240 });
    if (body?.product_sku !== undefined)
      requireString(body.product_sku, 'product_sku', { min: 1, max: 120 });
    if (body?.product_name !== undefined)
      requireString(body.product_name, 'product_name', { min: 1, max: 300 });
    if (body?.reason !== undefined) requireEnum(body.reason, 'reason', RECALL_REASONS);
    if (body?.severity !== undefined)
      requireEnum(body.severity, 'severity', RECALL_SEVERITIES);
    if (body?.disposition !== undefined && body.disposition)
      requireEnum(body.disposition, 'disposition', RECALL_DISPOSITIONS);
    if (body?.owner_user_id !== undefined)
      optionalUuid(body.owner_user_id, 'owner_user_id');
    if (body?.discovered_date !== undefined)
      optionalDate(body.discovered_date, 'discovered_date');
    if (body?.affected_quantity !== undefined)
      requireNumber(body.affected_quantity, 'affected_quantity', { min: 0 });
    if (body?.containment_summary !== undefined)
      requireString(body.containment_summary, 'containment_summary', { max: 4000 });
    if (body?.root_cause !== undefined)
      requireString(body.root_cause, 'root_cause', { max: 4000 });
    return this.service.updateCase(req.user, id, body || {});
  }

  @Post('cases/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionCase(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['status'], 'transition request');
    const status = requireEnum(body.status, 'status', RECALL_STATUSES);
    const notes = requireString(body.notes, 'notes', { max: 4000 });
    return this.service.transitionCase(req.user, id, status, notes);
  }

  // ---- genealogy -----------------------------------------------------------

  @Post('genealogy')
  @Roles(...WRITE_ROLES)
  addGenealogy(@Req() req: any, @Body() body: any) {
    requireFields(body, ['lot_number'], 'genealogy record');
    requireString(body.lot_number, 'lot_number', { min: 1, max: 120 });
    if (body.source_type) requireEnum(body.source_type, 'source_type', LOT_SOURCE_TYPES);
    requireNumber(body.quantity ?? 0, 'quantity', { min: 0 });
    requireString(body.sku, 'sku', { max: 120 });
    requireString(body.source_reference, 'source_reference', { max: 200 });
    requireString(body.notes, 'notes', { max: 4000 });
    optionalUuid(body.item_id, 'item_id');
    optionalDate(body.manufactured_at, 'manufactured_at');
    return this.service.addGenealogy(req.user, body);
  }

  @Post('genealogy/bulk')
  @Roles(...WRITE_ROLES)
  addGenealogyBulk(@Req() req: any, @Body() body: any) {
    if (!Array.isArray(body) || body.length === 0) {
      throw new BadRequestException('rows must be a non-empty array');
    }
    if (body.length > 500) {
      throw new BadRequestException('rows must contain at most 500 records');
    }
    body.forEach((row: any, index: number) => {
      requireFields(row, ['lot_number'], `rows[${index}]`);
      requireString(row.lot_number, `rows[${index}].lot_number`, { min: 1, max: 120 });
      if (row.source_type)
        requireEnum(row.source_type, `rows[${index}].source_type`, LOT_SOURCE_TYPES);
      requireNumber(row.quantity ?? 0, `rows[${index}].quantity`, { min: 0 });
      optionalUuid(row.item_id, `rows[${index}].item_id`);
      optionalDate(row.manufactured_at, `rows[${index}].manufactured_at`);
    });
    return this.service.addGenealogyBulk(req.user, body);
  }

  @Get('genealogy')
  @Roles(...READ_ROLES)
  listGenealogy(
    @Req() req: any,
    @Query('lot_number') lotNumber?: string,
    @Query('sku') sku?: string,
    @Query('source_type') sourceType?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listGenealogy(req.user.organization_id, {
      lot_number: lotNumber,
      sku,
      source_type: sourceType,
      q,
    });
  }

  // ---- traces --------------------------------------------------------------

  @Get('traces')
  @Roles(...READ_ROLES)
  listTraces(
    @Req() req: any,
    @Query('case_id') caseId?: string,
    @Query('direction') direction?: string,
  ) {
    optionalUuid(caseId, 'case_id');
    if (direction) requireEnum(direction, 'direction', TRACE_DIRECTIONS);
    return this.service.listTraces(req.user.organization_id, { case_id: caseId, direction });
  }

  @Post('cases/:id/trace')
  @Roles(...WRITE_ROLES)
  runTrace(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['seed_lots'], 'trace request');
    if (!Array.isArray(body.seed_lots)) {
      throw new BadRequestException('seed_lots must be an array of lot numbers');
    }
    if (body.direction) requireEnum(body.direction, 'direction', TRACE_DIRECTIONS);
    if (body.max_depth !== undefined)
      requireNumber(body.max_depth, 'max_depth', { min: 1, max: 24 });
    return this.service.runTrace(req.user, id, body);
  }

  // ---- tasks ---------------------------------------------------------------

  @Post('tasks')
  @Roles(...WRITE_ROLES)
  createTask(@Req() req: any, @Body() body: any) {
    requireFields(body, ['case_id', 'action_type', 'title'], 'recall task');
    requireUuid(body.case_id, 'case_id');
    requireEnum(body.action_type, 'action_type', RECALL_TASK_ACTIONS);
    requireString(body.title, 'title', { min: 2, max: 240 });
    optionalUuid(body.assignee_user_id, 'assignee_user_id');
    optionalDate(body.due_date, 'due_date');
    return this.service.createTask(req.user, body);
  }

  @Get('tasks')
  @Roles(...READ_ROLES)
  listTasks(
    @Req() req: any,
    @Query('case_id') caseId?: string,
    @Query('status') status?: string,
    @Query('action_type') actionType?: string,
    @Query('q') q?: string,
  ) {
    optionalUuid(caseId, 'case_id');
    if (status) requireEnum(status, 'status', RECALL_TASK_STATUSES);
    if (actionType) requireEnum(actionType, 'action_type', RECALL_TASK_ACTIONS);
    return this.service.listTasks(req.user.organization_id, {
      case_id: caseId,
      status,
      action_type: actionType,
      q,
    });
  }

  @Post('tasks/:id/complete')
  @Roles(...WRITE_ROLES)
  completeTask(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    if (body?.status) requireEnum(body.status, 'status', RECALL_TASK_STATUSES);
    requireString(body?.result_notes, 'result_notes', { max: 4000 });
    return this.service.completeTask(req.user, id, body || {});
  }

  // ---- notifications -------------------------------------------------------

  @Post('notifications')
  @Roles(...WRITE_ROLES)
  recordNotification(@Req() req: any, @Body() body: any) {
    requireFields(body, ['case_id', 'channel', 'recipient'], 'recall notification');
    requireUuid(body.case_id, 'case_id');
    requireEnum(body.channel, 'channel', NOTIFICATION_CHANNELS);
    requireString(body.recipient, 'recipient', { min: 1, max: 300 });
    requireString(body.subject, 'subject', { max: 300 });
    if (body.status) requireEnum(body.status, 'status', NOTIFICATION_STATUSES);
    requireString(body.error, 'error', { max: 2000 });
    optionalDate(body.sent_at, 'sent_at');
    return this.service.recordNotification(req.user, body);
  }

  @Get('notifications')
  @Roles(...READ_ROLES)
  listNotifications(@Req() req: any, @Query('case_id') caseId?: string) {
    optionalUuid(caseId, 'case_id');
    return this.service.listNotifications(req.user.organization_id, caseId);
  }

  // ---- mock drills ---------------------------------------------------------

  @Post('drills')
  @Roles(...WRITE_ROLES)
  createDrill(@Req() req: any, @Body() body: any) {
    requireFields(body, ['product_sku', 'target_minutes'], 'mock drill');
    requireString(body.product_sku, 'product_sku', { min: 1, max: 120 });
    requireNumber(body.target_minutes, 'target_minutes', { min: 1, max: 10_000 });
    optionalUuid(body.case_id, 'case_id');
    return this.service.createDrill(req.user, body);
  }

  @Post('drills/:id/complete')
  @Roles(...WRITE_ROLES)
  completeDrill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    requireFields(body, ['actual_minutes', 'lots_traced'], 'drill completion');
    requireNumber(body.actual_minutes, 'actual_minutes', { min: 0, max: 10_000 });
    requireNumber(body.lots_traced, 'lots_traced', { min: 0, max: 100_000 });
    if (body.status) requireEnum(body.status, 'status', DRILL_STATUSES);
    return this.service.completeDrill(req.user, id, body);
  }

  @Get('drills')
  @Roles(...READ_ROLES)
  listDrills(@Req() req: any) {
    return this.service.listDrills(req.user.organization_id);
  }
}
