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
import { ComplaintManagementService } from './complaint-management.service';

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

@Controller('api/v1/private/complaints')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ComplaintManagementController {
  constructor(private readonly service: ComplaintManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.getSummary(req.user.organization_id);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('channel') channel?: string,
    @Query('customer_name') customerName?: string,
    @Query('assigned_to') assignedTo?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listComplaints(req.user.organization_id, {
      status, priority, category, channel, customer_name: customerName, assigned_to: assignedTo, from, to, q,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createComplaint(req.user, body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getComplaintDetail(req.user.organization_id, id);
  }

  @Post(':id/acknowledge')
  @Roles(...WRITE_ROLES)
  acknowledge(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.acknowledgeComplaint(req.user, id, body);
  }

  @Post(':id/assign')
  @Roles(...WRITE_ROLES)
  assign(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.assignComplaint(req.user, id, body);
  }

  @Post(':id/escalate')
  @Roles(...WRITE_ROLES)
  escalate(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.escalateComplaint(req.user, id, body);
  }

  @Post(':id/interaction')
  @Roles(...WRITE_ROLES)
  addInteraction(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.addInteraction(req.user, id, body);
  }

  @Post(':id/resolve')
  @Roles(...WRITE_ROLES)
  resolve(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.resolveComplaint(req.user, id, body);
  }

  @Post(':id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.closeComplaint(req.user, id);
  }

  @Post(':id/reopen')
  @Roles(...WRITE_ROLES)
  reopen(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.reopenComplaint(req.user, id, body);
  }

  @Post(':id/feedback')
  @Roles(...WRITE_ROLES)
  feedback(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.submitFeedback(req.user, id, body);
  }

  @Get('sla/policies')
  @Roles(...READ_ROLES)
  listSLAPolicies(@Req() req: any) {
    return this.service.listSLAPolicies(req.user.organization_id);
  }

  @Post('sla/policies')
  @Roles(...WRITE_ROLES)
  createSLAPolicy(@Req() req: any, @Body() body: any) {
    return this.service.createSLAPolicy(req.user, body);
  }

  @Post('sla/check-breaches')
  @Roles(...WRITE_ROLES)
  checkSLABreaches(@Req() req: any) {
    return this.service.checkSLABreaches(req.user.organization_id);
  }
}
