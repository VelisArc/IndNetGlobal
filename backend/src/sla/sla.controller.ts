import {
  Body,
  Controller,
  Delete,
  Get,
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
import { SlaService } from './sla.service';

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

@Controller('api/v1/private/sla')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SlaController {
  constructor(private readonly service: SlaService) {}

  @Get('policies')
  @Roles(...READ_ROLES)
  listPolicies(@Req() req: any) {
    return this.service.listPolicies(req.user.organization_id);
  }

  @Post('policies')
  @Roles(...WRITE_ROLES)
  createPolicy(@Req() req: any, @Body() body: any) {
    return this.service.createPolicy(req.user, body);
  }

  @Get('policies/:id')
  @Roles(...READ_ROLES)
  getPolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPolicy(req.user.organization_id, id);
  }

  @Delete('policies/:id')
  @Roles(...WRITE_ROLES)
  deletePolicy(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deletePolicy(req.user.organization_id, id);
  }

  @Get('tickets')
  @Roles(...READ_ROLES)
  listTickets(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ) {
    return this.service.listTickets(req.user.organization_id, status, priority);
  }

  @Post('tickets')
  @Roles(...WRITE_ROLES)
  createTicket(@Req() req: any, @Body() body: any) {
    return this.service.createTicket(req.user, body);
  }

  @Get('tickets/:id')
  @Roles(...READ_ROLES)
  getTicket(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getTicket(req.user.organization_id, id);
  }

  @Patch('tickets/:id')
  @Roles(...WRITE_ROLES)
  updateTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.service.updateTicket(req.user.organization_id, id, body);
  }

  @Delete('tickets/:id')
  @Roles(...WRITE_ROLES)
  deleteTicket(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteTicket(req.user.organization_id, id);
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summarize(req.user.organization_id);
  }

  @Post('scan-breaches')
  @Roles(...WRITE_ROLES)
  scanBreaches(@Req() req: any) {
    return this.service.scanBreachesForOrg(req.user.organization_id);
  }
}
