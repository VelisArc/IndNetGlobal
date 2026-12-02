import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ApiMonetizationService } from './api-monetization.service';
import type {
  CreateApiProductDto,
  ApiProductQuery,
  CreateApiPlanDto,
  SubscribeDto,
  CreateApiKeyDto,
  VerifyApiKeyDto,
  RecordUsageDto,
  UsageQuery,
  CreateInvoiceDto,
  PayInvoiceDto,
  DeveloperPortalConfigDto,
} from './dto/api-monetization.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('API Monetization')
@Controller('api/v1/private/api-monetization')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ApiMonetizationController {
  constructor(private readonly service: ApiMonetizationService) {}

  // Products
  @Post('products')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createProduct(@CurrentUser() user: User, @Body() dto: CreateApiProductDto) {
    return this.service.createProduct(user.organization_id, dto, user.id);
  }

  @Get('products')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listProducts(@CurrentUser() user: User, @Query() query: ApiProductQuery) {
    return this.service.listProducts(user.organization_id, query);
  }

  @Post('products/:id/publish')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async publishProduct(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.publishProduct(id, user.organization_id, user.id);
  }

  // Plans
  @Post('plans')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createPlan(@CurrentUser() user: User, @Body() dto: CreateApiPlanDto) {
    return this.service.createPlan(user.organization_id, dto, user.id);
  }

  @Get('plans')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listPlans(@Query('product_id') productId?: string, @Query('organization_id') organizationId?: string) {
    return this.service.listPlans(productId, organizationId);
  }

  // Subscriptions
  @Post('subscriptions')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async subscribe(@CurrentUser() user: User, @Body() dto: SubscribeDto) {
    return this.service.subscribe(user.organization_id, dto, user.id);
  }

  @Get('subscriptions')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listSubscriptions(@CurrentUser() user: User) {
    return this.service.listSubscriptions(user.organization_id);
  }

  // API Keys
  @Post('api-keys')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createApiKey(@CurrentUser() user: User, @Body() dto: CreateApiKeyDto) {
    return this.service.createApiKey(user.organization_id, dto, user.id);
  }

  @Post('api-keys/verify')
  @ApiResponse({ status: 200 })
  async verifyApiKey(@Body() dto: VerifyApiKeyDto) {
    return this.service.verifyApiKey(dto);
  }

  @Get('subscriptions/:subscriptionId/api-keys')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async listApiKeys(@Param('subscriptionId', ParseUUIDPipe) subscriptionId: string, @CurrentUser() user: User) {
    return this.service.listApiKeys(subscriptionId, user.organization_id);
  }

  @Delete('api-keys/:id')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async revokeApiKey(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.service.revokeApiKey(id, user.organization_id);
  }

  // Usage
  @Post('usage')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async recordUsage(@Body() dto: RecordUsageDto) {
    return this.service.recordUsage(dto);
  }

  @Get('usage')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listUsage(@CurrentUser() user: User, @Query() query: UsageQuery) {
    return this.service.listUsage(user.organization_id, query);
  }

  @Get('usage/summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async usageSummary(@CurrentUser() user: User, @Query('subscription_id') subscriptionId?: string) {
    return this.service.getUsageSummary(user.organization_id, subscriptionId);
  }

  // Invoices
  @Post('invoices')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 201 })
  async createInvoice(@CurrentUser() user: User, @Body() dto: CreateInvoiceDto) {
    return this.service.createInvoice(user.organization_id, dto, user.id);
  }

  @Get('invoices')
  @Roles('owner', 'admin', 'member', 'viewer')
  @ApiResponse({ status: 200 })
  async listInvoices(@CurrentUser() user: User) {
    return this.service.listInvoices(user.organization_id);
  }

  @Post('invoices/:id/pay')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async payInvoice(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User, @Body() dto: PayInvoiceDto) {
    return this.service.payInvoice(id, user.organization_id, dto);
  }

  // Developer portal
  @Get('portal/config')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async getPortalConfig(@CurrentUser() user: User) {
    return this.service.getPortalConfig(user.organization_id);
  }

  @Put('portal/config')
  @Roles('owner', 'admin')
  @ApiResponse({ status: 200 })
  async updatePortalConfig(@CurrentUser() user: User, @Body() dto: DeveloperPortalConfigDto) {
    return this.service.updatePortalConfig(user.organization_id, dto);
  }

  // Summary
  @Get('summary')
  @Roles('owner', 'admin', 'member', 'viewer', 'executive')
  @ApiResponse({ status: 200 })
  async summary(@CurrentUser() user: User) {
    return this.service.getMonetizationSummary(user.organization_id);
  }
}
