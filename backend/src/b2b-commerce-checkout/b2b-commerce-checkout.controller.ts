import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { B2bCommerceCheckoutService } from './b2b-commerce-checkout.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../auth/dto/login.dto';
import { Idempotent } from '../idempotency/idempotent.decorator';
import { IdempotencyInterceptor } from '../idempotency/interceptors/idempotency.interceptor';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CartStatus, CheckoutStatus, PaymentMethod } from './entities';

@ApiTags('B2B Commerce Checkout')
@Controller('api/v1/private/b2b-commerce-checkout')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class B2bCommerceCheckoutController {
  constructor(private readonly service: B2bCommerceCheckoutService) {}

  private getOrgId(req: any): string {
    return req.user.organization_id;
  }
  private getActorId(req: any): string {
    return req.user.id;
  }

  // ============================================================
  // CARTS
  // ============================================================

  @Get('carts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'List shopping carts' })
  async listCarts(@Req() req: any) {
    return this.service.listCarts(this.getOrgId(req));
  }

  @Post('carts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Get or create shopping cart' })
  async getOrCreateCart(@Req() req: any, @Body() body: { buyer_user_id?: string }) {
    return this.service.getOrCreateCart(this.getOrgId(req), body?.buyer_user_id);
  }

  @Get('carts/:cartId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get cart details' })
  async getCart(@Param('cartId', ParseUUIDPipe) cartId: string, @Req() req: any) {
    return this.service.getCart(this.getOrgId(req), cartId);
  }

  @Post('carts/:cartId/items')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Add item to cart' })
  async addCartItem(
    @Param('cartId', ParseUUIDPipe) cartId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.addCartItem(
      this.getOrgId(req),
      cartId,
      {
        product_id: body.product_id,
        sku: body.sku,
        name: body.name,
        quantity: body.quantity,
        unit_price: body.unit_price,
        supplier_org_id: body.supplier_org_id,
        attributes: body.attributes,
      },
      this.getActorId(req),
    );
  }

  @Put('cart-items/:itemId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Update cart item' })
  async updateCartItem(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: { quantity: number },
    @Req() req: any,
  ) {
    return this.service.updateCartItem(this.getOrgId(req), itemId, body.quantity, this.getActorId(req));
  }

  @Delete('cart-items/:itemId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Remove item from cart' })
  async removeCartItem(@Param('itemId', ParseUUIDPipe) itemId: string, @Req() req: any) {
    return this.service.removeCartItem(this.getOrgId(req), itemId, this.getActorId(req));
  }

  // ============================================================
  // CHECKOUTS
  // ============================================================

  @Post('checkouts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @Idempotent({ resourceType: 'checkout' })
  @UseInterceptors(IdempotencyInterceptor)
  @ApiOperation({ summary: 'Create checkout from cart' })
  @ApiResponse({ status: 201, description: 'Checkout created successfully' })
  async createCheckout(
    @Body() body: { cart_id: string; payment_method?: PaymentMethod; shipping_address?: any },
    @Req() req: any,
  ) {
    if (!body.cart_id) {
      throw new Error('cart_id is required');
    }
    return this.service.createCheckout(this.getOrgId(req), body, this.getActorId(req));
  }

  @Get('checkouts')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'List checkouts' })
  async listCheckouts(@Req() req: any) {
    return this.service.listCheckouts(this.getOrgId(req));
  }

  @Get('checkouts/:checkoutId')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER, Role.FINANCE_VIEWER)
  @ApiOperation({ summary: 'Get checkout details' })
  async getCheckout(@Param('checkoutId', ParseUUIDPipe) checkoutId: string, @Req() req: any) {
    return this.service.getCheckout(this.getOrgId(req), checkoutId);
  }

  @Post('checkouts/:checkoutId/payment-method')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Select payment method' })
  async selectPaymentMethod(
    @Param('checkoutId', ParseUUIDPipe) checkoutId: string,
    @Body() body: { payment_method: PaymentMethod },
    @Req() req: any,
  ) {
    return this.service.selectPaymentMethod(
      this.getOrgId(req),
      checkoutId,
      body.payment_method,
      this.getActorId(req),
    );
  }

  @Post('checkouts/:checkoutId/confirm-payment')
  @Roles(Role.ORG_ADMIN, Role.PROCUREMENT_MANAGER)
  @Idempotent({ resourceType: 'checkout_payment' })
  @UseInterceptors(IdempotencyInterceptor)
  @ApiOperation({ summary: 'Confirm payment' })
  async confirmPayment(
    @Param('checkoutId', ParseUUIDPipe) checkoutId: string,
    @Body() body: { payment_reference?: string },
    @Req() req: any,
  ) {
    return this.service.confirmPayment(
      this.getOrgId(req),
      { checkout_id: checkoutId, payment_reference: body.payment_reference },
      this.getActorId(req),
    );
  }
}