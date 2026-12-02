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
import { Role } from '../auth/dto/login.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { requireEnum, requireString } from '../utils/validation.util';
import {
  OrderManagementService,
} from './order-management.service';
import {
  RETURN_STATUSES,
  WAVE_STATUSES,
} from './entities/order-management.entity';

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

@Controller('api/v1/private/order-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class OrderManagementController {
  constructor(private readonly orderManagementService: OrderManagementService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.orderManagementService.getSummary(req.user.organization_id);
  }

  @Get('orders')
  @Roles(...READ_ROLES)
  list(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('channel') channel?: string,
    @Query('priority') priority?: string,
    @Query('customer_id') customer_id?: string,
    @Query('q') q?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.orderManagementService.listOrders(req.user.organization_id, {
      status,
      channel,
      priority,
      customer_id,
      q,
      from,
      to,
      page,
      limit,
    });
  }

  @Post('orders')
  @Roles(...WRITE_ROLES)
  create(@Req() req: any, @Body() body: any) {
    return this.orderManagementService.createOrder(req.user, body);
  }

  @Get('orders/:id')
  @Roles(...READ_ROLES)
  detail(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.getOrder(req.user.organization_id, id);
  }

  @Get('orders/:id/items')
  @Roles(...READ_ROLES)
  async items(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const order = await this.orderManagementService.getOrder(req.user.organization_id, id);
    return order.lines || [];
  }

  @Get('orders/:id/events')
  @Roles(...READ_ROLES)
  events(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.listEvents(req.user.organization_id, id);
  }

  @Post('orders/:id/submit')
  @Roles(...WRITE_ROLES)
  submit(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.submitOrder(req.user, id);
  }

  @Post('orders/:id/confirm')
  @Roles(...WRITE_ROLES)
  confirm(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.confirmOrder(req.user, id, body || {});
  }

  @Post('orders/:id/allocate')
  @Roles(...WRITE_ROLES)
  allocate(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.allocateOrder(req.user, id, body || {});
  }

  @Post('orders/:id/ship')
  @Roles(...WRITE_ROLES)
  ship(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.recordShipment(req.user, id, body || {});
  }

  @Post('orders/:id/deliver')
  @Roles(...WRITE_ROLES)
  deliver(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.markDelivered(req.user, id, body || {});
  }

  @Post('orders/:id/invoice')
  @Roles(...WRITE_ROLES)
  invoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.invoiceOrder(req.user, id, body || {});
  }

  @Post('orders/:id/close')
  @Roles(...WRITE_ROLES)
  close(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.closeOrder(req.user, id);
  }

  @Post('orders/:id/hold')
  @Roles(...WRITE_ROLES)
  hold(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.holdOrder(req.user, id, body || {});
  }

  @Post('orders/:id/resume')
  @Roles(...WRITE_ROLES)
  resume(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.resumeOrder(req.user, id, body || {});
  }

  @Post('orders/:id/cancel')
  @Roles(...WRITE_ROLES)
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.cancelOrder(req.user, id, body || {});
  }

  // ============================================================
  // Fulfilment waves
  // ============================================================

  @Get('waves')
  @Roles(...READ_ROLES)
  listWaves(@Req() req: any, @Query('status') status?: string) {
    if (status) {
      requireEnum(status, 'status', WAVE_STATUSES);
    }
    return this.orderManagementService.listWaves(req.user.organization_id, {
      status,
    });
  }

  @Post('waves')
  @Roles(...WRITE_ROLES)
  createWave(@Req() req: any, @Body() body: any) {
    return this.orderManagementService.createWave(req.user, body || {});
  }

  @Post('waves/:id/release')
  @Roles(...WRITE_ROLES)
  releaseWave(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.updateWaveStatus(req.user, id, 'released');
  }

  @Post('waves/:id/close')
  @Roles(...WRITE_ROLES)
  closeWave(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orderManagementService.updateWaveStatus(req.user, id, 'closed');
  }

  // ============================================================
  // Returns
  // ============================================================

  @Get('returns')
  @Roles(...READ_ROLES)
  listReturns(@Req() req: any, @Query('status') status?: string) {
    if (status) {
      requireEnum(status, 'status', RETURN_STATUSES);
    }
    return this.orderManagementService.listReturns(req.user.organization_id, {
      status,
    });
  }

  @Post('returns')
  @Roles(...WRITE_ROLES)
  createReturn(@Req() req: any, @Body() body: any) {
    return this.orderManagementService.createReturn(req.user, body || {});
  }

  @Post('returns/:id/authorize')
  @Roles(...WRITE_ROLES)
  authorizeReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.transitionReturn(
      req.user,
      id,
      'authorized',
      body || {},
    );
  }

  @Post('returns/:id/receive')
  @Roles(...WRITE_ROLES)
  receiveReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.transitionReturn(
      req.user,
      id,
      'received',
      body || {},
    );
  }

  @Post('returns/:id/inspect')
  @Roles(...WRITE_ROLES)
  inspectReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.transitionReturn(
      req.user,
      id,
      'inspected',
      body || {},
    );
  }

  @Post('returns/:id/close')
  @Roles(...WRITE_ROLES)
  closeReturn(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.transitionReturn(
      req.user,
      id,
      'closed',
      body || {},
    );
  }

  // ============================================================
  // Customer credit
  // ============================================================

  @Get('credit/:customerId')
  @Roles(...READ_ROLES)
  getCredit(
    @Req() req: any,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.orderManagementService.getCreditProfile(
      req.user.organization_id,
      customerId,
    );
  }

  @Put('credit/:customerId')
  @Roles(...WRITE_ROLES)
  saveCredit(
    @Req() req: any,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() body: any,
  ) {
    return this.orderManagementService.upsertCreditProfile(req.user, {
      ...(body || {}),
      customer_id: customerId,
    });
  }

  @Post('credit/check')
  @Roles(...READ_ROLES)
  checkCredit(@Req() req: any, @Body() body: any) {
    const customerId = requireString(body?.customer_id, 'customer_id', {
      required: true,
      max: 64,
    }) as string;
    return this.orderManagementService.evaluateCredit(
      req.user.organization_id,
      { ...(body || {}), customer_id: customerId },
    );
  }
}
