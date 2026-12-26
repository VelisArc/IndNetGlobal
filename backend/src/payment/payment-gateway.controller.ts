import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  NotFoundException,
  ForbiddenException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PaymentGatewayService } from './payment-gateway.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  PLATFORM_PAYMENT_ROLES,
  PLATFORM_REFUND_ROLES,
} from '../admin/platform-team.constants';
import { requireFields, requireString } from '../utils/validation.util';

@Controller('api/v1/private/payment/gateway')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentGatewayController {
  constructor(private readonly gatewayService: PaymentGatewayService) {}

  @Get('providers')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  listProviders(@Req() req: any) {
    this.assertPlatformKey(req);
    return { providers: this.gatewayService.listProviders() };
  }

  @Get('providers/:id')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  getProvider(@Param('id') id: string, @Req() req: any) {
    this.assertPlatformKey(req);
    const provider = this.gatewayService.getProvider(id);
    if (!provider) throw new NotFoundException('Payment provider not found');
    return provider;
  }

  /**
   * Provider configuration is platform infrastructure. A workspace-scoped key
   * issued to an owner still carries the owner role, so `@Roles` alone let it
   * through; key scope must be checked explicitly. Human bearer sessions used
   * by the admin console are unaffected.
   */
  private assertPlatformKey(req: any): void {
    const context = req?.apiKeyContext;
    if (context && context.key_scope !== 'platform') {
      throw new ForbiddenException(
        'This endpoint requires a platform-scoped API key',
      );
    }
  }

  @Post('orders')
  @Roles(...PLATFORM_REFUND_ROLES)
  async createOrder(
    @Body()
    body: {
      provider: string;
      amount: number;
      currency: string;
      customer_email?: string;
      customer_phone?: string;
      metadata?: Record<string, any>;
    },
    @Req() req: any,
  ) {
    this.assertPlatformKey(req);
    return this.gatewayService.createOrder(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('orders/:orderId')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  async getOrder(@Param('orderId') orderId: string, @Req() req: any) {
    this.assertPlatformKey(req);
    // Gateway order ids are provider strings (`order_…`, `tx_…`, `OFFLINE-…`),
    // not UUIDs; a UUID pipe rejected every real order with 400.
    return this.gatewayService.getOrder(
      req.user.organization_id,
      requireString(orderId, 'orderId', { max: 100, required: true }),
    );
  }

  @Post('orders/:orderId/capture')
  @Roles(...PLATFORM_REFUND_ROLES)
  async captureOrder(
    @Param('orderId') orderId: string,
    @Body() body: { payment_id: string },
    @Req() req: any,
  ) {
    this.assertPlatformKey(req);
    requireFields(body, ['payment_id']);
    return this.gatewayService.captureOrder(
      req.user.organization_id,
      requireString(orderId, 'orderId', { max: 100, required: true }),
      requireString(body.payment_id, 'payment_id', {
        max: 200,
        required: true,
      }),
      req.user.id,
    );
  }

  @Post('orders/:orderId/cancel')
  @Roles(...PLATFORM_REFUND_ROLES)
  async cancelOrder(
    @Param('orderId') orderId: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    this.assertPlatformKey(req);
    requireFields(body, ['reason']);
    return this.gatewayService.cancelOrder(
      req.user.organization_id,
      requireString(orderId, 'orderId', { max: 100, required: true }),
      requireString(body.reason, 'reason', {
        max: 2000,
        required: true,
      }),
      req.user.id,
    );
  }

  @Post('refunds')
  @Roles(...PLATFORM_REFUND_ROLES)
  async refund(
    @Body()
    body: { original_transaction_id: string; amount: number; reason: string; request_id?: string },
    @Req() req: any,
  ) {
    this.assertPlatformKey(req);
    return this.gatewayService.refundViaGateway(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  @Get('orders/:orderId/refunds')
  @Roles(...PLATFORM_PAYMENT_ROLES)
  listRefunds(@Param('orderId') orderId: string, @Req() req: any) {
    this.assertPlatformKey(req);
    return this.gatewayService.listGatewayRefunds(req.user.organization_id,
      requireString(orderId, 'orderId', { max: 100, required: true }));
  }

  @Get('refund-reviews')
  @Roles(...PLATFORM_REFUND_ROLES)
  listRefundReviews(@Query('status') status: string | undefined, @Query('page') page: string | undefined,
    @Query('limit') limit: string | undefined, @Req() req: any) {
    this.assertPlatformKey(req);
    return this.gatewayService.listRefundReviews(status ?? 'open', Number(page ?? 1), Number(limit ?? 50));
  }

  @Post('refund-reviews/:id/review')
  @Roles(...PLATFORM_REFUND_ROLES)
  reviewRefundEvent(@Param('id', ParseUUIDPipe) id: string, @Body() body: { evidence: string }, @Req() req: any) {
    this.assertPlatformKey(req);
    return this.gatewayService.reviewRefundEvent(id, req.user.id, req.user.organization_id, body?.evidence);
  }

  @Post('orders/:orderId/refunds/:refundId/reconcile')
  @Roles(...PLATFORM_REFUND_ROLES)
  reconcileRefund(@Param('orderId') orderId: string, @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() body: { status: 'processed' | 'failed'; evidence: string; provider_refund_id?: string }, @Req() req: any) {
    this.assertPlatformKey(req);
    if (!body) throw new ForbiddenException('Reconciliation details required');
    return this.gatewayService.reconcileGatewayRefund(req.user.organization_id,
      requireString(orderId, 'orderId', { max: 100, required: true }), refundId, body, req.user.id);
  }

  @Get('fees')
  async fees(
    @Query('provider') provider: string,
    @Query('amount') amount: string,
  ) {
    return this.gatewayService.calculateFees(provider, Number(amount));
  }
}
