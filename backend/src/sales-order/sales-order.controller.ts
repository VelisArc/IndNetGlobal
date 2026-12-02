import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { SalesOrderService } from './sales-order.service';
import type { CreateOrderInput, OrderActor } from './sales-order.service';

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
];
const APPROVE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.APPROVER,
];

@Controller('api/v1/private/sales-orders')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class SalesOrderController {
  constructor(private readonly service: SalesOrderService) {}

  private actor(req: any): OrderActor {
    return {
      id: req.user.id || req.user.sub,
      organization_id: req.user.organization_id,
      role: req.user.role,
      name: req.user.name || req.user.full_name,
    };
  }

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.service.summary(req.user.organization_id);
  }

  @Get('returns')
  @Roles(...READ_ROLES)
  listReturns(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('sales_order_id') orderId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listReturns(req.user.organization_id, {
      status,
      sales_order_id: orderId,
      page,
      limit,
    });
  }

  @Get('returns/summary')
  @Roles(...READ_ROLES)
  returnSummary(@Req() req: any) {
    return this.service.returnSummary(req.user.organization_id);
  }

  @Post('returns')
  @Roles(...WRITE_ROLES)
  createReturn(@Req() req: any, @Body() body: any) {
    return this.service.createReturn(this.actor(req), body);
  }

  @Get('returns/:id')
  @Roles(...READ_ROLES)
  getReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReturn(req.user.organization_id, id);
  }

  @Post('returns/:id/approve')
  @Roles(...APPROVE_ROLES)
  approveReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.approveReturn(this.actor(req), id);
  }

  @Post('returns/:id/reject')
  @Roles(...APPROVE_ROLES)
  rejectReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ) {
    return this.service.rejectReturn(this.actor(req), id, body.reason);
  }

  @Post('returns/:id/receive')
  @Roles(...WRITE_ROLES)
  receiveReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any = {}) {
    return this.service.receiveReturn(this.actor(req), id, body);
  }

  @Post('returns/:id/refund')
  @Roles(...WRITE_ROLES)
  refundReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: any = {}) {
    return this.service.refundReturn(this.actor(req), id, body);
  }

  @Post('returns/:id/close')
  @Roles(...WRITE_ROLES)
  closeReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.closeReturn(this.actor(req), id);
  }

  @Post('returns/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancelReturn(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancelReturn(this.actor(req), id);
  }

  @Get()
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('customer') customer?: string,
    @Query('q') q?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.list(req.user.organization_id, { status, customer, q, from, to, page, limit });
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: CreateOrderInput) {
    return this.service.create(this.actor(req), body);
  }

  @Get(':id')
  @Roles(...READ_ROLES)
  get(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(req.user.organization_id, id);
  }

  @Put(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Partial<CreateOrderInput>,
  ) {
    return this.service.update(this.actor(req), id, body);
  }

  @Post(':id/confirm')
  @Roles(...WRITE_ROLES)
  confirm(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.confirm(this.actor(req), id);
  }

  @Post(':id/hold')
  @Roles(...WRITE_ROLES)
  hold(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.hold(this.actor(req), id);
  }

  @Post(':id/resume')
  @Roles(...WRITE_ROLES)
  resume(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.resume(this.actor(req), id);
  }

  @Post(':id/ship')
  @Roles(...WRITE_ROLES)
  ship(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any = {},
  ) {
    return this.service.ship(this.actor(req), id, body);
  }

  @Post(':id/deliver')
  @Roles(...WRITE_ROLES)
  deliver(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.deliver(this.actor(req), id);
  }

  @Post(':id/invoice')
  @Roles(...WRITE_ROLES)
  invoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { invoice_number: string; notes?: string },
  ) {
    return this.service.invoice(this.actor(req), id, body);
  }

  @Post(':id/close')
  @Roles(...WRITE_ROLES)
  close(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.close(this.actor(req), id);
  }

  @Post(':id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string } = {},
  ) {
    return this.service.cancel(this.actor(req), id, body.reason);
  }

  @Post(':id/notes')
  @Roles(...WRITE_ROLES)
  addNote(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note: string },
  ) {
    return this.service.addNote(this.actor(req), id, body.note);
  }
}
