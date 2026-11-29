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

const ADMIN_ROLES = [
  Role.SUPER_ADMIN,
  Role.PLATFORM_SUPPORT,
  Role.PLATFORM_ADMIN,
  Role.PLATFORM_OPERATIONS,
  Role.OWNER,
];

/**
 * Platform support console.
 *
 * Every route here reads `req.user.organization_id` only as an audit anchor:
 * the ticket scope comes from query parameters so a platform agent can work
 * across tenants. Tenant isolation for these routes is enforced by the
 * platform role list, not by OrgScopeGuard.
 */
@Controller('api/v1/private/admin/support')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SupportAdminController {
  constructor(private readonly supportService: SupportService) {}

  @Get('summary')
  @Roles(...ADMIN_ROLES)
  summary(@Query('organization_id') organizationId?: string) {
    return this.supportService.getSummary({
      organizationId: organizationId || undefined,
    });
  }

  @Get('tickets')
  @Roles(...ADMIN_ROLES)
  listTickets(@Req() req: any, @Query() query: any) {
    return this.supportService.listTickets(
      { organizationId: query?.organization_id || undefined },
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

  @Get('tickets/mine')
  @Roles(...ADMIN_ROLES)
  listMyTickets(@Req() req: any, @Query() query: any) {
    return this.supportService.listTickets(
      { organizationId: query?.organization_id || undefined },
      {
        status: query?.status,
        priority: query?.priority,
        category: query?.category,
        q: query?.q,
        assigned_to: req.user.id,
        overdue: query?.overdue === 'true' || query?.overdue === true,
        page: query?.page,
        limit: query?.limit,
      },
    );
  }

  @Get('tickets/:id')
  @Roles(...ADMIN_ROLES)
  getTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('include_internal') includeInternal?: string,
  ) {
    return this.supportService.getTicket(req.user.organization_id, id, {
      anyOrganization: true,
      includeInternal: includeInternal !== 'false',
    });
  }

  @Patch('tickets/:id')
  @Roles(...ADMIN_ROLES)
  updateTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.updateTicket(req.user, id, body || {});
  }

  @Post('tickets/:id/messages')
  @Roles(...ADMIN_ROLES)
  addMessage(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.addMessage(req.user, id, body || {});
  }

  @Get('sla-policies')
  @Roles(...ADMIN_ROLES)
  listSlaPolicies() {
    return this.supportService.listPlatformSlaPolicies();
  }

  @Post('sla-policies')
  @Roles(...ADMIN_ROLES)
  createSlaPolicy(@Req() req: any, @Body() body: any) {
    return this.supportService.createSlaPolicy(req.user, {
      ...(body || {}),
      organization_id: null,
    });
  }

  @Patch('sla-policies/:id')
  @Roles(...ADMIN_ROLES)
  updateSlaPolicy(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.supportService.updateSlaPolicy(req.user, id, body || {});
  }
}