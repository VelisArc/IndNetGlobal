import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';

import { ResilienceService } from './resilience.service';

const READ_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER, Role.VIEWER,
];
const WRITE_ROLES = [
  Role.OWNER, Role.WORKSPACE_OWNER, Role.SUPER_ADMIN, Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER, Role.APPROVER,
];

/** Business continuity planning, risk, drills and incident APIs. */
@Controller('api/v1/private/resilience')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ResilienceController {
  constructor(private readonly resilience: ResilienceService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.resilience.summary(req.user.organization_id);
  }

  @Get('processes')
  @Roles(...READ_ROLES)
  listProcesses(@Req() req: any, @Query() query: any) {
    return this.resilience.listProcesses(req.user.organization_id, query);
  }

  @Post('processes')
  @Roles(...WRITE_ROLES)
  createProcess(@Req() req: any, @Body() body: any) {
    return this.resilience.createProcess(req.user, body);
  }

  @Get('processes/:id')
  @Roles(...READ_ROLES)
  getProcess(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.resilience.getProcess(req.user.organization_id, id);
  }

  @Patch('processes/:id')
  @Roles(...WRITE_ROLES)
  updateProcess(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.resilience.updateProcess(req.user, id, body);
  }

  @Get('risks')
  @Roles(...READ_ROLES)
  listRisks(@Req() req: any, @Query() query: any) {
    return this.resilience.listRisks(req.user.organization_id, query);
  }

  @Post('risks')
  @Roles(...WRITE_ROLES)
  createRisk(@Req() req: any, @Body() body: any) {
    return this.resilience.createRisk(req.user, body);
  }

  @Patch('risks/:id')
  @Roles(...WRITE_ROLES)
  updateRisk(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.resilience.updateRisk(req.user, id, body);
  }

  @Get('plans')
  @Roles(...READ_ROLES)
  listPlans(@Req() req: any, @Query() query: any) {
    return this.resilience.listPlans(req.user.organization_id, query);
  }

  @Post('plans')
  @Roles(...WRITE_ROLES)
  createPlan(@Req() req: any, @Body() body: any) {
    return this.resilience.createPlan(req.user, body);
  }

  @Patch('plans/:id/status')
  @Roles(...WRITE_ROLES)
  updatePlanStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.resilience.updatePlanStatus(req.user, id, body?.status);
  }

  @Get('gaps')
  @Roles(...READ_ROLES)
  gaps(@Req() req: any) {
    return this.resilience.gaps(req.user.organization_id);
  }

  @Get('drills')
  @Roles(...READ_ROLES)
  listDrills(@Req() req: any, @Query() query: any) {
    return this.resilience.listDrills(req.user.organization_id, query);
  }

  @Post('drills')
  @Roles(...WRITE_ROLES)
  scheduleDrill(@Req() req: any, @Body() body: any) {
    return this.resilience.scheduleDrill(req.user, body);
  }

  @Post('drills/:id/complete')
  @Roles(...WRITE_ROLES)
  completeDrill(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.resilience.completeDrill(req.user, id, body);
  }

  @Get('incidents')
  @Roles(...READ_ROLES)
  listIncidents(@Req() req: any, @Query() query: any) {
    return this.resilience.listIncidents(req.user.organization_id, query);
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  reportIncident(@Req() req: any, @Body() body: any) {
    return this.resilience.reportIncident(req.user, body);
  }

  @Patch('incidents/:id')
  @Roles(...WRITE_ROLES)
  updateIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.resilience.updateIncident(req.user, id, body);
  }
}
