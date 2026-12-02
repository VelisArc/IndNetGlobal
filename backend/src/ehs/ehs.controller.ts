import {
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
import { EhsService } from './ehs.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.FINANCE_VIEWER,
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

@Controller('api/v1/private/ehs')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class EhsController {
  constructor(private readonly service: EhsService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any, @Query('hours_worked') hoursWorked?: string) {
    return this.service.getSummary(req.user.organization_id, Number(hoursWorked) || 0);
  }

  @Get('dashboard')
  @Roles(...READ_ROLES)
  dashboard(@Req() req: any, @Query('hours_worked') hoursWorked?: string) {
    return this.service.getDashboard(req.user.organization_id, Number(hoursWorked) || 0);
  }

  // ---------------------------------------------------------------------
  // Hazards
  // ---------------------------------------------------------------------

  @Get('hazards/export.csv')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="ehs-hazards.csv"')
  exportHazards(@Req() req: any) {
    return this.service.exportHazardsCsv(req.user.organization_id);
  }

  @Get('hazards')
  @Roles(...READ_ROLES)
  listHazards(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('risk_level') riskLevel?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listHazards(req.user.organization_id, {
      status,
      category,
      risk_level: riskLevel,
      q,
    });
  }

  @Post('hazards')
  @Roles(...WRITE_ROLES)
  createHazard(@Req() req: any, @Body() body: any) {
    return this.service.createHazard(req.user, body);
  }

  @Get('hazards/:id')
  @Roles(...READ_ROLES)
  getHazard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getHazard(req.user.organization_id, id);
  }

  @Patch('hazards/:id')
  @Roles(...WRITE_ROLES)
  updateHazard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateHazard(req.user, id, body);
  }

  @Post('hazards/:id/review')
  @Roles(...WRITE_ROLES)
  reviewHazard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.reviewHazard(req.user, id, body);
  }

  @Post('hazards/:id/close')
  @Roles(...WRITE_ROLES)
  closeHazard(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.closeHazard(req.user, id, body);
  }

  // ---------------------------------------------------------------------
  // Incidents
  // ---------------------------------------------------------------------

  @Get('incidents/export.csv')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="ehs-incidents.csv"')
  exportIncidents(@Req() req: any) {
    return this.service.exportIncidentsCsv(req.user.organization_id);
  }

  @Get('incidents')
  @Roles(...READ_ROLES)
  listIncidents(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('severity') severity?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listIncidents(req.user.organization_id, {
      status,
      type,
      severity,
      from,
      to,
      q,
    });
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  createIncident(@Req() req: any, @Body() body: any) {
    return this.service.createIncident(req.user, body);
  }

  @Get('incidents/:id')
  @Roles(...READ_ROLES)
  getIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getIncident(req.user.organization_id, id);
  }

  @Patch('incidents/:id')
  @Roles(...WRITE_ROLES)
  updateIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateIncident(req.user, id, body);
  }

  @Post('incidents/:id/start-investigation')
  @Roles(...WRITE_ROLES)
  startInvestigation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startInvestigation(req.user, id);
  }

  @Patch('incidents/:id/investigation')
  @Roles(...WRITE_ROLES)
  updateInvestigation(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateInvestigation(req.user, id, body);
  }

  @Post('incidents/:id/report')
  @Roles(...WRITE_ROLES)
  reportIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.reportIncident(req.user, id, body);
  }

  @Post('incidents/:id/close')
  @Roles(...WRITE_ROLES)
  closeIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.closeIncident(req.user, id, body);
  }

  // ---------------------------------------------------------------------
  // Corrective actions
  // ---------------------------------------------------------------------

  @Get('actions')
  @Roles(...READ_ROLES)
  listActions(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('source_type') sourceType?: string,
    @Query('overdue') overdue?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listActions(req.user.organization_id, {
      status,
      priority,
      source_type: sourceType,
      overdue,
      q,
    });
  }

  @Post('actions')
  @Roles(...WRITE_ROLES)
  createAction(@Req() req: any, @Body() body: any) {
    return this.service.createAction(req.user, body);
  }

  @Patch('actions/:id')
  @Roles(...WRITE_ROLES)
  updateAction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updateAction(req.user, id, body);
  }

  @Post('actions/:id/complete')
  @Roles(...WRITE_ROLES)
  completeAction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.completeAction(req.user, id, body);
  }

  @Post('actions/:id/verify')
  @Roles(...WRITE_ROLES)
  verifyAction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.verifyAction(req.user, id, body);
  }

  @Post('actions/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelAction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.cancelAction(req.user, id, body);
  }

  // ---------------------------------------------------------------------
  // Inspections
  // ---------------------------------------------------------------------

  @Get('inspections')
  @Roles(...READ_ROLES)
  listInspections(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('area') area?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listInspections(req.user.organization_id, {
      status,
      type,
      area,
      from,
      to,
      q,
    });
  }

  @Post('inspections')
  @Roles(...WRITE_ROLES)
  createInspection(@Req() req: any, @Body() body: any) {
    return this.service.createInspection(req.user, body);
  }

  @Get('inspections/:id')
  @Roles(...READ_ROLES)
  getInspection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInspection(req.user.organization_id, id);
  }

  @Post('inspections/:id/start')
  @Roles(...WRITE_ROLES)
  startInspection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.startInspection(req.user, id);
  }

  @Post('inspections/:id/complete')
  @Roles(...WRITE_ROLES)
  completeInspection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.completeInspection(req.user, id, body);
  }

  @Post('inspections/:id/close')
  @Roles(...WRITE_ROLES)
  closeInspection(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.closeInspection(req.user, id, body);
  }

  // ---------------------------------------------------------------------
  // Permits to work
  // ---------------------------------------------------------------------

  @Get('permits/export.csv')
  @Roles(...READ_ROLES)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="ehs-permits.csv"')
  exportPermits(@Req() req: any) {
    return this.service.exportPermitsCsv(req.user.organization_id);
  }

  @Get('permits')
  @Roles(...READ_ROLES)
  listPermits(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('location') location?: string,
    @Query('active') active?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listPermits(req.user.organization_id, {
      status,
      type,
      location,
      active,
      q,
    });
  }

  @Post('permits')
  @Roles(...WRITE_ROLES)
  createPermit(@Req() req: any, @Body() body: any) {
    return this.service.createPermit(req.user, body);
  }

  @Get('permits/:id')
  @Roles(...READ_ROLES)
  getPermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPermit(req.user.organization_id, id);
  }

  @Patch('permits/:id')
  @Roles(...WRITE_ROLES)
  updatePermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.updatePermit(req.user, id, body);
  }

  @Post('permits/:id/request')
  @Roles(...WRITE_ROLES)
  requestPermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.requestPermit(req.user, id);
  }

  @Post('permits/:id/approve')
  @Roles(...WRITE_ROLES)
  approvePermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.approvePermit(req.user, id, body);
  }

  @Post('permits/:id/reject')
  @Roles(...WRITE_ROLES)
  rejectPermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.rejectPermit(req.user, id, body);
  }

  @Post('permits/:id/gas-test')
  @Roles(...WRITE_ROLES)
  recordGasTest(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.recordGasTest(req.user, id, body);
  }

  @Post('permits/:id/activate')
  @Roles(...WRITE_ROLES)
  activatePermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.activatePermit(req.user, id);
  }

  @Post('permits/:id/suspend')
  @Roles(...WRITE_ROLES)
  suspendPermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.suspendPermit(req.user, id, body);
  }

  @Post('permits/:id/resume')
  @Roles(...WRITE_ROLES)
  resumePermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.resumePermit(req.user, id);
  }

  @Post('permits/:id/close')
  @Roles(...WRITE_ROLES)
  closePermit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.closePermit(req.user, id, body);
  }

  @Get('permits/:id/conflicts')
  @Roles(...READ_ROLES)
  checkConflicts(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.checkConflicts(req.user.organization_id, id);
  }
}
