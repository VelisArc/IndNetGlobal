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
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../iam/entities/user.entity';

import { MarketplaceAdvancedService } from './marketplace-advanced.service';
import {
  Auction,
  AuctionType,
  AuctionStatus,
  AuctionBid,
  GroupBuy,
  GroupBuyStatus,
  GroupBuyParticipant,
  DynamicPricingRule,
  DynamicPricingRuleType,
  PriceQuote,
  MarketplacePromotion,
} from './entities';

@ApiTags('Marketplace Advanced')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/v1/private/marketplace-advanced')
export class MarketplaceAdvancedController {
  constructor(private readonly maService: MarketplaceAdvancedService) {}

  // ==================== AUCTION ENDPOINTS ====================

  @Post('auctions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create an auction' })
  @ApiResponse({ status: 201, type: Auction })
  async createAuction(
    @Request() req: any,
    @Body()
    data: {
      productId: string;
      supplierId?: string;
      type: AuctionType;
      title: string;
      description?: string;
      startingPrice: number;
      reservePrice?: number;
      buyNowPrice?: number;
      minIncrement?: number;
      quantity?: number;
      lotSize?: number;
      startTime: string;
      endTime: string;
      extensionMinutes?: number;
      maxExtensions?: number;
      bidderRequirements?: Record<string, any>;
      termsAndConditions?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<Auction> {
    return this.maService.createAuction(req.user.organization_id, req.user.sub, {
      ...data,
      startTime: new Date(data.startTime),
      endTime: new Date(data.endTime),
    });
  }

  @Get('auctions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List auctions' })
  @ApiResponse({ status: 200, description: 'Paginated auctions' })
  @ApiQuery({ name: 'status', enum: AuctionStatus, required: false })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiQuery({ name: 'type', enum: AuctionType, required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getAuctions(
    @Request() req: any,
    @Query() query: {
      status?: AuctionStatus;
      productId?: string;
      supplierId?: string;
      type?: AuctionType;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: Auction[]; total: number }> {
    return this.maService.getAuctions(req.user.organization_id, {
      ...query,
      fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
      toDate: query.toDate ? new Date(query.toDate) : undefined,
    });
  }

  @Get('auctions/:id')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get auction by ID' })
  @ApiResponse({ status: 200, type: Auction })
  async getAuction(@Request() req: any, @Param('id') id: string): Promise<Auction> {
    return this.maService.getAuctionById(req.user.organization_id, id);
  }

  @Post('auctions/:id/publish')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Publish auction' })
  @ApiResponse({ status: 200, type: Auction })
  async publishAuction(@Request() req: any, @Param('id') id: string): Promise<Auction> {
    return this.maService.publishAuction(req.user.organization_id, id, req.user.sub);
  }

  @Post('auctions/:id/bid')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Place a bid' })
  @ApiResponse({ status: 201, type: AuctionBid })
  async placeBid(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    data: {
      amount: number;
      quantity?: number;
      isProxy?: boolean;
      proxyMaxAmount?: number;
    },
  ): Promise<AuctionBid> {
    return this.maService.placeBid(req.user.organization_id, id, req.user.sub, data);
  }

  // ==================== GROUP BUY ENDPOINTS ====================

  @Post('group-buys')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a group buy' })
  @ApiResponse({ status: 201, type: GroupBuy })
  async createGroupBuy(
    @Request() req: any,
    @Body()
    data: {
      productId: string;
      supplierId?: string;
      title: string;
      description?: string;
      targetPrice: number;
      listPrice: number;
      minQuantity: number;
      maxQuantity?: number;
      tieredPricing?: Array<{ min_qty: number; price: number }>;
      participantRewards?: Record<string, any>;
      startTime: string;
      endTime: string;
      metadata?: Record<string, any>;
    },
  ): Promise<GroupBuy> {
    return this.maService.createGroupBuy(req.user.organization_id, req.user.sub, {
      ...data,
      startTime: new Date(data.startTime),
      endTime: new Date(data.endTime),
    });
  }

  @Post('group-buys/:id/join')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Join a group buy' })
  @ApiResponse({ status: 201, type: GroupBuyParticipant })
  async joinGroupBuy(
    @Request() req: any,
    @Param('id') id: string,
    @Body() data: { quantity: number },
  ): Promise<GroupBuyParticipant> {
    return this.maService.joinGroupBuy(req.user.organization_id, id, req.user.sub, data);
  }

  @Get('group-buys')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List group buys' })
  @ApiResponse({ status: 200, description: 'Paginated group buys' })
  @ApiQuery({ name: 'status', enum: GroupBuyStatus, required: false })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'limit', type: Number, required: false })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  async getGroupBuys(
    @Request() req: any,
    @Query() query: {
      status?: GroupBuyStatus;
      productId?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<{ data: GroupBuy[]; total: number }> {
    return this.maService.getGroupBuys(req.user.organization_id, query);
  }

  // ==================== DYNAMIC PRICING ENDPOINTS ====================

  @Get('pricing-rules')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'List dynamic pricing rules' })
  async listPricingRules(
    @Request() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.maService.listPricingRules(req.user.organization_id, {
      type,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('pricing-rules')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a dynamic pricing rule' })
  @ApiResponse({ status: 201, type: DynamicPricingRule })
  async createPricingRule(
    @Request() req: any,
    @Body()
    data: {
      type: DynamicPricingRuleType;
      name: string;
      description?: string;
      productId?: string;
      categoryId?: string;
      supplierId?: string;
      priority?: number;
      conditions: Record<string, any>;
      actions: Record<string, any>;
      validFrom?: string;
      validTo?: string;
      schedule?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<DynamicPricingRule> {
    return this.maService.createPricingRule(req.user.organization_id, req.user.sub, {
      ...data,
      validFrom: data.validFrom ? new Date(data.validFrom) : undefined,
      validTo: data.validTo ? new Date(data.validTo) : undefined,
    });
  }

  @Post('pricing/calculate')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Calculate dynamic price' })
  async calculatePrice(
    @Request() req: any,
    @Body()
    data: {
      productId: string;
      quantity: number;
      buyerId?: string;
      supplierId?: string;
      timestamp?: string;
      currentPrice: number;
    },
  ): Promise<{ finalPrice: number; appliedRules: string[]; breakdown: Record<string, number> }> {
    return this.maService.calculateDynamicPrice(req.user.organization_id, data.productId, {
      ...data,
      timestamp: data.timestamp ? new Date(data.timestamp) : undefined,
    });
  }

  // ==================== PRICE QUOTE ENDPOINTS ====================

  @Post('quotes')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a price quote' })
  @ApiResponse({ status: 201, type: PriceQuote })
  async createPriceQuote(
    @Request() req: any,
    @Body()
    data: {
      productId: string;
      supplierId?: string;
      buyerId: string;
      quantity: number;
      unitPrice?: number;
      discountPercentage?: number;
      validUntil?: string;
      notes?: string;
    },
  ): Promise<PriceQuote> {
    return this.maService.createPriceQuote(req.user.organization_id, req.user.sub, {
      ...data,
      validUntil: data.validUntil ? new Date(data.validUntil) : undefined,
    });
  }

  @Put('quotes/:id/respond')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Respond to a price quote' })
  @ApiResponse({ status: 200, type: PriceQuote })
  async respondToQuote(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    data: {
      status: 'accepted' | 'rejected' | 'countered';
      counterPrice?: number;
      notes?: string;
    },
  ): Promise<PriceQuote> {
    return this.maService.respondToQuote(req.user.organization_id, id, req.user.sub, data);
  }

  // ==================== PROMOTION ENDPOINTS ====================

  @Post('promotions')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER)
  @ApiOperation({ summary: 'Create a marketplace promotion' })
  @ApiResponse({ status: 201, type: MarketplacePromotion })
  async createPromotion(
    @Request() req: any,
    @Body()
    data: {
      type: MarketplacePromotion['type'];
      name: string;
      description?: string;
      discountConfig: Record<string, any>;
      applicableProducts?: string[];
      applicableCategories?: string[];
      applicableSuppliers?: string[];
      targetBuyers?: string[];
      conditions?: Record<string, any>;
      startDate: string;
      endDate: string;
      maxUses?: number;
      maxUsesPerBuyer?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<MarketplacePromotion> {
    return this.maService.createPromotion(req.user.organization_id, req.user.sub, {
      ...data,
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
    });
  }

  @Get('promotions/active')
  @Roles(UserRole.OWNER, UserRole.ORG_ADMIN, UserRole.PROCUREMENT_MANAGER, UserRole.VIEWER)
  @ApiOperation({ summary: 'Get active promotions for context' })
  async getActivePromotions(
    @Request() req: any,
    @Query()
    query: {
      productId?: string;
      categoryId?: string;
      supplierId?: string;
      buyerId?: string;
      quantity?: number;
      timestamp?: string;
    },
  ): Promise<MarketplacePromotion[]> {
    return this.maService.getActivePromotions(req.user.organization_id, {
      ...query,
      timestamp: query.timestamp ? new Date(query.timestamp) : undefined,
    });
  }
}
