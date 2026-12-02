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
import { ReturnManagementService } from './return-management.service';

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

@Controller('api/v1/private/returns')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class ReturnManagementController {
  constructor(private readonly service: ReturnManagementService) {}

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
    @Query('reason') reason?: string,
    @Query('customer_name') customerName?: string,
    @Query('order_ref') orderRef?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
  ) {
    return this.service.listReturns(req.user.organization_id, {
      status, reason, customer_name: customerName, order_ref: orderRef, from, to, q,
    });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.service.createReturn(req.user, body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  detail(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReturnDetail(req.user.organization_id, id);
  }

  @Post(':id/approve')
  @Roles(...WRITE_ROLES)
  approve(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.approveReturn(req.user, id, body);
  }

  @Post(':id/reject')
  @Roles(...WRITE_ROLES)
  reject(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.rejectReturn(req.user, id, body);
  }

  @Post(':id/pickup/schedule')
  @Roles(...WRITE_ROLES)
  schedulePickup(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.schedulePickup(req.user, id, body);
  }

  @Post('pickups/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionPickup(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string },
  ) {
    return this.service.transitionPickup(req.user, id, body?.status);
  }

  @Post(':id/receive')
  @Roles(...WRITE_ROLES)
  receive(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.receiveReturn(req.user, id, body);
  }

  @Post(':id/inspect')
  @Roles(...WRITE_ROLES)
  inspect(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.inspectReturn(req.user, id, body);
  }

  @Post(':id/refund')
  @Roles(...WRITE_ROLES)
  refund(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.processRefund(req.user, id, body);
  }

  @Post(':id/restock')
  @Roles(...WRITE_ROLES)
  restock(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any) {
    return this.service.restockReturn(req.user, id, body);
  }

  @Post(':id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.closeReturn(req.user, id);
  }
}
