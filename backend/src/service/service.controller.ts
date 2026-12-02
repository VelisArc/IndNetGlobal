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
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ServiceDeskService } from './service.service';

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
  Role.PRODUCT_DESIGNER,
];

@Controller('api/v1/private/service')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ServiceController {
  constructor(private readonly serviceDesk: ServiceDeskService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.serviceDesk.summary(req.user);
  }

  @Get('warranties')
  @Roles(...READ_ROLES)
  listWarranties(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.serviceDesk.listWarranties(req.user, {
      status,
      q,
      page: Number(page) || undefined,
      limit: Number(limit) || undefined,
    });
  }

  @Post('warranties')
  @Roles(...WRITE_ROLES)
  registerWarranty(@Req() req: any, @Body() body: any) {
    return this.serviceDesk.registerWarranty(req.user, body);
  }

  @Get('warranties/:id')
  @Roles(...READ_ROLES)
  warrantyDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.serviceDesk.warrantyDetail(req.user, id);
  }

  @Post('warranties/:id/void')
  @Roles(...WRITE_ROLES)
  voidWarranty(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.serviceDesk.voidWarranty(req.user, id, String(body?.reason ?? ''));
  }

  @Get('tickets')
  @Roles(...READ_ROLES)
  listTickets(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('issue_type') issueType?: string,
    @Query('breach') breach?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.serviceDesk.listTickets(req.user, {
      status,
      issue_type: issueType,
      breach,
      q,
      page: Number(page) || undefined,
      limit: Number(limit) || undefined,
    });
  }

  @Post('tickets')
  @Roles(...WRITE_ROLES)
  createTicket(@Req() req: any, @Body() body: any) {
    return this.serviceDesk.createTicket(req.user, body);
  }

  @Get('tickets/:id')
  @Roles(...READ_ROLES)
  ticketDetail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.serviceDesk.ticketDetail(req.user, id);
  }

  @Patch('tickets/:id')
  @Roles(...WRITE_ROLES)
  updateTicket(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.serviceDesk.updateTicket(req.user, id, body);
  }
}