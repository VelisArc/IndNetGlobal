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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { MarketplaceService } from './marketplace.service';
import { MarketplaceOrderStatus } from './entities/marketplace-order.entity';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';

@Controller('api/v1/private/marketplace/orders')
@UseGuards(JwtAuthGuard)
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Post()
  @UseGuards(ProfileCompleteGuard)
  createOrder(@Body() body: any, @Req() req: any) {
    return this.marketplace.createOrder(req.user, body);
  }

  @Get()
  listOrders(@Query() query: any, @Req() req: any) {
    return this.marketplace.listOrders(req.user, query);
  }

  @Get(':id')
  getOrder(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.getOrder(req.user, id);
  }

  /**
   * The seller confirms a direct online payment (UPI id / payment link) was
   * received. Product payments are settled between buyer and seller, not by
   * the platform gateway; Razorpay is used for subscriptions only.
   */
  @Post(':id/mark-paid')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  markPaid(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.markOrderPaid(req.user, id);
  }

  @Post(':id/cancel')
  cancelOrder(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.cancelOrder(req.user, id);
  }

  /** Seller refunds a paid order (gateway reversal for online payments). */
  @Post(':id/refund')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  refundOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: string },
    @Req() req: any,
  ) {
    return this.marketplace.refundOrder(req.user, id, body || {});
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status?: MarketplaceOrderStatus; note?: string },
    @Req() req: any,
  ) {
    return this.marketplace.updateSellerStatus(req.user, id, body);
  }
}

/**
 * Third-party shipping desk. Sellers request a logistics partner for an order;
 * the partner quotes a distance-based rate; the seller accepts it and the
 * amount joins the order total before the buyer pays.
 */
@Controller('api/v1/private/marketplace')
@UseGuards(JwtAuthGuard)
export class MarketplaceShippingController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get('shipping-partners')
  listPartners(@Query() query: any, @Req() req: any) {
    return this.marketplace.listShippingPartners(req.user, query);
  }

  @Get('shipping-requests')
  listRequests(@Query() query: any, @Req() req: any) {
    return this.marketplace.listShippingRequests(req.user, query);
  }

  @Post('orders/:id/shipping-requests')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  requestShipping(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.marketplace.requestShipping(req.user, id, body);
  }

  @Patch('shipping-requests/:id/quote')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  quote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.marketplace.quoteShipping(req.user, id, body);
  }

  @Post('shipping-requests/:id/accept')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  accept(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.acceptShippingQuote(req.user, id);
  }

  @Post('shipping-requests/:id/reject')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  reject(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.rejectShippingQuote(req.user, id);
  }

  /** The logistics partner turns down a pickup it cannot serve. */
  @Post('shipping-requests/:id/decline')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  decline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { note?: string },
    @Req() req: any,
  ) {
    return this.marketplace.declineShippingRequest(req.user, id, body || {});
  }

  @Post('shipping-requests/:id/cancel')
  @UseGuards(RolesGuard)
  @Roles(
    Role.ORG_ADMIN,
    Role.PROCUREMENT_MANAGER,
    Role.WORKSPACE_OWNER,
    Role.SUPER_ADMIN,
  )
  cancel(@Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.marketplace.cancelShippingRequest(req.user, id);
  }
}
