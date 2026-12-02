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
import { FreightService } from './freight.service';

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

@Controller('api/v1/private/freight')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class FreightController {
  constructor(private readonly freightService: FreightService) {}

  @Get('summary')
  @Roles(...READ_ROLES)
  summary(@Req() req: any) {
    return this.freightService.getSummary(req.user.organization_id);
  }

  @Get('lanes')
  @Roles(...READ_ROLES)
  listLanes(
    @Req() req: any,
    @Query('mode') mode?: string,
    @Query('active') active?: string,
    @Query('q') q?: string,
  ) {
    return this.freightService.listLanes(req.user.organization_id, {
      mode,
      active,
      q,
    });
  }

  @Post('lanes')
  @Roles(...WRITE_ROLES)
  createLane(@Req() req: any, @Body() body: any) {
    return this.freightService.createLane(req.user, body);
  }

  @Patch('lanes/:id')
  @Roles(...WRITE_ROLES)
  updateLane(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.freightService.updateLane(req.user, id, body);
  }

  @Post('lanes/:id/deactivate')
  @Roles(...WRITE_ROLES)
  deactivateLane(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.freightService.deactivateLane(req.user, id);
  }

  @Post('quotes')
  @Roles(...READ_ROLES)
  quoteFreight(@Req() req: any, @Body() body: any) {
    return this.freightService.quoteFreight(req.user.organization_id, body);
  }

  @Get('bookings')
  @Roles(...READ_ROLES)
  listBookings(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('mode') mode?: string,
    @Query('carrier') carrier?: string,
    @Query('q') q?: string,
  ) {
    return this.freightService.listBookings(req.user.organization_id, {
      status,
      mode,
      carrier,
      q,
    });
  }

  @Post('bookings')
  @Roles(...WRITE_ROLES)
  createBooking(@Req() req: any, @Body() body: any) {
    return this.freightService.createBooking(req.user, body);
  }

  @Post('bookings/:id/status')
  @Roles(...WRITE_ROLES)
  updateBookingStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.freightService.updateBookingStatus(req.user, id, body);
  }

  @Get('invoices')
  @Roles(...READ_ROLES)
  listInvoices(@Req() req: any, @Query('status') status?: string) {
    return this.freightService.listFreightInvoices(req.user.organization_id, {
      status,
    });
  }

  @Post('invoices')
  @Roles(...WRITE_ROLES)
  createInvoice(@Req() req: any, @Body() body: any) {
    return this.freightService.createFreightInvoice(req.user, body);
  }

  @Post('invoices/:id/reconcile')
  @Roles(...WRITE_ROLES)
  reconcileInvoice(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.freightService.reconcileFreightInvoice(req.user, id, body);
  }

  @Post('invoices/:id/settle')
  @Roles(...WRITE_ROLES)
  settleInvoice(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.freightService.settleFreightInvoice(req.user, id);
  }

  @Get('spend-report')
  @Roles(...READ_ROLES)
  spendReport(@Req() req: any, @Query('months') months?: string) {
    return this.freightService.getSpendReport(req.user.organization_id, {
      months: months === undefined ? undefined : Number(months),
    });
  }

  @Get('carriers')
  @Roles(...READ_ROLES)
  listCarriers(@Req() req: any) {
    return this.freightService.listCarriers(req.user.organization_id);
  }

  @Post('carriers')
  @Roles(...WRITE_ROLES)
  createCarrier(@Req() req: any, @Body() body: any) {
    return this.freightService.createCarrier(req.user, body);
  }

  @Get('rate-cards')
  @Roles(...READ_ROLES)
  listRateCards(@Req() req: any) {
    return this.freightService.listRateCards(req.user.organization_id);
  }

  @Post('rate-cards')
  @Roles(...WRITE_ROLES)
  createRateCard(@Req() req: any, @Body() body: any) {
    return this.freightService.createRateCard(req.user, body);
  }

  @Post('quote')
  @Roles(...READ_ROLES)
  quoteSingle(@Req() req: any, @Body() body: any) {
    return this.freightService.quoteFreight(req.user.organization_id, body);
  }

  @Post('bookings/:id/transition')
  @Roles(...WRITE_ROLES)
  transitionBooking(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
  ) {
    return this.freightService.updateBookingStatus(req.user, id, body);
  }
}