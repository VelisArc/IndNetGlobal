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
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SupportService } from './support.service';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.FINANCE_VIEWER,
  Role.VIEWER,
  Role.APPROVER,
  Role.PRODUCT_DESIGNER,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.APPROVER,
  Role.PRODUCT_DESIGNER,
];

@Controller('api/v1/private/support')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.supportService.getSummary({
      organizationId: req.user.organization_id,
    });
  }

  @Get('tickets')
  @Roles(...READ_ROLES)
  listTickets(@Req() req: any, @Query() query: any) {
    return this.supportService.listTickets(
      { organizationId: req.user.organization_id },
      {
        status: query?.status,
        priority: query?.priority,
        category: query?.category,
        q: query?.q,
        assigned_to: query?.assigned_to,
        overdue: query?.overdue === 'true' || query?.overdue === true,
        page: query?.page,
        limit: query?.limit,
      },
    );
  }

  @Post('tickets')
  @Roles(...WRITE_ROLES)
  createTicket(@Req() req: any, @Body() body: any) {
    return this.supportService.createTicket(req.user, body);
  }

  @Get('tickets/:id')
  @Roles(...READ_ROLES)
  getTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('include_internal') includeInternal?: string,
  ) {
    // Platform roles (owner/super_admin through the tenant guard) may opt into
    // internal notes; organization members never see them.
    const canSeeInternal = [
      'platform_support',
      'platform_admin',
      'platform_operations',
      'super_admin',
      'owner',
    ].includes(String(req.user?.role || ''));
    return this.supportService.getTicket(req.user.organization_id, id, {
      includeInternal: canSeeInternal && includeInternal === 'true',
    });
  }

  @Post('tickets/:id/messages')
  @Roles(...WRITE_ROLES)
  addMessage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.addMessage(req.user, id, body || {});
  }

  @Patch('tickets/:id')
  @Roles(...WRITE_ROLES)
  updateTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.updateTicket(req.user, id, body || {});
  }

  @Post('tickets/:id/csat')
  @Roles(...WRITE_ROLES)
  submitCsat(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.submitCsat(req.user, id, body || {});
  }

  @Get('sla-policies')
  @Roles(...READ_ROLES)
  listSlaPolicies(@Req() req: any) {
    return this.supportService.listSlaPolicies(req.user, req.user.organization_id);
  }

  @Post('sla-policies')
  @Roles(...WRITE_ROLES)
  createSlaPolicy(@Req() req: any, @Body() body: any) {
    return this.supportService.createSlaPolicy(req.user, body || {});
  }

  @Patch('sla-policies/:id')
  @Roles(...WRITE_ROLES)
  updateSlaPolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.updateSlaPolicy(req.user, id, body || {});
  }

  @Post('sla-policies/:id/status')
  @Roles(...WRITE_ROLES)
  setSlaPolicyStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { is_active: boolean },
  ) {
    return this.supportService.setSlaPolicyActive(
      req.user,
      id,
      body?.is_active,
    );
  }
}