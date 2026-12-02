import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RetailCommerceService } from '../services/retail-commerce.service';
import { CreateChannelDto, CreateCustomerDto, CreateOrderDto, CreateOrderItemDto, RecordPaymentDto, CreateFulfillmentDto, CreateReturnDto, CreatePromotionDto, UpdateInventoryDto, TrackAnalyticsEventDto, EarnLoyaltyPointsDto, RedeemLoyaltyPointsDto } from '../dto/create-retail-commerce.dto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { OrganizationContext } from '../../iam/decorators/organization-context.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { User } from '../../iam/entities/user.entity';

@ApiTags('Retail Commerce Platform')
@ApiBearerAuth()
@Controller('retail-commerce')
@UseGuards(JwtAuthGuard)
export class RetailCommerceController {
  constructor(private readonly retailService: RetailCommerceService) {}

  // ==================== Channels ====================

  @Post('channels')
  @ApiOperation({ summary: 'Create a retail channel' })
  @ApiResponse({ status: 201, description: 'Channel created successfully' })
  async createChannel(
    @OrganizationContext() organizationId: string,
    @Body() createChannelDto: CreateChannelDto,
  ) {
    return this.retailService.createChannel(organizationId, createChannelDto);
  }

  @Get('channels')
  @ApiOperation({ summary: 'List retail channels' })
  @ApiResponse({ status: 200, description: 'List of channels' })
  async findChannels(
    @OrganizationContext() organizationId: string,
    @Query('channelType') channelType?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findChannels(organizationId, {
      channelType: channelType as any,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // ==================== Customers ====================

  @Post('customers')
  @ApiOperation({ summary: 'Create a retail customer' })
  @ApiResponse({ status: 201, description: 'Customer created successfully' })
  async createCustomer(
    @OrganizationContext() organizationId: string,
    @Body() createCustomerDto: CreateCustomerDto,
  ) {
    return this.retailService.createCustomer(organizationId, createCustomerDto);
  }

  @Get('customers')
  @ApiOperation({ summary: 'List retail customers' })
  @ApiResponse({ status: 200, description: 'List of customers' })
  async findCustomers(
    @OrganizationContext() organizationId: string,
    @Query('email') email?: string,
    @Query('phone') phone?: string,
    @Query('loyaltyTier') loyaltyTier?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findCustomers(organizationId, {
      email,
      phone,
      loyaltyTier: loyaltyTier as any,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('customers/:customerId')
  @ApiOperation({ summary: 'Get customer by ID' })
  @ApiResponse({ status: 200, description: 'Customer details' })
  async findCustomerById(
    @OrganizationContext() organizationId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.retailService.findCustomerById(organizationId, customerId);
  }

  // ==================== Orders ====================

  @Post('orders')
  @ApiOperation({ summary: 'Create a retail order' })
  @ApiResponse({ status: 201, description: 'Order created successfully' })
  async createOrder(
    @OrganizationContext() organizationId: string,
    @Body() createOrderDto: CreateOrderDto,
  ) {
    return this.retailService.createOrder(organizationId, createOrderDto);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List retail orders' })
  @ApiResponse({ status: 200, description: 'List of orders' })
  async findOrders(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('customerId') customerId?: string,
    @Query('channelId') channelId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findOrders(organizationId, {
      status: status as any,
      paymentStatus: paymentStatus as any,
      customerId,
      channelId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('orders/:orderId')
  @ApiOperation({ summary: 'Get order by ID' })
  @ApiResponse({ status: 200, description: 'Order details' })
  async findOrderById(
    @OrganizationContext() organizationId: string,
    @Param('orderId') orderId: string,
  ) {
    return this.retailService.findOrderById(organizationId, orderId);
  }

  @Put('orders/:orderId/status')
  @ApiOperation({ summary: 'Update order status' })
  @ApiResponse({ status: 200, description: 'Order status updated' })
  async updateOrderStatus(
    @OrganizationContext() organizationId: string,
    @Param('orderId') orderId: string,
    @Body() body: { status: string },
  ) {
    return this.retailService.updateOrderStatus(organizationId, orderId, body.status as any);
  }

  @Put('orders/:orderId/fulfillment-status')
  @ApiOperation({ summary: 'Update fulfillment status' })
  @ApiResponse({ status: 200, description: 'Fulfillment status updated' })
  async updateFulfillmentStatus(
    @OrganizationContext() organizationId: string,
    @Param('orderId') orderId: string,
    @Body() body: { status: string },
  ) {
    return this.retailService.updateFulfillmentStatus(organizationId, orderId, body.status as any);
  }

  // ==================== Payments ====================

  @Post('orders/:orderId/payments')
  @ApiOperation({ summary: 'Record a payment' })
  @ApiResponse({ status: 201, description: 'Payment recorded successfully' })
  async recordPayment(
    @OrganizationContext() organizationId: string,
    @Param('orderId') orderId: string,
    @Body() recordPaymentDto: RecordPaymentDto,
  ) {
    return this.retailService.recordPayment(organizationId, { ...recordPaymentDto, orderId });
  }

  @Get('orders/:orderId/payments')
  @ApiOperation({ summary: 'List payments for an order' })
  @ApiResponse({ status: 200, description: 'List of payments' })
  async findPayments(
    @Param('orderId') orderId: string,
  ) {
    return this.retailService.findPayments(orderId);
  }

  // ==================== Fulfillments ====================

  @Post('fulfillments')
  @ApiOperation({ summary: 'Create a fulfillment' })
  @ApiResponse({ status: 201, description: 'Fulfillment created successfully' })
  async createFulfillment(
    @OrganizationContext() organizationId: string,
    @Body() createFulfillmentDto: CreateFulfillmentDto,
  ) {
    return this.retailService.createFulfillment(organizationId, createFulfillmentDto);
  }

  // ==================== Returns ====================

  @Post('returns')
  @ApiOperation({ summary: 'Create a return' })
  @ApiResponse({ status: 201, description: 'Return created successfully' })
  async createReturn(
    @OrganizationContext() organizationId: string,
    @Body() createReturnDto: CreateReturnDto,
  ) {
    return this.retailService.createReturn(organizationId, createReturnDto);
  }

  @Get('returns')
  @ApiOperation({ summary: 'List returns' })
  @ApiResponse({ status: 200, description: 'List of returns' })
  async findReturns(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('orderId') orderId?: string,
    @Query('customerId') customerId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findReturns(organizationId, {
      status: status as any,
      orderId,
      customerId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('returns/:returnId/approve')
  @ApiOperation({ summary: 'Approve return' })
  @ApiResponse({ status: 200, description: 'Return approved successfully' })
  async approveReturn(
    @OrganizationContext() organizationId: string,
    @Param('returnId') returnId: string,
  ) {
    return this.retailService.approveReturn(organizationId, returnId);
  }

  @Post('returns/:returnId/process')
  @ApiOperation({ summary: 'Process return' })
  @ApiResponse({ status: 200, description: 'Return processed successfully' })
  async processReturn(
    @OrganizationContext() organizationId: string,
    @Param('returnId') returnId: string,
    @Body('refundAmount') refundAmount?: number,
  ) {
    return this.retailService.processReturn(organizationId, returnId, refundAmount);
  }

  // ==================== Promotions ====================

  @Post('promotions')
  @ApiOperation({ summary: 'Create a promotion' })
  @ApiResponse({ status: 201, description: 'Promotion created successfully' })
  async createPromotion(
    @OrganizationContext() organizationId: string,
    @Body() createPromotionDto: CreatePromotionDto,
  ) {
    return this.retailService.createPromotion(organizationId, createPromotionDto);
  }

  @Get('promotions')
  @ApiOperation({ summary: 'List promotions' })
  @ApiResponse({ status: 200, description: 'List of promotions' })
  async findPromotions(
    @OrganizationContext() organizationId: string,
    @Query('status') status?: string,
    @Query('promotionType') promotionType?: string,
    @Query('activeOnly') activeOnly?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findPromotions(organizationId, {
      status,
      promotionType: promotionType as any,
      activeOnly,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('promotions/validate')
  @ApiOperation({ summary: 'Validate promotion code' })
  @ApiResponse({ status: 200, description: 'Validation result' })
  async validatePromotionCode(
    @OrganizationContext() organizationId: string,
    @Body() body: { code: string; cartTotal: number; productIds?: string[]; customerId?: string },
  ) {
    return this.retailService.validatePromotionCode(
      organizationId,
      body.code,
      body.cartTotal,
      body.productIds,
      body.customerId,
    );
  }

  // ==================== Inventory ====================

  @Post('inventory')
  @ApiOperation({ summary: 'Update inventory' })
  @ApiResponse({ status: 200, description: 'Inventory updated successfully' })
  async updateInventory(
    @OrganizationContext() organizationId: string,
    @Body() updateInventoryDto: UpdateInventoryDto,
  ) {
    return this.retailService.updateInventory(organizationId, updateInventoryDto);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'List inventory' })
  @ApiResponse({ status: 200, description: 'List of inventory records' })
  async findInventory(
    @OrganizationContext() organizationId: string,
    @Query('productId') productId?: string,
    @Query('locationId') locationId?: string,
    @Query('lowStock') lowStock?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findInventory(organizationId, {
      productId,
      locationId,
      lowStock,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('inventory/check-availability')
  @ApiOperation({ summary: 'Check inventory availability' })
  @ApiResponse({ status: 200, description: 'Availability check result' })
  async checkInventoryAvailability(
    @OrganizationContext() organizationId: string,
    @Body() body: { productId: string; quantity: number; locationId?: string },
  ) {
    return this.retailService.checkInventoryAvailability(
      organizationId,
      body.productId,
      body.quantity,
      body.locationId,
    );
  }

  // ==================== Analytics ====================

  @Post('analytics/events')
  @ApiOperation({ summary: 'Track analytics event' })
  @ApiResponse({ status: 201, description: 'Event tracked successfully' })
  async trackAnalyticsEvent(
    @OrganizationContext() organizationId: string,
    @Body() trackAnalyticsEventDto: TrackAnalyticsEventDto,
  ) {
    return this.retailService.trackAnalyticsEvent(organizationId, trackAnalyticsEventDto);
  }

  @Get('analytics/events')
  @ApiOperation({ summary: 'List analytics events' })
  @ApiResponse({ status: 200, description: 'List of analytics events' })
  async findAnalyticsEvents(
    @OrganizationContext() organizationId: string,
    @Query('eventType') eventType?: string,
    @Query('customerId') customerId?: string,
    @Query('sessionId') sessionId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.retailService.findAnalyticsEvents(organizationId, {
      eventType,
      customerId,
      sessionId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('analytics/sales')
  @ApiOperation({ summary: 'Get sales analytics' })
  @ApiResponse({ status: 200, description: 'Sales analytics data' })
  async getSalesAnalytics(
    @OrganizationContext() organizationId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('channelId') channelId?: string,
  ) {
    return this.retailService.getSalesAnalytics(
      organizationId,
      new Date(startDate),
      new Date(endDate),
      channelId,
    );
  }

  // ==================== Loyalty ====================

  @Post('loyalty/earn')
  @ApiOperation({ summary: 'Earn loyalty points' })
  @ApiResponse({ status: 201, description: 'Points earned successfully' })
  async earnLoyaltyPoints(
    @OrganizationContext() organizationId: string,
    @Body() earnLoyaltyPointsDto: EarnLoyaltyPointsDto,
  ) {
    return this.retailService.earnLoyaltyPoints(organizationId, earnLoyaltyPointsDto);
  }

  @Post('loyalty/redeem')
  @ApiOperation({ summary: 'Redeem loyalty points' })
  @ApiResponse({ status: 201, description: 'Points redeemed successfully' })
  async redeemLoyaltyPoints(
    @OrganizationContext() organizationId: string,
    @Body() redeemLoyaltyPointsDto: RedeemLoyaltyPointsDto,
  ) {
    return this.retailService.redeemLoyaltyPoints(organizationId, redeemLoyaltyPointsDto);
  }
}