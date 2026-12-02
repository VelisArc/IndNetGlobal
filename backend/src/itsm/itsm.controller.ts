import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { ItsmService } from './itsm.service';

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

@Controller('api/v1/private/itsm')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ItsmController {
  constructor(private readonly itsmService: ItsmService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.itsmService.getSummary(req.user.organization_id);
  }

  // Incidents
  @Get('incidents')
  @Roles(...READ_ROLES)
  listIncidents(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ) {
    return this.itsmService.listIncidents(req.user.organization_id, {
      status,
      priority,
    });
  }

  @Post('incidents')
  @Roles(...WRITE_ROLES)
  createIncident(@Req() req: any, @Body() body: any) {
    return this.itsmService.createIncident(req.user, body);
  }

  @Get('incidents/:id')
  @Roles(...READ_ROLES)
  getIncident(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.itsmService.getIncident(req.user.organization_id, id);
  }

  @Post('incidents/:id')
  @Roles(...WRITE_ROLES)
  updateIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.itsmService.updateIncident(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  @Post('incidents/:id/assign')
  @Roles(...WRITE_ROLES)
  assignIncident(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { assignee_id: string; assignee_name: string; assignee_email?: string },
  ) {
    return this.itsmService.assignIncident(
      req.user.organization_id,
      id,
      req.user,
      body,
    );
  }

  // Problems
  @Get('problems')
  @Roles(...READ_ROLES)
  listProblems(@Req() req: any) {
    return this.itsmService.listProblems(req.user.organization_id);
  }

  @Get('problems/:id')
  @Roles(...READ_ROLES)
  getProblem(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.itsmService.getProblem(req.user.organization_id, id);
  }

  @Post('problems')
  @Roles(...WRITE_ROLES)
  createProblem(@Req() req: any, @Body() body: any) {
    return this.itsmService.createProblem(req.user, body);
  }

  // Changes
  @Get('changes')
  @Roles(...READ_ROLES)
  listChanges(@Req() req: any) {
    return this.itsmService.listChanges(req.user.organization_id);
  }

  @Get('changes/:id')
  @Roles(...READ_ROLES)
  getChange(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.itsmService.getChange(req.user.organization_id, id);
  }

  @Post('changes')
  @Roles(...WRITE_ROLES)
  createChange(@Req() req: any, @Body() body: any) {
    return this.itsmService.createChange(req.user, body);
  }
}
